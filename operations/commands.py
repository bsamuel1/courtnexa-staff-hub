"""Operations commands. The HTTP dispatcher supplies the authenticated staff member."""
from datetime import date, timedelta

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone

from core.models import Staff
from scheduling.models import Shift

from . import validation
from .models import ChecklistInstance, ChecklistItem, ChecklistTemplate, Task, TaskNotification
from .selectors import published_checklist_ids


def save(record):
    record.full_clean()
    record.save()
    return record.pk


def replace_assignees(task, values, actor):
    if not isinstance(values, list):
        raise ValidationError("assigneeIds must be an array of staff IDs.")
    requested = {validation.identifier(value, "assignee ID") for value in values}
    previous = set(task.assignees.values_list("pk", flat=True))
    added = requested - previous
    if len(added) != Staff.objects.filter(pk__in=added, active=True).count():
        raise ValidationError("Choose active staff members for new assignments.")
    task.assignees.set(requested)
    kind = "reassigned" if previous else "assigned"
    TaskNotification.objects.bulk_create([
        TaskNotification(task=task, title=task.title, recipient_id=staff_id, actor=actor, kind=kind)
        for staff_id in sorted(added)
    ])


def assign_text(record, data, fields, optional=()):
    for key, attr in fields.items():
        if key in data:
            setattr(record, attr, validation.text(data[key], key, required=key not in optional))


def write_task(task, data, actor):
    if "assigneeId" in data:
        raise ValidationError("Use assigneeIds with an array of staff IDs.")
    assign_text(task, data, {"title": "title", "detail": "detail", "state": "state",
                             "priority": "priority", "duration": "duration",
                             "due": "due_label"}, optional={"detail", "duration", "due"})
    if "labels" in data:
        task.labels = validation.strings(data["labels"], "labels")
    if "dueDate" in data:
        explicit = data["dueDate"]
        try:
            task.due_date = date.fromisoformat(explicit) if explicit is not None else None
            if "due" not in data:
                task.due_label = explicit or ""
        except (ValueError, TypeError):
            raise ValidationError("Use YYYY-MM-DD for dueDate.") from None
    elif "due" in data:
        task.due_date = validation.due_date(task.due_label, timezone.localdate())
    creating = task._state.adding
    task.full_clean()
    task.save(force_insert=creating)
    if "assigneeIds" in data:
        replace_assignees(task, data["assigneeIds"], actor)
    return task.pk


def write_template(template, data):
    assign_text(template, data, {"name": "name", "description": "description", "department": "department"},
                optional={"description"})
    if "items" in data:
        template.items = validation.template_items(data["items"])
    return save(template)


def snapshot_items(instance, rows):
    ChecklistItem.objects.bulk_create([
        ChecklistItem(instance=instance, key=row["id"], position=index, label=row["label"],
                      done=row.get("done", False), issue=row.get("issue", ""))
        for index, row in enumerate(rows)
    ])


