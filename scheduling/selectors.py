from django.db.models import Q

from .models import Acknowledgement, PublishedShift, ScheduleTemplate, ScheduleWeek, TimeOff, Trade
from .publication import publish_diff
from .recommendations import CandidatePool
from .rules import WeekRules, draft_data, span, trade_conflict


def state(actor, week, manager):
    published = list(PublishedShift.objects.filter(date__range=span(week)).order_by("date", "shift_id"))
    requests = TimeOff.objects.filter(week=week).prefetch_related("days").order_by("-submitted_at")
    acks = Acknowledgement.objects.filter(week=week).order_by("-created_at")
    trades = Trade.objects.filter(week=week).select_related(
        "source", "target", "proposer", "recipient"
    ).order_by("-proposed_at")
    candidates = []
    recommendations = {}
    changes = []
    if manager:
        rules = WeekRules(week)
        drafts = draft_data(week, rules)
        snapshots = [item.data for item in published]
        changes = publish_diff(drafts, snapshots)
        pool = CandidatePool(week, rules)
        recommendations = {s.pk: pool.for_shift(s) for s in rules.shifts if not s.employee_id}
        unchanged = not changes and all(row["status"] != "Conflict" for row in drafts)
        is_published = unchanged and ScheduleWeek.objects.filter(pk=week, draft=False).exists()
    else:
        requests = requests.filter(employee=actor)
        acks = acks.filter(employee=actor)
        trades = trades.filter(Q(proposer=actor) | Q(recipient=actor))
        snapshots = []
        for item in published:
            if item.employee_id in (None, actor.pk):
                snapshots.append({**item.data, "cost": 0})
            elif item.employee_id:
                candidates.append({key: item.data[key] for key in
                                   ("id", "employeeId", "dayIndex", "start", "end", "role", "department")})
        drafts = snapshots
        is_published = ScheduleWeek.objects.filter(pk=week, published_at__isnull=False).exists()
    return {
        "shifts": drafts,
        "publishedShifts": snapshots,
        "scheduleStatus": "Published" if is_published else "Draft",
        "tradeCandidates": candidates,
        "publishDiff": changes,
        "recommendations": recommendations,
        "timeOff": [{
            "id": item.pk, "employeeId": item.employee_id, "kind": item.kind,
            "reason": item.reason, "status": item.status, "reviewNote": item.review_note,
            "dayIndices": [day.date.weekday() for day in item.days.all()],
            "submittedAt": item.submitted_at.isoformat(),
        } for item in requests],
        "trades": [{
            "id": item.pk, "fromShiftId": item.source_id, "toShiftId": item.target_id,
            "fromEmployeeId": item.proposer_id, "toEmployeeId": item.recipient_id, "status": item.status,
            "proposedAt": item.proposed_at.isoformat(), "message": item.message,
            **({"conflictReason": trade_conflict(item, rules)} if manager and item.status in ("Pending", "Accepted") else {}),
        } for item in trades],
        "acknowledgements": [{
            "id": item.pk, "staffId": item.employee_id, "shiftId": item.shift_id,
            "changeSummary": item.summary, "status": item.status, "createdAt": item.created_at.isoformat(),
            **({"respondedAt": item.responded_at.isoformat()} if item.responded_at else {}),
        } for item in acks],
        "scheduleTemplates": [{
            "id": item.pk, "name": item.name, "savedAt": item.saved_at.isoformat(), "shifts": item.shifts,
        } for item in ScheduleTemplate.objects.order_by("-saved_at")] if manager else [],
    }
