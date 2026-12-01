from pathlib import Path
from tempfile import TemporaryDirectory

from django.contrib.auth import get_user_model
from django.test import Client, TestCase

from .models import Activity, HubRevision, ManagerNote, Staff


class HubApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin = cls.person("manager", "Admin")
        cls.employee = cls.person("employee", "Staff")

    @staticmethod
    def person(name, role):
        mail = name + "@example.test"
        user = get_user_model().objects.create_user(mail, mail, "Example-local-account!7")
        return Staff.objects.create(user=user, name=name, role=role, department="Member Services",
                                    email=mail, phone="555-private")

    def sign_in(self, person):
        self.client.force_login(person.user)

    def send(self, name, payload, revision=0, **extra):
        return self.client.post("/api/v1/commands/", {
            "name": name, "payload": payload, "revision": revision, **extra,
        }, content_type="application/json")

    def test_authentication_and_manager_privacy(self):
        self.assertEqual(self.client.get("/api/v1/hub/").status_code, 401)
        self.sign_in(self.employee)
        self.assertFalse(self.client.get("/api/v1/session/").json()["manager"])
        state = self.client.get("/api/v1/hub/").json()
        colleague = next(p for p in state["staff"] if p["id"] == self.admin.pk)
        for key in ("email", "phone", "availability", "managerNotes", "inviteUrl"):
            self.assertNotIn(key, colleague)
        self.assertEqual(self.client.get("/api/v1/hub/?view=manager").status_code, 403)
        self.assertEqual(self.send("addManagerNote", {"staffId": self.admin.pk, "note": "Hello"}).status_code, 403)
        self.assertFalse(ManagerNote.objects.exists())

    def test_role_specific_app_entry_points(self):
        self.assertRedirects(self.client.get("/employee/"), "/accounts/login/?next=/employee/", fetch_redirect_response=False)
        with TemporaryDirectory() as dist, self.settings(DIST_DIR=Path(dist)):
            (Path(dist) / "index.html").write_text("<html>Hub</html>")
            self.sign_in(self.admin)
            self.assertContains(self.client.get("/"), "Hub")
            self.assertEqual(self.client.get("/employee/").status_code, 403)
            self.assertRedirects(self.client.get("/demo/staff-hub"), "/", fetch_redirect_response=False)
            for person in (self.employee, self.person("coach", "Trainer")):
                self.sign_in(person)
                self.assertRedirects(self.client.get("/"), "/employee/", fetch_redirect_response=False)
                self.assertContains(self.client.get("/employee/"), "Hub")
        for path in ("/demo/staff-hub/employee", "/demo/staff-hub/employee/"):
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 404)

    def test_reading_an_assignment_notice_preserves_concurrent_task_edits(self):
        self.assertEqual(self.client.get("/api/v1/revision/").status_code, 401)
        self.sign_in(self.admin)
        assigned = self.send("addTask", {"task": {"title": "Open the club", "assigneeIds": [self.employee.pk]}}).json()
        self.assertEqual(self.client.get("/api/v1/revision/").json(), {"revision": 1})
        self.sign_in(self.employee)
        notice = self.client.get("/api/v1/hub/").json()["taskNotifications"][0]
        read = self.send("markTaskNotificationRead", {"id": notice["id"]}, revision=0)
        self.assertEqual(read.status_code, 200)
        self.assertTrue(read.json()["state"]["taskNotifications"][0]["read"])
        self.assertEqual(self.client.get("/api/v1/revision/").json(), {"revision": 1})
        self.sign_in(self.admin)
        edited = self.send("updateTask", {"id": assigned["result"], "patch": {"priority": "High"}}, revision=1)
        self.assertEqual(edited.status_code, 200)

    def test_staff_saves_their_own_weekly_hours_for_the_manager_schedule(self):
        windows = [
            {"dayOfWeek": 1, "start": "8:00 AM", "end": "12:00 PM"},
            {"dayOfWeek": 1, "start": "1:00 PM", "end": "5:00 PM"},
            {"dayOfWeek": 4, "start": "9:00 AM", "end": "2:30 PM"},
        ]
        blocked = [{"dayOfWeek": 3, "reason": "Training"}]
        self.employee.unavailable = blocked
        self.employee.save(update_fields=["unavailable"])
        self.sign_in(self.employee)
        saved = self.send("updateMyAvailability", {"availability": windows}, view="employee")
        self.assertEqual(saved.status_code, 200, saved.content)
        self.assertEqual(saved.json()["result"], self.employee.pk)
        self.assertEqual(saved.json()["state"]["revision"], 1)
        mine = next(p for p in saved.json()["state"]["staff"] if p["id"] == self.employee.pk)
        self.assertEqual((mine["availability"], mine["unavailable"]), (windows, blocked))
        stale = self.send("updateMyAvailability", {"availability": []}, revision=0)
        self.assertEqual(stale.status_code, 409)

        self.sign_in(self.admin)
        roster = self.client.get("/api/v1/hub/?view=manager").json()["staff"]
        self.assertEqual(next(p["availability"] for p in roster if p["id"] == self.employee.pk), windows)
        shift = {"week": "2026-07-20", "department": "Member Services", "role": "Reception",
                 "start": "09:00", "end": "10:00", "dayIndex": 0}
        candidates = self.client.get("/api/v1/recommendations/", shift).json()["candidates"]
        employee = next(row for row in candidates if row["staff"]["id"] == self.employee.pk)
        self.assertIn("Within stated availability", employee["reasons"])
        shift["dayIndex"] = 2  # Wednesday is independently blocked.
        candidates = self.client.get("/api/v1/recommendations/", shift).json()["candidates"]
        self.assertNotIn(self.employee.pk, [row["staff"]["id"] for row in candidates])

        trainer = self.person("coach", "Trainer")
        self.sign_in(trainer)
        result = self.send("updateMyAvailability", {"availability": windows}, revision=1)
        self.assertEqual(result.status_code, 200, result.content)
        colleague = next(p for p in result.json()["state"]["staff"] if p["id"] == self.employee.pk)
        self.assertNotIn("availability", colleague)
        self.sign_in(self.employee)
        self.assertEqual(self.send("updateMyAvailability", {"availability": []}, revision=2).status_code, 200)
        self.employee.refresh_from_db()
        self.assertEqual((self.employee.availability, self.employee.unavailable), ([], blocked))
        trainer.refresh_from_db()
        self.assertEqual(trainer.availability, windows)

    def test_availability_self_service_rejects_foreign_fields_invalid_hours_and_ineligible_roles(self):
        name = "updateMyAvailability"
        self.assertEqual(self.send(name, {"availability": []}).status_code, 401)
        self.sign_in(self.employee)
        window = {"dayOfWeek": 1, "start": "9:00 AM", "end": "2:00 PM"}
        invalid = [
            {}, {"availability": [], "staffId": self.admin.pk}, {"availability": [], "role": "Manager"},
            {"availability": [], "unavailable": []}, {"availability": [dict(window, staffId=self.admin.pk)]},
            {"availability": None}, {"availability": [dict(window, dayOfWeek=7)]},
            {"availability": [dict(window, start="bad")]}, {"availability": [dict(window, end="9:00 AM")]},
            {"availability": [dict(window, end="8:00 AM")]}, {"availability": [window] * 101},
        ]
        for payload in invalid:
            with self.subTest(payload=payload):
                self.assertEqual(self.send(name, payload).status_code, 400)
        self.assertEqual(self.send("updateStaff", {"id": self.admin.pk, "patch": {"availability": [window]}}).status_code, 403)
        self.assertEqual(self.send(name, {"availability": []}, view="manager").status_code, 403)
        self.sign_in(self.admin)
        self.assertEqual(self.send(name, {"availability": []}, view="employee").status_code, 403)
        self.employee.active = False
        self.employee.save(update_fields=["active"])
        self.sign_in(self.employee)
        self.assertEqual(self.send(name, {"availability": []}).status_code, 401)
        self.assertFalse(Activity.objects.exists())
        self.assertFalse(HubRevision.objects.filter(value__gt=0).exists())
        self.employee.refresh_from_db()
        self.admin.refresh_from_db()
        self.assertEqual(self.employee.availability, [])
        self.assertEqual(self.admin.availability, [])

    def test_audit_and_concurrent_session_revisions(self):
        self.sign_in(self.admin)
        self.assertEqual(self.client.get("/api/v1/hub/").json()["revision"], 0)
        edit = {"id": self.employee.pk, "patch": {"jobTitle": "Court lead"}}
        self.assertEqual(self.send("updateStaff", edit).json()["state"]["revision"], 1)
        stale = self.send("updateStaff", {"id": self.employee.pk, "patch": {"jobTitle": "Earlier edit"}})
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.json()["state"]["revision"], 1)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.job_title, "Court lead")
        note = self.send("addManagerNote", {"staffId": self.employee.pk, "note": "Shift lead training",
                                          "author": "incorrect author"}, revision=1)
        self.assertEqual(note.status_code, 200)
        self.assertEqual(ManagerNote.objects.get().author, self.admin.name)
        self.assertEqual(Activity.objects.first().staff_id, self.employee.pk)
        limited = self.client.get("/api/v1/hub/?view=employee").json()
        self.assertEqual(limited["activity"], [])
        self.assertEqual(self.send("addStaff", {}, revision=2, view="employee").status_code, 403)

    def test_invite_activation_sign_in_and_deactivation(self):
        self.sign_in(self.admin)
        email = "newhire@example.test"
        fields = {"member": {"name": "New Hire", "role": "Staff", "email": email,
                             "department": "Racquet Sports", "jobTitle": "Trainer"}}
        response = self.send("addStaff", fields)
        self.assertEqual(response.status_code, 200, response.content)
        person = Staff.objects.get(email=email)
        row = next(p for p in response.json()["state"]["staff"] if p["id"] == person.pk)
        guest = Client()
        form = guest.get(row["inviteUrl"], follow=True)
        self.assertContains(form, "Join the Staff Hub")
        password = "Local-invite-example-78!"
        ready = guest.post(form.redirect_chain[-1][0], {"new_password1": password, "new_password2": password}, follow=True)
        self.assertContains(ready, "Your account is ready")
        self.assertContains(guest.get(row["inviteUrl"], follow=True), "Invitation unavailable")
        guest.post("/accounts/login/", {"username": email.upper(), "password": password})
        self.assertTrue(guest.get("/api/v1/session/").json()["authenticated"])
        self.assertEqual(self.send("updateStaff", {"id": person.pk, "patch": {"active": False}}, revision=1).status_code, 200)
        self.assertFalse(guest.get("/api/v1/session/").json()["authenticated"])

    def test_invalid_operation_rolls_back_without_elevating_access(self):
        self.sign_in(self.admin)
        invalid = self.send("updateStaff", {"id": self.employee.pk, "patch": {"role": "Unknown"}})
        self.assertEqual(invalid.status_code, 400)
        self.employee.refresh_from_db()
        self.assertEqual(self.employee.role, "Staff")
        self.assertFalse(Activity.objects.exists())
        self.assertFalse(HubRevision.objects.filter(value__gt=0).exists())
        self.assertEqual(self.send("unknown", {}).status_code, 400)
        self.assertEqual(self.client.get("/api/v1/hub/?week=invalid").status_code, 400)

    def test_session_commands_require_csrf(self):
        browser = Client(enforce_csrf_checks=True)
        browser.force_login(self.admin.user)
        self.assertEqual(browser.post("/api/v1/commands/", {}, content_type="application/json").status_code, 403)
        browser.get("/api/v1/session/")
        response = browser.post("/api/v1/commands/", {"name": "updateStaff", "payload": {
            "id": self.employee.pk, "patch": {"phone": "555-0123"}}, "revision": 0},
            content_type="application/json", headers={"X-CSRFToken": browser.cookies["csrftoken"].value})
        self.assertEqual(response.status_code, 200, response.content)

    def test_managers_cannot_change_admin_access(self):
        boss = self.person("lead", "Manager")
        self.sign_in(boss)
        self.assertEqual(self.send("updateStaff", {"id": self.admin.pk, "patch": {"active": False}}).status_code, 403)
        self.assertEqual(self.send("updateStaff", {"id": self.employee.pk, "patch": {"role": "Admin"}}).status_code, 403)
        self.assertEqual(self.send("updateStaff", {"id": boss.pk, "patch": {"active": False}}).status_code, 400)
