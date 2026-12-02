# Staff Hub tickets for the live CourtNexa app

Build these four workflows in the existing frontend and backend. Use the reference app to see how they work. Use the live app’s accounts and data model, and check the signed-in person’s club and permissions on every read and write.

## 1. Build and publish the staff schedule

Give managers a weekly grid with one row per person. Let them add, move or copy shifts, see coverage gaps and estimated labor costs, then review and publish changes. Selecting a name opens that person’s profile. Keep **Manage & Invite Staff** inactive for now.

**Guardrails**

Keep draft edits private until publication. Allow open shifts. Block publication for overlapping assignments, inactive assignees or explicitly blocked hours. Identify recipients by staff ID so two people with the same name each get their own confirmation request.

## 2. Give staff their schedule and availability

Let staff tap a day to see their shifts, confirm a change or decline it so the shift reopens. Put notifications in the top-right bell. In **Profile**, let staff save their recurring available hours, including split days, and sign out.

**Guardrails**

Show staff their own published assignments and allow them to claim eligible open shifts in their department. Prevent overlapping or blocked hours and double claims. Saved availability should guide manager suggestions while preserving published assignments.

## 3. Assign and complete shared tasks

Let managers assign one task to one or more people and show it on every assignee’s list. **All Tasks** sorts by due date, oldest first, with undated tasks last. Include **Overdue**, **Today**, **Upcoming** and **Completed** views.

**Guardrails**

Each newly added assignee gets a private notification, including on reassignment. Removing someone takes the task off their personal list. When one assignee completes or reopens the task, its status changes for everyone assigned.

## 4. Run a shift checklist

Let managers attach a reusable checklist to a shift. Show it to the assigned staff member when the shift is published. Staff can check off steps and flag a problem, and a manager can turn a flagged step into a follow-up task.

**Guardrails**

Each shift has one checklist at a time. Editing a template preserves the steps and progress on existing shifts. Each flagged step can create one follow-up task.
