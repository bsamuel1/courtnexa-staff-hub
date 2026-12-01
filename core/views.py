import json
from datetime import date, timedelta

from django.conf import settings
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import AuthenticationForm
from django.contrib.auth.views import LoginView, PasswordResetConfirmView
from django.core.exceptions import ObjectDoesNotExist, PermissionDenied, ValidationError
from django.db import IntegrityError, transaction
from django.http import FileResponse, HttpResponse, JsonResponse
from django.shortcuts import redirect, render
from django.urls import reverse_lazy
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import ensure_csrf_cookie
from django.views.decorators.http import require_GET, require_POST

from . import people
from .activity import log_command
from .models import Activity, HubRevision, Staff


class StaffAuthenticationForm(AuthenticationForm):
    def clean_username(self):
        return self.cleaned_data["username"].strip().lower()

    def confirm_login_allowed(self, user):
        super().confirm_login_allowed(user)
        if not Staff.objects.filter(user=user, active=True).exists():
            raise ValidationError("This account does not have active Staff Hub access.")


class StaffLogin(LoginView):
    template_name = "registration/login.html"
    authentication_form = StaffAuthenticationForm


class Activate(PasswordResetConfirmView):
    template_name = "registration/activate.html"
    success_url = reverse_lazy("ready")

    def get_user(self, uidb64):
        user = super().get_user(uidb64)
        if user and user.is_active and not user.has_usable_password() and Staff.objects.filter(user=user, active=True).exists():
            return user
        return None


@require_GET
def ready(request):
    return render(request, "registration/ready.html")


@login_required
@never_cache
@ensure_csrf_cookie
def shell(request, employee_only=False):
    actor = active_staff(request)
    if not actor:
        raise PermissionDenied("This account needs an active staff membership.")
    if employee_only and actor.manages_hub:
        raise PermissionDenied("This app is for Staff and Trainer accounts.")
    if not employee_only and not actor.manages_hub:
        return redirect("employee-app")
    index = settings.DIST_DIR / "index.html"
    if not index.is_file():
        return HttpResponse("Build the frontend with npm ci and npm run build in the frontend directory.", status=503)
    return FileResponse(index.open("rb"), content_type="text/html; charset=utf-8")


def active_staff(request):
    if request.user.is_authenticated:
        return Staff.objects.filter(user=request.user, active=True).first()
    return None


@never_cache
@ensure_csrf_cookie
@require_GET
def session(request):
    actor = active_staff(request)
    return JsonResponse({"authenticated": bool(actor), "manager": bool(actor and actor.manages_hub),
                         "staffId": actor.pk if actor else None, "name": actor.name if actor else "",
                         "timeZone": settings.TIME_ZONE})


def week_start(raw):
    try:
        day = date.fromisoformat(raw) if raw else timezone.localdate()
    except (TypeError, ValueError):
        raise ValidationError("Enter a week as an ISO date (YYYY-MM-DD).")
    if day.year < 1900 or day.year > 2200:
        raise ValidationError("The schedule date must be between 1900 and 2200.")
    return day - timedelta(days=day.weekday())


@never_cache
@require_GET
def revision(request):
    if not active_staff(request):
        return JsonResponse({"error": "Sign in to the Staff Hub."}, status=401)
    value = HubRevision.objects.filter(pk=1).values_list("value", flat=True).first()
    return JsonResponse({"revision": value or 0})


def snapshot(actor, week, manager, revision):
    from operations.selectors import state as operations_state
    from scheduling.selectors import state as scheduling_state

    roster = Staff.objects.order_by("name")
    if manager:
        roster = roster.select_related("user").prefetch_related("manager_notes")
    else:
        roster = roster.filter(active=True)
    activities = Activity.objects.all()[:100] if manager else []
    return {
        "week": week.isoformat(), "revision": revision,
        "staff": [people.staff_record(person, actor, manager) for person in roster],
        "activity": [
            {"id": a.pk, "staffId": a.staff_id, "who": a.who, "what": a.what,
             "when": a.display_time or timezone.localtime(a.created).strftime("%b %d, %I:%M %p"),
             "entity": a.entity} for a in activities
        ],
        **scheduling_state(actor, week, manager), **operations_state(actor, week, manager),
    }


