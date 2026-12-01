"""Review and acknowledgement text are generated from the same publication comparison."""

from .rules import PUBLISHED_FIELDS


LABELS = {
    "role": "Role", "area": "Area", "department": "Department", "break": "Break",
    "notes": "Notes", "location": "Location", "checklistInstanceId": "Shift checklist",
    "cost": "Estimated labor", "recurring": "Recurrence",
}


def summarize(old, new):
    label = f"{new['date']} · {new['start']}–{new['end']} · {new['role']}"
    if not old:
        return "added", f"New shift: {label}"
    if old["employeeId"] != new["employeeId"]:
        return "reassigned", f"Assignment changed: {label}"
    if any(old[key] != new[key] for key in ("date", "start", "end")):
        return "time-changed", f"Moved from {old['date']}, {old['start']}–{old['end']} to {label}"
    changes = [LABELS[key] for key in PUBLISHED_FIELDS if key in LABELS and old.get(key) != new.get(key)]
    if changes:
        return "other-changed", f"{', '.join(changes)} updated: {label}"
    return None


def publish_diff(draft, published):
    previous = {row["id"]: row for row in published}
    changes = []
    for row in draft:
        old = previous.pop(row["id"], None)
        change = summarize(old, row)
        if change:
            kind, summary = change
            changes.append({"shift": row, "kind": kind, "summary": summary, **({"previous": old} if old else {})})
    for row in previous.values():
        changes.append({"shift": row, "kind": "removed", "summary": f"Shift removed: {row['date']} · {row['role']}"})
    return changes
