# Integrating the Staff Hub

This reference application operates one club per database. The browser workspace serves club managers and admins. The Django API also exposes employee-scoped reads and commands for a live staff client. The live application's identity provider, table names, tenant boundaries, job roles and rates are open integration decisions.

## Where responsibilities live

| Package | Owns | Live integration point |
| --- | --- | --- |
| `core` | Signed-in employee, staff directory, invitations, access checks, manager notes, revision and activity | Map the authenticated user to an active club staff membership. Replace role/department choices with club definitions. |
| `scheduling` | Dated shifts, draft and published views, recurring instances, time off, trades, claims, acknowledgements and schedule templates | Map external staff and shift IDs. Preserve publication and assignment changes as atomic operations. |
| `operations` | Tasks and assignees, logbook and comments, checklist templates and per-shift item snapshots | Adapt to live task/incident tables while keeping the source link and completion state. |
| `frontend/src/staffHub/data/StaffHubContext.tsx` | Shared frontend state, command submission, revision conflicts and refresh | Keep the response fields stable or translate in this adapter. |
| `core/views.py` | Session, authorized state projection, command gateway and error mapping | Bind HTTP to the live identity and club context. |

A staff record has a stable string identifier and an optional link to a Django auth user. Active Admin and Manager users open the manager workspace. Staff and Trainer accounts can establish Django sessions for a staff client and use the employee API. A manager can request the employee projection for their own account with `view=employee`. Only Admin can grant Admin or change an Admin profile. Employee responses include colleague names and basic work details for a trade picker. Contact information, private notes, invite links and scheduling recommendations require the appropriate scope.

## HTTP contract

The browser uses same-origin Django sessions. Read the `csrftoken` cookie and include `X-CSRFToken` on a JSON command. Dates use `YYYY-MM-DD`. The API normalizes the selected date to its Monday in the club time zone.

| Method and path | Request | Result |
| --- | --- | --- |
| GET `/api/v1/session/` | Current session | `authenticated`, `staffId`, `name`, `manager`, `timeZone` |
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
| Scheduling | `upsertShift`, `deleteShift`, `moveShiftToCell`, `swapShiftEmployees`, `duplicateShift`, `bulkUpdateShifts`, `bulkDeleteShifts`, `copyShiftsToDay`, `copyDepartmentToDepartment`, `assignStaffToOpenShift` |
| Publication and reuse | `saveScheduleTemplate`, `applyScheduleTemplate`, `publishSchedule`, `unpublishSchedule`, `respondAcknowledgement` |
| Leave and trades | `addTimeOffRequest`, `decideTimeOff`, `proposeTrade`, `decideTrade`, `approveTrade` |
| Tasks | `addTask`, `updateTask`, `setTaskState` |
| Logbook | `addLogbookEntry`, `updateLogbookEntry`, `addLogbookComment`, `convertLogbookToTask` |
| Checklists | `addChecklistTemplate`, `updateChecklistTemplate`, `deleteChecklistTemplate`, `attachChecklistToShift`, `removeChecklistFromShift`, `toggleChecklistItem`, `flagChecklistIssue`, `createLogbookFromChecklistIssue`, `createTaskFromChecklistIssue` |

The manager UI calls these endpoints through `frontend/src/staffHub/data/StaffHubContext.tsx`. A staff client can fetch `GET /api/v1/hub/?view=employee` and submit commands with the returned revision and its own session. The scoped response contains published assignments, open shifts, leave and trade requests, acknowledgements and assigned work. To respond to a schedule change, send `respondAcknowledgement` with `{"id": "<acknowledgement ID>", "next": "Acknowledged"}` or `"Cannot work"` as the response. Domain command handlers validate the payload and enforce ownership. The cross-role workflow tests exercise staff actions over HTTP. [Workflow tests](../operations/test_integration.py)

## Mapping the schema

1. Establish a club-scoped identity mapping. Every selection and write in the integrated backend should carry the resolved club, including colleague lookup, approvals and employee reads. Scope the revision and any uniqueness constraints by club. Replace the local enrollment flow with the live invitation provider if needed.
2. Map the roster, departments and role permissions. The reference keeps recurring availability preferences, explicit unavailability and certifications on the staff profile. Private manager notes are separate rows.
3. Map each shift to a calendar date, local start/end time, assignee, department, role, location and rate. Preserve the employee-visible version across draft edits. A recurring series creates dated shifts grouped by a series ID. A template is a reusable week pattern. A published shift grants access to the matching checklist instance.
4. Preserve relationships when mapping operations. A logbook entry can produce one linked task. A flagged checklist item can produce a linked task and a linked logbook entry. Templates can be retired and retain historical checklist instances. Each instance keeps the labels and completion state that were in use when it was attached.
5. Connect the manager **Notifications** panel to the selected week's schedule confirmations. The reference derives these from acknowledgement records created at publication and updated by the assigned employee. Email, SMS and push delivery would require separate integrations.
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
