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
backend/    Laravel API (REST, 165 routes, RBAC + org scoping, 43 models)
frontend/   React SPA (Vite dev server proxies /api → Laravel :8000, 30 pages)
database/   seed.sql (reference/demo data) + archive/ (frozen schema snapshot)
docs/       SRS, SDD, API spec, roadmap, testing strategy
```

## Database schema (single source of truth)

The schema is **owned by Laravel migrations** in `backend/database/migrations/`
— the `2026_09_08_000000_baseline_schema` migration reproduces the complete
pre-migration schema, and every future change is a new migration. All schema
changes MUST be written as migrations; never hand-edit SQL schema files.
`database/archive/schema-2026-09-08.sql` is a frozen snapshot of the old
hand-maintained schema, kept for reference only — do not edit or load it.

On backend startup, `php artisan app:provision-db` runs any pending migrations
and — only when the database has no users yet — loads `database/seed.sql`
(reference/demo data). Both steps are idempotent and never touch existing rows,
so existing installations are adopted as-is on their first start.

## Quick start

**One command** (starts MariaDB on `127.0.0.1:3307` + Laravel `:8000` + Vite `:5173`,
logs to `/tmp/gpms-*.log`):

```bash
./start.sh        # stop everything with ./stop.sh
```

It is idempotent — already-running services are left untouched — and prints the
app URL and demo accounts when done. On every start it provisions the database
automatically: pending migrations are applied and, on a fresh database (no
users), the reference data is loaded (demo accounts, including `superadmin` /
`admin123`). Existing data is never touched.

**One command with Docker** (no local PHP/Node/MariaDB needed):

The docker files live inside this repo at `docker/`, so a single clone gets
both the app and its container setup.

```bash
cd docker
docker compose up --build     # first time; afterwards: docker compose up
```

Starts MariaDB (empty database + least-privilege user), the Laravel API on
`:8000` — which applies migrations and seeds a fresh database on first boot —
and the Vite UI on `:5173`. Open http://localhost:5173 and sign in with
`admin` / `admin123`. Stop with `docker compose down` (add `-v` to also delete
the database volume).

**Manual setup** (if you prefer to run services yourself):

```bash
# Backend (requires PHP 8.3+ and MariaDB/MySQL)
cd backend
composer install
cp .env.example .env          # already configured for MySQL + `gpms` DB
php artisan key:generate
php artisan app:provision-db  # migrations + reference data (idempotent)
php artisan serve             # → http://127.0.0.1:8000
```

> **Note:** the same seed can be (re)applied with `php artisan db:seed` from
> `backend/` — the seeder loads `database/seed.sql`, which is idempotent. The
> Super Admin account is created by this seed (`superadmin` / `admin123`); if a
> copy of the app doesn't recognize it, the database was never seeded.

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
night at 02:30 via `app:backup-db`.

- **Docker stack:** the `scheduler` service runs `php artisan schedule:work`
  automatically — no cron needed. It dumps the `db` container into
  `database/backup/` (bind-mounted, so snapshots survive `docker compose down -v`).
  Trigger one manually with:

  ```bash
  cd docker && docker compose exec scheduler php artisan app:backup-db
  ```

- **Native stack:** enable it with one cron line (adjust the path to your install):

  ```bash
  * * * * * cd /path/to/GPMS/backend && php artisan schedule:run >> /dev/null 2>&1
  ```

  Trigger manually with `cd backend && php artisan app:backup-db`.

> **Tip:** keep a copy of `database/backup/` off the machine (another drive or
> cloud) — a backup stored only on the same disk is not a real backup.

### Production deployment

Use the production compose file on top of the base one (it requires every
secret through the environment and never stores one in the repository):

```bash
cd docker
GPMS_DB_ROOT_PASSWORD=… GPMS_DB_PASSWORD=… \
GPMS_CORS_ALLOWED_ORIGINS=https://gpms.example.edu \
GPMS_APP_URL=https://gpms.example.edu \
GPMS_ADMIN_PASSWORD='<strong first password>' \
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

Two deployment-specific behaviours are enforced by `DatabaseSeeder`:

- **The demo accounts are not seeded in production.** `admin/admin123`,
  `superadmin/admin123` and `teacher01/123456` (plus the sample university,
  students and programs) live between `@gpms:demo-begin` / `@gpms:demo-end`
  markers in `database/seed.sql` and are skipped whenever `APP_ENV=production`.
  Set `GPMS_SEED_DEMO_DATA=true` only if you deliberately want the sample data.
