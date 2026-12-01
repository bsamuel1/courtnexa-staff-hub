from datetime import timedelta

from django.core.exceptions import ValidationError
from django.utils import timezone

from .models import Acknowledgement, PublishedShift, ScheduleTemplate, ScheduleWeek, Shift, new_id
from .publication import summarize
from .rules import (
    DEPARTMENTS, active_staff, department, draft_data, object_field, required,
    serialize_shift, set_fields, span, text, weekday, week_shifts,
)


def dirty(week):
    ScheduleWeek.objects.update_or_create(monday=week, defaults={"draft": True})


def week_shift(week, pk):
    return week_shifts(week).get(pk=text(pk, "shift ID", 100))


def upsert(data, week, repeat=True):
    pk = text(data.get("id", new_id()), "shift ID", 100)
    shift = Shift.objects.filter(pk=pk).first()
    if shift and (not shift.in_draft or not span(week)[0] <= shift.date <= span(week)[1]):
        raise ValidationError("This shift is outside the selected draft.")
    creating = shift is None
    shift = shift or Shift(pk=pk)
    set_fields(shift, data, week)
    recurrence = data.get("recurring")
    count = 1
    if creating and recurrence and repeat:
        if not isinstance(recurrence, dict) or recurrence.get("frequency") != "Weekly":
            raise ValidationError("Choose weekly recurrence.")
        count = recurrence.get("weeks")
        if type(count) is not int or not 1 <= count <= 52:
            raise ValidationError("Repeat a shift for 1 to 52 weeks.")
        shift.recurring_weeks = count
        shift.group_id = new_id()
    shift.save()
    dirty(week)
    for offset in range(1, count):
        shift.pk = new_id()
        shift.date += timedelta(days=7)
        shift.save(force_insert=True)
        dirty(week + timedelta(weeks=offset))
    return pk


def selected(week, ids):
    if not isinstance(ids, list) or not ids or any(not isinstance(pk, str) for pk in ids):
        raise ValidationError("Select at least one valid shift.")
    rows = list(week_shifts(week).filter(pk__in=ids))
    if len(rows) != len(set(ids)):
        raise ValidationError("One of the selected shifts is outside this draft.")
    return rows


def remove(shift):
    if PublishedShift.objects.filter(shift=shift).exists():
        shift.in_draft = False
        shift.save(update_fields=["in_draft"])
    else:
        shift.delete()


def pattern(row):
    return {key: value for key, value in row.items()
            if key not in {"id", "status", "conflictReason", "checklistInstanceId", "date", "recurring", "groupId"}}


def upsert_shift(p, actor, week, manager):
    return upsert(object_field(p, "s"), week)


def delete_shift(p, actor, week, manager):
    remove(week_shift(week, required(p, "id")))
    dirty(week)


def move_shift(p, actor, week, manager):
    row = week_shift(week, required(p, "shiftId"))
    data = serialize_shift(row)
    dept = department(required(p, "department"))
    if row.department != dept:
        data.update(department=dept, role=DEPARTMENTS[dept][0])
    data["dayIndex"] = required(p, "targetDayIndex")
    return upsert(data, week)


def swap(p, actor, week, manager):
    source = week_shift(week, required(p, "sourceId"))
    target = week_shift(week, required(p, "targetId"))
    if source.pk == target.pk:
        raise ValidationError("Choose two different shifts.")
    source.employee_id, target.employee_id = target.employee_id, source.employee_id
    Shift.objects.bulk_update([source, target], ["employee"])
    dirty(week)


def duplicate(p, actor, week, manager):
    row = week_shift(week, required(object_field(p, "s"), "id"))
    return upsert(pattern(serialize_shift(row)), week)


