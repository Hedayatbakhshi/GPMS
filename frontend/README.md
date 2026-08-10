# GPMS Frontend

React 19 + Vite + Tailwind CSS v4 frontend for the Graduate Program Management System.
Built per the Implementation Roadmap (07): application foundation, auth UI, and dashboards.

## Stack

- **React 19** + **Vite 8** (JavaScript, per the SRS tech stack)
- **Tailwind CSS v4** — class-based dark/light mode (FR-216)
- **React Router 7** — protected routes (FR-011/012)
- **lucide-react** icons

## Features (Frontend Phases 1–3)

- **Auth UI (Phase 2)** — login page wired to `POST /api/auth/login`, token stored in
  localStorage, session restored via `/auth/me`, logout revokes the token.
- **Layout** — permission-filtered sidebar (FR-044), header with user menu, and the
  required footer (FR-217: © {year} shuTech … All rights reserved).
- **Dark mode (FR-216)** — toggle persisted; respects system preference initially.
- **i18n (NFR-034..036)** — English, Dari, and Pashto language files; runtime switcher;
  automatic RTL layout (`dir="rtl"`) for Dari/Pashto.
- **Dashboard (Phase 3, FR-212)** — role-scoped statistics from `GET /reports/dashboard`
  with stat cards and a program-status distribution bar.
- **Permission gates** — pages render an access-denied state when the user lacks the
  required permission (SEC-012); the sidebar only shows permitted modules.

## Run

```bash
# 1. Backend (separate terminal) — requires MariaDB with schema.sql + seed.sql loaded
cd ../backend
DB_HOST=127.0.0.1 DB_PORT=3306 DB_DATABASE=gpms DB_USERNAME=root DB_PASSWORD= php artisan serve --port=8000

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
└── pages/                 # Login, Dashboard, ModulePlaceholder, NotFound
```

## Next up (per roadmap)

Phase 4+: management pages for every module (students, programs, committees,
proposals, defenses, documents, libraries, checklists, users, roles, reports).
