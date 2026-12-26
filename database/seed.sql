-- =====================================================================
-- GRADUATE PROGRAM MANAGEMENT SYSTEM (GPMS)
-- SEED DATA  (seed.sql)
-- ---------------------------------------------------------------------
-- Reference/demo data only — the SCHEMA is owned by Laravel migrations
-- (see backend/database/migrations; run `php artisan migrate` first).
-- Safe to re-run (inserts are idempotent via explicit IDs + INSERT
-- IGNORE where applicable).
--
-- NOTE: no `USE <db>;` statement on purpose — the client/connection
-- selects the database, so this file can never hijack another database.
--
-- TWO KINDS OF DATA
--   * Reference data (roles, permissions, their mapping, degrees, scoring
--     criteria, checklist questions, About-page rows) is always loaded —
--     the application needs it to function.
--   * Demo/sample data lives between the `@gpms:demo-begin` / `@gpms:demo-end`
--     markers below: the sample organization, the demo accounts and the
--     sample students/supervisors/programs/libraries. DatabaseSeeder skips
--     every marked block when APP_ENV=production unless the operator opts in
--     with GPMS_SEED_DEMO_DATA=true, so a production database is never given
--     the passwords published in the README.
--
-- Default logins (demo data only, skipped in production):
--   admin      / admin123  (University Admin — university-scoped)
--   teacher01  / 123456    (Supervisor Teacher — assigned students only, SEC-019)
--   superadmin / admin123  (Super Admin — system scope, no university)
-- =====================================================================

SET NAMES utf8mb4;

-- ---------------------------------------------------------------------
-- ROLES (BR-043..046)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO roles (role_id, role_name, description) VALUES
  (1, 'University Admin',       'Administers a single university: manages its users, faculties, departments and academic data. Cannot create universities or manage other universities (SUPER ADMIN REQUIREMENT).'),
  (2, 'Faculty Admin',          'Manages faculty info, departments, graduate students, committees, supervisors, reports.'),
  (3, 'Department Admin',       'Manages departmental graduate programs, students, proposals, defenses, evaluations.'),
  (4, 'Teaching Administration','Registers student programs, updates records, records proposals/defenses, generates reports. Cannot delete (BR-048).'),
  (5, 'Supervisor Teacher',     'Accesses assigned students, reviews proposals, submits opinions, approves progress, participates in defenses.'),
  (6, 'Super Admin',            'System-level administration: visible and in control of every university, creates universities, assigns/changes University System Admins (SUPER ADMIN REQUIREMENT).'),
  (7, 'University System Admin','Administers exactly one assigned university: manages its faculties, departments, users and data. Cannot add universities or manage other universities (SUPER ADMIN REQUIREMENT).');

