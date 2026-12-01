from datetime import date, timedelta

from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase

from core import people
from core.models import Staff
from operations.models import ChecklistInstance, ChecklistTemplate
from .commands import execute
from .models import Acknowledgement, PublishedShift, Shift
from .recommendations import recommend
from .selectors import state


class SchedulingWorkflowTests(TestCase):
    week = date(2026, 12, 28)

    @classmethod
    def setUpTestData(cls):
        def person(name, role):
            return Staff.objects.create(id=name, name=name.title(), email=f"{name}@example.test",
                                        role=role, department="Member Services")
        cls.manager = person("manager", "Manager")
        cls.alex = person("alex", "Staff")
        cls.lee = person("lee", "Staff")

    def apply(self, name, payload=None, actor=None, week=None):
        return execute(name, payload or {}, actor or self.manager, week or self.week, actor is None)

    def shift(self, pk, employee=None, **options):
        record = {"id": pk, "employeeId": employee.pk if employee else None,
                  "department": "Member Services", "role": "Concierge", "dayIndex": 0,
                  "start": "9:00 AM", "end": "5:00 PM", "location": "Club", **options}
        self.apply("upsertShift", {"s": record})
        return record

    def snapshot(self, actor=None, week=None):
        return state(actor or self.manager, week or self.week, actor is None)

    def test_candidate_ranking_and_hard_conflicts_for_draft_and_unsaved_shifts(self):
        self.alex.job_title = "Concierge"
        self.alex.availability = [{"dayOfWeek": 1, "start": "8:00 AM", "end": "6:00 PM"}]
        self.alex.preferred_hours = "32–36 hours"
        self.alex.save()
        self.shift("occupied", self.lee)
        open_shift = self.shift("open")
        known = self.snapshot()["recommendations"]["open"]
        preview = recommend(self.manager, self.week, {**open_shift, "dayIndex": "0"})
        self.assertEqual(preview, known)
        self.assertEqual(preview[0]["staff"]["id"], self.alex.pk)
        self.assertEqual(preview[0]["score"], 85)
        self.assertNotIn(self.lee.pk, [row["staff"]["id"] for row in preview])
        with self.assertRaises(PermissionDenied):
            recommend(self.alex, self.week, open_shift)

    def test_publish_review_and_acknowledgement_cover_detail_only_changes(self):
        record = self.shift("shift", self.alex)
        self.apply("publishSchedule")
        self.apply("upsertShift", {"s": {**record, "notes": "Unlock the side entrance."}})
        change, = self.snapshot()["publishDiff"]
        self.assertEqual(change["kind"], "other-changed")
        self.assertIn("Notes updated", change["summary"])
        self.apply("publishSchedule")
        self.assertEqual(Acknowledgement.objects.get(status="Pending").summary, change["summary"])
        self.assertFalse(self.snapshot()["publishDiff"])

    def test_manager_profile_edits_revalidate_existing_shifts_and_candidates(self):
        self.shift("a", self.alex)
        self.apply("publishSchedule")
        people.execute("updateStaff", {"id": self.alex.pk, "patch": {
            "availability": [{"dayOfWeek": 1, "start": "8:00 AM", "end": "6:00 PM"}],
            "unavailable": [{"dayOfWeek": 1, "beforeHour": 11.5, "reason": "Training"}],
            "certifications": [{"id": "c1", "name": "First aid", "status": "Current", "expires": "Mar 2027"}],
        }}, self.manager, self.week, True)
        self.assertEqual(self.snapshot()["shifts"][0]["status"], "Conflict")
        self.assertEqual(self.snapshot()["scheduleStatus"], "Draft")
        with self.assertRaisesMessage(ValidationError, "Training"):
            self.apply("publishSchedule")
        people.execute("updateStaff", {"id": self.alex.pk, "patch": {"unavailable": []}}, self.manager, self.week, True)
        self.apply("publishSchedule")
        preview = recommend(self.manager, self.week, {"shiftId": "a", "department": "Member Services",
                            "role": "Concierge", "dayIndex": 0, "start": "09:00", "end": "17:00"})
        alex = next(row for row in preview if row["staff"]["id"] == self.alex.pk)
        self.assertIn("Certifications current", alex["reasons"])
        self.assertIn("Within stated availability", alex["reasons"])

    def test_weekly_recurrence_dates_and_independent_drafts(self):
        record = self.shift("first", self.alex, recurring={"frequency": "Weekly", "weeks": 4})
        shifts = list(Shift.objects.order_by("date"))
        self.assertEqual([row.date for row in shifts], [self.week + timedelta(weeks=i) for i in range(4)])
        self.assertEqual(len({row.group_id for row in shifts}), 1)
        self.apply("upsertShift", {"s": {**record, "end": "4:00 PM"}})
        self.assertEqual(Shift.objects.count(), 4)
        self.apply("publishSchedule")
        self.assertEqual(len(self.snapshot(self.alex)["shifts"]), 1)
        self.assertFalse(self.snapshot(self.alex, self.week + timedelta(weeks=1))["shifts"])

    def test_snapshots_and_reassignment_do_not_leak_drafts_or_repeat_acknowledgements(self):
        record = self.shift("first", self.alex)
        self.apply("publishSchedule")
        self.apply("publishSchedule")
        self.assertEqual(Acknowledgement.objects.count(), 1)
        self.apply("upsertShift", {"s": {**record, "employeeId": self.lee.pk}})
        self.assertEqual(self.snapshot(self.alex)["shifts"][0]["employeeId"], self.alex.pk)
        self.assertFalse(self.snapshot(self.lee)["shifts"])
        self.apply("publishSchedule")
        stale = Acknowledgement.objects.get(employee=self.alex)
        with self.assertRaises(ValidationError):
            self.apply("respondAcknowledgement", {"id": stale.pk, "next": "Cannot work"}, self.alex)
        ack = Acknowledgement.objects.get(employee=self.lee)
        with self.assertRaises(PermissionDenied):
            self.apply("respondAcknowledgement", {"id": ack.pk, "next": "Cannot work"}, self.alex)
        self.apply("respondAcknowledgement", {"id": ack.pk, "next": "Cannot work"}, self.lee)
        self.assertIsNone(self.snapshot()["shifts"][0]["employeeId"])
        self.assertEqual(self.snapshot(self.alex)["shifts"][0]["status"], "Open")

    def test_overlap_blocks_only_that_weeks_publication(self):
        record = self.shift("first", self.alex)
        self.shift("second", self.alex, start="4:30 PM", end="6:00 PM")
        with self.assertRaisesMessage(ValidationError, "overlapping"):
            self.apply("publishSchedule")
        self.apply("upsertShift", {"s": {**record, "id": "other"}}, week=self.week + timedelta(weeks=1))
        self.apply("publishSchedule", week=self.week + timedelta(weeks=1))
        self.assertTrue(PublishedShift.objects.filter(pk="other").exists())

    def test_blocked_availability_and_bad_times(self):
        self.alex.unavailable = [{"dayOfWeek": 1, "afterHour": 15, "reason": "Evening classes"}]
        self.alex.save()
        self.shift("first", self.alex)
        with self.assertRaisesMessage(ValidationError, "Evening classes"):
            self.apply("publishSchedule")
        with self.assertRaises(ValidationError):
            self.shift("broken", self.alex, end="08:30")
        self.assertFalse(Shift.objects.filter(pk="broken").exists())

    def test_an_employee_claims_only_an_available_published_shift_for_themself(self):
        self.shift("open")
        self.apply("publishSchedule")
        with self.assertRaises(PermissionDenied):
            self.apply("assignStaffToOpenShift", {"shiftId": "open", "staffId": self.lee.pk}, self.alex)
        self.apply("assignStaffToOpenShift", {"shiftId": "open", "staffId": self.alex.pk}, self.alex)
        with self.assertRaisesMessage(ValidationError, "already assigned"):
            self.apply("assignStaffToOpenShift", {"shiftId": "open", "staffId": self.lee.pk}, self.lee)
        self.assertEqual(PublishedShift.objects.get(pk="open").employee_id, self.alex.pk)

    def test_explicit_weekly_unavailability_blocks_recommendation_and_self_claim(self):
        self.alex.unavailable = [{"dayOfWeek": 1, "reason": "Weekly training"}]
        self.alex.save(update_fields=["unavailable"])
        self.shift("open")
        self.apply("publishSchedule")
        candidates = self.snapshot()["recommendations"]["open"]
        self.assertNotIn(self.alex.pk, [candidate["staff"]["id"] for candidate in candidates])
        with self.assertRaisesMessage(ValidationError, "Weekly training"):
            self.apply("assignStaffToOpenShift", {"shiftId": "open", "staffId": self.alex.pk}, self.alex)
        self.assertIsNone(PublishedShift.objects.get(pk="open").employee_id)

    def test_cannot_work_releases_a_published_assignment_for_another_employee(self):
        self.shift("a", self.alex)
        self.apply("publishSchedule")
        ack = Acknowledgement.objects.get(shift_id="a", employee=self.alex)
        self.apply("respondAcknowledgement", {"id": ack.pk, "next": "Cannot work"}, self.alex)
        self.assertEqual(self.snapshot(self.lee)["shifts"][0]["status"], "Open")
        self.apply("assignStaffToOpenShift", {"shiftId": "a", "staffId": self.lee.pk}, self.lee)
        self.assertFalse(self.snapshot(self.alex)["shifts"])
        self.assertEqual(self.snapshot(self.lee)["shifts"][0]["employeeId"], self.lee.pk)
        self.assertEqual(Shift.objects.get(pk="a").employee, self.lee)

    def test_open_claim_rejects_unpublished_edits(self):
        open_shift = self.shift("open", dayIndex=1)
        self.apply("publishSchedule")
        self.apply("upsertShift", {"s": {**open_shift, "start": "10:00"}})
        with self.assertRaisesMessage(ValidationError, "pending edits"):
            self.apply("assignStaffToOpenShift", {"shiftId": "open", "staffId": self.lee.pk}, self.lee)

    def test_copy_template_and_delete_publish(self):
        self.shift("a", self.alex)
        self.apply("copyDepartmentToDepartment", {"source": "Member Services", "target": "Facility Operations"})
        self.assertIsNone(Shift.objects.get(department="Facility Operations").employee_id)
        self.apply("copyShiftsToDay", {"shiftIds": ["a"], "targetDayIndex": 2})
        tpl = self.apply("saveScheduleTemplate", {"name": "Opening week"})
        other = self.week + timedelta(weeks=2)
        self.apply("applyScheduleTemplate", {"templateId": tpl}, week=other)
        self.assertEqual(len(self.snapshot(week=other)["shifts"]), 3)
        self.apply("publishSchedule")
        self.apply("deleteShift", {"id": "a"})
        self.assertTrue(any(row["id"] == "a" for row in self.snapshot(self.alex)["shifts"]))
        self.apply("publishSchedule")
        self.assertFalse(Shift.objects.filter(pk="a").exists())

    def test_bulk_changes_and_employee_privacy(self):
        self.shift("a", self.alex)
        self.shift("b", self.lee, dayIndex=1)
        with self.assertRaises(ValidationError):
            self.apply("bulkDeleteShifts", {"ids": ["a", "missing"]})
        self.assertEqual(Shift.objects.count(), 2)
        with self.assertRaises(PermissionDenied):
            self.apply("upsertShift", {"s": {}}, self.alex)
        self.apply("publishSchedule")
        me = self.snapshot(self.alex)
        self.assertEqual([row["id"] for row in me["shifts"]], ["a"])
        self.assertEqual([row["id"] for row in me["publishedShifts"]], ["a"])
        self.assertFalse(me["recommendations"])
        self.assertEqual(me["shifts"][0]["cost"], 0)

    def test_roster_cell_move_preserves_shift_details_until_new_assignment_is_published(self):
        self.lee.department = "Facility Operations"
        self.lee.save(update_fields=["department"])
        self.shift("desk", self.alex, start="8:15 AM", end="12:45 PM", area="Lobby",
                   notes="Prepare the arrivals list.", recurring={"frequency": "Weekly", "weeks": 2},
                   **{"break": "15 minutes, paid"})
        # A stored labor estimate can differ from the current default for that role.
        Shift.objects.filter(pk="desk").update(hourly_rate="29.50")
        template = ChecklistTemplate.objects.create(name="Opening", items=[])
        checklist = ChecklistInstance.objects.create(shift_id="desk", template=template, template_name=template.name)
        self.apply("publishSchedule")
        before, = self.snapshot()["shifts"]

        self.apply("bulkUpdateShifts", {"ids": ["desk"], "patch": {"employeeId": self.lee.pk, "dayIndex": 4}})
        expected = {**before, "employeeId": self.lee.pk, "dayIndex": 4,
                    "date": (self.week + timedelta(days=4)).isoformat()}
        draft = self.snapshot()
        self.assertEqual(draft["scheduleStatus"], "Draft")
        self.assertEqual(draft["shifts"], [expected])
        self.assertEqual(draft["publishedShifts"], [before])
        self.assertEqual(self.snapshot(self.alex)["shifts"][0]["checklistInstanceId"], checklist.pk)
        self.assertEqual(self.snapshot(self.lee)["shifts"], [])
        self.assertEqual(self.snapshot(week=self.week + timedelta(weeks=1))["shifts"][0]["employeeId"], self.alex.pk)

        self.apply("publishSchedule")
        self.assertEqual(self.snapshot(self.alex)["shifts"], [])
        self.assertEqual(self.snapshot(self.lee)["shifts"], [{**expected, "cost": 0}])
        self.assertTrue(Acknowledgement.objects.filter(shift_id="desk", employee=self.lee, status="Pending").exists())

    def test_roster_can_assign_and_reopen_shift_with_employee_and_day_changed_together(self):
        self.shift("coverage", dayIndex=6)
        self.apply("publishSchedule")
        assign = {"ids": ["coverage"], "patch": {"employeeId": self.lee.pk, "dayIndex": 1}}
        with self.assertRaises(PermissionDenied):
            self.apply("bulkUpdateShifts", assign, self.lee)
        with self.assertRaises(Staff.DoesNotExist):
            self.apply("bulkUpdateShifts", {"ids": ["coverage"], "patch": {"employeeId": "missing", "dayIndex": 1}})
        self.alex.active = False
        self.alex.save(update_fields=["active"])
        with self.assertRaises(Staff.DoesNotExist):
            self.apply("bulkUpdateShifts", {"ids": ["coverage"], "patch": {"employeeId": self.alex.pk, "dayIndex": 1}})
        self.alex.active = True
        self.alex.save(update_fields=["active"])
        with self.assertRaises(ValidationError):
            self.apply("bulkUpdateShifts", {"ids": ["coverage"], "patch": {"employeeId": self.lee.pk, "dayIndex": 7}})
        original, = self.snapshot()["shifts"]
        self.assertEqual((original["dayIndex"], original["employeeId"], original["status"]), (6, None, "Open"))

        self.apply("bulkUpdateShifts", assign)
        assigned, = self.snapshot()["shifts"]
        self.assertEqual((assigned["dayIndex"], assigned["employeeId"], assigned["status"]), (1, self.lee.pk, "Scheduled"))
        self.assertEqual(self.snapshot(self.alex)["shifts"][0]["status"], "Open")
        self.apply("publishSchedule")
        self.apply("bulkUpdateShifts", {"ids": ["coverage"], "patch": {"employeeId": self.alex.pk, "dayIndex": 1}})
        moved, = self.snapshot()["shifts"]
        self.assertEqual((moved["dayIndex"], moved["employeeId"]), (1, self.alex.pk))
        self.assertEqual(self.snapshot(self.lee)["shifts"][0]["employeeId"], self.lee.pk)
        self.apply("bulkUpdateShifts", {"ids": ["coverage"], "patch": {"employeeId": None, "dayIndex": 2}})
        self.assertFalse(self.snapshot(self.alex)["shifts"])
        self.apply("publishSchedule")
        reopened, = self.snapshot(self.alex)["shifts"]
        self.assertEqual((reopened["id"], reopened["dayIndex"], reopened["employeeId"], reopened["status"]),
                         ("coverage", 2, None, "Open"))
