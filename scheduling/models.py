from uuid import uuid4

from django.db import models
from django.utils import timezone


def new_id():
    return uuid4().hex


class ScheduleWeek(models.Model):
    monday = models.DateField(primary_key=True)
    published_at = models.DateTimeField(null=True)
    draft = models.BooleanField(default=True)


class Shift(models.Model):
    id = models.CharField(max_length=100, primary_key=True, default=new_id)
    employee = models.ForeignKey("core.Staff", null=True, blank=True, on_delete=models.PROTECT)
    date = models.DateField(db_index=True)
    start = models.TimeField()
    end = models.TimeField()
    department = models.CharField(max_length=100)
    role = models.CharField(max_length=100)
    location = models.CharField(max_length=150)
    area = models.CharField(max_length=150, blank=True)
    break_label = models.CharField(max_length=100, default="None")
    notes = models.TextField(blank=True)
    hourly_rate = models.DecimalField(max_digits=8, decimal_places=2)
    group_id = models.CharField(max_length=100, blank=True)
    recurring_weeks = models.PositiveSmallIntegerField(null=True)
    in_draft = models.BooleanField(default=True)

    class Meta:
        ordering = ["date", "start", "id"]
        constraints = [
            models.CheckConstraint(condition=models.Q(end__gt=models.F("start")), name="shift_ends_after_start"),
        ]


class PublishedShift(models.Model):
    """The employee-visible version survives draft edits and removals until publication."""

    shift = models.OneToOneField(Shift, on_delete=models.CASCADE, primary_key=True, related_name="published")
    employee = models.ForeignKey("core.Staff", null=True, on_delete=models.PROTECT)
    date = models.DateField(db_index=True)
    data = models.JSONField()


class TimeOff(models.Model):
    id = models.CharField(max_length=100, primary_key=True, default=new_id)
    employee = models.ForeignKey("core.Staff", on_delete=models.PROTECT)
    week = models.DateField(db_index=True)
    kind = models.CharField(max_length=10)
    reason = models.TextField()
    status = models.CharField(max_length=12, default="Pending")
    submitted_at = models.DateTimeField(default=timezone.now)
    review_note = models.TextField(blank=True)


class TimeOffDay(models.Model):
    request = models.ForeignKey(TimeOff, related_name="days", on_delete=models.CASCADE)
    date = models.DateField(db_index=True)

    class Meta:
        ordering = ["date"]
        constraints = [
            models.UniqueConstraint(fields=["request", "date"], name="timeoff_unique_day"),
        ]


class Trade(models.Model):
    id = models.CharField(max_length=100, primary_key=True, default=new_id)
    week = models.DateField(db_index=True)
    source = models.ForeignKey(Shift, related_name="outgoing_trades", on_delete=models.CASCADE)
    target = models.ForeignKey(Shift, null=True, related_name="incoming_trades", on_delete=models.CASCADE)
    proposer = models.ForeignKey("core.Staff", related_name="outgoing_trades", on_delete=models.PROTECT)
    recipient = models.ForeignKey("core.Staff", related_name="incoming_trades", on_delete=models.PROTECT)
    message = models.TextField(blank=True)
    offered = models.JSONField(default=dict)
    status = models.CharField(max_length=12, default="Pending")
    proposed_at = models.DateTimeField(default=timezone.now)


class Acknowledgement(models.Model):
    id = models.CharField(max_length=100, primary_key=True, default=new_id)
    week = models.DateField(db_index=True)
    employee = models.ForeignKey("core.Staff", on_delete=models.PROTECT)
    shift = models.ForeignKey(Shift, on_delete=models.CASCADE)
    summary = models.TextField()
    status = models.CharField(max_length=16, default="Pending")
    created_at = models.DateTimeField(default=timezone.now)
    responded_at = models.DateTimeField(null=True)


class ScheduleTemplate(models.Model):
    id = models.CharField(max_length=100, primary_key=True, default=new_id)
    name = models.CharField(max_length=150)
    shifts = models.JSONField(default=list)
    saved_at = models.DateTimeField(default=timezone.now)
