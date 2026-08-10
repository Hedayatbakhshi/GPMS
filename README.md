# GPMS — Graduate Program Management System

A full-stack system for managing the graduate research lifecycle: student enrollment,
topic suggestions, committees, proposals, progress reports, thesis defense and
evaluation, document library, and reporting. Built with an organization-scoped RBAC
model that supports multiple universities, faculties, and departments.

## Stack

| Layer    | Technology                                                        |
| -------- | ----------------------------------------------------------------- |
| Backend  | Laravel 13 + Sanctum 4 (token auth), PHP 8.3+, MariaDB/MySQL      |
| Frontend | React 19 + Vite 8 + Tailwind CSS v4 + React Router 7              |
| i18n     | English, Dari (RTL), Pashto (RTL)                                 |

## Repository layout

```
backend/    Laravel API (REST, 123 routes, RBAC + org scoping, 42 models)
frontend/   React SPA (Vite dev server proxies /api → Laravel :8000, 29 pages)
database/   schema.sql + seed.sql (46 tables, demo data)
docs/       SRS, SDD, API spec, roadmap, testing strategy
```

## Quick start

**Backend** (requires PHP 8.3+ and MariaDB/MySQL):

```bash
cd backend
composer install
cp .env.example .env          # already configured for MySQL + `gpms` DB
php artisan key:generate
mysql -u root -p < ../database/schema.sql
mysql -u root -p gpms < ../database/seed.sql
php artisan serve             # → http://127.0.0.1:8000
```

**Frontend** (requires Node 20+):

```bash
cd frontend
npm install
npm run dev                   # → http://localhost:5173
```

The Vite dev server proxies `/api` requests to the Laravel backend on `:8000`.

> **Database note:** the app connects to MariaDB/MySQL using the credentials in
> `backend/.env` (default port 3306; the project was developed against a MariaDB
> on 3307 — change `DB_PORT` to match your server). Backend tests inherit the
> same DB settings from `.env`, so they work on any port without edits.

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
- **i18n & RTL** — English / Dari / Pashto with automatic RTL layout
- **Dark mode** — disc-reveal view transition (2s), animated sun/moon toggle,
  twinkling stars, follows the OS preference until a manual choice, reduced-motion safe
- **Resizable sidebar** — drag the edge handle to resize (80–400px), click to
  collapse to an icon rail, width persisted per user; RTL-aware

## Testing

Backend tests are run with PHPUnit against the seeded `gpms` database:

```bash
cd backend
php artisan test        # 32 tests / 156 assertions, all passing
```

Frontend behavior (auth flow, sidebar resize, RTL layouts, dark-mode transition) is
verified with automated browser checks; a repeatable frontend unit-test suite is a
planned next step.

## Project status (SDLC)

| Phase        | Status                                        |
| ------------ | --------------------------------------------- |
| Requirements | ✅ Complete (`docs/03_...SRS.txt`)            |
| Design       | ✅ Complete (SDD, DB dictionary, API spec)    |
| Implementation | ✅ Complete (all roadmap phases)            |
| Testing      | 🔄 In progress — backend green, frontend QA done, frontend unit tests pending |
| Deployment   | ⬜ Not started (no container/prod config yet) |

## Docs

See `docs/` for the full SRS, Software Design Document, Database Dictionary, API
Design Specification, Implementation Roadmap, and Testing Strategy.

---

*Graduate Program Management System (GPMS). All rights reserved.*
