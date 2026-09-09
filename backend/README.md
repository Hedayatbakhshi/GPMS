# GPMS Backend — Laravel REST API

Backend for the Graduate Program Management System (PHP 8 + Laravel, API-only).

## Requirements

- PHP 8.3+ (composer install already includes `laravel/framework` ^13 and `laravel/sanctum`)
- MySQL 8+ / MariaDB 10.5+

## Database setup

Laravel migrations are the source of truth for the schema
(`database/migrations/`, starting with the `2026_09_08_000000_baseline_schema`
snapshot). Provision the database with one idempotent command — migrations
plus reference data on a fresh database (existing rows are never touched):

```bash
php artisan app:provision-db
# equivalent manual steps: php artisan migrate --force  &&  php artisan db:seed --force
```

- `database/migrations/` — schema (baseline + incremental changes)
- `../database/seed.sql` — reference data (roles, permissions, role→permission
  mappings, demo users, sample org data; re-runnable, uses `INSERT IGNORE`)
- `../database/archive/schema-2026-09-08.sql` — frozen pre-migration schema
  snapshot, reference only

## Configure & run

```bash
cp .env.example .env     # pre-configured for MySQL + the `gpms` database
php artisan key:generate
# .env.example ships with DB_PORT=3307 to match the MariaDB started by start.sh.
# If your server listens elsewhere, change DB_PORT to match.
php artisan serve        # http://localhost:8000/api
```

The API base path is `/api` (e.g. `POST /api/auth/login`).

## Default logins (from seed.sql)

| Username  | Password  | Role                | Scope |
|-----------|-----------|---------------------|-------|
| `superadmin` | `admin123` | Super Admin       | system-wide |
| `admin`   | `admin123`| University Admin    | university 1 |
| `teacher01` | `123456` | Supervisor Teacher | department 1 |

## API conventions (API Design Specification)

- Response envelope: `{ "success": bool, "message": string, "data": ... | "errors": [...] }`
- Auth: bearer tokens via Sanctum (`POST /api/auth/login` → `data.token`)
- Authorization: `permission:` middleware maps HTTP verbs to `module.view|create|update|delete`;
  `scope:university|faculty|department` enforces hierarchical organizational access (SEC-013..019)
- Endpoints: see `routes/api.php` (auth, users, roles, permissions, universities, faculties,
  departments, degrees, educational-plans, classes, semesters, subjects, students,
  supervisor-teachers, proposals, receiving-documents — including authenticated file
  downloads: `GET /api/proposals/{proposal}/download/{pdf|word}` (FR-117) and
  `GET /api/receiving-documents/{receivingDocument}/download` (FR-162..168)

## Tests

```bash
php artisan test
```

Tests inherit their database connection from `.env` (`phpunit.xml` no longer
hardcodes host/port), so they run against whatever MySQL/MariaDB the developer
configured — no edits needed. Provision the database first with
`php artisan app:provision-db` (tests expect the seeded `gpms` database and
default users). Shell env vars still override `.env`, e.g.:

```bash
DB_HOST=127.0.0.1 DB_PORT=3306 DB_DATABASE=gpms DB_USERNAME=root DB_PASSWORD= php artisan test
```

Current result: **56 tests / 263 assertions, all passing.**

## Roadmap status (backend)

Phase 1–3 (foundation, auth, RBAC) ✅ · Phase 4 (CRUD modules for organization, academic
structure and people) ✅ · Phase 5 (workflow APIs: suggestion → proposal → progress → defense
→ documents → checklist) ✅.
