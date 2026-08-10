# GPMS — Implementation Plan
**Graduate Program Management System (GPMS)**
Phase 1 Deliverable · Prepared from: SRS, SDD, Database Dictionary, API Design Spec, Implementation Roadmap, Testing Strategy, README

---

## 1. Overview & Scope

GPMS is a multilingual (Dari / Pashto, RTL), web-based graduate program management platform built with:

| Layer | Technology |
|---|---|
| Frontend | React.js + JavaScript (ES6+) + Tailwind CSS |
| Backend | PHP 8 + Laravel (REST API) |
| Database | MySQL (InnoDB, utf8mb4) |

The system automates the full graduate lifecycle:

```
Student Registration → Student Program → Supervisor Assignment → Suggestion Form
→ Committee Review & Decision → Proposal (PDF/DOCX) → Progress Reports
→ Verification Form → Defense & Evaluation → Library Approval → Thesis Checklist
```

Implementation is executed **in phases** (FIRST MESSAGE): analyze → plan → schema → backend → auth/RBAC → frontend → modules → test.

---

## 2. Architecture

Three-layer architecture:

```
React (Presentation)
   ↓  REST JSON API (consistent {success, message, data|errors} envelope)
Laravel (Application: Controllers → Services → Models)
   ↓
MySQL (Data Access)
```

Every protected request: **Auth → RBAC permission check → organizational scope check → validate input → execute → secure response** (API Spec §16).

---

## 3. Directory Structure

```
GPMS/
├── docs/                 # All design documents (source of truth)
├── database/
│   ├── schema.sql        # Full schema, 9 phases, dependency order
│   ├── seed.sql          # Roles, permissions, admin, reference data
│   └── backup/           # Database backups
├── backend/              # Laravel (Phase 3+)
│   ├── app/ (Controllers, Models, Services, Middleware, Routes)
│   ├── config/
│   ├── database/ (migrations, seeders)
│   ├── public/uploads/   # Stored files (paths only in DB)
│   └── ...
└── frontend/             # React (Phase 5+)
    └── src/
        ├── assets/ components/ layouts/ pages/ routes/
        ├── services/ hooks/ context/ languages/ utils/
```

---

## 4. Database Design Summary (reconciled)

45 tables created in the roadmap's 9 dependency phases. Full DDL in `database/schema.sql`.

| Phase | Tables |
|---|---|
| 1 — Organization | universities, faculties, departments |
| 2 — Academic | degrees, educational_plans, classes, semesters, subjects |
| 3 — RBAC | users, roles, permissions, user_role, role_permission, user_organizations |
| 4 — People | students, supervisor_teachers |
| 5 — Core | student_programs (central hub) |
| 6 — Research | suggestion_forms, suggested_topics, suggested_supervisor_teachers, committees, committee_members, committee_opinions, committee_decisions, proposals, research_progress_reports |
| 7 — Defense | verification_forms, defense_referees, table_of_participants, defense_participants, defense_evaluations, evaluation_criteria, evaluation_scores, defense_evaluation_referees |
| 8 — Documents | receiving_documents, libraries, librarians, document_library_approvals |
| 9 — Checklist | thesis_checklists, checklist_categories, checklist_questions, checklist_answers |
| Auxiliary | locations_of_presentation, constants, activity_logs |

**Key constraints enforced in DDL:**
- Composite unique keys: `user_role(user_id, role_id)`, `role_permission(role_id, permission_id)`, `committee_member(committee_id, supervisor_teacher_id)`, `defense_referee(verification_form_id, supervisor_teacher_id)`, `evaluation_score(defense_evaluation_id, criterion_id)`, `defense_evaluation_referee(defense_evaluation_id, defense_referee_id)`, `document_library_approval(receiving_document_id, library_id)`, `checklist_answer(checklist_id, question_id)` (BR-051).
- Surrogate PKs everywhere; FKs `ON DELETE RESTRICT` (BR-049, SEC-022); indexes on search fields (NFR-004).
- 1:1 workflow entities (suggestion_form, verification_form, defense_evaluation, thesis_checklist per student_program) enforced with `UNIQUE(student_program_id)`.

---

## 5. Reconciliation Decisions

The source documents contain minor inconsistencies. Decisions (respecting "don't change the ERD / don't duplicate data"):

| # | Conflict | Resolution |
|---|---|---|
| 1 | `SuggestedTopic`, `SuggestedSupervisorTeacher`, `CommitteeDecision` required by FR-107/108/115/116 + Roadmap but missing from Dictionary | **Included** (per SRS/Roadmap) |
| 2 | `UserOrganization` required by SEC-015 + Roadmap but missing from Dictionary | **Included** as `user_organizations` |
| 3 | `ThesisReceivingDocument` (Dict §33) vs `ReceivingDocument` (Dict §19, SRS FR-162..168) | **Single `receiving_documents`** table carrying teacher_id, file_path, and sign dates (no duplication) |
| 4 | `VerificationFormOfCompletion` (Dict §38) vs `VerificationForm` (SRS FR-129..135) | **`verification_forms`** incl. defense_date + remarks |
| 5 | `TableOfParticipants` + `DefenseParticipant` (Dict §36/37) vs SRS FR-203..209 | **Both tables**, participant name/job/workplace/confirmation stored per the ERD |
| 6 | Committee "opinions" (FR-114) vs "decision" (FR-115/116) | `committee_opinions` (per-member opinions) + `committee_decisions` (approved topic + supervisor) |
| 7 | SRS numbering typos (`FR-18`, `FR-21`, `FR-014`, `BR-00`, `SEC-00`, `FE-00`) | Treated as FR-184, FR-214, NFR-014, BR-004, SEC-003, FE-004 |
| 8 | `DefenseEvaluation` cardinality (1:1 vs "per completed defense") | 1:1 per student_program (Dictionary/SDD) |
| 9 | `DefenseParticipant` circular wording (FR-203/204) | Resolved via `table_of_participants` (per program) → `defense_participants` (many rows) |
| 10 | Empty `11_AI IMPLEMENTATION GUIDE.txt` | No content to implement; noted |
| 11 | `EducationalPlan` lacks Degree in Dictionary, but BR-005 requires one plan per department per degree | **Added `degree_id`** + UNIQUE `(department_id, degree_id)` |

