"""Record the authenticated operator and a safe, human-readable activity summary."""
import re

from .models import Activity


def log_command(name, payload, result, actor):
    kind = None
    for term, entity in (("scheduleTemplate", "shift"), ("checklist", "checklist"), ("logbook", "logbook"),
                         ("task", "task"), ("timeoff", "timeoff"), ("trade", "trade"),
                         ("shift", "shift"), ("staff", "staff"), ("managerNote", "staff")):
        if term.lower() in name.lower():
            kind = entity
            break
    target = payload.get("id") or payload.get("shiftId") or payload.get("instanceId") or payload.get("staffId")
    if target is None:
        # Some creation commands return the created ID.
        target = result if isinstance(result, str) else None
    entity = {"type": kind, "id": target} if kind and isinstance(target, str) else None
    verb = re.sub(r"(?<!^)([A-Z])", r" \1", name).lower()
    labels = {
        "addStaff": "invited a staff member", "updateStaff": "updated a staff profile",
        "addManagerNote": "added a private manager note", "publishSchedule": "published the schedule",
        "setTaskState": f"set a task to {payload.get('state', '')}", "proposeTrade": "proposed a shift trade",
        "respondAcknowledgement": "responded to a schedule change",
    }
    staff_id = actor.pk
    if kind == "staff" and name != "addManagerNote" and isinstance(target, str):
        staff_id = target
    if name == "addManagerNote":
        staff_id = payload["staffId"]
    Activity.objects.create(who=actor.name, what=labels.get(name, verb), staff_id=staff_id, entity=entity)
