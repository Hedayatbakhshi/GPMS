# GPMS — Graduate Program Management System

A full-stack system for managing the graduate research lifecycle: student enrollment, topic suggestions, committees, proposals, progress reports, thesis defense and evaluation, document library, and reporting.

## Stack

| Layer    | Technology                                             |
| -------- | ------------------------------------------------------ |
| Backend  | Laravel 11 + Sanctum (token auth), MariaDB/MySQL       |
| Frontend | React 19 + Vite + Tailwind CSS v4 + React Router 7     |
| i18n     | English, Dari (RTL), Pashto (RTL)                      |

## Repository layout

```
backend/    Laravel API (REST, ~100 endpoints, RBAC + org scoping)
frontend/   React SPA (Vite dev server proxies /api → Laravel :8000)
database/   schema.sql + seed.sql (46 tables, demo data)
docs/       SRS, SDD, API spec, roadmap, testing strategy
```

## Quick start

**Backend** (requires PHP 8.2+ and MariaDB):

```bash
cd backend
composer install
cp .env.example .env          # set DB_* credentials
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

Sign in with the demo accounts: `admin` / `admin123` (University Admin) or `teacher01` / `123456` (Supervisor Teacher).

## Features

- **Auth & RBAC** — Sanctum token auth, role/permission management, page-level permission gates
- **Organization** — universities → faculties → departments
- **Academic** — students, student programs, educational plans, supervisor teachers
- **Research workflow** — suggestion forms, committees, proposals, progress reports, verification forms, defense evaluations, participant tables
- **Documents** — receiving documents, libraries, approvals, thesis checklists
- **Reports** — students, graduates, defense, documents + role-scoped dashboard
- **i18n & RTL** — English / Dari / Pashto with automatic RTL layout
- **Dark mode** — class-based dark/light theme, persisted

## Docs

See `docs/` for the full SRS, Software Design Document, API Design Specification, Implementation Roadmap, and Testing Strategy.

---

*Graduate Program Management System (GPMS). All rights reserved.*
