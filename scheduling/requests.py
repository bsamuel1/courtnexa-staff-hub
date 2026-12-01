from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone

from .editing import dirty, week_shift
from .models import Acknowledgement, PublishedShift
from .rules import (
    WeekRules, active_staff, different, parse_time, required,
    serialize_shift, span,
)


def assign(p, actor, week, manager):
    staff_id = required(p, "staffId")
    if not manager and staff_id != actor.pk:
        raise PermissionDenied("You can only claim a shift for yourself.")
    employee = active_staff(staff_id)
    row = week_shift(week, required(p, "shiftId"))
    if row.employee_id:
        raise ValidationError("That shift is already assigned.")
    reason = WeekRules(week).conflict(row, employee)
    if reason:
        raise ValidationError(reason)
    if manager:
        row.employee = employee
        row.save(update_fields=["employee"])
        dirty(week)
        return
    if row.department != employee.department:
        raise PermissionDenied("Claim a shift in your department.")
    published = PublishedShift.objects.get(pk=row.pk, employee=None, date__range=span(week))
    live = published.data
    # Checklist attachments are versioned separately and need not prevent a claim.
    if different({**live, "checklistInstanceId": None}, serialize_shift(row)):
        raise ValidationError("This open shift has pending edits. Ask your manager to publish first.")
    for other in PublishedShift.objects.filter(employee=employee, date=row.date):
        if parse_time(other.data["start"]) < row.end and parse_time(other.data["end"]) > row.start:
            raise ValidationError("This shift overlaps your published schedule.")
    row.employee = employee
    row.save(update_fields=["employee"])
    published.employee = employee
    published.data = {**live, "employeeId": employee.pk, "status": "Scheduled"}
    published.save(update_fields=["employee", "data"])


def respond(p, actor, week, manager):
    ack = Acknowledgement.objects.select_related("shift").get(pk=required(p, "id"), week=week)
    if ack.employee_id != actor.pk:
        raise PermissionDenied("Only the assigned employee can respond.")
    choice = required(p, "next")
    if ack.status != "Pending" or choice not in ("Cannot work", "Acknowledged"):
        raise ValidationError("This acknowledgement cannot accept that response.")
    pub = PublishedShift.objects.get(pk=ack.shift_id, employee=actor, date__range=span(week))
    if choice == "Cannot work":
        pub.employee = None
        pub.data = {**pub.data, "employeeId": None, "status": "Open"}
        pub.data.pop("conflictReason", None)
        pub.save(update_fields=["employee", "data"])
        if ack.shift.employee_id == actor.pk:
            ack.shift.employee = None
            ack.shift.save(update_fields=["employee"])
    ack.responded_at = timezone.now()
    ack.status = choice
    ack.save(update_fields=["status", "responded_at"])


SHARED_ACTIONS = {
    "assignStaffToOpenShift": assign,
    "respondAcknowledgement": respond,
}
