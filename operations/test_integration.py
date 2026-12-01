"""Cross-role workflows through the same session and command endpoints used by React."""
from datetime import date
from io import StringIO

from django.core.management import call_command
from django.test import Client, TestCase, override_settings

from core.models import Staff


@override_settings(DEBUG=True)
class StaffHubIntegrationTests(TestCase):
    seeded_week = "2026-07-20"
    new_week = "2026-07-27"

    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo", week=date.fromisoformat(cls.seeded_week), stdout=StringIO())

    def setUp(self):
        self.manager = self.signed_in("sj")
        self.emily = self.signed_in("ep")
        self.nina = self.signed_in("nc")

    def signed_in(self, staff_id):
        person = Staff.objects.get(pk=staff_id)
        self.assertIsNotNone(person.user, f"The demo seed must provision a sign-in for {person.name}.")
        client = Client(enforce_csrf_checks=True)
        client.force_login(person.user)
        session = client.get("/api/v1/session/")
        self.assertEqual(session.json()["staffId"], staff_id)
        return client

    def hub(self, client, week):
        response = client.get("/api/v1/hub/", {"week": week})
        self.assertEqual(response.status_code, 200, response.content[:500])
        return response.json()

    def command(self, client, week, name, payload=None, expected_status=200):
        snapshot = self.hub(client, week)
        response = client.post(
            "/api/v1/commands/",
            {"name": name, "payload": payload or {}, "week": week, "revision": snapshot["revision"]},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value,
        )
        self.assertEqual(response.status_code, expected_status, f"{name}: {response.content[:500]!r}")
        return response.json()

    def by_id(self, state, collection, pk):
        rows = [row for row in state[collection] if row["id"] == pk]
        self.assertEqual(len(rows), 1, f"Expected exactly one {collection} record for {pk}, found {len(rows)}.")
        return rows[0]

    def draft_shift(self, pk, employee, start, end):
        self.command(self.manager, self.new_week, "upsertShift", {"s": {
            "id": pk, "employeeId": employee, "dayIndex": 1, "start": start, "end": end,
            "department": "Member Services", "role": "Front Desk", "location": "Club", "area": "Reception",
        }})

    def test_seeded_open_shift_claim_reaches_manager_and_disappears_for_peers(self):
        week = self.seeded_week
        self.assertIsNone(self.by_id(self.hub(self.emily, week), "shifts", "sh-4")["employeeId"])
        claimed = self.command(self.emily, week, "assignStaffToOpenShift", {"shiftId": "sh-4", "staffId": "ep"})
        self.assertEqual(self.by_id(claimed["state"], "shifts", "sh-4")["employeeId"], "ep")
        manager = self.hub(self.manager, week)
        self.assertEqual(self.by_id(manager, "shifts", "sh-4")["employeeId"], "ep")
        self.assertEqual(self.by_id(manager, "publishedShifts", "sh-4")["employeeId"], "ep")
        self.assertNotIn("sh-4", {s["id"] for s in self.hub(self.nina, week)["shifts"]})
        self.command(self.nina, week, "assignStaffToOpenShift", {"shiftId": "sh-4", "staffId": "nc"}, expected_status=400)
        self.assertEqual(self.by_id(self.hub(self.manager, week), "shifts", "sh-4")["employeeId"], "ep")

    def test_published_checklist_issue_notifies_assignees_and_one_completion_updates_all(self):
        week = self.new_week
        self.draft_shift("desk", "ep", "2:00 PM", "4:00 PM")
        instance = self.command(self.manager, week, "attachChecklistToShift",
                                {"shiftId": "desk", "templateId": "tpl-open-fd"})["result"]
        self.assertEqual(self.hub(self.emily, week)["shifts"], [], "The draft leaked into the employee portal.")
        self.command(self.manager, week, "publishSchedule")
        portal = self.hub(self.emily, week)
        self.assertEqual(self.by_id(portal, "shifts", "desk")["checklistInstanceId"], instance)
        acknowledgement = next(row for row in portal["acknowledgements"] if row["shiftId"] == "desk")
        self.command(self.emily, week, "respondAcknowledgement", {"id": acknowledgement["id"], "next": "Acknowledged"})
        item = {"instanceId": instance, "itemId": "i1"}
        self.command(self.nina, week, "toggleChecklistItem", item, expected_status=403)
        self.command(self.emily, week, "flagChecklistIssue", {**item, "issue": "Reception door sticks."})
        updated = self.command(self.emily, week, "toggleChecklistItem", {**item, "done": True})
        self.assertTrue(self.by_id(updated["state"], "checklistInstances", instance)["items"][0]["done"])
        task = self.command(self.manager, week, "createTaskFromChecklistIssue",
                            {**item, "assigneeIds": ["ep", "nc"]})["result"]
        emily = self.hub(self.emily, week)
        row = self.by_id(emily, "tasks", task)
        self.assertEqual((row["detail"], row["assigneeIds"]), ("Reception door sticks.", ["ep", "nc"]))
        for client, staff_id in ((self.emily, "ep"), (self.nina, "nc")):
            notices = [n for n in self.hub(client, week)["taskNotifications"] if n["taskId"] == task]
            self.assertEqual([(n["recipientId"], n["actorId"]) for n in notices], [(staff_id, "sj")])
        notice = next(n for n in emily["taskNotifications"] if n["taskId"] == task)
        self.command(self.manager, week, "markTaskNotificationRead", {"id": notice["id"]}, expected_status=404)
        self.command(self.emily, week, "markTaskNotificationRead", {"id": notice["id"]})
        self.command(self.emily, week, "setTaskState", {"id": task, "state": "Done"})
        for client in (self.manager, self.emily, self.nina):
            self.assertEqual(self.by_id(self.hub(client, week), "tasks", task)["bucket"], "Completed")

    def test_manager_swap_changes_portal_ownership_only_after_publication(self):
        week = self.new_week
        self.draft_shift("early", "ep", "2:00 PM", "4:00 PM")
        self.draft_shift("late", "nc", "4:00 PM", "6:00 PM")
        checklist = self.command(self.manager, week, "attachChecklistToShift",
                                 {"shiftId": "early", "templateId": "tpl-close"})["result"]
        self.command(self.manager, week, "publishSchedule")
        swap = {"sourceId": "early", "targetId": "late"}
        self.command(self.emily, week, "swapShiftEmployees", swap, expected_status=403)
        draft = self.command(self.manager, week, "swapShiftEmployees", swap)
        self.assertEqual(self.by_id(draft["state"], "shifts", "early")["employeeId"], "nc")
        self.assertEqual(self.by_id(self.hub(self.emily, week), "shifts", "early")["employeeId"], "ep")
        self.command(self.manager, week, "publishSchedule")
        after = self.hub(self.nina, week)
        self.assertEqual(self.by_id(after, "shifts", "early")["employeeId"], "nc")
        self.assertEqual(self.by_id(after, "checklistInstances", checklist)["staffId"], "nc")
        self.assertEqual(self.by_id(self.hub(self.emily, week), "shifts", "late")["employeeId"], "ep")
        self.command(self.emily, week, "toggleChecklistItem", {"instanceId": checklist, "itemId": "i1"}, expected_status=403)

    def test_retired_scheduling_commands_are_unavailable_to_employees_and_managers(self):
        for client in (self.emily, self.manager):
            initial = self.hub(client, self.seeded_week)
            self.assertNotIn("trades", initial)
            self.assertNotIn("tradeCandidates", initial)
            self.assertNotIn("timeOff", initial)
            for name in ("proposeTrade", "decideTrade", "approveTrade", "addTimeOffRequest", "decideTimeOff"):
                with self.subTest(name=name, manager=client is self.manager):
                    result = self.command(client, self.seeded_week, name, expected_status=400)
                    self.assertEqual(result["error"], "Unknown Staff Hub command.")
            self.assertEqual(self.hub(client, self.seeded_week)["revision"], initial["revision"])
