"""Club identity adapter and manager directory workflow."""
from datetime import datetime

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import PermissionDenied, ValidationError
from django.urls import reverse
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from .models import ManagerNote, Staff

FIELDS = {
    "name": "name", "role": "role", "department": "department", "jobTitle": "job_title",
    "email": "email", "phone": "phone", "active": "active", "avatarTone": "avatar_tone",
    "availability": "availability", "unavailable": "unavailable", "certifications": "certifications",
    "preferredHours": "preferred_hours",
}
STAFF_COMMANDS = {"addStaff", "updateStaff", "addManagerNote", "updateMyAvailability"}


def can_edit(actor, member):
    return actor.role == "Admin" or (actor.role == "Manager" and member.role != "Admin")


def staff_record(member, actor, manager):
    info = {"id": member.pk, "name": member.name, "role": member.role,
            "department": member.department, "avatarTone": member.avatar_tone,
            "active": member.active, "jobTitle": member.job_title}
    # Shared tasks identify co-assignees by their public work details.
    if not manager and member.pk != actor.pk:
        return info
    info.update({key: getattr(member, field) for key, field in FIELDS.items()})
    info.update(joined=member.joined, managerNotes=[])
    if manager:
        info["managerNotes"] = [
            {"id": n.pk, "author": n.author, "date": n.date, "note": n.note}
            for n in member.manager_notes.all()
        ]
        if can_edit(actor, member) and member.active and member.user and not member.user.has_usable_password():
            info["inviteUrl"] = reverse("activate", kwargs={
                "uidb64": urlsafe_base64_encode(force_bytes(member.user_id)),
                "token": default_token_generator.make_token(member.user),
            })
    return info


def validate_windows(windows, blocked=False):
    if not isinstance(windows, list) or len(windows) > 100:
        raise ValidationError("Enter a list of weekly availability windows.")
    for window in windows:
        if not isinstance(window, dict) or type(window.get("dayOfWeek")) is not int or window["dayOfWeek"] not in range(7):
            raise ValidationError("Each window needs a day from Sunday (0) to Saturday (6).")
        if blocked:
            for field in ("afterHour", "beforeHour"):
                hour = window.get(field)
                if hour is not None and (type(hour) not in (int, float) or not 0 <= hour <= 24):
                    raise ValidationError("Unavailable hours must be between 0 and 24.")
            before, after = window.get("beforeHour"), window.get("afterHour")
            if before is not None and after is not None and before >= after:
                raise ValidationError("The opening time must be earlier than the closing time.")
            if not isinstance(window.get("reason", ""), str):
                raise ValidationError("Enter a text reason for unavailability.")
        else:
            try:
                start, end = [datetime.strptime(window.get(key, ""), "%I:%M %p").time() for key in ("start", "end")]
            except (TypeError, ValueError):
                raise ValidationError("Enter availability times like 8:00 AM.")
            if start >= end:
                raise ValidationError("Availability must end after it starts.")


def apply_fields(member, fields):
    for key, field in FIELDS.items():
        if key not in fields:
            continue
        value = fields[key]
        if key == "active":
            if not isinstance(value, bool):
                raise ValidationError("Active must be true or false.")
        elif key in ("availability", "unavailable"):
            validate_windows(value, blocked=key == "unavailable")
        elif key == "certifications":
            if not isinstance(value, list) or len(value) > 100 or any(
                not isinstance(c, dict) or not all(isinstance(c.get(k), str) and c[k].strip() for k in ("id", "name"))
                or not isinstance(c.get("expires", ""), str)
                or c.get("status") not in ("Current", "Expiring soon", "Expired") for c in value
            ):
                raise ValidationError("Each certification needs an ID, name and status.")
            if len({c["id"] for c in value}) != len(value):
                raise ValidationError("Each certification needs its own ID.")
        elif not isinstance(value, str):
            raise ValidationError(f"{key} must be text.")
        else:
            value = value.strip()
        if key == "email":
            value = value.lower()
            if len(value) > 150:
                raise ValidationError("The sign-in email must be at most 150 characters.")
        if key == "avatarTone" and value not in ("teal", "sky", "violet", "amber", "slate"):
            raise ValidationError("Unknown avatar color.")
        setattr(member, field, value)
    member.full_clean()


def execute(name, payload, actor, week, manager):
    if name not in STAFF_COMMANDS:
        raise KeyError(name)
    if name == "updateMyAvailability":
        if not actor.active or actor.role not in ("Staff", "Trainer"):
            raise PermissionDenied("Weekly availability self-service requires an active staff or trainer account.")
        if set(payload) != {"availability"}:
            raise ValidationError("Send only your weekly availability windows.")
        windows = payload["availability"]
        validate_windows(windows)
        if any(set(window) != {"dayOfWeek", "start", "end"} for window in windows):
            raise ValidationError("Each available window accepts only dayOfWeek, start and end.")
        actor.availability = windows
        actor.save(update_fields=["availability"])
        return actor.pk
    if not manager:
        raise PermissionDenied("Staff management requires a manager.")
    if name == "addStaff":
        fields = payload["member"]
        if not isinstance(fields, dict):
            raise ValidationError("Enter the staff member's details.")
        member = Staff(joined=timezone.localdate().strftime("%b %Y"))
        if fields.get("id"):
            if not isinstance(fields["id"], str) or len(fields["id"]) > 80:
                raise ValidationError("Enter a text staff ID of at most 80 characters.")
            member.id = fields["id"]
            if Staff.objects.filter(pk=member.id).exists():
                raise ValidationError("This staff ID is already in use.")
    else:
        member = Staff.objects.select_related("user").get(pk=payload["staffId" if name == "addManagerNote" else "id"])
        if not can_edit(actor, member):
            raise PermissionDenied("Only an admin can change an admin profile.")
        if name == "addManagerNote":
            note = payload.get("note")
            if not isinstance(note, str) or not note.strip() or len(note) > 8000:
                raise ValidationError("Enter a note of 1–8,000 characters.")
            return ManagerNote.objects.create(staff=member, author=actor.name,
                        date=timezone.localdate().isoformat(), note=note.strip()).pk
        fields = payload["patch"]
        if not isinstance(fields, dict) or set(fields) - FIELDS.keys():
            raise ValidationError("Unknown staff profile field.")
    if fields.get("role") == "Admin" and actor.role != "Admin":
        raise PermissionDenied("Only an admin can grant the Admin role.")
    if member.pk == actor.pk and (fields.get("active") is False or fields.get("role", actor.role) != actor.role):
        raise ValidationError("Another administrator must change your own access.")
    apply_fields(member, fields)
    User = get_user_model()
    if name == "addStaff":
        if User.objects.filter(username__iexact=member.email).exists():
            raise ValidationError("That email already has a sign-in.")
        member.user = User.objects.create_user(username=member.email, email=member.email, password=None,
                                                is_active=member.active)
    elif member.user_id:
        user = member.user
        if User.objects.filter(username__iexact=member.email).exclude(pk=user.pk).exists():
            raise ValidationError("That email already has a sign-in.")
        user.username = user.email = member.email
        user.is_active = member.active
        user.save(update_fields=["username", "email", "is_active"])
    member.save()
    return member.pk
