"""Operations commands. The HTTP dispatcher supplies the authenticated staff member."""
from datetime import date, timedelta

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction
from django.utils import timezone

from core.models import Staff
from scheduling.models import Shift

from . import validation
from .models import ChecklistInstance, ChecklistItem, ChecklistTemplate, LogbookComment, LogbookEntry, Task
from .selectors import published_checklist_ids


def save(record):
    record.full_clean()
    record.save()
    return record.pk


def active_staff(staff_id):
    if staff_id is None:
        return None
    return Staff.objects.get(pk=validation.identifier(staff_id, "staff ID"), active=True)


def assign_text(record, data, fields, optional=()):
    for key, attr in fields.items():
        if key in data:
            setattr(record, attr, validation.text(data[key], key, required=key not in optional))


def write_task(task, data):
    assign_text(task, data, {"title": "title", "detail": "detail", "state": "state",
                             "priority": "priority", "duration": "duration", "category": "category",
                             "due": "due_label"}, optional={"detail", "duration", "due"})
    if "labels" in data:
        task.labels = validation.strings(data["labels"], "labels")
    if "bucket" in data:
        if data["bucket"] == "Completed":
            if task.state != "Done":
                raise ValidationError("Only completed tasks can be placed in Completed.")
        else:
            task.queue = validation.text(data["bucket"], "bucket")
    if "assigneeId" in data:
        task.assignee = active_staff(data["assigneeId"])
    if "dueDate" in data:
        explicit = data["dueDate"]
        try:
            task.due_date = date.fromisoformat(explicit) if explicit is not None else None
        except (ValueError, TypeError):
            raise ValidationError("Use YYYY-MM-DD for dueDate.") from None
    elif "due" in data:
        task.due_date = validation.due_date(task.due_label, timezone.localdate())
    return save(task)


def write_entry(entry, data):
    assign_text(entry, data, {"title": "title", "body": "body", "category": "category",
                              "status": "status", "priority": "priority"}, optional={"body"})
    if "assignedTo" in data:
        entry.assigned_to = active_staff(data["assignedTo"])
    return save(entry)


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

    def entry(self):
        entry = LogbookEntry.objects.select_for_update().get(pk=self.key())
        if not self.manager and self.actor.pk not in (entry.assigned_to_id, entry.author_id):
            raise PermissionDenied("This entry is assigned to another staff member.")
        return entry

    def item(self):
        instance = ChecklistInstance.objects.select_for_update().get(pk=self.key("instanceId"))
        if self.manager:
            if not instance.attached or not instance.shift.in_draft:
                raise ValidationError("This checklist has been detached.")
        elif instance.pk not in published_checklist_ids(self.actor, self.week):
            raise PermissionDenied("This checklist is outside your published schedule.")
        return ChecklistItem.objects.select_for_update().get(instance=instance, key=self.key("itemId"))

    def add_task(self):
        return write_task(Task(), self.data("task"))

    def update_task(self):
        task = Task.objects.select_for_update().get(pk=self.key())
        return write_task(task, self.data("patch"))

    def set_task_state(self):
        task = Task.objects.select_for_update().get(pk=self.key())
        if not self.manager and task.assignee_id != self.actor.pk:
            raise PermissionDenied("Only the assignee or a manager can change this task.")
        return write_task(task, {"state": self.payload.get("state")})

    def add_logbook(self):
        data = self.data("entry")
        entry = LogbookEntry(author=self.actor)
        if data.get("shiftId"):
            entry.shift = Shift.objects.get(pk=validation.identifier(data["shiftId"]), in_draft=True)
        return write_entry(entry, data)

    def update_logbook(self):
        patch = self.data("patch")
        if not self.manager and set(patch) != {"status"}:
            raise PermissionDenied("Only managers can edit logbook details or assignments.")
        return write_entry(self.entry(), patch)

    def add_comment(self):
        body = validation.text(self.payload.get("body"), "comment")
        return save(LogbookComment(entry=self.entry(), author=self.actor, body=body))

    def convert_logbook(self):
        entry = self.entry()
        existing = Task.objects.filter(logbook=entry).first()
        if existing:
            return existing.pk
        task = Task(title=entry.title, detail=entry.body, priority=entry.priority, queue="Today",
                    labels=["logbook"], duration="30m", due_date=timezone.localdate(),
                    assignee=entry.assigned_to, logbook=entry, shift=entry.shift)
        return save(task)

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

    def issue_log(self):
        item = self.item()
        existing = LogbookEntry.objects.filter(issue_item=item).first()
        if existing:
            return existing.pk
        entry = LogbookEntry(
            issue_item=item, shift_id=item.instance.shift_id, author=self.actor, title=item.label[:240],
            body=item.issue or f'Flagged during "{item.instance.template_name}" checklist.',
            category=validation.text(self.payload.get("category"), "category"),
        )
        return save(entry)

    def issue_task(self):
        item = self.item()
        existing = Task.objects.filter(issue_item=item).first()
        if existing:
            return existing.pk
        task = Task(
            issue_item=item, shift_id=item.instance.shift_id, title=item.label[:240], queue="Today",
            detail=item.issue or f'Flagged during "{item.instance.template_name}" checklist.',
            labels=["checklist"], duration="20m", due_date=timezone.localdate(),
            assignee=active_staff(self.payload.get("assigneeId")),
        )
        return save(task)


COMMANDS = {
    "addTask": Operations.add_task, "updateTask": Operations.update_task, "setTaskState": Operations.set_task_state,
    "addLogbookEntry": Operations.add_logbook, "updateLogbookEntry": Operations.update_logbook,
    "addLogbookComment": Operations.add_comment, "convertLogbookToTask": Operations.convert_logbook,
    "addChecklistTemplate": Operations.add_template, "updateChecklistTemplate": Operations.update_template,
    "deleteChecklistTemplate": Operations.delete_template, "attachChecklistToShift": Operations.attach_checklist,
    "removeChecklistFromShift": Operations.remove_checklist, "toggleChecklistItem": Operations.toggle_item,
    "flagChecklistIssue": Operations.flag_issue, "createLogbookFromChecklistIssue": Operations.issue_log,
    "createTaskFromChecklistIssue": Operations.issue_task,
}
EMPLOYEE_COMMANDS = {"setTaskState", "toggleChecklistItem", "flagChecklistIssue", "updateLogbookEntry", "addLogbookComment"}


@transaction.atomic
def execute(name, payload, actor, week, manager):
    command = COMMANDS[name]
    if not manager and name not in EMPLOYEE_COMMANDS:
        raise PermissionDenied("This operation requires a manager.")
    return command(Operations(validation.obj(payload, "payload"), actor, week, manager))
