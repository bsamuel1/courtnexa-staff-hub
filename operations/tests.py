from datetime import date, time, timedelta

from django.core.exceptions import PermissionDenied, ValidationError
from django.db import IntegrityError
from django.test import TestCase
from django.utils import timezone

from core.models import Staff
from scheduling.models import PublishedShift, Shift

from .commands import execute
from .models import ChecklistInstance, ChecklistTemplate, Task, TaskNotification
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

    def test_shared_completion_and_reopening_recompute_bucket_for_every_assignee(self):
        due = (timezone.localdate() - timedelta(days=2)).isoformat()
        task = self.command("addTask", task={"title": "Call supplier", "assigneeIds": [self.employee.pk, self.peer.pk],
                                            "dueDate": due})
        self.command("setTaskState", self.employee, id=task, state="Done")
        for person in (self.manager, self.employee, self.peer):
            completed = state(person, self.week, person.manages_hub)["tasks"][0]
            self.assertEqual(completed["bucket"], "Completed")
            self.assertEqual(set(completed["assigneeIds"]), {self.employee.pk, self.peer.pk})
            self.assertNotIn("overdueDays", completed)
        self.command("setTaskState", self.peer, id=task, state="Blocked")
        reopened = state(self.employee, self.week, False)["tasks"][0]
        self.assertEqual((reopened["bucket"], reopened["overdueDays"]), ("Overdue", 2))

    def test_undated_today_and_future_tasks_have_distinct_buckets(self):
        today = timezone.localdate()
        for due, bucket in ((None, "Inbox"), (today.isoformat(), "Today"), ((today + timedelta(days=1)).isoformat(), "Upcoming")):
            task = self.command("addTask", task={"title": bucket, "dueDate": due})
            self.assertEqual(Task.objects.get(pk=task).due_date, date.fromisoformat(due) if due else None)
        tasks = state(self.manager, self.week, True)["tasks"]
        self.assertEqual({row["title"]: row["bucket"] for row in tasks},
                         {"Inbox": "Inbox", "Today": "Today", "Upcoming": "Upcoming"})
        self.assertTrue(all("category" not in row for row in tasks))

    def test_snapshots_order_visible_tasks_by_due_date_then_newest_then_id(self):
        today = timezone.localdate()
        now = timezone.now()
        older = now - timedelta(hours=1)
        tomorrow = today + timedelta(days=1)
        for task_id, due, created, status, assignee in (
            ("undated", None, now, "To Do", self.employee),
            ("b-today", today, now, "Blocked", self.employee),
            ("future", tomorrow, now, "In Progress", self.employee),
            ("peer-only", today, older, "To Do", self.peer),
            ("old-today", today, older, "To Do", self.employee),
            ("a-today", today, now, "Done", self.employee),
            ("past-done", today - timedelta(days=1), older, "Done", self.employee),
        ):
            task = Task.objects.create(pk=task_id, title=task_id, due_date=due, created_at=created, state=status)
            task.assignees.add(assignee)

        for actor, expected_ids in (
            (self.manager, ["past-done", "a-today", "b-today", "old-today", "peer-only", "future", "undated"]),
            (self.employee, ["past-done", "a-today", "b-today", "old-today", "future", "undated"]),
            (self.peer, ["peer-only"]),
        ):
            with self.subTest(role=actor.role, actor=actor.pk):
                result = state(actor, self.week, actor.manages_hub)["tasks"]
                self.assertEqual([row["id"] for row in result], expected_ids)

    def test_assignment_notifications_are_private_and_retries_do_not_repeat_them(self):
        task = self.command("addTask", task={"title": "Check court", "assigneeIds": [self.employee.pk, self.employee.pk]})
        self.assertEqual(TaskNotification.objects.filter(task_id=task).count(), 1)
        self.assertEqual(state(self.manager, self.week, True)["taskNotifications"], [])
        self.assertEqual(state(self.peer, self.week, False)["tasks"], [])
        with self.assertRaises(PermissionDenied):
            self.command("setTaskState", self.peer, id=task, state="Done")
        notice = state(self.employee, self.week, False)["taskNotifications"][0]
        self.assertEqual((notice["recipientId"], notice["actorId"], notice["title"], notice["kind"]),
                         (self.employee.pk, self.manager.pk, "Check court", "assigned"))
        with self.assertRaises(TaskNotification.DoesNotExist):
            self.command("markTaskNotificationRead", self.manager, id=notice["id"])
        self.assertFalse(TaskNotification.objects.get(pk=notice["id"]).read)
        self.command("markTaskNotificationRead", self.employee, id=notice["id"])
        self.command("markTaskNotificationRead", self.employee, id=notice["id"])
        self.assertTrue(state(self.employee, self.week, False)["taskNotifications"][0]["read"])

        for _ in range(2):
            self.command("updateTask", id=task, patch={"title": "Check both courts", "assigneeIds": [self.peer.pk, self.employee.pk]})
        peer_notices = state(self.peer, self.week, False)["taskNotifications"]
        self.assertEqual([(n["kind"], n["title"]) for n in peer_notices], [("reassigned", "Check both courts")])
        self.assertEqual(TaskNotification.objects.filter(recipient=self.employee).count(), 1)
        self.command("updateTask", id=task, patch={"assigneeIds": [self.peer.pk]})
        self.assertEqual(state(self.employee, self.week, False)["tasks"], [])
        self.command("updateTask", id=task, patch={"assigneeIds": [self.employee.pk]})
        self.assertEqual(TaskNotification.objects.filter(recipient=self.employee, read=False).count(), 1)

    def test_invalid_assignments_roll_back_the_edit_and_duplicate_create_preserves_original(self):
        task = self.command("addTask", task={"id": "test-key", "title": "Check courts", "assigneeIds": [self.peer.pk]})
        self.assertEqual(task, "test-key")
        with self.assertRaises(ValidationError):
            self.command("updateTask", id=task, patch={"title": "Bad edit", "assigneeIds": [self.employee.pk, "missing"]})
        with self.assertRaises(IntegrityError):
            self.command("addTask", task={"id": "test-key", "title": "Different task", "assigneeIds": []})
        record = Task.objects.get(pk=task)
        self.assertEqual(record.title, "Check courts")
        self.assertEqual(list(record.assignees.all()), [self.peer])
        self.assertEqual(TaskNotification.objects.count(), 1)

    def test_singular_assignment_inputs_are_rejected(self):
        legacy = {"title": "Call supplier", "assigneeId": self.employee.pk}
        with self.assertRaisesMessage(ValidationError, "Use assigneeIds"):
            self.command("addTask", task=legacy)
        task = self.command("addTask", task={"title": "Call supplier"})
        with self.assertRaisesMessage(ValidationError, "Use assigneeIds"):
            self.command("updateTask", id=task, patch=legacy)
        with self.assertRaisesMessage(ValidationError, "Use assigneeIds"):
            self.command("createTaskFromChecklistIssue", assigneeId=self.employee.pk)
        self.assertEqual(Task.objects.count(), 1)
        self.assertFalse(TaskNotification.objects.exists())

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
        task = self.command("createTaskFromChecklistIssue", **args, assigneeIds=[self.employee.pk])
        self.assertEqual(self.command("createTaskFromChecklistIssue", **args, assigneeIds=[self.employee.pk]), task)
        record = Task.objects.get(pk=task)
        self.assertEqual(record.detail, "Latch sticks")
        self.assertEqual(record.shift_id, self.shift.pk)
        self.assertEqual(list(record.assignees.all()), [self.employee])
        self.assertEqual(TaskNotification.objects.filter(recipient=self.employee, task=record).count(), 1)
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
            self.command("addTask")
        with self.assertRaises(ValidationError):
            self.command("addTask", task={"title": "  "})
