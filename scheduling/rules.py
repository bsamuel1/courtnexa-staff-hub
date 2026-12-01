"""Scheduling policies shared by draft editing, claiming, trades and publication."""

from collections import defaultdict
from datetime import datetime, timedelta
from decimal import Decimal

from django.core.exceptions import ValidationError

from core.models import Staff
from .models import Shift, TimeOffDay


DEPARTMENTS = {
    "Member Services": ("Front Desk Lead", 22),
    "Racquet Sports": ("Padel Instructor", 38),
    "Facility Operations": ("Facility Supervisor", 21),
}
ROLE_RATES = {"Front Desk Lead": 24, "Head Padel Pro": 42, "Facility Supervisor": 28}


def required(data, key):
    if not isinstance(data, dict) or key not in data:
        raise ValidationError(f"Missing field: {key}.")
    return data[key]


def object_field(data, key):
    value = required(data, key)
    if not isinstance(value, dict):
        raise ValidationError(f"{key} must be an object.")
    return value


def text(value, field, limit=4000, blank=False):
    if not isinstance(value, str) or (not blank and not value.strip()) or len(value) > limit:
        raise ValidationError(f"Enter a valid {field} (up to {limit} characters).")
    return value.strip()


def weekday(value):
    if type(value) is not int or not 0 <= value <= 6:
        raise ValidationError("Select a day between Monday and Sunday.")
    return value


def department(value):
    if not isinstance(value, str) or value not in DEPARTMENTS:
        raise ValidationError("Select a valid department.")
    return value


def parse_time(value):
    if isinstance(value, str):
        for fmt in ("%I:%M %p", "%H:%M"):
            try:
                return datetime.strptime(value.strip(), fmt).time()
            except ValueError:
                continue
    raise ValidationError("Enter a time such as 9:30 AM or 14:30.")


def clock_text(value):
    return value.strftime("%I:%M %p").lstrip("0")


def active_staff(staff_id):
    return Staff.objects.get(pk=text(staff_id, "staff ID", 100), active=True)


def span(week):
    return (week, week + timedelta(days=6))


def week_shifts(week):
    return Shift.objects.filter(date__range=span(week), in_draft=True).select_related("employee")


def set_fields(shift, data, week):
    """Translate UI fields to database columns. Costs and statuses are calculated here."""
    shift.date = week + timedelta(days=weekday(required(data, "dayIndex")))
    shift.start = parse_time(required(data, "start"))
    shift.end = parse_time(required(data, "end"))
    if shift.end <= shift.start:
        raise ValidationError("Choose an end time after the start on the same day.")
    shift.department = department(required(data, "department"))
    shift.role = text(required(data, "role"), "role", 100)
    shift.location = text(required(data, "location"), "location", 150)
    shift.area = text(data.get("area", ""), "area", 150, blank=True)
    shift.break_label = text(data.get("break", "None"), "break", 100)
    shift.notes = text(data.get("notes", ""), "notes", blank=True)
    shift.hourly_rate = Decimal(ROLE_RATES.get(shift.role, DEPARTMENTS[shift.department][1]))
    staff_id = data.get("employeeId")
    shift.employee = active_staff(staff_id) if staff_id is not None else None


def minutes(value):
    return value.hour * 60 + value.minute


def serialize_shift(shift, checklist=None):
    hours = Decimal(minutes(shift.end) - minutes(shift.start)) / 60
    result = {
        "id": shift.pk, "employeeId": shift.employee_id, "department": shift.department,
        "role": shift.role, "dayIndex": shift.date.weekday(), "date": shift.date.isoformat(),
        "start": clock_text(shift.start), "end": clock_text(shift.end),
        "hours": float(round(hours, 2)), "cost": float(round(hours * shift.hourly_rate, 2)),
        "location": shift.location, "area": shift.area, "break": shift.break_label,
        "notes": shift.notes, "status": "Scheduled" if shift.employee_id else "Open",
    }
    if shift.recurring_weeks:
        result["recurring"] = {"frequency": "Weekly", "weeks": shift.recurring_weeks}
    if shift.group_id:
        result["groupId"] = shift.group_id
    if checklist:
        result["checklistInstanceId"] = checklist
    return result


class WeekRules:
    def __init__(self, week):
        self.shifts = list(week_shifts(week))
        self.by_employee_day = defaultdict(list)
        for shift in self.shifts:
            if shift.employee_id:
                self.by_employee_day[(shift.employee_id, shift.date)].append(shift)
        self.absences = {
            (row.request.employee_id, row.date): row.request.kind
            for row in TimeOffDay.objects.filter(date__range=span(week), request__status="Approved").select_related("request")
        }

    def conflict(self, shift, employee, excluded=()):
        if not employee:
            return ""
        if not employee.active:
            return f"{employee.name} is inactive."
        absent = self.absences.get((employee.pk, shift.date))
        if absent:
            return f"{employee.name} has approved {absent} on this day."
        dow = (shift.date.weekday() + 1) % 7
        for window in employee.unavailable:
            if window.get("dayOfWeek") != dow:
                continue
            after, before = window.get("afterHour"), window.get("beforeHour")
            if ((after is None and before is None)
                or (after is not None and minutes(shift.end) > after * 60)
                or (before is not None and minutes(shift.start) < before * 60)):
                return f"{employee.name} is unavailable: {window.get('reason') or 'blocked availability'}."
        for other in self.by_employee_day[(employee.pk, shift.date)]:
            if (other.pk != shift.pk and other.pk not in excluded
                and other.start < shift.end and other.end > shift.start):
                return f"{employee.name} has an overlapping shift."
        return ""


def draft_data(week, policies=None):
    from operations.models import ChecklistInstance

    policies = policies or WeekRules(week)
    attached = dict(ChecklistInstance.objects.filter(
        shift_id__in=[s.pk for s in policies.shifts], attached=True,
    ).values_list("shift_id", "id"))
    result = []
    for shift in policies.shifts:
        row = serialize_shift(shift, attached.get(shift.pk))
        reason = policies.conflict(shift, shift.employee)
        if reason:
            row.update(status="Conflict", conflictReason=reason)
        result.append(row)
    return result


PUBLISHED_FIELDS = ("employeeId", "date", "start", "end", "location", "area", "department", "role",
                    "break", "notes", "checklistInstanceId", "cost", "recurring")


def different(a, b):
    return any(a.get(key) != b.get(key) for key in PUBLISHED_FIELDS)


def offer_fields(data):
    return {key: data.get(key) for key in ("employeeId", "date", "start", "end", "role", "location", "area")}


def trade_conflict(trade, rules):
    source, target = trade.source, trade.target
    if not source.in_draft or source.employee_id != trade.proposer_id:
        return "The offered shift was removed or reassigned."
    if target and (not target.in_draft or target.employee_id != trade.recipient_id):
        return "The requested shift was removed or reassigned."
    for slot, item in (("from", source), ("to", target)):
        if item and trade.offered.get(slot) and trade.offered[slot] != offer_fields(serialize_shift(item)):
            return "A shift changed since this trade was proposed. Submit a new trade."
    excluded = {source.pk, target.pk if target else None}
    return rules.conflict(source, trade.recipient, excluded) or (
        rules.conflict(target, trade.proposer, excluded) if target else ""
    )
