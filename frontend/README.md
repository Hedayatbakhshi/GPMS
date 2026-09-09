# GPMS Frontend

React 19 + Vite + Tailwind CSS v4 frontend for the Graduate Program Management System.
Built per the Implementation Roadmap (07): application foundation, auth UI, dashboards,
and all management, academic, research, defense, and document pages (29 pages).

## Stack

- **React 19** + **Vite 8** (JavaScript, per the SRS tech stack)
- **Tailwind CSS v4** — class-based dark/light mode (FR-216)
- **React Router 7** — protected routes (FR-011/012)
- **lucide-react** icons

## Features (Frontend Phases 1–7)

- **Auth UI (Phase 2)** — login page wired to `POST /api/auth/login`, token stored in
  localStorage, session restored via `/auth/me`, logout revokes the token.
- **Layout** — permission-filtered, resizable sidebar (drag the edge handle to resize
  80–400px, click to collapse to an icon rail, width persisted; FR-044), header with
  user menu, and the required footer (FR-217: © {year} shuTech … All rights reserved).
- **Dark mode (FR-216)** — disc-reveal view transition (2.8s), animated sun/moon toggle,
  twinkling stars; follows the OS preference until a manual choice is saved;
  reduced-motion safe.
- **i18n (NFR-034..036)** — English, Dari, and Pashto language files; runtime switcher;
  automatic RTL layout (`dir="rtl"`) for Dari/Pashto.
- **Dashboard (Phase 3, FR-212)** — role-scoped statistics from `GET /dashboard`
  with stat cards and a program-status distribution bar.
- **Management & academic pages (Phases 4–5)** — universities, faculties, departments,
  users, roles, permissions, students, student programs, educational plans, teachers,
  degrees, classes, semesters, subjects.
- **Research pages (Phase 6)** — suggestion forms, proposals, progress reports, committees.
- **Defense & document pages (Phase 7)** — verification forms, defense evaluations,
  participants, receiving documents, libraries, approvals, thesis checklists.
- **Permission gates** — pages render an access-denied state when the user lacks the
  required permission (SEC-012); the sidebar only shows permitted modules.

## Run

```bash
# 1. Backend (separate terminal) — requires MariaDB; run `php artisan app:provision-db` first
cd ../backend
cp .env.example .env && php artisan key:generate   # DB_PORT defaults to 3306
php artisan app:provision-db                       # migrations + reference data (idempotent)
php artisan serve --port=8000

# 2. Frontend (this directory)
npm install
npm run dev        # http://localhost:5173  → /api proxied to :8000
```

Demo accounts (from the seed): `admin` / `admin123` (University Admin),
`teacher01` / `123456` (Supervisor Teacher).

## Build

```bash
npm run build      # outputs to dist/
```

## Layout

```
src/
├── api/client.js          # fetch wrapper: bearer auth, envelope, 401 handling
├── context/               # Auth, Theme (dark mode), Language (i18n + RTL)
├── i18n/translations.js   # en / fa (Dari) / ps (Pashto)
├── components/            # Layout, Sidebar, Header, Footer, StatCard, guards
└── pages/                 # 29 pages: Login, Dashboard, management/academic/
                           # research/defense/document modules, NotFound
```

## Status

All frontend roadmap phases (1–7) are implemented. A repeatable frontend unit-test
suite (Vitest + React Testing Library) is the planned next step.
