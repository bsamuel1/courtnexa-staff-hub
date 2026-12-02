# CourtNexa Staff Hub

A standalone Django and React/TypeScript app for club operations. Managers and admins use the Staff Hub at `/` to schedule shifts, invite staff, assign tasks and manage checklists. Staff and trainers use the staff app at `/employee/` to see published shifts, respond to changes, claim open shifts and complete assigned work. Signing in at `/` routes each person to their workspace. The initial workflows and sample roster come from the dashboard’s `/demo/staff-hub` feature in `bsamuel1/courtnexa-simple-page`, revision `a3ffa10af2535ac70739a046629e8cb45446db9e`.

## Run locally

Use Python 3.12 and Node.js 22 with npm. From the repository root in PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python -m pip install -r requirements.txt
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run build
.\.venv\Scripts\python manage.py migrate
.\.venv\Scripts\python manage.py seed_demo
.\.venv\Scripts\python manage.py runserver 127.0.0.1:8000
```

On macOS or Linux, use `python3.12 -m venv .venv`, `.venv/bin/python` and `npm` for the equivalent commands. Open [the local app](http://127.0.0.1:8000/). Django serves the compiled UI and API on the same origin. For frontend development run `npm --prefix frontend run dev` alongside Django on port 8000. Vite proxies authentication and API requests to Django.

The seed command prints a generated password for the three synthetic accounts below. To choose a local password, set `STAFF_HUB_DEMO_PASSWORD` before seeding. To change one later, run `python manage.py changepassword <email>` with the virtual environment's Python interpreter.

| Demo sign-in | Account |
| --- | --- |
| Manager workspace at `/` (Admin) | `sarah.johnson@courtnexa.com` |
| Staff app at `/employee/` (Staff) | `emily.park@courtnexa.com`, `nina.clarke@courtnexa.com` |

SQLite stores data in `staffhub.sqlite3`. The seed populates an empty roster, preserves later edits on reruns, and anchors the example schedule to the current week in Calgary. Use `seed_demo --week YYYY-MM-DD` on an empty database to anchor a different week. Mateo’s seeded Thursday shift ends at 8 PM, two hours past his availability. Shorten it to 6 PM to resolve that publication conflict.

## Try both roles

1. Sign in as Sarah. In **Scheduling**, choose an empty future week. Add a Member Services shift for Emily and a second open shift on a different day. Attach a checklist to Emily's shift and publish the week.
2. In a separate browser session, sign in as Emily. The staff app opens at `/employee/`. In **Schedule**, select the same week, review the assigned shift and choose **Confirm change**. Check off a checklist item. Open **Open shifts** and select **Claim shift** for the second shift. Sarah can see Emily's response in **Notifications** and her claimed shift in **Scheduling**.
3. In Sarah's workspace, open **Tasks** and create a facility follow-up. Assign it to Emily and Nina and set the due date to today. Both employees see it in their staff app and receive an assignment notification. When Emily completes the task, Nina also sees it under **Completed**.
4. To try enrollment, select **Manage & Invite Staff** in the manager header. Choose **Invite staff** above the staff list, enter the new person's details and role, and create the invitation. Their profile opens immediately. Use **Copy link** and share the enrollment link privately. The invitee sets a password and signs in to the workspace for their role.

In the staff app, the bell at the top right opens task assignment notices and shift changes. **Schedule** shows published shifts and **Tasks** shows assigned work. From **Profile**, staff can edit their recurring weekly availability, see their preferred hours and certifications, and sign out. Saved availability appears in the manager’s profile view and shift recommendations.

Managers can open a person's profile from a shift or task to update contact details, availability and certifications, or to add a private manager note.

## Integrating with the live backend

Start with the [integration guide](docs/integration.md) for the identity boundary, data model, API contract and migration sequence. The [scheduling guide](docs/scheduling.md) covers publication, constraints, claims and recurring shifts.

## Verification

```powershell
.\.venv\Scripts\python manage.py check
.\.venv\Scripts\python manage.py makemigrations --check --dry-run
.\.venv\Scripts\python manage.py test
npm.cmd --prefix frontend run build
```
