"""Scheduling command boundary. The authenticated actor and selected week come from the HTTP adapter."""

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import transaction

from . import editing, requests
from .models import ScheduleWeek

MANAGER_ACTIONS = {**editing.MANAGER_ACTIONS, **requests.MANAGER_ACTIONS}
ACTIONS = {**MANAGER_ACTIONS, **requests.SHARED_ACTIONS}


@transaction.atomic
def execute(name, payload, actor, week, manager):
    action = ACTIONS[name]
    if name in MANAGER_ACTIONS and not manager:
        raise PermissionDenied("Manager access is required.")
    if week.weekday() != 0:
        raise ValidationError("The selected week must begin on a Monday.")
    ScheduleWeek.objects.get_or_create(monday=week)
    ScheduleWeek.objects.select_for_update().get(monday=week)
    return action(payload, actor, week, manager)