def manager_view(actor, view):
    if view not in (None, "employee", "manager"):
        raise ValidationError("Choose manager or employee view.")
    if view == "manager" and not actor.manages_hub:
        raise PermissionDenied("This view requires a manager.")
    return actor.manages_hub and view != "employee"


def error_response(exc):
    if isinstance(exc, PermissionDenied):
        return JsonResponse({"error": str(exc) or "You do not have permission for this action."}, status=403)
    if isinstance(exc, ObjectDoesNotExist):
        return JsonResponse({"error": "This record could not be found."}, status=404)
    if isinstance(exc, IntegrityError):
        return JsonResponse({"error": "This change conflicts with an existing record."}, status=409)
    if isinstance(exc, ValidationError):
        message = " ".join(exc.messages)
    elif isinstance(exc, KeyError):
        message = f"Missing or unrecognized field: {exc.args[0]}."
    else:
        message = "Enter a valid JSON command with the expected field types."
    return JsonResponse({"error": message}, status=400)


@never_cache
@require_GET
def hub(request):
    try:
        with transaction.atomic():
            actor = active_staff(request)
            if not actor:
                return JsonResponse({"error": "Sign in to the Staff Hub."}, status=401)
            week = week_start(request.GET.get("week"))
            revision, _ = HubRevision.objects.get_or_create(pk=1)
            return JsonResponse(snapshot(actor, week, manager_view(actor, request.GET.get("view")), revision.value))
    except (ValidationError, PermissionDenied) as exc:
        return error_response(exc)


@never_cache
@require_GET
def recommendations(request):
    from scheduling.recommendations import recommend

    try:
        actor = active_staff(request)
        if not actor:
            return JsonResponse({"error": "Sign in to the Staff Hub."}, status=401)
        if not actor.manages_hub:
            raise PermissionDenied("Shift recommendations require a manager.")
        return JsonResponse({"candidates": recommend(actor, week_start(request.GET.get("week")), request.GET)})
    except (ValidationError, ObjectDoesNotExist, PermissionDenied, TypeError, ValueError, KeyError) as exc:
        return error_response(exc)


def dispatch(name, payload, actor, week, manager):
    from operations.commands import execute as operations_command
    from scheduling.commands import execute as scheduling_command

    for handler in (people.execute, scheduling_command, operations_command):
        try:
            return handler(name, payload, actor, week, manager)
        except KeyError as exc:
            if exc.args != (name,):
                raise
    raise ValidationError("Unknown Staff Hub command.")


@never_cache
@require_POST
def commands(request):
    try:
        with transaction.atomic():
            # SQLite takes its write reservation at transaction start. On databases
            # with row locks this revision serializes edits across both domains.
            actor = active_staff(request)
            if not actor:
                return JsonResponse({"error": "Sign in to the Staff Hub."}, status=401)
            body = json.loads(request.body)
            if not isinstance(body, dict) or not isinstance(body.get("name"), str) or not isinstance(body.get("payload"), dict):
                raise ValidationError("A command needs a name and a payload object.")
            if type(body.get("revision")) is not int:
                raise ValidationError("Send the revision from the most recent hub response.")
            week = week_start(body.get("week"))
            manager = manager_view(actor, body.get("view"))
            revision, _ = HubRevision.objects.select_for_update().get_or_create(pk=1)
            name, payload = body["name"], body["payload"]
            # Reading a personal notice must not invalidate another person's task editor.
            personal_receipt = name == "markTaskNotificationRead"
            if not personal_receipt and revision.value != body["revision"]:
                return JsonResponse({"error": "The hub changed. Review the refreshed data and try again.",
                                     "state": snapshot(actor, week, manager, revision.value)}, status=409)
            result = dispatch(name, payload, actor, week, manager)
            if not personal_receipt:
                log_command(name, payload, result, actor)
                revision.value += 1
                revision.save(update_fields=["value"])
            return JsonResponse({"result": result, "state": snapshot(actor, week, manager, revision.value)})
    except (ValidationError, PermissionDenied, ObjectDoesNotExist, IntegrityError, KeyError,
            TypeError, ValueError, UnicodeDecodeError) as exc:
        return error_response(exc)
