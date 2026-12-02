# Scheduling integration

`commands.execute(name, payload, actor, week, manager)` applies a single command and returns its created ID when applicable. The HTTP adapter authenticates the actor, checks the requested scope and revision, and records the activity in the same transaction. `selectors.state(actor, week, manager)` builds the response for the manager workspace at `/` and the staff app at `/employee/`. An API client can also request the signed-in person's employee-scoped schedule. All weeks begin on a Monday in the club's timezone.

## Records to map

| Reference model | Responsibility in the live integration |
| --- | --- |
| `Shift` | Working assignment for one date, including unassigned coverage. Weekly recurrences have a shared group ID and one row per occurrence. Editing one occurrence changes that occurrence only. |
| `ScheduleWeek`, `PublishedShift` | The manager works on a weekly draft. Publishing copies each changed shift into an employee-visible snapshot. A draft deletion leaves the published version available until the next publication. |
| `Acknowledgement` | New or changed assigned shifts request a response from the current assignee. Reassigning or updating supersedes older pending responses. Repeating an unchanged publication creates no additional requests. |
| `ScheduleTemplate` | Stores the week's shift pattern. Applying appends new shifts at the corresponding weekdays in the selected week. Inactive assignees are released as open coverage. |

## Roster grid

The manager grid has a row for each staff member and an **Open shifts** row for unassigned work. Week view shows Monday through Sunday. Day view shows the selected date. Each cell contains every draft shift whose `employeeId` and `dayIndex` match the row and column. Cards show the shift role and local times using a 24-hour clock.

Dropping a card into a cell sends one `bulkUpdateShifts` command with the shift ID, target employee ID and target day index. With the manager session, send the week and revision from the current snapshot. This example moves `sh-1` to Emily's Friday cell.

```json
{
  "name": "bulkUpdateShifts",
  "payload": {"ids": ["sh-1"], "patch": {"employeeId": "ep", "dayIndex": 4}},
  "week": "2026-12-28",
  "revision": 8
}
```

`dayIndex` runs from 0 (Monday) to 6 (Sunday). The example resolves to Friday, January 1, 2027. Use `"employeeId": null` for the **Open shifts** row. The server updates the date and assignee together on the existing shift. The shift retains its department, role, time, stored labor rate and checklist link. A recurring shift moves one dated occurrence. Dropping a card directly onto another card invokes `swapShiftEmployees`, which exchanges their draft assignees and keeps each shift on its date.

Publication makes the new assignment and date visible in the staff app. Until then, an employee who previously held the shift still sees its last published version and its published checklist.

## Publication and employee actions

- Explicit blocked availability, inactive staff and overlapping assignments prevent publication. Positive availability windows and preferred hours rank candidates in the scheduling UI. Back-to-back shifts are allowed.
- All shift times are local wall-clock times. The editor supports same-day shifts with a strictly later end time. The reference estimates gross shift hours and labor cost from those times. The break description remains informational. Replace the role/department rates in `rules.py` when mapping to an existing payroll system.
- The staff app shows published snapshots for the person's own shifts and open shifts. A manager can move a shift, reassign it or swap assignees between two draft shifts. Employees receive the updated assignments when the manager publishes.
- A claim requires an open published shift in the employee's department. The server checks availability, the current draft and published overlaps. A successful claim assigns both the draft and published shift in one transaction.
- In the staff app's shift details, **Confirm change** records `Acknowledged`. **I cannot work this change** records `Cannot work`, reopens the published shift and releases the employee's draft assignment if it still belongs to them. Another eligible employee can then claim the open shift.
- Schedule templates copy assignment patterns. Checklist instances are shift-specific. Publish snapshots capture the attached checklist ID, so a draft replacement reaches the employee only after the next publication.

## Reviewing schedule changes

When integrating the publication preview, group recipients by staff ID. The reference UI groups them by display name, so two employees with the same name can appear as one recipient in the preview. Django sends the confirmation requests to the correct individual accounts.

The manager's state contains `publishDiff` with an entry per added, reassigned, retimed, edited or removed shift. Each summary comes from the same comparison that generates acknowledgement requests. A checklist-only change appears in this review. The manager reviews the selected week's responses through **Notifications** in the Staff Hub header. The staff app uses `respondAcknowledgement` to record the assignee's decision.

Open shifts include ranked candidates under `recommendations[shiftId]`. The editor can preview an unsaved shift with `GET /api/v1/recommendations/?week=2026-12-28&dayIndex=1&department=Member%20Services&role=Concierge&start=09%3A00&end=17%3A00`. The response contains a `candidates` array with staff identity, score, reasons and warnings. An optional `shiftId` excludes the shift being edited from overlap checks.

Hard conflicts exclude candidates. The reference awards 30 points for the department, 25 for the role, up to 20 for stated availability and 10 for remaining weekly capacity. An additional non-overlapping shift on the same day deducts 15 points. If the employee has no preferred hours on file, ranking uses a 25-hour reference target. Current certifications appear in the reasons.

## Mapping to the live backend

Replace the staff identity lookup and model relationships first. Preserve separate draft and published versions, even if the live schema implements them with revisions. Map each template or recurring pattern to individual dated shifts. Retain the command transaction boundary around publication, claims, manager swaps and acknowledgement responses. The HTTP revision check protects against replaying an action from a stale browser view.

The integration checks in `scheduling/tests.py` exercise these guarantees against a real Django database.
