from datetime import timedelta

from django.utils import timezone

from .editing import pattern
from .models import Acknowledgement, PublishedShift, ScheduleTemplate, ScheduleWeek, Shift, TimeOff, TimeOffDay, Trade
from .rules import offer_fields, serialize_shift, set_fields


def seed(data, week):
    """Import the prototype scenario with shift and leave dates anchored to the requested Monday."""
    ScheduleWeek.objects.create(monday=week, draft=True, published_at=timezone.now())
    attached = {c["shiftId"]: c["id"] for c in data.get("INITIAL_CHECKLIST_INSTANCES", [])}
    for record in data["INITIAL_SHIFTS"]:
        shift = Shift(pk=record["id"])
        set_fields(shift, record, week)
        shift.save()
        row = serialize_shift(shift, attached.get(shift.pk))
        PublishedShift.objects.create(shift=shift, employee=shift.employee, date=shift.date, data=row)
    for record in data["INITIAL_TIME_OFF"]:
        item = TimeOff.objects.create(id=record["id"], employee_id=record["employeeId"], week=week,
                                      status=record["status"], reason=record["reason"], kind=record["kind"])
        TimeOffDay.objects.bulk_create([TimeOffDay(request=item, date=week + timedelta(days=day))
                                       for day in record["dayIndices"]])
    for record in data["INITIAL_TRADES"]:
        source = Shift.objects.get(pk=record["fromShiftId"])
        target = Shift.objects.get(pk=record["toShiftId"]) if record.get("toShiftId") else None
        offered = {"from": offer_fields(serialize_shift(source))}
        if target:
            offered["to"] = offer_fields(serialize_shift(target))
        Trade.objects.create(
            id=record["id"], week=week, source=source, proposer=source.employee, target=target,
            recipient_id=record["toEmployeeId"], status=record["status"],
            message=record.get("message", ""), offered=offered,
        )
    for record in data["INITIAL_ACKS"]:
        Acknowledgement.objects.create(
            id=record["id"], week=week, employee_id=record["staffId"], shift_id=record["shiftId"],
            summary=record["changeSummary"], status=record["status"],
        )
    for record in data["INITIAL_SCHEDULE_TEMPLATES"]:
        ScheduleTemplate.objects.create(
            id=record["id"], name=record["name"], shifts=[pattern(row) for row in record["shifts"]],
        )
