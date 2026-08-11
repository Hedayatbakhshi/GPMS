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
app URL and demo accounts when done.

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

# Frontend (requires Node 20+)
cd frontend
npm install
npm run dev                   # → http://localhost:5173
```

The Vite dev server proxies `/api` requests to the Laravel backend on `:8000`.

> **Database note:** the app connects to MariaDB/MySQL using the credentials in
> `backend/.env` (the project was developed against a MariaDB on port 3307 —
> change `DB_PORT` to match your server). Backend tests inherit the same DB
> settings from `.env`, so they work on any port without edits.

Sign in with the demo accounts: `admin` / `admin123` (University Admin) or
`teacher01` / `123456` (Supervisor Teacher).

## Features

- **Auth & RBAC** — Sanctum token auth, role/permission management, page-level
  permission gates, and hierarchical organizational scoping (university → faculty → department)
- **Organization** — universities → faculties → departments
- **Academic** — degrees, educational plans, classes, semesters, subjects, students,
  student programs, supervisor teachers, academic status tracking
- **Research workflow** — suggestion forms, committees, proposals, progress reports,
  verification forms, defense evaluations, participant tables
- **Documents** — receiving documents, libraries, librarian approvals, thesis checklists
- **Reports** — students, graduates, defense, documents + role-scoped dashboard
- **i18n & RTL** — English / Dari / Pashto with automatic RTL layout; a shared
  sliding language pill (with icon + bold labels) lives on the login page and header
- **Theme switching** — sliding knob you can click **or drag** (RTL-mirrored, spring
  settle) with live sun/moon + knob-color preview; disc-reveal view transition that
  expands from the knob and is watchdog-protected against hangs; `Shift+T` shortcut;
  follows the OS preference until a manual choice; reduced-motion safe
- **Ambient UI** — Dynamic-Island style floating glass chrome (sidebar, header,
  footer with staggered entrances), twinkling stars in dark mode, and an
  **edge-reactive glow** that blooms along the screen edges as the pointer approaches
- **Global search palette** — press `/` (not reserved by browsers) for the frosted
  search plate that searches sidebar navigation and records
- **Approval bell** — pending document approvals & verifications with a 300ms
  open/close animation and a periodic 30s background refresh
- **Resizable sidebar** — drag the edge handle to resize (80–400px), click to
  collapse to an icon rail, width persisted per user; RTL-aware

## Keyboard shortcuts

| Shortcut | Action                        |
| -------- | ----------------------------- |
| `/`      | Open the global search palette |
| `Shift+T`| Toggle dark / light mode      |

## Testing

**Backend** — PHPUnit against the seeded `gpms` database:

```bash
cd backend
php artisan test        # 32 tests / 155 assertions, all passing
```

**Frontend** — Vitest + Testing Library (jsdom):

```bash
cd frontend
npm test                # 10 test files / 46 tests, all passing
```

The frontend suite covers auth flow, theme switching (click, drag, RTL, live
preview, hung-transition recovery), the language switcher, notification bell,
global search, sidebar resize, and the ambient edge glow.

## Project status (SDLC)

| Phase        | Status                                        |
| ------------ | --------------------------------------------- |
| Requirements | ✅ Complete (`docs/03_...SRS.txt`)            |
| Design       | ✅ Complete (SDD, DB dictionary, API spec)    |
| Implementation | ✅ Complete (all roadmap phases)            |
| Testing      | 🔄 In progress — backend 32/32, frontend 46/46 unit tests green; browser QA ongoing |
| Deployment   | ⬜ Not started (no container/prod config yet) |

## Docs

See `docs/` for the full SRS, Software Design Document, Database Dictionary, API
Design Specification, Implementation Roadmap, and Testing Strategy.

---

*Graduate Program Management System (GPMS). All rights reserved.*
