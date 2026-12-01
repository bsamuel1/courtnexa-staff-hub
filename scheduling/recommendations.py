"""Manager-side candidate ranking using the same hard constraints as publication."""

import re
from collections import defaultdict
from datetime import timedelta

from django.core.exceptions import PermissionDenied, ValidationError

from core.models import Staff
from .models import Shift
from .rules import WeekRules, department, minutes, parse_time, required, text, weekday


class CandidatePool:
    def __init__(self, week, rules=None):
        self.rules = rules or WeekRules(week)
        self.staff = list(Staff.objects.filter(active=True).order_by("name", "id"))
        self.workloads = defaultdict(float)
        for shift in self.rules.shifts:
            if shift.employee_id:
                self.workloads[shift.employee_id] += (minutes(shift.end) - minutes(shift.start)) / 60

    def for_shift(self, shift):
        result = []
        dow = (shift.date.weekday() + 1) % 7
        for member in self.staff:
            if self.rules.conflict(shift, member):
                continue
            reasons, warnings = [], []
            score = 0
            if member.department == shift.department:
                score += 30
                reasons.append("Same department")
            if member.job_title == shift.role:
                score += 25
                reasons.append(f"Matches role: {shift.role}")
            windows = [window for window in member.availability if window["dayOfWeek"] == dow]
            if any(parse_time(w["start"]) <= shift.start and parse_time(w["end"]) >= shift.end for w in windows):
                score += 20
                reasons.append("Within stated availability")
            elif windows:
                score += 5
                warnings.append("Outside the stated availability window")
            else:
                warnings.append("No availability on file for this day")
            daily_shifts = self.rules.by_employee_day[(member.pk, shift.date)]
            if any(row.pk != shift.pk for row in daily_shifts):
                score -= 15
                warnings.append("Another shift that day")
            target = re.search(r"\d+", member.preferred_hours)
            target_hours = int(target.group()) if target else 25
            assigned_hours = self.workloads[member.pk]
            for existing in daily_shifts:
                if existing.pk == shift.pk:
                    assigned_hours -= (minutes(existing.end) - minutes(existing.start)) / 60
            if assigned_hours < target_hours:
                score += 10
                reasons.append(f"Under weekly target ({assigned_hours:g}h of ~{target_hours}h)")
            else:
                warnings.append(f"At or above weekly target ({assigned_hours:g}h of ~{target_hours}h)")
            if any(cert.get("status") == "Current" for cert in member.certifications):
                reasons.append("Certifications current")
            result.append({
                "staff": {"id": member.pk, "name": member.name, "jobTitle": member.job_title,
                          "department": member.department, "role": member.role,
                          "avatarTone": member.avatar_tone, "active": True},
                "score": score, "reasons": reasons, "warnings": warnings,
            })
        return sorted(result, key=lambda row: -row["score"])


def recommend(actor, week, fields):
    if not actor.manages_hub:
        raise PermissionDenied("Manager access is required.")
    day = required(fields, "dayIndex")
    if isinstance(day, str) and day in ("0", "1", "2", "3", "4", "5", "6"):
        day = int(day)
    start, end = parse_time(required(fields, "start")), parse_time(required(fields, "end"))
    if end <= start:
        raise ValidationError("Choose an end time after the start on the same day.")
    shift = Shift(
        pk=fields.get("shiftId") or None, department=department(required(fields, "department")),
        role=text(required(fields, "role"), "role", 100), date=week + timedelta(days=weekday(day)), start=start, end=end,
    )
    return CandidatePool(week).for_shift(shift)