-- ---------------------------------------------------------------------
-- PERMISSIONS (FR-041..053) — codes follow module.operation convention
-- ---------------------------------------------------------------------
INSERT IGNORE INTO permissions (permission_id, permission_name, description) VALUES
  ( 1, 'user.view',                  'View user accounts'),
  ( 2, 'user.create',                'Create user accounts'),
  ( 3, 'user.update',                'Update user accounts'),
  ( 4, 'user.delete',                'Delete user accounts'),
  ( 5, 'user.activate',              'Activate / deactivate user accounts'),
  ( 6, 'role.view',                  'View roles'),
  ( 7, 'role.create',                'Create roles'),
  ( 8, 'role.update',                'Update roles'),
  ( 9, 'role.delete',                'Delete unused roles'),
  (10, 'role.assign-permission',     'Assign permissions to roles'),
  (11, 'permission.view',            'View permissions'),
  (12, 'university.view',            'View universities'),
  (13, 'university.create',          'Create universities'),
  (14, 'university.update',          'Update universities'),
  (15, 'university.delete',          'Delete universities'),
  (16, 'faculty.view',               'View faculties'),
  (17, 'faculty.create',             'Create faculties'),
  (18, 'faculty.update',             'Update faculties'),
  (19, 'faculty.delete',             'Delete faculties'),
  (20, 'department.view',            'View departments'),
  (21, 'department.create',          'Create departments'),
  (22, 'department.update',          'Update departments'),
  (23, 'department.delete',          'Delete departments'),
  (24, 'degree.view',                'View degrees'),
  (25, 'degree.create',              'Create degrees'),
  (26, 'degree.update',              'Update degrees'),
  (27, 'degree.delete',              'Delete degrees'),
  (28, 'educational-plan.view',      'View educational plans'),
  (29, 'educational-plan.create',    'Create educational plans'),
  (30, 'educational-plan.update',    'Update educational plans'),
  (31, 'educational-plan.delete',    'Delete educational plans'),
  (32, 'class.view',                 'View classes'),
  (33, 'class.create',               'Create classes'),
  (34, 'class.update',               'Update classes'),
  (35, 'semester.view',              'View semesters'),
  (36, 'semester.create',            'Create semesters'),
  (37, 'semester.update',            'Update semesters'),
  (38, 'subject.view',               'View subjects'),
  (39, 'subject.create',             'Create subjects'),
  (40, 'subject.update',             'Update subjects'),
  (41, 'student.view',               'View students'),
  (42, 'student.create',             'Register students'),
  (43, 'student.update',             'Update students'),
  (44, 'student.delete',             'Delete students'),
  (45, 'student-program.view',       'View student programs'),
  (46, 'student-program.create',     'Create student programs'),
  (47, 'student-program.update',     'Update student programs'),
  (48, 'student-program.delete',     'Delete student programs'),
  (49, 'supervisor-teacher.view',    'View supervisor teachers'),
  (50, 'supervisor-teacher.create',  'Create supervisor teachers'),
  (51, 'supervisor-teacher.update',  'Update supervisor teachers'),
  (52, 'supervisor-teacher.delete',  'Delete supervisor teachers'),
  (53, 'suggestion.view',            'View suggestion forms'),
  (54, 'suggestion.create',          'Create suggestion forms'),
  (55, 'suggestion.update',          'Update suggestion forms'),
  (56, 'committee.view',             'View committees'),
  (57, 'committee.create',           'Create committees'),
  (58, 'committee.update',           'Update committees'),
  (59, 'committee.delete',           'Delete committees'),
  (60, 'proposal.view',              'View proposals'),
  (61, 'proposal.create',            'Upload proposals'),
  (62, 'proposal.update',            'Update proposals / replace files'),
  (63, 'proposal.approve',           'Approve proposals'),
  (68, 'progress-report.view',       'View progress reports'),
  (69, 'progress-report.create',     'Create progress reports'),
  (70, 'progress-report.update',     'Update progress reports'),
  (71, 'progress-report.approve',    'Approve progress reports (supervisor opinion)'),
  (72, 'verification.view',          'View verification forms'),
  (73, 'verification.create',        'Create verification forms'),
  (74, 'verification.update',        'Update verification forms'),
  (75, 'verification.approve',       'Verify student programs for defense'),
  (76, 'defense.view',               'View defense information'),
  (77, 'defense.create',             'Schedule defenses / register participants'),
  (78, 'defense.update',             'Update defense information'),
  (79, 'evaluation.view',            'View defense evaluations'),
  (80, 'evaluation.create',          'Record evaluations and scores'),
  (81, 'evaluation.update',          'Update evaluations'),
  (82, 'evaluation.approve',         'Finalize evaluations / grades'),
  (141, 'evaluation.delete',         'Delete defense evaluations'),
  (83, 'criterion.view',             'View evaluation criteria'),
  (84, 'criterion.create',           'Create evaluation criteria'),
  (85, 'criterion.update',           'Update evaluation criteria'),
  (86, 'receiving-document.view',    'View receiving documents'),
  (87, 'receiving-document.create',  'Register receiving documents'),
  (88, 'receiving-document.update',  'Update receiving documents'),
  (89, 'library.view',               'View libraries'),
  (90, 'library.create',             'Register libraries'),
  (91, 'library.update',             'Update libraries'),
  (92, 'library.delete',             'Delete libraries'),
  (93, 'librarian.view',             'View librarians'),
  (94, 'librarian.create',           'Register librarians'),
  (95, 'librarian.update',           'Update librarians'),
  (96, 'document.approve',           'Approve library documents'),
  (97, 'checklist.view',             'View thesis checklists'),
  (98, 'checklist.create',           'Create thesis checklists'),
  (99, 'checklist.update',           'Update thesis checklists'),
  (101, 'dashboard.view',            'View role dashboard'),
  (102, 'university.manage-admin',   'Assign or change the University System Admin of a university (Super Admin only)'),
  (103, 'system.admin',              'System-level administration scope: access to every university (Super Admin only)'),
  (104, 'teacher.assigned-only',     'SEC-019 scope: Supervisor Teachers access only their assigned Student Programs'),
  (142, 'commitment.view',           'View declarations of commitment (تعهد نامه)'),
  (143, 'commitment.create',         'Create declarations of commitment (تعهد نامه)'),
  (144, 'commitment.update',         'Update declarations of commitment (تعهد نامه)'),
  (145, 'commitment.manage',         'Manage the تعهد نامه print document template'),
  (146, 'fee.view',                  'View fee records'),
  (147, 'fee.create',                'Create fee records'),
  (148, 'fee.update',                'Update fee records'),
  (149, 'fee.delete',                'Delete fee records');

