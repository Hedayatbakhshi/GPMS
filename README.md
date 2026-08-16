# GPMS — Graduate Program Management System

A full-stack system for managing the graduate research lifecycle: student enrollment,
topic suggestions, committees, proposals, progress reports, thesis defense and
evaluation, document library, and reporting. Built with an organization-scoped RBAC
model that supports multiple universities, faculties, and departments.

## Stack

| Layer    | Technology                                                        |
| -------- | ----------------------------------------------------------------- |
| Backend  | Laravel 13 + Sanctum 4 (token auth), PHP 8.3+, MariaDB/MySQL      |
| Frontend | React 19 + Vite 8 + Tailwind CSS v4 + React Router 7 + Vitest     |
| i18n     | English, Dari (RTL), Pashto (RTL)                                 |

## Repository layout

```
backend/    Laravel API (REST, 123 routes, RBAC + org scoping, 42 models)
frontend/   React SPA (Vite dev server proxies /api → Laravel :8000, 29 pages)
database/   schema.sql + seed.sql (46 tables, demo data)
docs/       SRS, SDD, API spec, roadmap, testing strategy
```

## Quick start

**One command** (starts MariaDB on `127.0.0.1:3307` + Laravel `:8000` + Vite `:5173`,
logs to `/tmp/gpms-*.log`):

```bash
./start.sh        # stop everything with ./stop.sh
```

It is idempotent — already-running services are left untouched — and prints the
app URL and demo accounts when done. On a fresh machine it also provisions the
database automatically: if the `gpms` database has no `users` table yet, it
loads `database/schema.sql` + `database/seed.sql` (which create the demo
accounts, including `superadmin` / `admin123`).

**One command with Docker** (for teammates — no local PHP/Node/MariaDB needed):

The docker files live inside this repo at `docker/`, so a single clone gets
both the app and its container setup.

```bash
cd docker
docker compose up --build     # first time; afterwards: docker compose up
```

Starts MariaDB (auto-seeded from `database/schema.sql` + `seed.sql`), the
Laravel API on `:8000`, and the Vite UI on `:5173`. Open
http://localhost:5173 and sign in with `admin` / `admin123`. Stop with
`docker compose down` (add `-v` to also delete the seeded database volume).

**Manual setup** (if you prefer to run services yourself):

```bash
# Backend (requires PHP 8.3+ and MariaDB/MySQL)
cd backend
composer install
cp .env.example .env          # already configured for MySQL + `gpms` DB
php artisan key:generate
mysql -u root -p < ../database/schema.sql
mysql -u root -p gpms < ../database/seed.sql
php artisan serve             # → http://127.0.0.1:8000
```

> **Note:** the same seed can be (re)applied with `php artisan db:seed` from
> `backend/` — the seeder loads `database/seed.sql`, which is idempotent. The
> Super Admin account is created by this seed (`superadmin` / `admin123`); if a
> copy of the app doesn't recognize it, the database was never seeded (there are
> no Laravel migrations — the schema lives in `database/schema.sql`).

```bash
# Frontend (requires Node 20+)
cd frontend
npm install
npm run dev                   # → http://localhost:5173
```

The Vite dev server proxies `/api` requests to the Laravel backend on `:8000`.

**Database backup & restore (SEC-039..042)** — gzipped `mysqldump` snapshots,
pruned to the latest 14 (configurable via `GPMS_BACKUP_KEEP`):

```bash
./scripts/backup.sh                     # → database/backup/gpms-<stamp>.sql.gz
./scripts/restore.sh                    # pick interactively (DROPS + recreates gpms)
./scripts/restore.sh database/backup/gpms-20260101-020000.sql.gz
```

Backups live in `database/backup/` (git-ignored).

**Automated daily backups** — the Laravel scheduler runs the same dump every
night at 02:30 via `app:backup-db`. Enable it with one cron line (adjust the
path to your install):

```bash
* * * * * cd /path/to/GPMS/backend && php artisan schedule:run >> /dev/null 2>&1
```

You can also trigger it manually: `cd backend && php artisan app:backup-db`.

> **Database note:** the app connects to MariaDB/MySQL using the credentials in
> `backend/.env`. `.env.example` ships with `DB_PORT=3307` to match the MariaDB
> started by `start.sh`; change `DB_PORT` if your server listens elsewhere.
> Backend tests inherit the same DB settings from `.env`, so they work on any
> port without edits.

Sign in with the demo accounts: `superadmin` / `admin123` (Super Admin —
system-wide, manages universities and assigns University System Admins),
`admin` / `admin123` (University Admin — scoped to one university) or
`teacher01` / `123456` (Supervisor Teacher).

