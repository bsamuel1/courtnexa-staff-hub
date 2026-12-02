# CourtNexa Staff Hub tickets

These tickets describe what a manager or staff member should be able to do. Each checkbox is a behavior to verify when bringing the reference app into the live club system.

| Area | Tickets | What to check |
| --- | --- | --- |
| [Access and manager workspace](#access-and-manager-workspace) | HUB-01–06 | Sign-in, navigation, profiles, private data and account activation |
| [Manager scheduling](#manager-scheduling) | SCH-01–12 | Build a roster, resolve conflicts and publish a week |
| [Staff app and notifications](#staff-app-and-notifications) | STF-01–09 | Find shifts, respond to changes, claim open work and edit available hours |
| [Shared tasks](#shared-tasks) | TSK-01–06 | Assign, find, notify, complete and reopen work |
| [Shift checklists](#shift-checklists) | CHK-01–06 | Reuse a checklist, track progress and turn an issue into a task |
| [Follow-up from the review](#follow-up-from-the-review) | FIX-01 | Correct the publish preview when two staff share a name |
| [Live backend handoff](#live-backend-handoff) | INT-01–02 | Map the records and test a complete journey using both roles |

**Current scope.** The manager starts in Scheduling. The staff app has Schedule, Tasks and Profile. Retired features include Overview, Logbook, the standalone Manage Staff page, admin preview of the employee app, shift trades, time-off requests and calendar export. Tasks use one shared view in place of the old department pages, Inbox and Outbox. The manager’s roster swap is a draft scheduling action. Staff see shift confirmations in Notifications.

## Access and manager workspace

### HUB-01 · Sign in to the right workspace

A club employee can sign in with their email and password and land in the right app.

- [ ] An active Admin or Manager lands on **Scheduling** at `/`. An active Staff member or Trainer lands on **My Schedule** at `/employee/`.
- [ ] An inactive account or an account without an active staff profile cannot use the hub. An unsigned visitor is prompted to sign in.
- [ ] Signing out ends the session. Managers sign out from the header. Staff sign out at the bottom of **Profile**.

### HUB-02 · Keep the manager header and tabs simple

A manager can move between **Scheduling**, **Tasks**, and **Checklists**.

- [ ] Show **Notifications** and **Manage & Invite Staff** in the header across all three tabs.
- [ ] **Manage & Invite Staff** is a disabled button. Pressing it leaves the current screen in place and sends no request.
- [ ] The notifications button opens the manager’s notifications. Selecting a staff name in the schedule or on an assigned task opens that person’s profile.

### HUB-03 · Review a staff member’s work

A manager can open a person’s profile to see their contact details, availability, certifications and assigned work together.

- [ ] Show the person’s role, department, active status, contact details, preferred hours and weekly availability. List explicitly blocked hours and any recorded reason.
- [ ] For the selected week, show assigned shifts, scheduled hours and attached checklist progress. Show the assigned and completed task counts, who shares each task, and its status. A manager can open, complete or reopen a task here.
- [ ] Show saved manager notes with author and date, plus recent activity. A manager with permission to edit the profile can add a private note. Staff accounts cannot read manager notes.

### HUB-04 · Edit a staff profile and control access

A manager with permission can correct someone’s details or change their scheduling information.

- [ ] Save changes to the name, job title, department, contact details, role, active status, preferred hours, weekly windows, blocked hours and certifications. Cancel discards the edit.
- [ ] Changing a linked employee’s email updates their sign-in. Reject duplicate emails regardless of letter case. Deactivating a person ends their access.
- [ ] Only an Admin can edit an Admin profile or grant the Admin role. A person cannot deactivate themselves or change their own role from their profile.
- [ ] New blocked hours are checked against draft shifts. For example, blocking Friday after 5 PM flags an assigned Friday shift ending at 6 PM when the manager reviews the week.

### HUB-05 · Activate an invited account through a private link

The backend supports enrollment for integration even while the manager header button is inactive.

- [ ] An authorized manager or admin can create an account through the backend. A person with permission to edit that profile can copy its private link while the account awaits activation. The reference app uses a 48-hour activation link.
- [ ] The invitee follows the link, sets a password, then signs in to the workspace for their role. An expired or previously used link shows **Invitation unavailable**.

### HUB-06 · Protect each person’s work and handle competing edits

People working at the same time can see saved updates without accidentally overwriting a colleague’s work.

- [ ] The server checks the signed-in person and their permissions on every change. Colleagues’ names and job details can identify a shared task’s assignees. Their contact details, weekly availability and private notes stay out of an employee’s view.
- [ ] The app checks for changes while it is visible and refreshes when it regains focus. It pauses background updates while someone is filling out an edit dialog.
- [ ] If two people edit from the same starting version, the first save succeeds. The second gets refreshed data and an opportunity to review and retry. A failed change leaves the previous records intact.
- [ ] Marking a personal task notification as read does not invalidate someone else’s open edit.

## Manager scheduling

A draft is the manager’s working copy of a week. Staff see the last published copy. For a publication decision, start with SCH-11 and SCH-12.

The roster uses compact rows with rounded shift cards. Scheduled shifts are teal, open shifts are amber and conflicts are rose. Use Inter for staff names, Outfit for shift titles and JetBrains Mono for times.

### SCH-01 · Read the roster by person and day

As a manager, I want to see who is working on each date so I can plan the week.

- [ ] Week view runs Monday through Sunday. Day view shows one date. Previous, Next and Today work in both views.
- [ ] **All staff** shows a row for each active person, including people with no shifts, and an **Open shifts** row. An inactive person with a shift still appears.
- [ ] A cell can hold several shifts in start-time order. Each card shows the role and local start and end times on a 24-hour clock.
- [ ] Select a card for shift details or a name for the staff profile. On a narrow screen, scroll the week sideways with the names pinned.

### SCH-02 · Find coverage gaps and check weekly totals

As a manager, I want to find uncovered shifts and see the cost of the week I am planning.

- [ ] Show total assigned hours, estimated labor and the number of people assigned. Count each person once even when they have several shifts.
- [ ] Count each unassigned shift as one coverage gap and each shift flagged for a conflict once. The totals cover the full selected week, including when viewing one day.
- [ ] **Working** shows assigned shifts, **Coverage gaps** shows open shifts, and **Conflicts** shows flagged shifts. Search by staff name, role, department or area within the current view.

### SCH-03 · Create and edit a shift

As a manager, I want to define a shift’s hours, assignment and instructions before staff see it.

- [ ] Add a shift from the toolbar or a roster cell. A cell supplies the date and person, or an open assignment in the Open shifts row.
- [ ] Choose a department, role and employee or leave the shift open. Set the date within the selected week, start and end times, club location, area, break and notes.
- [ ] Require the end to be later than the start on the same date. Show the estimated hours and labor cost using the role or department rate. The break description does not reduce those hours.
- [ ] From the details, edit, duplicate or delete a shift. A duplicate is a separate shift on the same date with the same assignment and no attached checklist.

### SCH-04 · Move shifts and swap assignments

As a manager, I want to move a shift to the right person and date directly on the roster.

- [ ] Drop a card into a roster cell to change its person and date together. Dropping into Open shifts releases the assignment.
- [ ] Keep the shift’s role, department, hours, stored pay rate, notes and checklist when moving it, including a move to someone in another department.
- [ ] Drop a card directly onto a second card to exchange their assignees. Each shift keeps its date and times.
- [ ] Staff see the previous published assignments until the manager publishes the changes.

### SCH-05 · Assign someone with no shifts this week

As a manager, I want to find people who have no shifts yet and give them work.

- [ ] The Unscheduled list shows active people with no assigned draft shift anywhere in the selected week. Their names open their profiles.
- [ ] Use the add-shift button beside a name to open the form with that person selected. Dropping the person on a date in their own row creates a 09:00–17:00 draft shift and opens its details for editing.
- [ ] Drop the person onto an open shift to fill that existing shift when eligible. A successful assignment removes the person from the Unscheduled list.

### SCH-06 · Choose a candidate for an open shift

As a manager, I want a shortlist that explains who can cover an open shift.

- [ ] Show up to four suggestions while editing an unassigned shift and up to three in a saved open shift’s details. Selecting a suggestion in the editor fills the employee field. Selecting one in details assigns the draft shift.
- [ ] Exclude inactive people, anyone with a conflicting blocked time and anyone already booked for overlapping hours.
- [ ] Rank eligible people using department, job title, stated availability and weekly hours. Another shift on the same day lowers the ranking. A missing availability entry or a different department can still yield a suggestion.
- [ ] Show a reason or warning with the candidate, such as a matching role, hours below target or another shift that day.

### SCH-07 · Repeat a shift for four weeks

As a manager, I want to enter a regular shift once and adjust individual dates as needed.

- [ ] On a new shift, **Repeat for four weeks** creates the first shift and three more on the same weekday at seven-day intervals, including across month or year boundaries.
- [ ] Editing, moving or deleting one occurrence affects only that date. Other occurrences keep their assignments and times.
- [ ] Publishing one week makes only that week’s shifts available to staff. Later weeks can be reviewed and published separately.

### SCH-08 · Copy shifts across days or departments

As a manager, I want to reuse a day’s coverage or another department’s pattern.

- [ ] Copy all shifts from a chosen day or copy selected shifts to a date in the same week. Each copy keeps its assignee, including open assignments.
- [ ] Copy a department’s week into a different department to create open shifts on the same days and times using the destination department’s default role.
- [ ] Copies are new draft shifts. The original shifts stay in place, and the copies start without attached checklists or weekly repeats.

### SCH-09 · Change several shifts together

As a manager, I want to make the same change to several shifts in one action.

- [ ] Choose Select shifts to pick individual cards and see the count. Clear the selection to pick again, or leave selection mode to resume opening shift details.
- [ ] Apply a new area, break description or both to the selected shifts. A field left blank in this form keeps its existing value.
- [ ] Copy the selection to a date in the same week or delete the selected shifts from the draft. If a selected shift is no longer in the draft, reject the whole action.

### SCH-10 · Save and apply a weekly template

As a manager, I want to reuse a whole week when planning another week.

- [ ] Save the selected week under a name. The template list shows the name, shift count and date saved.
- [ ] Apply a template to add shifts on the corresponding weekdays alongside anything already in the selected draft.
- [ ] Keep assignments for people who are still active. Shifts previously assigned to someone inactive or missing become open.
- [ ] Template shifts start without attached checklists or weekly repeats. Applying the template leaves staff’s published schedules in place until the manager publishes.

### SCH-11 · Resolve conflicts before publication

As a manager, I want to know exactly which assignments prevent me from publishing.

- [ ] Flag shifts assigned to an inactive person, shifts that overlap that person’s blocked time, and shifts that overlap another of their assignments. A shift may start exactly when another ends.
- [ ] Show the reason in shift details, including the recorded reason for blocked time. Editing the shift, reassigning it or making it open recalculates the conflicts.
- [ ] Block publication of the affected week until every flagged shift is resolved. An open shift or hours outside someone’s stated preferences can still be published.

### SCH-12 · Review and publish a week

As a manager, I want to check exactly what staff will see before releasing the schedule.

- [ ] Open **Review and publish** for the selected week. Compare the draft with the last publication. List added, removed, reassigned, retimed or otherwise edited shifts. A change to notes or an attached checklist also appears.
- [ ] Preview who will get a confirmation request. Publishing a new or changed assigned shift requests a response from its current assignee. Open and removed shifts create no request.
- [ ] Publish the selected week together. Staff see their published assignments and published open shifts. An unpublished edit or deletion leaves their previous version visible.
- [ ] Editing or reopening a published week changes its status to **Draft**. Publishing it again with no changes sends no duplicate requests.

## Staff app and notifications

### STF-01 · Find my published shifts for the week

As a staff member or trainer, I want to see when I work so I can plan my week.

- [ ] Open on Schedule for the current Monday–Sunday week in the club’s time zone. Previous and Next move one week, and selecting the date range returns to the current week.
- [ ] List my published shifts in date and start-time order and total their scheduled hours. Keep showing the last published assignment while a manager edits a draft.
- [ ] Highlight a shift in progress, otherwise the next upcoming shift. Show its times, role, location and area, or an empty message when the week has no upcoming shift.
- [ ] Keep Schedule, Tasks and Profile in the bottom navigation. On larger screens, the weekly summary also opens my shifts and my assigned tasks.

### STF-02 · Look up shifts for one day

As a staff member, I want to tap a date and see exactly what I’m working that day.

- [ ] Show all seven dates, mark today and dates with shifts, and give each date an accessible label with the date and my shift count.
- [ ] A date with one shift opens its details directly. A date with several shifts lists them in start-time order with times, role and area.
- [ ] An empty date opens a dated message saying I have no shifts. From a multi-shift date, Back returns to that day’s list before returning to the week.

### STF-03 · Read my shift instructions

As a staff member, I want the details of an assigned shift so I know where to go and what to do.

- [ ] Open the same shift details from the weekly list, a date, the upcoming shift card or a pending change. Show the date, start and end times, role, location, area, break, estimated hours and notes.
- [ ] When a checklist is attached to the published shift, show its name, completion count and items. Completing items and reporting issues use the shared checklist workflow.
- [ ] If the shift is reassigned or removed while I’m viewing it, explain that it is no longer assigned to me and provide a way back.

### STF-04 · Respond to a published shift change

As the assigned staff member, I want to confirm a new or changed shift or tell my manager I cannot work it.

- [ ] Show a pending change on Schedule with a Review action. Its shift details show the change summary and both response options.
- [ ] **Confirm change** records my acknowledgement and keeps the assignment. **I cannot work this change** records my response and reopens the published shift for coverage.
- [ ] When I decline, release the matching draft assignment if I still hold it. Preserve a replacement the manager already assigned in the draft.
- [ ] Accept one response from the current assignee to the current pending change. A repeated response or a response to an older assignment cannot change the shift.

### STF-05 · Claim an open shift

As a staff member, I want to pick up a shift that my department needs covered.

- [ ] **Open shifts** lists published vacancies for the selected week in date and start-time order, with times, role, location, area and hours. Show an empty message when there are none.
- [ ] Enable Claim shift for my department. On submission, verify the shift is still open, check for changes to its published shift details, blocked working times and overlapping draft or published assignments. A draft-only checklist change still allows the claim.
- [ ] On success, assign the shift to me in the published and draft schedules and open its details. The vacancy disappears for colleagues and the manager sees my assignment.
- [ ] If two people try for the same vacancy, only one receives it. Show the other person that the shift or schedule has changed.

### STF-06 · Review my work profile and sign out

As a staff member, I want to check the information my manager uses for scheduling and sign out when I finish.

- [ ] Show my name, job title, department and scheduled hours for the selected week.
- [ ] List recurring hours for each weekday, including separate time windows on the same day. Show blocked times with their reason and distinguish days with no hours on file.
- [ ] Show preferred hours and each certification’s recorded status and expiry date, when supplied. Show an empty state when either record is missing.
- [ ] Place Sign out at the bottom of Profile. It ends the session and returns me to sign-in.

### STF-07 · Update my recurring availability

As a staff member or trainer, I want to update the weekly times I can work so my manager can use them for future schedules.

- [ ] Edit availability opens my saved weekly windows. I can add, change or remove a day and its start and end times, including multiple windows on the same day. Saving an empty list clears my hours.
- [ ] Require a day and an end time after the start. Cancel leaves saved hours alone. A validation error keeps the editor open for correction.
- [ ] Save the hours to the signed-in person’s profile. The updated hours survive reload, appear in the manager’s profile view and inform shift recommendations.
- [ ] A weekday with no saved window shows **No hours on file**. An explicit block prevents a conflicting assignment. Staff edit their available hours here, and a manager manages blocked times separately.

### STF-08 · Open my notifications from anywhere

As a staff member, I want one place to see task assignments and shift changes that need my attention.

- [ ] Put one bell at the top right of Schedule, Tasks and Profile. Its indicator combines unread task assignments with my pending confirmations for the displayed week.
- [ ] The panel shows my own task notices with the task title, who assigned or reassigned it, and when. Mark as read clears its unread state. Open task marks it read and opens its details even when a prior filter hid it.
- [ ] Show pending and resolved shift responses for the selected week. A pending entry opens the shift when available. Keep a notice readable when I no longer have access to the linked task.
- [ ] Support keyboard opening and closing. Closing the panel returns focus to the bell.

### STF-09 · Follow up on team confirmations

As a manager, I want one place to see who still needs to confirm a shift and who has responded.

- [ ] Open Notifications from the Staff Hub header on any manager tab. Its count combines all pending team confirmations for the selected week with my own unread task notices.
- [ ] For a pending confirmation, show the employee and change summary. The name opens the employee’s profile and View shift opens the shift in Scheduling when it is available.
- [ ] Show acknowledged and cannot-work responses under Resolved. A replaced pending request drops out of the follow-up list.
- [ ] Keep assignment notices private to each recipient, including a manager. Opening a task uses the shared task details workflow.

## Shared tasks

### TSK-01 · Create and edit a task

As a manager, I want to record what needs doing, its priority and its deadline.

- [ ] Open **New task** from Tasks or use Ctrl+K or Cmd+K there. A title is required, and details are optional.
- [ ] A new task starts at **Normal**, **To Do**, and today’s club date. The manager can pick another date or clear it.
- [ ] Let managers edit the title, details, due date, priority and state. Priorities are Low, Normal, High and Urgent. States are To Do, In Progress, Blocked and Done.
- [ ] Cancel discards the draft. A validation error leaves the editor open for correction.

### TSK-02 · Assign one task to several people

As a manager, I want to share one task with the people responsible and change the team later.

- [ ] Save a task unassigned or select one or more active staff. Show every assignee on the same task.
- [ ] Let the manager add or remove people when editing. An existing inactive assignee can be retained or removed.
- [ ] Staff gain access when added and lose access when removed. Other assignees keep the same task and its current status.
- [ ] If an assignment is invalid, preserve the previous task and assignments.

### TSK-03 · See all tasks in due-date order

As a staff member or manager, I want to see the work I can access in deadline order.

- [ ] Open Tasks in **All Tasks**. Managers see team-wide work, including unassigned work. Staff see their assignments, including shared ones.
- [ ] Include completed tasks in **All Tasks**. Sort by earliest due date, put undated tasks last, and show newer tasks first when due dates match.
- [ ] After **All Tasks**, display **Overdue**, **Today**, **Upcoming**, then **Completed**, in that order. Compare unfinished tasks with the club’s current date, regardless of the schedule week on screen.
- [ ] Show how many days an unfinished task is overdue. An unfinished task without a due date appears in **All Tasks**.

### TSK-04 · Find work by person or search

As a manager, I want to see what one person owns and find a task from a few words.

- [ ] Filter by **All staff**, **My tasks**, **Unassigned**, or a named staff member. A shared task appears under each of its assignees.
- [ ] Update the counts beside the task views for the selected assignee filter. Search narrows the displayed results while those counts continue to describe the full filtered workload.
- [ ] Let managers and staff search the current view by title, details or existing labels, ignoring capitalization.

### TSK-05 · Complete or reopen shared work

As an assignee, I want my teammates to see when our shared task is complete.

- [ ] A manager or any current assignee can check off a task from its row or details. The staff app limits this action to assigned work.
- [ ] If Emily and Nina share a task and Emily checks it off, both see it in **Completed**. It disappears from both people’s unfinished lists.
- [ ] Clearing the checkbox returns it to **To Do**. Its due date determines where it appears among unfinished work.

### TSK-06 · Receive and read assignment notifications

As a staff member, I want to know when someone assigns me work and open it from Notifications.

- [ ] Notify each newly added assignee when the task is created or reassigned. A repeat save with the same people leaves each person with their original notice.
- [ ] Show the task title, who assigned it, and when. Each recipient, including a manager, sees and marks only their own task notices.
- [ ] Let the recipient mark a notice as read or open the task to mark it read. Unread notices contribute to the Notifications indicator.
- [ ] Keep the previous notice after someone is removed from the task. Offer **Open task** while the recipient still has access.

## Shift checklists

### CHK-01 · Build a reusable checklist

As a manager, I want to define an ordered set of steps that can be used on multiple shifts.

- [ ] In **Checklists**, create a template with a name, optional description, and a department or **All departments**.
- [ ] Add, rename, reorder and remove steps before saving. Require a name and at least one named step.
- [ ] Editing a template changes what gets attached next. Checklists already attached to shifts keep their original names, steps and order.

### CHK-02 · Browse and retire templates

As a manager, I want to find an active checklist and retire it when the routine changes.

- [ ] Show each active template’s department, description, step count and a preview of its first four steps.
- [ ] For templates in use, show how many shifts in the selected draft week have them attached.
- [ ] Archiving removes the template from the library and the attachment picker. Shifts that already have a copy keep it and its progress.

### CHK-03 · Attach and publish a shift checklist

As a manager, I want staff to receive the checklist that belongs to their published shift.

- [ ] From shift details, attach one active template to an assigned or open shift. The picker includes templates from every department.
- [ ] Attach the same template again without duplicating it or resetting progress. To replace it, remove the current checklist and attach another.
- [ ] Until the schedule is published, staff see the checklist on their last published assignment. Publishing an attachment, removal, replacement or reassignment updates who sees which checklist.

### CHK-04 · Track progress during a shift

As the person working a shift, I want to check off steps and see what is left.

- [ ] Open a published shift to see its checklist in order, mark a step done, or reopen it. Staff can update only checklists on their own published shifts.
- [ ] Show the completed count against the total in shift details, and on the staff app’s next-shift card when a checklist is attached.
- [ ] Managers can review and toggle steps in Scheduling. Completing every step marks the checklist complete. Reopening a step makes it incomplete again.

### CHK-05 · Report a problem on a checklist step

As a person working a shift, I want to record a problem against the step where it happened.

- [ ] In shift details, flag a specific step and save an issue note. Show the saved note beside that step for the staff member and manager working from the same checklist.
- [ ] Allow the note to be revised or cleared. Completing or reopening the step preserves its issue note.

### CHK-06 · Turn a checklist issue into a task

As a manager, I want to assign follow-up work for a problem raised during a shift.

- [ ] In the shift’s checklist, review the issue text and choose **Create task**. Start with the active shift assignee selected and allow zero, one or several active assignees.
- [ ] Use the step as the task title and the issue note as its details. Link it to the shift, label it **checklist**, and set it due today in club time.
- [ ] Create at most one follow-up task for each checklist step. Repeating the action keeps the original task and sends no duplicate notifications.
- [ ] Newly selected people receive the ordinary assignment notices and share the task’s completion state.

## Follow-up from the review

### FIX-01 · Show both people when names match in publish review

In a test with two employees named Robin Lee, the preview showed **2 changes** and **1 affected employee**. Django created two confirmation requests, one for each employee. The preview should count people by their staff ID.

- [ ] Create a changed shift for each of two employees with the same name. The preview should count two people and show which change belongs to each.
- [ ] Use the staff ID to group changes. Two changed shifts for one employee should still count as one person, with both shifts listed.
- [ ] After publishing, each person should see only their own confirmation requests in the staff app.

## Live backend handoff

These two tickets cover integration work. The reference app runs one club per database. The live identity system, table names and club boundaries still need to be mapped.

### INT-01 · Map the reference records to the live club

The integration team can connect the documented workflows to existing accounts and records.

- [ ] Map a signed-in user to their active club membership, role and staff ID. Scope staff searches, schedules and writes to that club.
- [ ] Record where the live system stores draft shifts, published shifts, confirmations, shared tasks and their assignees, notifications, and per-shift checklists.
- [ ] Map club-local dates, time zone and labor rates. Keep the manager’s draft separate from what staff last received.

### INT-02 · Verify the same journey on the live backend

Use separate manager and staff sessions to check behavior after mapping the records.

- [ ] Publish an open shift and an assigned shift with a checklist. Have the assigned person confirm their shift and an eligible colleague claim the open one. Check both workspaces.
- [ ] Flag a checklist item, create one follow-up task for two people, then have either person complete it. Both lists should show the same completed task.
- [ ] Edit weekly availability in the staff profile, save and reload, then check the manager’s profile view and shift suggestions. Run the Django workflow tests and build the frontend.

## Developer references

The links below point to the application version used in this review. The guides and tests are also included in the repository ZIP.

| Tickets | Implementation and tests |
| --- | --- |
| HUB | [Access rules](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/core/people.py) · [Request handling](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/core/views.py) · [Manager profile](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/frontend/src/staffHub/StaffProfileDrawer.tsx) · [Access tests](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/core/tests.py) |
| SCH and FIX | [Scheduling guide](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/docs/scheduling.md) · [Roster and review screen](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/frontend/src/staffHub/SchedulingTab.tsx) · [Publishing rules](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/scheduling/editing.py) · [Schedule tests](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/scheduling/tests.py) |
| STF | [Staff screens](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/frontend/src/EmployeePortalPage.tsx) · [Notifications](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/frontend/src/staffHub/NotificationsPanel.tsx) · [Claims and responses](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/scheduling/requests.py) |
| TSK and CHK | [Tasks screen](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/frontend/src/staffHub/TasksTab.tsx) · [Checklist templates](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/frontend/src/staffHub/ChecklistsTab.tsx) · [Task and checklist rules](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/operations/commands.py) · [Workflow tests](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/operations/tests.py) |
| INT | [Integration guide](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/docs/integration.md) · [Two-role tests](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/operations/test_integration.py) · [Setup and demo accounts](https://github.com/bsamuel1/courtnexa-staff-hub/blob/0a6a5a8d7e4449183e09fb0a5922776363f0e91c/README.md) |