def bulk_update(p, actor, week, manager):
    patch = object_field(p, "patch")
    if set(patch) - {"employeeId", "department", "role", "dayIndex", "area", "location", "start", "end", "break", "notes"}:
        raise ValidationError("Unsupported bulk change.")
    rows = selected(week, required(p, "ids"))
    if patch and patch.keys() <= {"employeeId", "dayIndex"}:
        # A roster move changes only the assignment/date of the stored occurrence.
        changes = {}
        if "employeeId" in patch:
            staff_id = patch["employeeId"]
            changes["employee"] = active_staff(staff_id) if staff_id is not None else None
        elif any(row.employee_id and not row.employee.active for row in rows):
            raise ValidationError("Reassign inactive staff before moving their shifts.")
        if "dayIndex" in patch:
            changes["date"] = week + timedelta(days=weekday(patch["dayIndex"]))
        Shift.objects.filter(pk__in=[row.pk for row in rows]).update(**changes)
        dirty(week)
        return
    for row in rows:
        upsert({**serialize_shift(row), **patch}, week)


def bulk_delete(p, actor, week, manager):
    for row in selected(week, required(p, "ids")):
        remove(row)
    dirty(week)


def copy_day(p, actor, week, manager):
    day = weekday(required(p, "targetDayIndex"))
    for row in selected(week, required(p, "shiftIds")):
        upsert({**pattern(serialize_shift(row)), "dayIndex": day}, week)


def copy_dept(p, actor, week, manager):
    source = department(required(p, "source"))
    target = department(required(p, "target"))
    if source == target:
        raise ValidationError("Choose a different destination department.")
    for row in list(week_shifts(week).filter(department=source)):
        upsert({**pattern(serialize_shift(row)), "employeeId": None,
                "department": target, "role": DEPARTMENTS[target][0]}, week)


def save_template(p, actor, week, manager):
    return ScheduleTemplate.objects.create(
        name=text(required(p, "name"), "template name", 150),
        shifts=[pattern(serialize_shift(row)) for row in week_shifts(week)],
    ).pk


def apply_template(p, actor, week, manager):
    from core.models import Staff

    template = ScheduleTemplate.objects.get(pk=required(p, "templateId"))
    available = set(Staff.objects.filter(active=True).values_list("pk", flat=True))
    for row in template.shifts:
        upsert({**pattern(row), "employeeId": row.get("employeeId") if row.get("employeeId") in available else None}, week)


def publish(p, actor, week, manager):
    draft = draft_data(week)
    conflicts = [row for row in draft if row["status"] == "Conflict"]
    if conflicts:
        raise ValidationError(f"Resolve {len(conflicts)} scheduling conflict(s) before publishing. {conflicts[0]['conflictReason']}")
    previous = {row.pk: row.data for row in PublishedShift.objects.filter(date__range=span(week))}
    for row in draft:
        pk = row["id"]
        old = previous.pop(pk, None)
        change = summarize(old, row)
        if not change:
            continue
        # Older pending responses can never reopen a newer assignment.
        Acknowledgement.objects.filter(shift_id=pk, status="Pending").update(status="Superseded")
        if row["employeeId"]:
            Acknowledgement.objects.create(
                week=week, shift_id=pk, employee_id=row["employeeId"],
                summary=change[1],
            )
        PublishedShift.objects.update_or_create(
            shift_id=pk, defaults={"employee_id": row["employeeId"], "date": row["date"], "data": row},
        )
    for pk in previous:
        Shift.objects.filter(pk=pk, in_draft=False).delete()
    ScheduleWeek.objects.filter(pk=week).update(published_at=timezone.now(), draft=False)


def unpublish(p, actor, week, manager):
    dirty(week)


MANAGER_ACTIONS = {
    "upsertShift": upsert_shift, "deleteShift": delete_shift, "moveShiftToCell": move_shift,
    "swapShiftEmployees": swap, "duplicateShift": duplicate, "bulkUpdateShifts": bulk_update,
    "bulkDeleteShifts": bulk_delete, "copyShiftsToDay": copy_day,
    "copyDepartmentToDepartment": copy_dept, "publishSchedule": publish,
    "unpublishSchedule": unpublish, "saveScheduleTemplate": save_template, "applyScheduleTemplate": apply_template,
}
