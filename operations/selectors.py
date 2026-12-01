"""Translate relational operations records into the shared Staff Hub API schema."""
from datetime import timedelta

from django.db.models import F
from django.utils import timezone

from scheduling.models import PublishedShift

from .models import ChecklistInstance, ChecklistTemplate, Task, TaskNotification


def published_checklist_ids(actor, week):
    shifts = PublishedShift.objects.filter(employee=actor, date__range=(week, week + timedelta(days=6)))
    return {snapshot["checklistInstanceId"] for snapshot in shifts.values_list("data", flat=True)
            if snapshot.get("checklistInstanceId")}


def task_bucket(task, today):
    if task.state == "Done":
        return "Completed"
    if not task.due_date:
        return "Inbox"
    if task.due_date < today:
        return "Overdue"
    return "Today" if task.due_date == today else "Upcoming"


def task_data(task, today):
    due = task.due_label
    if task.due_date:
        due = "Today" if task.due_date == today else task.due_date.isoformat()
    result = {
        "id": task.pk, "title": task.title, "detail": task.detail, "state": task.state,
        "priority": task.priority, "bucket": task_bucket(task, today), "labels": task.labels, "duration": task.duration,
        "due": due, "assigneeIds": sorted(person.pk for person in task.assignees.all()),
        "createdAt": task.created_at.isoformat(),
    }
    if task.due_date:
        result["dueDate"] = task.due_date.isoformat()
        if task.state != "Done" and task.due_date < today:
            result["overdueDays"] = (today - task.due_date).days
    if task.shift_id:
        result["linkedShiftId"] = task.shift_id
    return result


def notification_data(notice):
    return {"id": notice.pk, "taskId": notice.task_id, "title": notice.title,
            "recipientId": notice.recipient_id, "actorId": notice.actor_id, "kind": notice.kind,
            "read": notice.read, "createdAt": notice.created_at.isoformat()}


def template_data(template):
    return {"id": template.pk, "name": template.name, "description": template.description,
            "department": template.department, "items": template.items}


def instance_data(instance, staff_id):
    items = []
    for item in instance.items.all():
        row = {"id": item.key, "label": item.label, "done": item.done}
        if item.issue:
            row["issue"] = item.issue
        items.append(row)
    result = {
        "id": instance.pk, "templateId": instance.template_id, "templateName": instance.template_name,
        "shiftId": instance.shift_id, "staffId": staff_id, "items": items, "createdAt": instance.created_at.isoformat(),
    }
    if instance.completed_at:
        result["completedAt"] = instance.completed_at.isoformat()
    return result


def state(actor, week, manager):
    tasks = Task.objects.prefetch_related("assignees").order_by(
        F("due_date").asc(nulls_last=True), "-created_at", "pk",
    )
    instances = ChecklistInstance.objects.select_related("shift").prefetch_related("items").order_by("created_at", "pk")
    templates = ChecklistTemplate.objects.filter(archived=False)
    if manager:
        instances = instances.filter(attached=True, shift__in_draft=True,
                                     shift__date__range=(week, week + timedelta(days=6)))
    else:
        tasks = tasks.filter(assignees=actor)
        instances = instances.filter(pk__in=published_checklist_ids(actor, week))
        templates = templates.none()
    today = timezone.localdate()
    return {
        "tasks": [task_data(task, today) for task in tasks],
        "taskNotifications": [notification_data(row) for row in TaskNotification.objects.filter(recipient=actor)],
        "checklistTemplates": [template_data(template) for template in templates],
        "checklistInstances": [instance_data(instance, instance.shift.employee_id if manager else actor.pk)
                               for instance in instances],
    }
