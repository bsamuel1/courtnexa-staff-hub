from uuid import uuid4

from django.db import models
from django.utils import timezone


def new_id():
    return uuid4().hex


def choices(*values):
    return [(v, v) for v in values]


PRIORITIES = choices("Low", "Normal", "High", "Urgent")
TASK_STATES = choices("To Do", "In Progress", "Blocked", "Done")
DEPARTMENTS = choices("All departments", "Member Services", "Racquet Sports", "Facility Operations")


class Record(models.Model):
    id = models.CharField(max_length=80, primary_key=True, default=new_id, editable=False)

    class Meta:
        abstract = True


class ChecklistTemplate(Record):
    name = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    department = models.CharField(max_length=60, choices=DEPARTMENTS, default="All departments")
    items = models.JSONField(default=list)
    archived = models.BooleanField(default=False)

    class Meta:
        ordering = ["name", "pk"]


class ChecklistInstance(Record):
    template = models.ForeignKey(ChecklistTemplate, on_delete=models.PROTECT)
    template_name = models.CharField(max_length=200)
    shift = models.ForeignKey("scheduling.Shift", on_delete=models.CASCADE, related_name="checklists")
    # Detached versions remain addressable from the employee's last published schedule.
    attached = models.BooleanField(default=True)
    created_at = models.DateTimeField(default=timezone.now)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["shift"], condition=models.Q(attached=True),
                                    name="operations_one_attached_checklist")
        ]


class ChecklistItem(models.Model):
    instance = models.ForeignKey(ChecklistInstance, on_delete=models.CASCADE, related_name="items")
    key = models.CharField(max_length=80)
    position = models.PositiveIntegerField()
    label = models.CharField(max_length=300)
    done = models.BooleanField(default=False)
    issue = models.TextField(blank=True)

    class Meta:
        ordering = ["position"]
        constraints = [
            models.UniqueConstraint(fields=["instance", "key"], name="operations_item_key")
        ]


class Task(Record):
    title = models.CharField(max_length=240)
    detail = models.TextField(blank=True)
    state = models.CharField(max_length=30, choices=TASK_STATES, default="To Do")
    priority = models.CharField(max_length=30, choices=PRIORITIES, default="Normal")
    labels = models.JSONField(default=list, blank=True)
    duration = models.CharField(max_length=80, blank=True)
    due_label = models.CharField(max_length=100, blank=True)
    due_date = models.DateField(null=True, blank=True)
    assignees = models.ManyToManyField("core.Staff", blank=True, related_name="assigned_tasks")
    created_at = models.DateTimeField(default=timezone.now)
    shift = models.ForeignKey("scheduling.Shift", null=True, blank=True, on_delete=models.SET_NULL)
    issue_item = models.OneToOneField(ChecklistItem, null=True, blank=True, on_delete=models.SET_NULL)

    class Meta:
        ordering = ["-created_at", "pk"]


class TaskNotification(Record):
    task = models.ForeignKey(Task, on_delete=models.CASCADE, related_name="notifications")
    recipient = models.ForeignKey("core.Staff", on_delete=models.CASCADE, related_name="task_notifications")
    actor = models.ForeignKey("core.Staff", on_delete=models.PROTECT, related_name="+")
    title = models.CharField(max_length=240)
    kind = models.CharField(max_length=12, choices=choices("assigned", "reassigned"))
    created_at = models.DateTimeField(default=timezone.now)
    read = models.BooleanField(default=False)

    class Meta:
        ordering = ["-created_at", "pk"]
