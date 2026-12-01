from datetime import timedelta

from django.core.exceptions import PermissionDenied, ValidationError
from django.utils import timezone

from .editing import dirty, week_shift
from .models import Acknowledgement, PublishedShift, TimeOff, TimeOffDay, Trade
from .rules import (
    WeekRules, active_staff, different, object_field, offer_fields, parse_time, required,
    serialize_shift, span, text, trade_conflict, weekday,
)


def for_self(actor, staff_id, manager):
    if not manager and staff_id != actor.pk:
        raise PermissionDenied("This action belongs to another employee.")


def add_time_off(p, actor, week, manager):
    data = object_field(p, "req")
    staff_id = required(data, "employeeId")
    for_self(actor, staff_id, manager)
    employee = active_staff(staff_id)
    kind = required(data, "kind")
    if kind not in ("PTO", "Unpaid"):
        raise ValidationError("Select PTO or unpaid leave.")
    selected = required(data, "dayIndices")
    if not isinstance(selected, list) or not selected or len(selected) > 7:
        raise ValidationError("Choose one or more days in this week.")
    dates = sorted({week + timedelta(days=weekday(day)) for day in selected})
    if TimeOffDay.objects.filter(request__employee=employee, date__in=dates,
                                 request__status__in=["Pending", "Approved"]).exists():
        raise ValidationError("An existing time-off request already covers a selected day.")
    request = TimeOff.objects.create(employee=employee, week=week, kind=kind,
                                     reason=text(data.get("reason", ""), "reason", blank=True))
    TimeOffDay.objects.bulk_create([TimeOffDay(request=request, date=day) for day in dates])
    return request.pk


def decide_time_off(p, actor, week, manager):
    item = TimeOff.objects.get(pk=required(p, "id"), week=week)
    choice = required(p, "next")
    if item.status != "Pending" or choice not in ("Approved", "Rejected"):
        raise ValidationError("A pending request can be approved or rejected once.")
    item.status = choice
    item.review_note = text(p.get("note", ""), "review note", blank=True)
    item.save(update_fields=["status", "review_note"])
    if choice == "Approved" and item.employee.shift_set.filter(
            in_draft=True, date__in=item.days.values("date")
    ).exists():
        dirty(week)


def assign(p, actor, week, manager):
    staff_id = required(p, "staffId")
    for_self(actor, staff_id, manager)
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


def propose(p, actor, week, manager):
    data = object_field(p, "req")
    source = week_shift(week, required(data, "fromShiftId"))
    recipient = active_staff(required(data, "toEmployeeId"))
    target = week_shift(week, data["toShiftId"]) if data.get("toShiftId") else None
    if manager:
        source_data = serialize_shift(source)
        target_data = serialize_shift(target) if target else None
    else:
        source_data = PublishedShift.objects.get(shift=source, date__range=span(week), employee=actor).data
        target_data = PublishedShift.objects.get(shift=target, date__range=span(week), employee=recipient).data if target else None
    proposer_id = source_data["employeeId"]
    if not proposer_id or proposer_id == recipient.pk:
        raise ValidationError("Offer an assigned shift to a different employee.")
    if target and target_data["employeeId"] != recipient.pk:
        raise ValidationError("That employee does not own the requested shift.")
    if Trade.objects.filter(source=source, target=target, recipient=recipient, status__in=["Pending", "Accepted"]).exists():
        raise ValidationError("This trade request is already open.")
    offered = {"from": offer_fields(source_data)}
    if target_data:
        offered["to"] = offer_fields(target_data)
    return Trade.objects.create(
        week=week, source=source, target=target, proposer_id=proposer_id, recipient=recipient,
        offered=offered, message=text(data.get("message", ""), "trade message", blank=True),
    ).pk


def decide_trade(p, actor, week, manager):
    trade = Trade.objects.get(pk=required(p, "id"), week=week)
    for_self(actor, trade.recipient_id, manager)
    choice = required(p, "next")
    if choice == "Accepted" and trade.status == "Pending":
        trade.status = choice
    elif choice == "Declined" and trade.status in ("Pending", "Accepted"):
        trade.status = choice
    else:
        raise ValidationError("This decision is unavailable for the current trade status.")
    trade.save(update_fields=["status"])


def approve_trade(p, actor, week, manager):
    trade = Trade.objects.select_related("proposer", "recipient", "source", "target").get(
        pk=required(object_field(p, "t"), "id"), week=week,
    )
    if trade.status not in ("Accepted", "Pending"):
        raise ValidationError("This trade has already been closed.")
    reason = trade_conflict(trade, WeekRules(week))
    if reason:
        raise ValidationError(reason)
    trade.source.employee = trade.recipient
    trade.source.save(update_fields=["employee"])
    if trade.target:
        trade.target.employee = trade.proposer
        trade.target.save(update_fields=["employee"])
    trade.status = "Approved"
    trade.save(update_fields=["status"])
    dirty(week)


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


MANAGER_ACTIONS = {"decideTimeOff": decide_time_off, "approveTrade": approve_trade}
SHARED_ACTIONS = {
    "assignStaffToOpenShift": assign, "addTimeOffRequest": add_time_off, "proposeTrade": propose,
    "decideTrade": decide_trade, "respondAcknowledgement": respond,
}