-- ---------------------------------------------------------------------
-- ROLE → PERMISSION MAPPING
-- ---------------------------------------------------------------------

-- System-level permissions are reserved for the Super Admin: university
-- creation/deletion/update (a university's name/address is system-owned),
-- administrator assignment, role/permission management and the system
-- scope marker. University-scoped admins (roles 1 and 7) never receive
-- them. The DELETE makes re-running the seed on an existing database safe.
--
-- NOTE: university.view intentionally stays with roles 1 and 7 — the scoped
-- list feeds dropdowns (Faculties create/edit, Users org-scope assignment,
-- Reports/Libraries filters). The Universities management page itself is
-- gated to system-scope users in the UI (system.admin), so admins never see
-- it in navigation.
DELETE FROM role_permission
WHERE role_id IN (1, 7)
  AND permission_id IN (
    SELECT permission_id FROM permissions WHERE permission_name IN (
      'university.create','university.update','university.delete','university.manage-admin',
      'role.create','role.update','role.delete','role.assign-permission',
      'permission.view','system.admin','teacher.assigned-only'
    )
  );

-- Organization-structure pages (universities, faculties, departments) belong
-- to the university-level admins. Only roles 1/6/7 may view universities;
-- Faculty Admin (2) views faculties/departments, Teaching Administration (4)
-- views departments, and Supervisor Teachers (5) see no organization pages at
-- all — they only access assigned students and related records (SEC-019,
-- SDD §5.1). The DELETEs keep re-running the seed on an existing database safe.
DELETE FROM role_permission
WHERE role_id IN (2, 4, 5)
  AND permission_id IN (
    SELECT permission_id FROM permissions WHERE permission_name IN ('university.view')
  );

DELETE FROM role_permission
WHERE role_id IN (4, 5)
  AND permission_id IN (
    SELECT permission_id FROM permissions WHERE permission_name IN ('faculty.view')
  );

DELETE FROM role_permission
WHERE role_id = 5
  AND permission_id IN (
    SELECT permission_id FROM permissions WHERE permission_name IN ('department.view')
  );

-- University Admin: university-scoped (no system-level permissions, and never
-- the SEC-019 teacher scope marker — teacher.assigned-only belongs to the
-- Supervisor Teacher role alone).
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 1, permission_id FROM permissions
WHERE permission_name NOT IN (
  'university.create','university.update','university.delete','university.manage-admin',
  'role.create','role.update','role.delete','role.assign-permission',
  'permission.view','system.admin','teacher.assigned-only'
);

-- Super Admin: every permission, including system-level ones (system scope)
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 6, permission_id FROM permissions;

-- University System Admin: university-scoped (same set as University Admin)
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 7, permission_id FROM permissions
WHERE permission_name NOT IN (
  'university.create','university.update','university.delete','university.manage-admin',
  'role.create','role.update','role.delete','role.assign-permission',
  'permission.view','system.admin','teacher.assigned-only'
);

-- Faculty Admin: faculty-level management (no user/role/permission/university admin)
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 2, permission_id FROM permissions
WHERE permission_name IN (
  'faculty.view','faculty.create','faculty.update',
  'department.view','department.create','department.update',
  'degree.view','degree.create','degree.update',
  'educational-plan.view','educational-plan.create','educational-plan.update',
  'class.view','class.create','class.update',
  'semester.view','semester.create','semester.update',
  'subject.view','subject.create','subject.update',
  'student.view','student.create','student.update',
  'student-program.view','student-program.create','student-program.update',
  'supervisor-teacher.view','supervisor-teacher.create','supervisor-teacher.update',
  'suggestion.view','suggestion.create','suggestion.update',
  'committee.view','committee.create','committee.update',
  'proposal.view','proposal.create','proposal.update','proposal.approve',
  'progress-report.view','progress-report.create','progress-report.update','progress-report.approve',
  'verification.view','verification.create','verification.update','verification.approve',
  'commitment.view','commitment.create','commitment.update','commitment.manage',
  'defense.view','defense.create','defense.update',
  'evaluation.view','evaluation.create','evaluation.update','evaluation.approve','evaluation.delete',
  'criterion.view','criterion.create','criterion.update',
  'receiving-document.view','receiving-document.create','receiving-document.update',
  'library.view','librarian.view','document.approve',
  'checklist.view','checklist.create','checklist.update',
  'dashboard.view'
);

-- Department Admin: department-level operations
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 3, permission_id FROM permissions
WHERE permission_name IN (
  'department.view',
  'degree.view',
  'educational-plan.view',
  'class.view','semester.view','subject.view',
  'student.view','student.create','student.update',
  'student-program.view','student-program.create','student-program.update',
  'supervisor-teacher.view',
  'suggestion.view','suggestion.create','suggestion.update',
  'committee.view','committee.create','committee.update',
  'proposal.view','proposal.create','proposal.update','proposal.approve',
  'progress-report.view','progress-report.create','progress-report.update',
  'verification.view','verification.create','verification.update','verification.approve',
  'commitment.view','commitment.create','commitment.update','commitment.manage',
  'defense.view','defense.create','defense.update',
  'evaluation.view','evaluation.create','evaluation.update',
  'criterion.view',
  'receiving-document.view','receiving-document.create','receiving-document.update',
  'library.view','librarian.view','document.approve',
  'checklist.view','checklist.create','checklist.update',
  'dashboard.view'
);

-- Teaching Administration: insert/update/view — NO delete (BR-048)
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 4, permission_id FROM permissions
WHERE permission_name IN (
  'department.view',
  'educational-plan.view','class.view','semester.view','subject.view',
  'student.view','student.create','student.update',
  'student-program.view','student-program.create','student-program.update',
  'supervisor-teacher.view',
  'suggestion.view','suggestion.create','suggestion.update',
  'committee.view',
  'proposal.view','proposal.create','proposal.update',
  'progress-report.view','progress-report.create','progress-report.update',
  'verification.view','verification.create','verification.update',
  'commitment.view','commitment.create','commitment.update','commitment.manage',
  'defense.view','defense.create','defense.update',
  'evaluation.view','evaluation.create','evaluation.update',
  'criterion.view',
  'receiving-document.view','receiving-document.create','receiving-document.update',
  'library.view','librarian.view',
  'checklist.view','checklist.create','checklist.update',
  'dashboard.view'
);

-- Supervisor Teacher: assigned students & supervision workflow only
-- (SEC-019: no organization-structure pages, and the teacher.assigned-only
-- permission switches OrgScopeService into assigned-students scope).
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 5, permission_id FROM permissions
WHERE permission_name IN (
  'student.view',
  'student-program.view',
  'supervisor-teacher.view',
  'suggestion.view',
  'committee.view',
  'proposal.view','proposal.approve',
  'progress-report.view','progress-report.create','progress-report.approve',
  'verification.view',
  'commitment.view',
  'defense.view',
  'evaluation.view',
  'receiving-document.view',
  'checklist.view',
  'dashboard.view',
  'teacher.assigned-only'
);

-- Fees (1:1 with a student program): admins manage the full record, the
-- office records and updates payments, supervisors only read them.
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 2, permission_id FROM permissions
WHERE permission_name IN ('fee.view','fee.create','fee.update','fee.delete');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 3, permission_id FROM permissions
WHERE permission_name IN ('fee.view','fee.create','fee.update');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 4, permission_id FROM permissions
WHERE permission_name IN ('fee.view','fee.create','fee.update');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT 5, permission_id FROM permissions
WHERE permission_name IN ('fee.view');

-- @gpms:demo-begin  ── sample organization, accounts and records ─────────
-- ---------------------------------------------------------------------
-- DEFAULT ORGANIZATION DATA
-- ---------------------------------------------------------------------
INSERT IGNORE INTO universities (university_id, university_name, address, status) VALUES
  (1, 'Kabul University', 'Jamal Mena, Kabul, Afghanistan', 'active');

INSERT IGNORE INTO faculties (faculty_id, university_id, faculty_name, status) VALUES
  (1, 1, 'Faculty of Computer Science', 'active');

INSERT IGNORE INTO departments (department_id, faculty_id, department_name, status) VALUES
  (1, 1, 'Department of Computer Science', 'active');

INSERT IGNORE INTO degrees (degree_id, degree_name, level, description) VALUES
  (1, 'Master''s', 'masters', 'Postgraduate research master degree'),
  (2, 'PhD', 'phd', 'Doctoral research degree');

INSERT IGNORE INTO educational_plans (educational_plan_id, department_id, degree_id, plan_name, approval_date) VALUES
  (1, 1, 1, 'MSc Computer Science Plan 2026', '2026-01-15');

INSERT IGNORE INTO classes (class_id, educational_plan_id, class_name, year) VALUES
  (1, 1, 'Class of 2026', 1);

INSERT IGNORE INTO semesters (semester_id, class_id, semester_number) VALUES
  (1, 1, 1),
  (2, 1, 2);

INSERT IGNORE INTO subjects (subject_id, semester_id, subject_code, subject_name, credit_hours, subject_type, theory_hours, practical_hours, remarks) VALUES
  (1, 1, 'CS501', 'Advanced Algorithms',         3.0, 'asasi',    3, 0, 'Introduction to Algorithms, 4th Ed.'),
  (2, 1, 'CS502', 'Research Methodology',         3.0, 'asasi',    3, 0, 'Research Methods for Graduate Studies'),
  (3, 2, 'CS601', 'Machine Learning',             3.0, 'ekhtesasi',     2, 2, 'Pattern Recognition and Machine Learning');

-- ---------------------------------------------------------------------
-- USERS (passwords are bcrypt hashes — never plain text, SEC-003/004)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO users (user_id, username, password_hash, email, status) VALUES
  (1, 'admin',      '$2y$12$qU0cfVHrMnbA0xBJYjml1eq3PNYNawT./Le79O5QdCxd/pWz/aYbK', 'admin@gpms.local',      'active'),  -- admin123
  (2, 'teacher01',  '$2y$12$n5D6WEIcttILrjgk2daqZOkz7w/c5b1Hz7CkczFuUYoF.ToeHAkwu', 'teacher01@gpms.local',  'active'), -- 123456
  (3, 'superadmin', '$2y$12$qU0cfVHrMnbA0xBJYjml1eq3PNYNawT./Le79O5QdCxd/pWz/aYbK', 'superadmin@gpms.local', 'active'); -- admin123

INSERT IGNORE INTO user_role (user_id, role_id) VALUES
  (1, 1),  -- admin      → University Admin (university-scoped)
  (2, 5),  -- teacher01  → Supervisor Teacher
  (3, 6);  -- superadmin → Super Admin (system scope — deliberately no
           --             user_organizations row, see OrgScopeService)

-- Organizational scope (SEC-015..019): the deepest level assigned governs
-- access. University Admin holds university-level scope; the Supervisor
-- Teacher keeps a department row (used for supervisor-teacher lookups) but
-- student/program access is limited to their assigned programs via the
-- teacher.assigned-only permission + the supervisor_teachers.user_id link.
-- The Super Admin has no row here on purpose — system scope comes from the
-- permission. The DELETE keeps re-runs idempotent (no unique key on this table).
DELETE FROM user_organizations;
INSERT IGNORE INTO user_organizations (user_id, university_id, faculty_id, department_id) VALUES
  (1, 1, NULL, NULL),
  (2, NULL, NULL, 1);

-- ---------------------------------------------------------------------
-- PEOPLE (sample records)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO students (student_id, registration_number, name, father_name, last_name, contact_information, email) VALUES
  (1, 'STU-2026-0001', 'Ahmad', 'Mohammad', 'Karimi', '0700 123 456', 'ahmad.karimi@example.com');

-- teacher01's user account (user_id 2) is linked to this supervisor record
-- so SEC-019 can resolve the teacher's assigned Student Programs.
INSERT IGNORE INTO supervisor_teachers (supervisor_teacher_id, department_id, user_id, name, academic_rank, contact_information) VALUES
  (1, 1, 2, 'Dr. Mohammad Rahim', 'pohanyar', '0700 000 001');

-- ---------------------------------------------------------------------
-- STUDENT PROGRAM (central entity)
-- ---------------------------------------------------------------------
INSERT IGNORE INTO student_programs (student_program_id, student_id, department_id, degree_id, educational_plan_id, supervisor_teacher_id, academic_status, start_date, enrollment_date, graduation_year, section) VALUES
  (1, 1, 1, 1, 1, 1, 'active', '2026-03-01', '2026-03-01', 2028, 'A');

-- @gpms:demo-end

-- ---------------------------------------------------------------------
-- REFERENCE DATA
-- ---------------------------------------------------------------------
INSERT IGNORE INTO constants (constant_id, constant_name) VALUES
  (1, 'Research Proposal'),
  (2, 'Research Report');

INSERT IGNORE INTO locations_of_presentation (location_id, location_name, remarks) VALUES
  (1, 'Main Hall — Faculty of Computer Science', NULL);

INSERT IGNORE INTO evaluation_criteria (criterion_id, criterion_name, category, sort_order, is_active, maximum_score, description) VALUES
  (1, 'ارتباطچشمی، رفتار و حرکات بدنی و استفاده پاورپوینت', 'تعامل با اشتراک کنندگان', 1, 1, 5.00, NULL),
  (2, 'اندازه صدا، سرعت، جریان انتقال، زیروبم، جدیت.', 'گفتار(بیان)', 2, 1, 5.00, NULL),
  (3, 'علاقه و انگیزه، بحث تحقیقی، بیان مسئله، اهداف و فرضیه ها', 'مقدمه', 3, 1, 5.00, NULL),
  (4, 'تشریح،وضاحت، موجودیت جداول و گراف ها، وضاحت،اهداف و فرضیه هاو ارتباط میان آن ها', 'محتوای پریزنتیشن', 4, 1, 5.00, NULL),
  (5, 'انگیزه،پیام، محدودیت ها پیشنهادات', 'نتیجه گیری', 5, 1, 5.00, NULL),
  (6, 'تنظیم و توالی، ارتباط اسلایدها، اندازه متن اسلایدها، استفاده از رنگ ها و دیزاین ها،توانایی خواندن و ارائه متن', 'دیزاین اسلایدها', 6, 1, 5.00, NULL),
  (7, 'طول مناسب، جریان منطقی بحث، تنظیم و مدیریت زمان', 'ساختار ارائه و مدیریت زمان', 7, 1, 5.00, NULL),
  (8, 'وضاحت،دقت، اختصار، مرتبط بودن سؤالات و جوابات', 'پاسخ به سوالات', 8, 1, 5.00, NULL);

-- @gpms:demo-begin  ── sample library rows (tied to the sample faculty) ────
INSERT IGNORE INTO libraries (library_id, library_name, library_type, faculty_id, university_id) VALUES
  (1, 'Faculty of Computer Science Library', 'faculty', 1, NULL);

INSERT IGNORE INTO librarians (librarian_id, librarian_name, library_id, phone, signature) VALUES
  (1, 'Samiullah', 1, '0700 000 002', NULL);
-- @gpms:demo-end

-- Thesis checklist reference data (ضمیمه شماره ۷ - چک لیست تیزس/ دیزرتیشن ماستری و دکتورا)
INSERT IGNORE INTO checklist_categories (category_id, category_name, sort_order) VALUES
  (1, 'معیار های ارزیابی عنوان ماستری/ دکتورا', 1),
  (2, 'معیار های ارزیابی در ارائه تیزس/ دیزرتیشن', 2),
  (3, 'ساختار و محتوای سلایدها', 3),
  (4, 'ارائه پریزنتیشن', 4),
  (5, 'سهم گیری شنوندگان', 5),
  (6, 'مدیریت زمان', 6);

INSERT IGNORE INTO checklist_questions (question_id, category_id, question_text) VALUES
  (1, 1, 'آیا عنوان تحقیقی با رشته تحصیلی محصل / سکالر مطابقت دارد؟'),
  (2, 1, 'آیا عنوان تعیین شده قابلیت تحقیق را دارد؟'),
  (3, 1, 'آیا عنوان تعیین شده برای ارتقای ظرفیت علمی و انکشاف علم در حوزه مربوطه مفید است؟'),
  (4, 1, 'آیا عنوان تعیین شده برای محصل/ سکالر قابل درک است؟'),
  (5, 1, 'آیا عنوان تعیین شده مورد علاقه محصل/ سکالر است یا خیر؟'),
  (6, 1, 'آیا عنوان مطابق اصول نافذه است؟'),
  (7, 1, 'آیا خلاصه مطابق اصول و معیار های تحقیق است؟'),
  (8, 1, 'آیا کلمات کلیدی با معیار های علمی و اصول مطابقت دارد؟'),
  (9, 1, 'آیا مقدمه فصل اول مطابق اصول نافذه و معیار های علمی است؟'),
  (10, 1, 'آیا در فصل دوم، بررسی آثار گذشته مطابق اصول صورت گرفته است؟'),
  (11, 1, 'آیا مواد و روش تحقیق در فصل سوم با اصول نافذه و معیار ها مطابقت دارد؟'),
  (12, 1, 'آیا نتایج/ یافته ها در فصل چهارم با اصول و معیار ها مطابقت دارد؟'),
  (13, 1, 'آیا مناقشه و نتیجه گیری در فصل پنجم با اصول نافذه مطابقت دارد؟'),
  (14, 1, 'آیا پیشنهادات منطقی و معیاری است؟'),
  (15, 1, 'آیا منابع مطابق اصول نافذه است؟'),
  (16, 1, 'آیا ضمایم مطابق اصول نافذه است یانه؟ اگر نیست دلیل آن چیست؟'),
  (17, 1, 'آیا اندازه خط مطابق معیار های نگارش و اصول است؟'),
  (18, 1, 'آیا منابع مطابق اصول نافذه تنظیم شده است؟'),
  (19, 1, 'آیا ساختار شکلی پروژه/ تیزس مطابق اصول است؟'),
  (20, 2, 'آیا محقق از زبان بدنی استفاده کرد؟'),
  (21, 2, 'آیا پی پی تی مطابق اصول است؟'),
  (22, 2, 'آیا حواس ارائه کننده با شنونده ها ارتباط دارد؟'),
  (23, 2, 'آیا در ارائه او فصاحت و بلاغت موجود بود؟'),
  (24, 3, 'آیا اهداف، پرسش ها و فرضیه های تحقیق به صورت واضح تعریف شده است یا نه؟'),
  (25, 3, 'آیا پیشینه تحقیق به صورت خلاصه ذکر شده است ویا موضوع دوباره مرور شده است یا نه؟'),
  (26, 3, 'آیا میتودولوژی به کار رفته در تحقیق تشریح شده است؟'),
  (27, 3, 'آیا یافته ها(نتایج) به گونه منطقی ارائه شده است؟'),
  (28, 3, 'آیا در مورد تأثیر و اهمیت تحقیق بحث شده است؟'),
  (29, 3, 'آیا خلاصه نتایج اصلی و یافته را دارد یا نه؟'),
  (30, 3, 'برای حمایت از دیدگاه خود، نظریات مرتبط ارائه شده است و از ( گراف ها، چارت ها و دیاگرام ها ) استفاده شده است یا نه؟'),
  (31, 3, 'از سلایدهای معیاری و مسلکی کار گرفته شده است یا نه؟'),
  (32, 3, 'آیا اندازه خط، رنگ و ترتیب برای ایجاد سهولت در مطالعه درست سلاید ها به کار رفته است یا نه؟'),
  (33, 4, 'آیا به گونه واضح مطالب به شنوندگان ارائه گردید وارتباط چشمی با آنها برقرار بود یا نه؟'),
  (34, 4, 'آیا پریزنتیشن برای شنوندگان واضح و جالب بود؟'),
  (35, 4, 'به سوالات مطرح شده، به گونه کوتاه و مطمئن جواب داد یا نه؟'),
  (36, 4, 'با در نظر داشت موقعیت و ضرورت، لباس مناسب پوشیده بود یا نه؟'),
  (37, 4, 'برای تنظیم و ترتیب وسایل مورد نیاز، سروقت آمده بود یا نه؟'),
  (38, 5, 'آیا پریزنتیشن خود را به طور منظم و خاص تنظیم کرده بود و شنوندگان از آن بهره مند شدند یا نه؟'),
  (39, 5, 'آیا ارائه کننده پریزنتیشن با شیوه های مناسب، اشتراک کنندگان و شنوندگان را به سهم گیری وادار کرد یا نه؟'),
  (40, 5, 'به عکس العمل های مخاطبان پاسخ داد یا نه؟ رفتار خود را حسب توقع آنها تنظیم کرده بود یا نه؟'),
  (41, 5, 'آیا برای مخاطبان برگ نوشته ها یا منابع اضافی ترتیب و در اختیار آنها گذاشته بود یا نه؟'),
  (42, 5, 'ارائه پریزنتیشن و بحث راجع به موضوع برای شنوندگان جالب بود یا نه؟'),
  (43, 6, 'آیا در مدت تعیین شده، پریزنتیشن خود را موفقانه ارائه کرد یا نه؟'),
  (44, 6, 'با توجه به چوکات زمانی تعیین شده، در ارائه مطالب خیلی مهم و ارزشمند اولویت داده بود یا نه؟');

-- About Us team contacts (editable by the Super Admin from the About page).
-- member_key links each row to the hardcoded name/role translations in the
-- frontend (pages.about.nameBakhshi / nameHemat).
INSERT IGNORE INTO about_team_members (team_member_id, member_key, linkedin, github, email, phone, sort_order, created_at, updated_at) VALUES
  (1, 'bakhshi', 'https://www.linkedin.com/', 'https://github.com/hedayatbakhshi', 'hedayatbakhshi001@gmail.com', '+93730518897', 1, NOW(), NOW()),
  (2, 'hemat', 'https://www.linkedin.com/in/muhammad-shuaib-hemat', 'https://github.com/muhammad-shuaib-hemat', 'muhammadshuaib.hemat@gmail.com', '+93 7X XXX XXXX', 2, NOW(), NOW());

-- =====================================================================
-- END OF SEED DATA
-- =====================================================================
