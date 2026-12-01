"""Translate relational operations records into the shared Staff Hub API schema."""
from datetime import timedelta

from django.db.models import Q
from django.utils import timezone

from scheduling.models import PublishedShift

from .models import ChecklistInstance, ChecklistTemplate, LogbookEntry, Task


def published_checklist_ids(actor, week):
    shifts = PublishedShift.objects.filter(employee=actor, date__range=(week, week + timedelta(days=6)))
    return {snapshot["checklistInstanceId"] for snapshot in shifts.values_list("data", flat=True)
            if snapshot.get("checklistInstanceId")}


def task_data(task, today):
    bucket = task.queue
    if task.state == "Done":
        bucket = "Completed"
    elif task.due_date and bucket in ("Upcoming", "Today"):
        bucket = "Upcoming" if task.due_date > today else "Today"
    due = task.due_label
    if task.due_date:
        due = "Today" if task.due_date == today else task.due_date.isoformat()
    result = {
        "id": task.pk, "title": task.title, "detail": task.detail, "state": task.state,
        "priority": task.priority, "bucket": bucket, "labels": task.labels, "duration": task.duration,
        "due": due, "assigneeId": task.assignee_id, "category": task.category,
        "createdAt": task.created_at.isoformat(),
    }
    if task.due_date:
        result["dueDate"] = task.due_date.isoformat()
        if task.state != "Done" and task.due_date < today:
            result["overdueDays"] = (today - task.due_date).days
    if task.logbook_id:
        result["linkedLogbookId"] = task.logbook_id
    if task.shift_id:
        result["linkedShiftId"] = task.shift_id
    return result


def entry_data(entry):
    result = {
        "id": entry.pk, "title": entry.title, "body": entry.body, "category": entry.category,
        "status": entry.status, "priority": entry.priority, "assignedTo": entry.assigned_to_id,
        "authorId": entry.author_id, "createdAt": entry.created_at.isoformat(),
        "comments": [{"id": c.pk, "body": c.body, "authorId": c.author_id, "at": c.created_at.isoformat()}
                     for c in entry.comments.all()],
    }
    if linked := getattr(entry, "task", None):
        result["linkedTaskId"] = linked.pk
    if entry.shift_id:
        result["shiftId"] = entry.shift_id
    return result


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
    tasks = Task.objects.all()
    entries = LogbookEntry.objects.select_related("task").prefetch_related("comments")
    instances = ChecklistInstance.objects.select_related("shift").prefetch_related("items").order_by("created_at", "pk")
    templates = ChecklistTemplate.objects.filter(archived=False)
    if manager:
        instances = instances.filter(attached=True, shift__in_draft=True,
                                     shift__date__range=(week, week + timedelta(days=6)))
    else:
        tasks = tasks.filter(assignee=actor)
        entries = entries.filter(Q(assigned_to=actor) | Q(author=actor))
        instances = instances.filter(pk__in=published_checklist_ids(actor, week))
        templates = templates.none()
    today = timezone.localdate()
    return {
        "tasks": [task_data(task, today) for task in tasks],
        "logbook": [entry_data(entry) for entry in entries],
        "checklistTemplates": [template_data(template) for template in templates],
        "checklistInstances": [instance_data(instance, instance.shift.employee_id if manager else actor.pk)
                               for instance in instances],
    }
