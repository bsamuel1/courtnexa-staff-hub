# Integrating the Staff Hub

This reference application operates one club per database. Managers and admins use the club workspace at `/`. Staff and trainers use the staff app at `/employee/` for their published schedules, open shifts, shared tasks, checklists and notifications. Both workspaces use the same Django API. The live application's identity provider, table names, tenant boundaries, job roles and rates are open integration decisions.

## Where responsibilities live

| Package | Owns | Live integration point |
| --- | --- | --- |
| `core` | Signed-in employee, staff directory, invitations, access checks, manager notes, revision and activity | Map the authenticated user to an active club staff membership. Replace role/department choices with club definitions. |
| `scheduling` | Dated shifts, draft and published views, recurring instances, open-shift claims, acknowledgements and schedule templates | Map external staff and shift IDs. Preserve publication and assignment changes as atomic operations. |
| `operations` | Shared tasks, assignee memberships, personal task notifications, checklist templates and per-shift item snapshots | Map assignees to club staff and keep completion on the shared task. |
| `frontend/src/staffHub/data/StaffHubContext.tsx` | Shared frontend state, command submission, revision conflicts and refresh | Keep the response fields stable or translate in this adapter. |
| `core/views.py` | Session, authorized state projection, command gateway and error mapping | Bind HTTP to the live identity and club context. |

A staff record has a stable string identifier and an optional link to a Django auth user. On sign-in, Django resolves the active membership and routes Staff and Trainer accounts from `/` to `/employee/`. The staff app route requires one of those two roles. Manager and Admin accounts use `/`. At the API layer, a manager may request `view=employee` to see the narrower projection for their own identity. The browser role check still applies to `/employee/`.

In the manager header, **Manage & Invite Staff** opens the staff list. A manager can select a name to open its profile or select **Invite staff** to start an invitation. Submitting the form creates an account and opens its profile. The manager copies the expiring enrollment link and shares it with the invitee, who sets their password. Only an Admin can grant Admin or change an Admin profile. Private manager notes, other people's contact information, invitation links and scheduling recommendations require manager permissions within the relevant scope.

## HTTP contract

The browser uses same-origin Django sessions. Read the `csrftoken` cookie and include `X-CSRFToken` on a JSON command. Dates use `YYYY-MM-DD`. The API normalizes the selected date to its Monday in the club time zone.

| Method and path | Request | Result |
| --- | --- | --- |
| GET `/` | Signed-in account | Manager workspace for Admin/Manager, redirect to `/employee/` for Staff/Trainer |
| GET `/employee/` | Active Staff or Trainer account | Staff workspace for the signed-in person |
| GET `/api/v1/session/` | Current session | `authenticated`, `staffId`, `name`, `manager`, `timeZone` |
| GET `/api/v1/revision/` | Current session | Current club revision, used to refresh visible lists after another person makes a change |
| GET `/api/v1/hub/` | Optional `week` and `view=manager\|employee` | `week`, `revision`, roster, authorized schedule and operations collections |
| GET `/api/v1/recommendations/` | Manager session, week, department, role, dayIndex, start, end and optional shiftId | Ranked staff suggestions for a proposed shift |
| POST `/api/v1/commands/` | `name`, `payload`, `week`, `revision`, optional `view` | `result` (created ID where applicable) and refreshed `state` |
| GET and POST `/accounts/login/` | Email and password with CSRF | Django session, followed by app redirect |
| POST `/accounts/logout/` | Form with CSRF token | Session closed |
| GET and POST `/accounts/activate/<uid>/<token>/` | Private invitation URL, followed by password form | New staff account activated |

For example, a staff client can complete an assigned task with this command.

```json
{
  "week": "2026-11-30",
  "view": "employee",
  "revision": 8,
  "name": "setTaskState",
  "payload": {"id": "t5", "state": "Done"}
}
```

Use the revision from the current snapshot. The command, audit entry and revision increment commit together. Validation failure rolls them back. A stale revision returns HTTP 409 with the latest authorized state. Refresh and re-evaluate the intended change before resubmitting. Validation errors return 400, an unauthenticated session 401, a forbidden action 403 and a missing record 404. The client queues rapid edits, refreshes on focus and periodically reloads visible data.

### Command families

| Workflow | Commands |
| --- | --- |
| Directory | `addStaff`, `updateStaff`, `addManagerNote` |
| Staff profile | `updateMyAvailability` replaces the signed-in staff member’s recurring weekly availability |
| Draft scheduling (manager) | `upsertShift`, `deleteShift`, `moveShiftToCell`, `swapShiftEmployees`, `duplicateShift`, `bulkUpdateShifts`, `bulkDeleteShifts`, `copyShiftsToDay`, `copyDepartmentToDepartment` |
| Publication and reuse (manager) | `saveScheduleTemplate`, `applyScheduleTemplate`, `publishSchedule`, `unpublishSchedule` |
| Open shifts and confirmations | `assignStaffToOpenShift` for manager assignment or employee self-claim, `respondAcknowledgement` for the assigned person's decision |
| Tasks | `addTask`, `updateTask`, `setTaskState`, `markTaskNotificationRead` |
| Checklists | `addChecklistTemplate`, `updateChecklistTemplate`, `deleteChecklistTemplate`, `attachChecklistToShift`, `removeChecklistFromShift`, `toggleChecklistItem`, `flagChecklistIssue`, `createTaskFromChecklistIssue` |