The RBAC model separates system-level administration (Super Admin: create
universities, manage roles/permissions, assign University System Admins) from
university-scoped administration (University Admin / University System Admin:
manage only their assigned university's faculties, departments and users).
Data isolation is enforced at the backend — a university-scoped admin can
never see or touch records belonging to another university.

## Features

- **Auth & RBAC** — Sanctum token auth, role/permission management, page-level
  permission gates, and hierarchical organizational scoping (university → faculty → department);
  system-level **Super Admin** role plus university-scoped **University System Admin** role
- **Organization** — universities → faculties → departments
- **Academic** — degrees, educational plans, classes, semesters, subjects, students,
  student programs, supervisor teachers, academic status tracking
- **Research workflow** — suggestion forms, committees, versioned proposal
  submissions (upload + view/download), progress reports, verification forms,
  defense evaluations, participant tables
- **Documents** — receiving documents, libraries, librarian approvals, thesis checklists;
  uploaded proposal and receiving-document files are **viewable and downloadable** via
  authenticated, org-scoped endpoints (FR-117, FR-162..168)
- **Reports** — students, graduates, defense, documents + role-scoped dashboard;
  every tab exports to **CSV** (UTF-8 + BOM for Dari/Pashto) or opens a **print/PDF**
  view, and tables sort **server-side** with whitelisted columns (no injection)
- **Official report forms (FR-218)** — printable A4 forms reproducing the scanned
  official templates: **Defense Evaluation** and **Verification of Completion**
  (printer button on each row; populated live from GPMS data, RTL-aware, escape-safe)
- **Activity logs** — admin audit-trail viewer (`user.view`) with search, action
  filter, server-side sort and a sticky table; the trail is written automatically
  by `ActivityLogger` on every create/update/delete (SEC-035..038)
- **i18n & RTL** — English / Dari / Pashto with automatic RTL layout; a shared
  sliding language pill (with icon + bold labels) lives on the login page and header
- **Theme switching** — sliding knob you can click **or drag** (RTL-mirrored, spring
  settle) with live sun/moon + knob-color preview; disc-reveal view transition that
  expands from the knob and is watchdog-protected against hangs; `Shift+T` shortcut;
  follows the OS preference until a manual choice; reduced-motion safe
- **Ambient UI** — Dynamic-Island style floating glass chrome (sidebar, header,
  footer with staggered entrances), twinkling stars in dark mode, and an
  **edge-reactive glow** that blooms along the screen edges as the pointer approaches
- **Dashboard charts** — dependency-free animated SVG **donut** (program status) and
  **horizontal bars** (research pipeline)
- **Skeleton loaders** — shimmer placeholders while data loads (dashboard, tables)
- **Table upgrades** — sticky headers on long tables, per-column sort (server-side
  on reports/activity logs, client-side elsewhere), and a persisted column
  show/hide menu (per table, localStorage)
- **Global search palette** — press `/` (not reserved by browsers) for the frosted
  search plate that searches sidebar navigation and records
- **Approval bell** — pending document approvals & verifications with a 300ms
  open/close animation and a periodic 30s background refresh
- **Resizable sidebar** — drag the edge handle to resize (80–400px), click to
  collapse to an icon rail, width persisted per user; RTL-aware

## Keyboard shortcuts

| Shortcut   | Action                        |
| ---------- | ----------------------------- |
| `/`        | Open the global search palette |
| `Shift+T`  | Toggle dark / light mode      |
| `?`        | Show the shortcuts cheat-sheet |
| `g` then `d`| Go to Dashboard               |
| `g` then `r`| Go to Reports                 |
| `g` then `s`| Go to Students                |
| `g` then `u`| Go to Users                   |
| `g` then `p`| Go to Proposals               |
| `g` then `a`| Go to Activity Logs           |

## Testing

**Backend** — PHPUnit against the seeded `gpms` database:

```bash
cd backend
php artisan test        # 42 tests / 187 assertions, all passing
```

**Frontend** — Vitest + Testing Library (jsdom):

```bash
cd frontend
npm test                # 15 test files / 72 tests, all passing
```

The frontend suite covers auth flow, theme switching (click, drag, RTL, live
preview, hung-transition recovery), the language switcher, notification bell,
global search, sidebar resize, the ambient edge glow, table sorting/columns,
the dashboard charts, and the official report forms. Backend suites also cover
the activity-log viewer and server-side report sorting.

## Project status (SDLC)

| Phase        | Status                                        |
| ------------ | --------------------------------------------- |
| Requirements | ✅ Complete (`docs/03_...SRS.txt`)            |
| Design       | ✅ Complete (SDD, DB dictionary, API spec)    |
| Implementation | ✅ Complete (all roadmap phases)            |
| Testing      | 🔄 In progress — backend 42/42, frontend 72/72 unit tests green; browser QA ongoing |
| Deployment   | 🔄 Dev container setup (`docker compose`) ready; prod deployment not started |

## Docs

See `docs/` for the full SRS, Software Design Document, Database Dictionary, API
Design Specification, Implementation Roadmap, and Testing Strategy.

---

*Graduate Program Management System (GPMS). All rights reserved.*