---

## 6. Backend Implementation Order (Phase 3–4 of FIRST MESSAGE)

1. **Foundation** — Laravel app, DB config, global exception handler, standard JSON response helper (`{success, message, data}`).
2. **Authentication** — `POST /auth/login`, `POST /auth/logout`; bcrypt; session/sanctum token; `last_login_at` audit (FR-013); active-only login (SEC-006).
3. **RBAC** — User/Role/Permission management; `role:permission` middleware; dynamic menus/buttons per permission (FR-044..046); org-scope middleware for hierarchical access (SEC-013..019).
4. **CRUD modules** — University, Faculty, Department, Degree, EducationalPlan, Class, Semester, Subject, Student, SupervisorTeacher (delete-protection rules).
5. **Workflow APIs** — StudentProgram → SuggestionForm (+topics/supervisors) → Committee → Proposal (file upload, versioning) → ProgressReport → VerificationForm → DefenseReferee → DefenseEvaluation (+scores/referees) → ReceivingDocument → LibraryApproval → ThesisChecklist.
6. **Reports** — `GET /reports/*` respecting RBAC; printable PDF forms reproducing the official templates (FR-218).

Endpoints follow the API Design Spec (e.g. `POST /students`, `PUT /users/{id}/roles`, `POST /document-approvals`).

---

## 7. Frontend Implementation Order (Phase 5–6 of FIRST MESSAGE)

1. **Foundation** — Vite + React + Tailwind (dark mode), React Router, layouts, i18n system with `languages/` (Dari/Pashto JSON), RTL switching, theme persistence (FR-216).
2. **Auth UI** — Login page, protected routes, session handling.
3. **Dashboards** — role-based dashboards (University / Faculty / Department / Teaching Admin / Supervisor).
4. **Management pages** — Users, Roles, Permissions, Universities, Faculties, Departments, Degrees, Plans, Classes, Semesters, Subjects.
5. **Academic pages** — Students, Student Programs, Supervisor Teachers.
6. **Research pages** — Suggestion Forms, Committees, Proposals (upload/view/download), Progress Reports.
7. **Defense & documents** — Verification, Evaluations (score entry), Checklists, Receiving Documents + Library Approvals, Defense Participants.
8. **Reports** — printable forms + PDF export; consistent footer `© {year} [shuTech]. Graduate Program Management System (GPMS). All rights reserved.` (FR-217).

---

## 8. Security Implementation Checklist (SRS Ch. 6)

- [x] DDL: password hashes only, FK RESTRICT, unique constraints, indexes
- [ ] Auth: bcrypt, inactive-user block, session expiry, secure logout
- [ ] RBAC: role→permission only, checked on frontend **and** backend
- [ ] Org scope: user_organizations enforced per level
- [ ] Input: Laravel validation on all requests (SEC-031..034)
- [ ] Files: type allow-list (PDF/DOC/DOCX), size limit, protected storage (SEC-025..030)
- [ ] SQLi: Eloquent/prepared statements only
- [ ] Auditing: activity_logs (SEC-035..038)
- [ ] Backups: routine + restore procedure (SEC-039..042)

---

## 9. i18n & RTL

- All UI strings in `src/languages/{dari,pashto}.json` — zero hard-coded text (NFR-036).
- Runtime language switch; RTL (`dir="rtl"`) + font handling for Dari/Pashto.
- Localized dates/numbers (NFR date formatting per SDD §5.2).

---

## 10. Testing Plan (Testing Strategy doc)

| Level | Focus |
|---|---|
| Database | PK/FK/unique constraints; delete protection; validation |
| Auth | TC-AUTH-001..004 (valid, invalid, inactive, logout) |
| RBAC | Per-role matrix; Teaching Admin cannot delete (BR-048) |
| Functional | StudentProgram wiring; proposal upload; evaluation scoring (≤ max); checklist answers; duplicate library approval prevention |
| Security | SQLi, forced-URL access, file upload, session reuse |
| UI | Responsive, Dari/Pashto, RTL, dark/light mode |

Run continuously per module (Roadmap §5), regression after each addition.

---

## 11. Report Generation (FR-218)

The official report templates (`docs/09_Report Generating Documents.pdf`, 13 scanned pages) are visual references. The system reproduces their printed structure/layout as closely as practical, populating dynamic fields from GPMS data. Handwritten annotations are **not** requirements.

---

## 12. Definition of Done / Milestones

| Milestone | Contents | Done when |
|---|---|---|
| M1 | Plan + schema + seed (this deliverable) | Schema loads cleanly; seed idempotent |
| M2 | Backend foundation + Auth + RBAC | Login/logout + permission gates verified via API tests |
| M3 | CRUD + workflow APIs | All FR endpoints respond per API spec |
| M4 | Frontend foundation + dashboards + management UI | Role dashboards render, i18n/RTL work |
| M5 | Research/defense/document/checklist UI | Full workflow usable end-to-end |
| M6 | Reports + testing + deployment | UAT passed; deployment checklist (Testing §12) complete |

**Golden rule (FIRST MESSAGE):** never change the ERD without asking; never create unnecessary tables; never remove relationships; never duplicate stored information.
