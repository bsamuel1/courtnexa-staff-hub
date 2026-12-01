import json
import os
import secrets
from datetime import date, timedelta
from pathlib import Path

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from core.models import Activity, HubRevision, ManagerNote, Staff
from core.people import FIELDS
from operations.seed import seed as seed_operations
from scheduling.seed import seed as seed_scheduling


class Command(BaseCommand):
    help = "Populate an empty reference database and create three local demonstration sign-ins."

    def add_arguments(self, parser):
        parser.add_argument("--week", type=date.fromisoformat, help="ISO date in the week to seed")

    @transaction.atomic
    def handle(self, *args, **options):
        if Staff.objects.exists():
            self.stdout.write("Roster already exists. Existing data and passwords were preserved.")
            return
        if not settings.DEBUG:
            raise CommandError("Demo sign-ins are for local development. Enable DJANGO_DEBUG to seed an empty database.")
        week = options["week"] or timezone.localdate()
        week -= timedelta(days=week.weekday())
        data = json.loads((Path(__file__).resolve().parents[2] / "data/demo.json").read_text(encoding="utf-8"))
        password = os.environ.get("STAFF_HUB_DEMO_PASSWORD") or secrets.token_urlsafe(15)
        logins = []
        for record in data["INITIAL_STAFF"]:
            person = Staff.objects.create(pk=record["id"], joined=record["joined"],
                **{field: record[key] for key, field in FIELDS.items()})
            demo_login = person.pk in ("sj", "ep", "nc")
            person.user = get_user_model().objects.create_user(
                person.email, person.email, password if demo_login else None, is_active=person.active
            )
            person.save(update_fields=["user"])
            if demo_login:
                logins.append(f"  {person.role}: {person.email}")
            for note in record["managerNotes"]:
                ManagerNote.objects.create(staff=person, **note)
        seed_scheduling(data, week)
        seed_operations(data, week)
        for row in reversed(data["INITIAL_ACTIVITY"]):
            Activity.objects.create(pk=row["id"], staff_id=row.get("staffId"), who=row["who"],
                                    what=row["what"], display_time=row["when"], entity=row.get("entity"))
        HubRevision.objects.get_or_create(pk=1)
        self.stdout.write(self.style.SUCCESS(f"Seeded week of {week}. Local sign-ins:"))
        for login in logins:
            self.stdout.write(login)
        self.stdout.write(f"Demo password: {password}")
