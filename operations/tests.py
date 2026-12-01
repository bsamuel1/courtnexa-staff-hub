from datetime import date, time, timedelta

from django.core.exceptions import PermissionDenied, ValidationError
from django.test import TestCase
from django.utils import timezone

from core.models import Staff
from scheduling.models import PublishedShift, Shift

from .commands import execute
from .models import ChecklistInstance, ChecklistTemplate, LogbookEntry, Task
from .selectors import state


class OperationsWorkflowTests(TestCase):
    week = date(2026, 7, 20)

    @classmethod
    def setUpTestData(cls):
        department = "Member Services"
        cls.manager = Staff.objects.create(name="Manager", role="Manager", department=department, email="boss@example.test")
        cls.employee = Staff.objects.create(name="Desk staff", role="Staff", department=department, email="desk@example.test")
        cls.peer = Staff.objects.create(name="Other staff", role="Staff", department=department, email="peer@example.test")
        cls.shift = Shift.objects.create(employee=cls.employee, date=cls.week, start=time(9), end=time(12),
                                         department=department, role="Front Desk", location="Club", hourly_rate=20)
        cls.template = ChecklistTemplate.objects.create(
            name="Open front desk", department=department, items=[{"id": "unlock", "label": "Unlock main doors"}],
        )

    def command(self, name, actor=None, **payload):
        actor = actor or self.manager
        return execute(name, payload, actor, self.week, actor.manages_hub)

    def test_completion_and_reopening_preserve_queue_and_overdue(self):
        due = (timezone.localdate() - timedelta(days=2)).isoformat()
        task = self.command("addTask", task={"title": "Call supplier", "assigneeId": self.employee.pk,
                                            "dueDate": due, "bucket": "Outbox"})
        self.command("setTaskState", self.employee, id=task, state="Done")
        completed = state(self.employee, self.week, False)["tasks"][0]
        self.assertEqual(completed["bucket"], "Completed")
        self.assertNotIn("overdueDays", completed)
        self.command("setTaskState", self.employee, id=task, state="Blocked")
        reopened = state(self.employee, self.week, False)["tasks"][0]
        self.assertEqual((reopened["bucket"], reopened["overdueDays"]), ("Outbox", 2))
        with self.assertRaises(PermissionDenied):
            self.command("setTaskState", self.peer, id=task, state="Done")
        self.assertEqual(state(self.peer, self.week, False)["tasks"], [])
        with self.assertRaises(ValidationError):
            self.command("updateTask", id=task, patch={"state": "Unknown"})
        self.assertEqual(Task.objects.get(pk=task).state, "Blocked")

    def test_log_handoff_comments_and_one_linked_task(self):
        entry = self.command("addLogbookEntry", entry={"title": "Door latch", "category": "Facility problem",
                                                       "assignedTo": self.employee.pk, "priority": "High",
                                                       "authorId": self.peer.pk})
        self.command("addLogbookComment", self.employee, id=entry, body="Checked the latch.", authorId=self.peer.pk)
        self.command("updateLogbookEntry", self.employee, id=entry, patch={"status": "In Progress"})
        first = self.command("convertLogbookToTask", id=entry)
        self.assertEqual(self.command("convertLogbookToTask", id=entry), first)
        result = state(self.employee, self.week, False)
        self.assertEqual(result["logbook"][0]["authorId"], self.manager.pk)
        self.assertEqual(result["logbook"][0]["comments"][0]["authorId"], self.employee.pk)
        self.assertEqual(result["logbook"][0]["linkedTaskId"], first)
        self.assertEqual(result["tasks"][0]["linkedLogbookId"], entry)
        self.assertEqual(result["tasks"][0]["priority"], "High")
        with self.assertRaises(PermissionDenied):
            self.command("updateLogbookEntry", self.employee, id=entry, patch={"assignedTo": self.peer.pk})
        self.assertEqual(state(self.peer, self.week, False)["logbook"], [])

    def test_checklist_uses_published_version_and_preserves_history(self):
        instance = self.command("attachChecklistToShift", shiftId=self.shift.pk, templateId=self.template.pk)
        self.assertEqual(self.command("attachChecklistToShift", shiftId=self.shift.pk, templateId=self.template.pk), instance)
        args = {"instanceId": instance, "itemId": "unlock"}
        with self.assertRaises(PermissionDenied):
            self.command("toggleChecklistItem", self.employee, **args)
        published = PublishedShift.objects.create(
            shift=self.shift, employee=self.employee, date=self.week, data={"checklistInstanceId": instance},
        )
        self.command("toggleChecklistItem", self.employee, **args, done=True)
        self.command("toggleChecklistItem", self.employee, **args, done=True)
        self.assertIsNotNone(ChecklistInstance.objects.get(pk=instance).completed_at)
        self.command("flagChecklistIssue", self.employee, **args, issue="Latch sticks")
        entry = self.command("createLogbookFromChecklistIssue", **args, category="Facility problem")
        task = self.command("createTaskFromChecklistIssue", **args, assigneeId=self.employee.pk)
        self.assertEqual(self.command("createLogbookFromChecklistIssue", **args, category="Facility problem"), entry)
        self.assertEqual(self.command("createTaskFromChecklistIssue", **args, assigneeId=self.employee.pk), task)
        self.assertEqual(LogbookEntry.objects.get(pk=entry).body, "Latch sticks")
        self.assertEqual(Task.objects.get(pk=task).shift_id, self.shift.pk)
        self.command("updateChecklistTemplate", id=self.template.pk,
                     patch={"items": [{"id": "new", "label": "Inspect front door"}]})
        self.command("removeChecklistFromShift", shiftId=self.shift.pk)
        replacement = self.command("attachChecklistToShift", shiftId=self.shift.pk, templateId=self.template.pk)
        self.assertNotEqual(replacement, instance)
        self.command("deleteChecklistTemplate", id=self.template.pk)
        result = state(self.employee, self.week, False)
        self.assertEqual(result["checklistTemplates"], [])
        self.assertEqual(result["checklistInstances"][0]["items"][0]["label"], "Unlock main doors")
        self.assertEqual(state(self.manager, self.week, True)["checklistInstances"][0]["id"], replacement)
        self.assertEqual(state(self.peer, self.week, False)["checklistInstances"], [])
        self.command("toggleChecklistItem", self.employee, **args, done=False)
        self.assertIsNone(ChecklistInstance.objects.get(pk=instance).completed_at)
        published.data = {"checklistInstanceId": replacement}
        published.save()
        with self.assertRaises(PermissionDenied):
            self.command("toggleChecklistItem", self.employee, **args)

    def test_invalid_templates_are_atomic_and_retired_templates_cannot_be_attached(self):
        with self.assertRaises(ValidationError):
            self.command("updateChecklistTemplate", id=self.template.pk,
                         patch={"name": "Changed", "items": [{"id": "x", "label": "One"}, {"id": "x", "label": "Two"}]})
        self.template.refresh_from_db()
        self.assertEqual(self.template.name, "Open front desk")
        with self.assertRaises(PermissionDenied):
            self.command("deleteChecklistTemplate", self.employee, id=self.template.pk)
        self.command("deleteChecklistTemplate", id=self.template.pk)
        with self.assertRaises(ChecklistTemplate.DoesNotExist):
            self.command("attachChecklistToShift", shiftId=self.shift.pk, templateId=self.template.pk)

    def test_command_names_and_payload_errors_are_distinct(self):
        with self.assertRaises(KeyError):
            self.command("unknownOperation")
        with self.assertRaises(ValidationError):
            self.command("addLogbookEntry")
        with self.assertRaises(ValidationError):
            self.command("addTask", task={"title": "  "})
