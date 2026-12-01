from uuid import uuid4

from django.conf import settings
from django.db import models
from django.db.models.functions import Lower


def new_id():
    return uuid4().hex


class Staff(models.Model):
    ROLES = ("Admin", "Manager", "Trainer", "Staff")
    DEPARTMENTS = ("Member Services", "Racquet Sports", "Facility Operations")
    id = models.CharField(max_length=80, primary_key=True, default=new_id)
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    name = models.CharField(max_length=160)
    role = models.CharField(max_length=24, choices=[(x, x) for x in ROLES])
    job_title = models.CharField(max_length=160, blank=True)
    department = models.CharField(max_length=64, choices=[(x, x) for x in DEPARTMENTS])
    email = models.EmailField()
    phone = models.CharField(max_length=50, blank=True)
    joined = models.CharField(max_length=64, blank=True)
    active = models.BooleanField(default=True)
    avatar_tone = models.CharField(max_length=12, default="teal")
    availability = models.JSONField(default=list, blank=True)
    unavailable = models.JSONField(default=list, blank=True)
    certifications = models.JSONField(default=list, blank=True)
    preferred_hours = models.CharField(max_length=160, blank=True)

    @property
    def manages_hub(self):
        return self.active and self.role in ("Admin", "Manager")

    class Meta:
        constraints = [models.UniqueConstraint(Lower("email"), name="unique_staff_email")]


class ManagerNote(models.Model):
    id = models.CharField(max_length=80, primary_key=True, default=new_id)
    staff = models.ForeignKey(Staff, related_name="manager_notes", on_delete=models.CASCADE)
    author = models.CharField(max_length=160)
    date = models.CharField(max_length=80)
    note = models.TextField()


class Activity(models.Model):
    id = models.CharField(max_length=80, primary_key=True, default=new_id)
    who = models.CharField(max_length=160)
    what = models.TextField()
    staff = models.ForeignKey(Staff, null=True, blank=True, on_delete=models.SET_NULL)
    created = models.DateTimeField(auto_now_add=True)
    display_time = models.CharField(max_length=80, blank=True)
    entity = models.JSONField(null=True, blank=True)

    class Meta:
        ordering = ["-created", "-id"]


class HubRevision(models.Model):
    # A single club-wide revision covers cross-week records such as PTO and trades.
    id = models.PositiveSmallIntegerField(primary_key=True, default=1)
    value = models.PositiveBigIntegerField(default=0)
