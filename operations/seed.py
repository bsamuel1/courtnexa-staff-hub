"""Load the prototype's operation records, preserving IDs and relative sample dates."""
from datetime import date, datetime, timedelta

from django.db import transaction
from django.utils import timezone

from .commands import snapshot_items
from .models import ChecklistInstance, ChecklistTemplate, Task
from .validation import due_date


REFERENCE_MONDAY = date(2026, 7, 20)


def demo_time(value, week):
    for pattern in ("%b %d, %I:%M %p", "%b %d"):
        try:
            stamp = datetime.strptime(f"2026 {value}", f"%Y {pattern}")
        except ValueError:
            continue
        return timezone.make_aware(stamp + (week - REFERENCE_MONDAY))
    raise ValueError(f"Unrecognized operations seed timestamp: {value}")


@transaction.atomic
def seed(data, week):
    today = timezone.localdate()
    if not week <= today <= week + timedelta(days=6):
        today = week + timedelta(days=3)
    for row in data["INITIAL_CHECKLIST_TEMPLATES"]:
        ChecklistTemplate.objects.get_or_create(
            pk=row["id"], defaults={k: row[k] for k in ("name", "description", "department", "items")}
        )
    for row in data["INITIAL_CHECKLIST_INSTANCES"]:
        instance, created = ChecklistInstance.objects.get_or_create(pk=row["id"], defaults={
            "template_id": row["templateId"], "template_name": row["templateName"], "shift_id": row["shiftId"],
            "created_at": demo_time(row["createdAt"], week),
            "completed_at": demo_time(row["completedAt"], week) if row.get("completedAt") else None,
        })
        if created:
            snapshot_items(instance, row["items"])
    for row in data["INITIAL_TASKS"]:
        due = due_date(row["due"], today)
        if row.get("overdueDays"):
            due = today - timedelta(days=row["overdueDays"])
        task, created = Task.objects.get_or_create(pk=row["id"], defaults={
            "title": row["title"], "detail": row["detail"], "state": row["state"], "priority": row["priority"],
            "labels": row["labels"],
            "duration": row["duration"], "due_label": row["due"], "due_date": due,
            "created_at": demo_time(row["createdAt"], week),
            "shift_id": row.get("linkedShiftId"),
        })
        if created:
            task.assignees.set(row["assigneeIds"])
