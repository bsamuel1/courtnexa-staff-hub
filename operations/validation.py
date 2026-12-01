from datetime import date, timedelta

from django.core.exceptions import ValidationError


def obj(value, field):
    if not isinstance(value, dict):
        raise ValidationError(f"{field} must be an object.")
    return value


def text(value, field, limit=12000, required=True):
    if not isinstance(value, str) or len(value) > limit or (required and not value.strip()):
        raise ValidationError(f"Enter valid text for {field} (up to {limit} characters).")
    return value.strip()


def identifier(value, field="id"):
    return text(value, field, 80)


def strings(values, field):
    if not isinstance(values, list) or len(values) > 40:
        raise ValidationError(f"{field} must be a list of up to 40 strings.")
    return [text(value, field, 100) for value in values]


def template_items(values):
    if not isinstance(values, list) or not 1 <= len(values) <= 150:
        raise ValidationError("Enter between 1 and 150 checklist items.")
    result = []
    keys = set()
    for value in values:
        item = obj(value, "item")
        key = identifier(item.get("id"), "item ID")
        if key in keys:
            raise ValidationError("Checklist item IDs must be unique.")
        keys.add(key)
        result.append({"id": key, "label": text(item.get("label"), "item label", 300)})
    return result


def due_date(label, today):
    """Resolve the prototype's relative labels once, when a task is written."""
    cleaned = label.strip().lower()
    if not cleaned:
        return None
    offsets = {"today": 0, "tomorrow": 1, "this week": 6 - today.weekday(),
               "next week": 7 - today.weekday()}
    if cleaned in offsets:
        return today + timedelta(days=offsets[cleaned])
    weekdays = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")
    for index, name in enumerate(weekdays):
        if cleaned in (name, name[:3]):
            return today + timedelta(days=(index - today.weekday()) % 7)
    try:
        return date.fromisoformat(cleaned)
    except ValueError:
        # Keep free-form reminders such as "after maintenance" as entered.
        return None