- **An administrator is bootstrapped instead.** On a fresh production database
  the seeder creates one Super Admin (`GPMS_ADMIN_USERNAME`, default
  `superadmin`) using `GPMS_ADMIN_PASSWORD`. If that variable is unset a random
  password is generated and printed once in the container log — capture it and
  change it after the first sign-in. Reference data (roles, permissions,
  degrees, scoring criteria, checklist questions) is always loaded.

After signing in, create your own university → faculty → department under
**Universities**; nothing else is pre-created.

> **Before the first deployment:** `APP_DEBUG` must be `false` and
> `CORS_ALLOWED_ORIGINS` must not contain localhost — the app refuses to serve
> otherwise (see `AppServiceProvider`). The production compose file sets both,
> and serves the built SPA through Nginx over HTTPS terminated by your proxy.

> **Database note:** the app connects to MariaDB/MySQL using the credentials in
> `backend/.env`. `.env.example` ships with `DB_PORT=3307` to match the MariaDB
> started by `start.sh`; change `DB_PORT` if your server listens elsewhere.
> Backend tests inherit the same DB settings from `.env`, so they work on any
> port without edits.

Sign in with the demo accounts: `superadmin` / `admin123` (Super Admin —
system-wide, manages universities and assigns University System Admins),
`admin` / `admin123` (University Admin — scoped to one university) or
`teacher01` / `123456` (Supervisor Teacher).

## Authentication & Token Expiry

API tokens (Laravel Sanctum) expire after a configurable period (default: 60
minutes). Configure via `TOKEN_EXPIRY_MINUTES` in `backend/.env`.

| Behaviour | Detail |
| --- | --- |
| **Token lifetime** | Set `TOKEN_EXPIRY_MINUTES` in `.env` (default 60 min) |
| **Expiry check** | Server-side — backend rejects expired tokens with 401 |
| **Inactivity logout** | Frontend auto-logs out after 10 min of no interaction |
| **Session restore** | On page reload, `/auth/me` validates the token; 401 clears session |
| **User notification** | Toast message shown when session expires |

To change the expiry:

```bash
# In backend/.env
TOKEN_EXPIRY_MINUTES=120    # 2 hours, or any value in minutes
```

The RBAC model separates system-level administration (Super Admin: create
universities, manage roles/permissions, assign University System Admins) from
university-scoped administration (University Admin / University System Admin:
manage only their assigned university's faculties, departments and users).
Data isolation is enforced at the backend — a university-scoped admin can
never see or touch records belonging to another university.

## Features

A full graduate-program management suite: role-based auth (**Super Admin** +
university-scoped admins with backend-enforced data isolation), organization
(university → faculty → department), academic records (students, plans,
classes, semesters, subjects, teachers), the research workflow (proposals,
committees, verification forms, defense evaluations), documents &
libraries with authenticated file download, printable official report forms,
CSV/print exports, server-side-sorted tables, an activity-log audit trail, and
an approval bell.

The UI is a polished glass "Dynamic-Island" design: floating frosted chrome, a
draggable dark/light knob with a disc-reveal transition, English / Dari /
Pashto with automatic RTL, keyboard shortcuts (`/`, `Shift+T`, `?`, `g
<letter>`), global search, skeleton loaders, and animated dashboard charts.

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

**Backend** — PHPUnit against a dedicated `gpms_test` database, never the
development one (the suite drops and rebuilds every table). Create it once
using the credentials in `backend/.env`:

```bash
mysql -h 127.0.0.1 -P 3307 -u root -e 'CREATE DATABASE gpms_test;'
cd backend
php artisan test        # 117 tests / 631 assertions, all passing
```

The suite migrates and seeds that database itself, so results never depend on
the state of anyone's local data — a configuration that points somewhere else
aborts with a clear error instead of wiping it.

**Frontend** — Vitest + Testing Library (jsdom):

```bash
cd frontend
npm test                # 42 test files / 273 tests, all passing (~30s)
npm run lint            # oxlint
```

Both suites run on every push and pull request via
`.github/workflows/ci.yml`.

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
| Testing      | ✅ Hermetic and green — backend 117/117, frontend 273/273, enforced by CI; browser QA ongoing |
| Deployment   | 🔄 Dev + prod container setup ready (`docker-compose.yml`, `docker-compose.prod.yml`); first real deployment not started |

## Docs

See `docs/` for the full SRS, Software Design Document, Database Dictionary, API
Design Specification, Implementation Roadmap, and Testing Strategy.

---

*Graduate Program Management System (GPMS). All rights reserved.*