class Operations:
    def __init__(self, payload, actor, week, manager):
        self.payload = payload
        self.actor = actor
        self.week = week
        self.manager = manager

    def key(self, field="id"):
        return validation.identifier(self.payload.get(field), field)

    def data(self, field):
        return validation.obj(self.payload.get(field), field)

    def shift(self):
        return Shift.objects.select_for_update().get(
            pk=self.key("shiftId"), in_draft=True, date__range=(self.week, self.week + timedelta(days=6))
        )

    def item(self):
        instance = ChecklistInstance.objects.select_for_update().get(pk=self.key("instanceId"))
        if self.manager:
            if not instance.attached or not instance.shift.in_draft:
                raise ValidationError("This checklist has been detached.")
        elif instance.pk not in published_checklist_ids(self.actor, self.week):
            raise PermissionDenied("This checklist is outside your published schedule.")
        return ChecklistItem.objects.select_for_update().get(instance=instance, key=self.key("itemId"))

    def add_task(self):
        data = self.data("task")
        task = Task()
        if "id" in data:
            task.pk = validation.identifier(data["id"])
            if Task.objects.filter(pk=task.pk).exists():
                raise IntegrityError("A task already uses that ID.")
        return write_task(task, data, self.actor)

    def update_task(self):
        task = Task.objects.select_for_update().get(pk=self.key())
        return write_task(task, self.data("patch"), self.actor)

    def set_task_state(self):
        task = Task.objects.select_for_update().get(pk=self.key())
        if not self.manager and not task.assignees.filter(pk=self.actor.pk).exists():
            raise PermissionDenied("Only an assignee or a manager can change this task.")
        return write_task(task, {"state": self.payload.get("state")}, self.actor)

    def mark_notification_read(self):
        notice = TaskNotification.objects.select_for_update().get(pk=self.key(), recipient=self.actor)
        if not notice.read:
            notice.read = True
            notice.save(update_fields=["read"])

    def add_template(self):
        return write_template(ChecklistTemplate(), self.data("tpl"))

    def update_template(self):
        template = ChecklistTemplate.objects.select_for_update().get(pk=self.key(), archived=False)
        return write_template(template, self.data("patch"))

    def delete_template(self):
        template = ChecklistTemplate.objects.select_for_update().get(pk=self.key())
        template.archived = True
        template.save(update_fields=["archived"])

    def attach_checklist(self):
        shift = self.shift()
        template = ChecklistTemplate.objects.select_for_update().get(pk=self.key("templateId"), archived=False)
        attached = ChecklistInstance.objects.filter(shift=shift, attached=True).first()
        if attached:
            if attached.template_id == template.pk:
                return attached.pk
            raise ValidationError("Remove the current checklist before attaching a new template.")
        instance = ChecklistInstance.objects.create(shift=shift, template=template, template_name=template.name)
        snapshot_items(instance, template.items)
        return instance.pk

    def remove_checklist(self):
        ChecklistInstance.objects.filter(shift=self.shift(), attached=True).update(attached=False)

    def toggle_item(self):
        item = self.item()
        done = self.payload.get("done", not item.done)
        if not isinstance(done, bool):
            raise ValidationError("done must be true or false.")
        item.done = done
        item.save(update_fields=["done"])
        instance = item.instance
        complete = not instance.items.filter(done=False).exists()
        instance.completed_at = (instance.completed_at or timezone.now()) if complete else None
        instance.save(update_fields=["completed_at"])

    def flag_issue(self):
        item = self.item()
        item.issue = validation.text(self.payload.get("issue"), "issue", required=False)
        item.save(update_fields=["issue"])

    def issue_task(self):
        if "assigneeId" in self.payload:
            raise ValidationError("Use assigneeIds with an array of staff IDs.")
        item = self.item()
        existing = Task.objects.filter(issue_item=item).first()
        if existing:
            return existing.pk
        task = Task(
            issue_item=item, shift_id=item.instance.shift_id, title=item.label[:240],
            detail=item.issue or f'Flagged during "{item.instance.template_name}" checklist.',
            labels=["checklist"], duration="20m", due_date=timezone.localdate(),
        )
        return write_task(task, {"assigneeIds": self.payload.get("assigneeIds", [])}, self.actor)


COMMANDS = {
    "addTask": Operations.add_task, "updateTask": Operations.update_task, "setTaskState": Operations.set_task_state,
    "markTaskNotificationRead": Operations.mark_notification_read,
    "addChecklistTemplate": Operations.add_template, "updateChecklistTemplate": Operations.update_template,
    "deleteChecklistTemplate": Operations.delete_template, "attachChecklistToShift": Operations.attach_checklist,
    "removeChecklistFromShift": Operations.remove_checklist, "toggleChecklistItem": Operations.toggle_item,
    "flagChecklistIssue": Operations.flag_issue,
    "createTaskFromChecklistIssue": Operations.issue_task,
}
EMPLOYEE_COMMANDS = {"setTaskState", "toggleChecklistItem", "flagChecklistIssue", "markTaskNotificationRead"}


@transaction.atomic
def execute(name, payload, actor, week, manager):
    command = COMMANDS[name]
    if not manager and name not in EMPLOYEE_COMMANDS:
        raise PermissionDenied("This operation requires a manager.")
    return command(Operations(validation.obj(payload, "payload"), actor, week, manager))
