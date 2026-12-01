# CourtNexa Staff Hub

A standalone club operations app with a Django backend, a React/TypeScript manager workspace and a mobile employee portal. The initial workflow and sample roster come from the dashboard's `/demo/staff-hub` feature in `bsamuel1/courtnexa-simple-page`, revision `a3ffa10af2535ac70739a046629e8cb45446db9e`.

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
| Manager workspace and personal employee portal | `sarah.johnson@courtnexa.com` |
| Employee schedule, tasks and open shift claims | `emily.park@courtnexa.com` |
| Employee schedule, trade requests and PTO | `nina.clarke@courtnexa.com` |

SQLite stores data in `staffhub.sqlite3`. The seed populates an empty roster, preserves later edits on reruns, and anchors the example schedule to the current week in Calgary. Use `seed_demo --week YYYY-MM-DD` on an empty database to anchor a different week. The seeded schedule has an approved leave conflict for Mateo so developers can exercise the blocked publication flow.

## Try a manager-to-employee handoff

1. Sign in as Sarah. In **Scheduling**, choose an empty future week. Add a Member Services shift assigned to Emily. Attach a checklist in the shift details.
2. Open a second browser profile or private window and sign in as Emily. Select the same week in **My Schedule**. The draft shift stays in the manager workspace.
3. As Sarah, review and publish the week. Refresh Emily's portal and open the shift. Acknowledge it and complete a checklist item. Open the shift again as Sarah to see the response and progress.
4. In the seeded week, Emily can claim the open Saturday Member Services shift. Sarah can review Emily's assignment in Scheduling. In **Logbook**, Sarah can turn a follow-up into an assigned task. Completing it in the employee portal updates the manager's Tasks tab.

**Manage Staff** supports invitations, role and contact updates, activation status, profiles, and private manager notes. Open a newly invited person's profile to copy their expiring enrollment link and share it with them privately. The invitee sets their own password. Invitation delivery is manual in this reference app.

## Integrating with the live backend

Start with the [integration guide](docs/integration.md) for the identity boundary, data model, API contract and migration sequence. The [scheduling guide](docs/scheduling.md) covers publication, constraints, claims and recurring shifts.

## Verification

```powershell
.\.venv\Scripts\python manage.py check
.\.venv\Scripts\python manage.py makemigrations --check --dry-run
.\.venv\Scripts\python manage.py test
npm.cmd --prefix frontend run build
```