The staff app can fetch `GET /api/v1/hub/?view=employee` and submit commands with the returned revision and its own session. This projection includes the employee's published assignments and checklists, published open shifts, acknowledgements, assigned tasks and task notifications. To confirm a schedule change, send `respondAcknowledgement` with `{"id": "<acknowledgement ID>", "next": "Acknowledged"}`. Use `"Cannot work"` to release the published assignment for coverage. Domain command handlers validate the payload and enforce ownership. The cross-role workflow tests exercise staff actions over HTTP. [Workflow tests](../operations/test_integration.py)

From **Profile**, staff can submit `updateMyAvailability` with a payload such as `{"availability":[{"dayOfWeek":1,"start":"9:00 AM","end":"1:00 PM"}]}`. Sunday is 0 and Saturday is 6. Times are local to the club. The array contains all weekly windows, including multiple windows per day. An empty array clears the recorded hours. Django resolves the employee from the session. Manager profiles and shift recommendations read the same availability field. Explicit blocked hours are managed separately and take precedence in scheduling.

## Task assignments and completion

A manager can create a task with `{"task":{"title":"Inspect court lights","assigneeIds":["ep","nc"],"dueDate":"2026-12-03"}}`. To change membership, send `updateTask` with `{"id":"<task ID>","patch":{"assigneeIds":["ep","sj"]}}`. The array is the full desired set. Leave the field out of unrelated edits or supply an empty array to unassign everyone.

Each added recipient gets an in-app notification in the same transaction. In the example, Sarah receives the new notification, Emily keeps her assignment and Nina loses access through her personal list. A recipient can mark a notification as read using its ID. This private read receipt can be retried and preserves the club revision so another user can finish an open edit. Notifications are private to the recipient, including when that person is a manager.

Managers can complete any team task. Each assignee can complete or reopen a task on behalf of everyone. The Tasks screen opens in **All Tasks**. It includes completed work and respects the current assignee filter. The API returns tasks in ascending due-date order, with undated tasks last. For a shared due date, newer tasks appear first, with the task ID breaking any remaining tie.

The club time zone determines the **Overdue**, **Today** and **Upcoming** views for unfinished work. **Completed** shows finished work. The existing per-task API value `bucket: "Inbox"` identifies unfinished tasks without a due date. These appear in **All Tasks**.

## Mapping the schema

1. Establish a club-scoped identity mapping. Every selection and write in the integrated backend should carry the resolved club, including colleague lookup, approvals and employee reads. Scope the revision and any uniqueness constraints by club. Replace the local enrollment flow with the live invitation provider if needed.
2. Map the roster, departments and role permissions. The reference keeps recurring availability preferences, explicit unavailability and certifications on the staff profile. Private manager notes are separate rows.
3. Map each shift to a calendar date, local start/end time, assignee, department, role, location and rate. Preserve the employee-visible version across draft edits. A recurring series creates dated shifts grouped by a series ID. A template is a reusable week pattern. A published shift grants access to the matching checklist instance.
4. Preserve the many-to-many task/staff relationship. A flagged checklist item can produce one linked task with multiple assignees. Templates can be retired and retain historical checklist instances. Each instance keeps the labels and completion state that were in use when it was attached.
5. Connect **Notifications** to the signed-in recipient’s persisted task notifications. Managers also see the selected week’s schedule confirmations. External channels can consume the assignment event after the transaction commits.
6. Run the existing tests against the live adapter using both manager and employee accounts. In particular, retain the draft/publication boundary, stale revision protection, conflict checks, ownership checks and duplicate-resistant escalation.

## Local configuration

| Setting | Default | Purpose |
| --- | --- | --- |
| `STAFF_HUB_DB` | `staffhub.sqlite3` | Path to this instance's SQLite database |
| `CLUB_TIME_ZONE` | `America/Edmonton` | Calgary club calendar and reporting |
| `DJANGO_DEBUG` | `1` | Local development. Set to `0` behind a production HTTPS host. |
| `DJANGO_SECRET_KEY` | Random ignored local file in development | Required with debug disabled |
| `DJANGO_ALLOWED_HOSTS` | Loopback hosts | Allowed hostnames, comma-separated |

For a deployment build, compile the frontend, then run `manage.py collectstatic --noinput` for WhiteNoise to serve the hashed JS and CSS. Use an application server with `config.wsgi:application`. Set up the live database driver, schema mapping, HTTPS and domain settings in the target environment.
