# Scheduling integration

`commands.execute(name, payload, actor, week, manager)` applies a single command and returns its created ID when applicable. The HTTP adapter authenticates the actor, checks the requested scope and revision, and records the activity in the same transaction. `selectors.state(actor, week, manager)` builds the response for the manager workspace at `/` and the staff app at `/employee/`. An API client can also request the signed-in person's employee-scoped schedule. All weeks begin on a Monday in the club's timezone.

## Records to map

| Reference model | Responsibility in the live integration |
| --- | --- |
| `Shift` | Working assignment for one date, including unassigned coverage. Weekly recurrences have a shared group ID and one row per occurrence. Editing one occurrence changes that occurrence only. |
| `ScheduleWeek`, `PublishedShift` | The manager works on a weekly draft. Publishing copies each changed shift into an employee-visible snapshot. A draft deletion leaves the published version available until the next publication. |
| `Acknowledgement` | New or changed assigned shifts request a response from the current assignee. Reassigning or updating supersedes older pending responses. Repeating an unchanged publication creates no additional requests. |
| `TimeOff`, `TimeOffDay` | The request groups chosen dates and records a manager decision. Approved days block the employee from being assigned on those dates. |
| `ScheduleTemplate` | Stores the week's shift pattern. Applying appends new shifts at the corresponding weekdays in the selected week. Inactive assignees are released as open coverage. |

## Publication and employee actions

- Explicit blocked availability, approved time off, inactive staff and overlapping assignments prevent publication. Positive availability windows and preferred hours rank candidates in the scheduling UI. Back-to-back shifts are allowed.
- All shift times are local wall-clock times. The editor supports same-day shifts with a strictly later end time. The reference estimates gross shift hours and labor cost from those times. The break description remains informational. Replace the role/department rates in `rules.py` when mapping to an existing payroll system.
- The staff app shows published snapshots for the person's own shifts and open shifts. A manager can move a shift, reassign it or swap assignees between two draft shifts. Employees receive the updated assignments when the manager publishes.
- A claim requires an open published shift in the employee's department. The server checks availability, accepted leave, current draft, and published overlaps. A successful claim assigns both the draft and published shift in one transaction.
- In the staff app's shift details, **Confirm change** records `Acknowledged`. **I cannot work this change** records `Cannot work`, reopens the published shift and releases the employee's draft assignment if it still belongs to them. Another eligible employee can then claim the open shift. **Request time off** submits a PTO or unpaid leave request for selected dates. A manager reviews the request in Scheduling.
- Schedule templates copy assignment patterns. Checklist instances are shift-specific. Publish snapshots capture the attached checklist ID, so a draft replacement reaches the employee only after the next publication.

## Reviewing schedule changes

The manager's state contains `publishDiff` with an entry per added, reassigned, retimed, edited or removed shift. Each summary comes from the same comparison that generates acknowledgement requests. A checklist-only change appears in this review. The manager reviews the selected week's responses through **Notifications** in the Staff Hub header. The staff app uses `respondAcknowledgement` to record the assignee's decision.

Open shifts include ranked candidates under `recommendations[shiftId]`. The editor can preview an unsaved shift with `GET /api/v1/recommendations/?week=2026-12-28&dayIndex=1&department=Member%20Services&role=Concierge&start=09%3A00&end=17%3A00`. The response contains a `candidates` array with staff identity, score, reasons and warnings. An optional `shiftId` excludes the shift being edited from overlap checks.

Hard conflicts exclude candidates. The reference awards 30 points for the department, 25 for the role, up to 20 for stated availability and 10 for remaining weekly capacity. An additional non-overlapping shift on the same day deducts 15 points. If the employee has no preferred hours on file, ranking uses a 25-hour reference target. Current certifications appear in the reasons.

## Mapping to the live backend

Replace the staff identity lookup and model relationships first. Preserve separate draft and published versions, even if the live schema implements them with revisions. Map each template or recurring pattern to individual dated shifts. Retain the command transaction boundary around publication, claims, manager swaps, leave decisions and acknowledgement responses. The HTTP revision check protects against replaying an action from a stale browser view.

The integration checks in `scheduling/tests.py` exercise these guarantees against a real Django database.
