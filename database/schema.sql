-- =====================================================================
-- GRADUATE PROGRAM MANAGEMENT SYSTEM (GPMS)
-- DATABASE SCHEMA  (schema.sql)
-- ---------------------------------------------------------------------
-- Source of truth : SRS (03), Database Dictionary (05),
--                   Implementation Roadmap (07), SDD (04)
-- Engine          : InnoDB
-- Charset         : utf8mb4 / utf8mb4_unicode_ci
-- Target          : MySQL 8+ / MariaDB 10.5+
--
-- Tables are created in the Roadmap's 9 dependency phases.
-- All FKs use ON DELETE RESTRICT to protect historical records (BR-049).
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

CREATE DATABASE IF NOT EXISTS gpms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE gpms;

-- ---------------------------------------------------------------------
-- DROP TABLES (reverse dependency order, for idempotent re-runs)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS about_team_members;
DROP TABLE IF EXISTS personal_access_tokens;
DROP TABLE IF EXISTS activity_logs;
DROP TABLE IF EXISTS checklist_answers;
DROP TABLE IF EXISTS checklist_questions;
DROP TABLE IF EXISTS checklist_categories;
DROP TABLE IF EXISTS thesis_checklists;
DROP TABLE IF EXISTS document_library_approvals;
DROP TABLE IF EXISTS librarians;
DROP TABLE IF EXISTS libraries;
DROP TABLE IF EXISTS receiving_documents;
DROP TABLE IF EXISTS student_thesis_score;
DROP TABLE IF EXISTS defense_evaluation_referees;
DROP TABLE IF EXISTS evaluation_scores;
DROP TABLE IF EXISTS evaluation_criteria;
DROP TABLE IF EXISTS defense_evaluations;
DROP TABLE IF EXISTS defense_participants;
DROP TABLE IF EXISTS table_of_participants;
DROP TABLE IF EXISTS commitment_documents;
DROP TABLE IF EXISTS commitment_forms;
DROP TABLE IF EXISTS defense_referees;
DROP TABLE IF EXISTS verification_forms;
DROP TABLE IF EXISTS research_progress_reports;
DROP TABLE IF EXISTS proposals;
DROP TABLE IF EXISTS committee_decisions;
DROP TABLE IF EXISTS committee_opinions;
DROP TABLE IF EXISTS committee_members;
DROP TABLE IF EXISTS committees;
DROP TABLE IF EXISTS suggested_supervisor_teachers;
DROP TABLE IF EXISTS suggested_topics;
DROP TABLE IF EXISTS suggestion_forms;
DROP TABLE IF EXISTS student_programs;
DROP TABLE IF EXISTS locations_of_presentation;
DROP TABLE IF EXISTS constants;
DROP TABLE IF EXISTS supervisor_teachers;
DROP TABLE IF EXISTS students;
DROP TABLE IF EXISTS user_organizations;
DROP TABLE IF EXISTS role_permission;
DROP TABLE IF EXISTS user_role;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS subjects;
DROP TABLE IF EXISTS semesters;
DROP TABLE IF EXISTS classes;
DROP TABLE IF EXISTS educational_plans;
DROP TABLE IF EXISTS degrees;
DROP TABLE IF EXISTS departments;
DROP TABLE IF EXISTS faculties;
DROP TABLE IF EXISTS universities;

-- =====================================================================
-- PHASE 1 : SYSTEM ORGANIZATION
-- =====================================================================

-- Universities (FR-054..059 / Dictionary #1)
CREATE TABLE universities (
  university_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  university_name VARCHAR(255) NOT NULL,
  address         VARCHAR(500) NULL,
  status          ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at      TIMESTAMP NULL DEFAULT NULL,
  updated_at      TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (university_id),
  UNIQUE KEY uq_universities_name (university_name),
  KEY idx_universities_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-054..FR-059 | University 1-N Faculty';

-- Faculties (FR-060..064 / Dictionary #2)
CREATE TABLE faculties (
  faculty_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  university_id INT UNSIGNED NOT NULL,
  faculty_name  VARCHAR(255) NOT NULL,
  status        ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at    TIMESTAMP NULL DEFAULT NULL,
  updated_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (faculty_id),
  UNIQUE KEY uq_faculties_univ_name (university_id, faculty_name),
  CONSTRAINT fk_faculties_university FOREIGN KEY (university_id)
    REFERENCES universities (university_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-060..FR-064 | Faculty 1-N Department';

-- Departments (FR-065..069 / Dictionary #3)
CREATE TABLE departments (
  department_id  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  faculty_id     INT UNSIGNED NOT NULL,
  department_name VARCHAR(255) NOT NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (department_id),
  UNIQUE KEY uq_departments_fac_name (faculty_id, department_name),
  CONSTRAINT fk_departments_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculties (faculty_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-065..FR-069 | Department 1-N StudentProgram, 1-N SupervisorTeacher';

-- =====================================================================
-- PHASE 2 : ACADEMIC STRUCTURE
-- =====================================================================

-- Degrees (FR-070..072 / Dictionary #4)
CREATE TABLE degrees (
  degree_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  degree_name  VARCHAR(150) NOT NULL,
  level        ENUM('masters','phd') NOT NULL DEFAULT 'masters',
  description  TEXT NULL,
  created_at   TIMESTAMP NULL DEFAULT NULL,
  updated_at   TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (degree_id),
  UNIQUE KEY uq_degrees_name (degree_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-070..FR-072 | Degree 1-N StudentProgram';

-- Educational Plans (FR-073..075 / Dictionary #5) — degree per BR-005
CREATE TABLE educational_plans (
  educational_plan_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  department_id       INT UNSIGNED NOT NULL,
  degree_id           INT UNSIGNED NOT NULL,
  plan_name           VARCHAR(255) NOT NULL,
  approval_date       DATE NULL,
  created_at          TIMESTAMP NULL DEFAULT NULL,
  updated_at          TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (educational_plan_id),
  UNIQUE KEY uq_plans_dept_degree (department_id, degree_id),
  CONSTRAINT fk_plans_department FOREIGN KEY (department_id)
    REFERENCES departments (department_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_plans_degree FOREIGN KEY (degree_id)
    REFERENCES degrees (degree_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-073..FR-075 | one plan per department per degree (BR-005); EducationalPlan 1-N Class';

-- Classes (FR-076..078 / Dictionary #6)
CREATE TABLE classes (
  class_id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  educational_plan_id INT UNSIGNED NOT NULL,
  class_name         VARCHAR(150) NOT NULL,
  year               TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '1=First Year (semesters 1-2), 2=Second Year (semesters 3-4)',
  created_at         TIMESTAMP NULL DEFAULT NULL,
  updated_at         TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (class_id),
  UNIQUE KEY uq_classes_plan_name (educational_plan_id, class_name),
  CONSTRAINT fk_classes_plan FOREIGN KEY (educational_plan_id)
    REFERENCES educational_plans (educational_plan_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-076..FR-078 | Class 1-N Semester';

-- Semesters (FR-079..081 / Dictionary #7)
CREATE TABLE semesters (
  semester_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  class_id        INT UNSIGNED NOT NULL,
  semester_number TINYINT UNSIGNED NOT NULL,
  created_at      TIMESTAMP NULL DEFAULT NULL,
  updated_at      TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (semester_id),
  UNIQUE KEY uq_semesters_class_num (class_id, semester_number),
  CONSTRAINT fk_semesters_class FOREIGN KEY (class_id)
    REFERENCES classes (class_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-079..FR-081 | Semester 1-N Subject';

-- Subjects / Book Information (FR-082..085 / Dictionary #8)
CREATE TABLE subjects (
  subject_id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  semester_id      INT UNSIGNED NOT NULL,
  subject_code     VARCHAR(30) NOT NULL,
  subject_name     VARCHAR(255) NOT NULL,
  credit_hours     DECIMAL(3,1) UNSIGNED NOT NULL DEFAULT 0,
  subject_type     ENUM('asasi','ekhtesasi','pohantoon_shamul','hama_shamul') NOT NULL DEFAULT 'asasi',
  theory_hours     TINYINT UNSIGNED NULL,
  practical_hours  TINYINT UNSIGNED NULL,
  book_information TEXT NULL,
  created_at       TIMESTAMP NULL DEFAULT NULL,
  updated_at       TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (subject_id),
  UNIQUE KEY uq_subjects_sem_code (semester_id, subject_code),
  CONSTRAINT fk_subjects_semester FOREIGN KEY (semester_id)
    REFERENCES semesters (semester_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-082..FR-085 | Subject code/name/credit/type per approved design';

-- =====================================================================
-- PHASE 3 : USER MANAGEMENT AND RBAC
-- =====================================================================

-- Users (FR-001..030 / Dictionary #24)
CREATE TABLE users (
  user_id        INT UNSIGNED NOT NULL AUTO_INCREMENT,
  username       VARCHAR(100) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  email          VARCHAR(255) NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  last_login_at  TIMESTAMP NULL DEFAULT NULL,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_users_username (username),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-001..FR-030 | hashed passwords only; active gate on login';

-- Roles (FR-031..040 / Dictionary #25)
CREATE TABLE roles (
  role_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  role_name   VARCHAR(100) NOT NULL,
  description TEXT NULL,
  created_at  TIMESTAMP NULL DEFAULT NULL,
  updated_at  TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (role_id),
  UNIQUE KEY uq_roles_name (role_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-031..FR-040 | RBAC roles';

-- Permissions (FR-041..053 / Dictionary #26)
CREATE TABLE permissions (
  permission_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  permission_name VARCHAR(150) NOT NULL,
  description     TEXT NULL,
  created_at      TIMESTAMP NULL DEFAULT NULL,
  updated_at      TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (permission_id),
  UNIQUE KEY uq_permissions_name (permission_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-041..FR-053 | permission codes like student.create';

-- User Role junction (FR-037..039 / Dictionary #27)
CREATE TABLE user_role (
  user_role_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      INT UNSIGNED NOT NULL,
  role_id      INT UNSIGNED NOT NULL,
  created_at   TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (user_role_id),
  UNIQUE KEY uq_user_role (user_id, role_id),
  KEY idx_user_role_role (role_id),
  CONSTRAINT fk_user_role_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_user_role_role FOREIGN KEY (role_id)
    REFERENCES roles (role_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='BR-043..BR-045 | user may hold multiple roles; role deletion blocked while assigned (FR-034)';

-- Role Permission junction (FR-040 / Dictionary #28)
CREATE TABLE role_permission (
  role_permission_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  role_id            INT UNSIGNED NOT NULL,
  permission_id      INT UNSIGNED NOT NULL,
  created_at         TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (role_permission_id),
  UNIQUE KEY uq_role_permission (role_id, permission_id),
  KEY idx_role_permission_perm (permission_id),
  CONSTRAINT fk_role_perm_role FOREIGN KEY (role_id)
    REFERENCES roles (role_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_role_perm_perm FOREIGN KEY (permission_id)
    REFERENCES permissions (permission_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='BR-044..BR-046 | permissions assigned only through roles';

-- User Organization scope (SEC-015..019 / Roadmap Phase 3 #14)
CREATE TABLE user_organizations (
  user_organization_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id              INT UNSIGNED NOT NULL,
  university_id        INT UNSIGNED NULL,
  faculty_id           INT UNSIGNED NULL,
  department_id        INT UNSIGNED NULL,
  created_at           TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (user_organization_id),
  KEY idx_user_org_user (user_id),
  KEY idx_user_org_university (university_id),
  KEY idx_user_org_faculty (faculty_id),
  KEY idx_user_org_department (department_id),
  CONSTRAINT fk_user_org_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_user_org_university FOREIGN KEY (university_id)
    REFERENCES universities (university_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_user_org_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculties (faculty_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_user_org_department FOREIGN KEY (department_id)
    REFERENCES departments (department_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='SEC-015..SEC-019 | hierarchical organizational scope per user';

-- =====================================================================
-- PHASE 4 : PEOPLE MANAGEMENT
-- =====================================================================

-- Students (FR-086..090 / Dictionary #9)
CREATE TABLE students (
  student_id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  registration_number VARCHAR(50) NULL,
  name               VARCHAR(150) NOT NULL,
  father_name        VARCHAR(150) NULL,
  grandfather_name   VARCHAR(150) NULL,
  name_dari          VARCHAR(150) NULL,
  name_english       VARCHAR(150) NULL,
  last_name          VARCHAR(150) NULL,
  last_name_english  VARCHAR(150) NULL,
  father_name_english VARCHAR(150) NULL,
  grandfather_name_english VARCHAR(150) NULL,
  contact_information VARCHAR(100) NULL,
  whatsapp           VARCHAR(50) NULL,
  gender             VARCHAR(20) NULL,
  photo_path         VARCHAR(500) NULL,
  date_of_birth      DATE NULL,
  birthplace         VARCHAR(255) NULL,
  birthplace_dari    VARCHAR(255) NULL,
  birthplace_english VARCHAR(255) NULL,
  province_dari      VARCHAR(100) NULL,
  province_english   VARCHAR(100) NULL,
  permanent_province  VARCHAR(100) NULL,
  permanent_district  VARCHAR(100) NULL,
  permanent_village   VARCHAR(255) NULL,
  current_province    VARCHAR(100) NULL,
  current_district    VARCHAR(100) NULL,
  current_village     VARCHAR(255) NULL,
  tazkira_number     VARCHAR(50) NULL,
  tazkira_volume     VARCHAR(50) NULL,
  tazkira_page       VARCHAR(50) NULL,
  tazkira_registration_number VARCHAR(50) NULL,
  tazkira_electronic VARCHAR(100) NULL,
  bachelor_institution VARCHAR(255) NULL,
  bachelor_field     VARCHAR(255) NULL,
  bachelor_graduation_year SMALLINT UNSIGNED NULL,
  admission_year     SMALLINT UNSIGNED NULL,
  concours_score     DECIMAL(5,2) NULL,
  master_institution VARCHAR(255) NULL,
  master_field       VARCHAR(255) NULL,
  master_graduation_year SMALLINT UNSIGNED NULL,
  master_admission_year SMALLINT UNSIGNED NULL,
  job_title          VARCHAR(255) NULL,
  workplace          VARCHAR(255) NULL,
  ministry           VARCHAR(255) NULL,
  office_location    VARCHAR(255) NULL,
  emergency_contact_name VARCHAR(150) NULL,
  emergency_contact_relationship VARCHAR(100) NULL,
  emergency_contact_phone VARCHAR(50) NULL,
  emergency_contact_address VARCHAR(500) NULL,
  email              VARCHAR(255) NULL,
  created_at         TIMESTAMP NULL DEFAULT NULL,
  updated_at         TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (student_id),
  UNIQUE KEY uq_students_registration (registration_number),
  KEY idx_students_name (name),
  KEY idx_students_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-086..FR-090 | stored once, reused via StudentID';

-- Supervisor Teachers (FR-100..104 / Dictionary #11)
-- user_id links the teacher record to a user account so SEC-019 ("assigned
-- students only") can resolve which supervisor a logged-in teacher is.
CREATE TABLE supervisor_teachers (
  supervisor_teacher_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  department_id         INT UNSIGNED NOT NULL,
  user_id               INT UNSIGNED NULL,
  name                  VARCHAR(150) NOT NULL,
  academic_rank         VARCHAR(100) NULL,
  contact_information   VARCHAR(100) NULL,
  created_at            TIMESTAMP NULL DEFAULT NULL,
  updated_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (supervisor_teacher_id),
  KEY idx_supervisors_department (department_id),
  KEY idx_supervisors_name (name),
  UNIQUE KEY uq_supervisors_user (user_id),
  CONSTRAINT fk_supervisors_department FOREIGN KEY (department_id)
    REFERENCES departments (department_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_supervisors_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-100..FR-104 | may supervise many student programs';

-- =====================================================================
-- PHASE 5 : STUDENT ACADEMIC CORE
-- =====================================================================

-- Locations of presentation (Dictionary #32)
CREATE TABLE locations_of_presentation (
  location_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  location_name VARCHAR(255) NOT NULL,
  issued_date   DATE NULL,
  created_at    TIMESTAMP NULL DEFAULT NULL,
  updated_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (location_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Dictionary #32 | Location 1-N DefenseEvaluation';

-- Constant reference values (Dictionary #31 / #40)
CREATE TABLE constants (
  constant_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  constant_name VARCHAR(150) NOT NULL,
  created_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (constant_id),
  UNIQUE KEY uq_constants_name (constant_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Dictionary #31 | e.g. Research Proposal, Research Report';

-- Student Program — CENTRAL ENTITY (FR-091..099 / Dictionary #10)
CREATE TABLE student_programs (
  student_program_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id            INT UNSIGNED NOT NULL,
  department_id         INT UNSIGNED NOT NULL,
  degree_id             INT UNSIGNED NOT NULL,
  educational_plan_id   INT UNSIGNED NOT NULL,
  class_id              INT UNSIGNED NULL,
  semester_id           INT UNSIGNED NULL,
  supervisor_teacher_id INT UNSIGNED NULL,
  suggested_topic_id    INT UNSIGNED NULL,
  decision_id           INT UNSIGNED NULL,
  academic_status       ENUM('active','suspended','graduated','withdrawn') NOT NULL DEFAULT 'active',
  start_date            DATE NULL,
  enrollment_date       DATE NULL,
  graduation_year       SMALLINT UNSIGNED NULL,
  section               VARCHAR(50) NULL,
  concours_id           VARCHAR(50) NULL,
  created_at            TIMESTAMP NULL DEFAULT NULL,
  updated_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (student_program_id),
  KEY idx_sp_status (academic_status),
  KEY idx_sp_department (department_id),
  KEY idx_sp_supervisor (supervisor_teacher_id),
  KEY idx_sp_degree (degree_id),
  KEY idx_sp_class (class_id),
  KEY idx_sp_semester (semester_id),
  UNIQUE KEY uk_sp_concours (concours_id),
  CONSTRAINT fk_sp_student FOREIGN KEY (student_id)
    REFERENCES students (student_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_department FOREIGN KEY (department_id)
    REFERENCES departments (department_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_degree FOREIGN KEY (degree_id)
    REFERENCES degrees (degree_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_plan FOREIGN KEY (educational_plan_id)
    REFERENCES educational_plans (educational_plan_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_supervisor FOREIGN KEY (supervisor_teacher_id)
    REFERENCES supervisor_teachers (supervisor_teacher_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_class FOREIGN KEY (class_id)
    REFERENCES classes (class_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_semester FOREIGN KEY (semester_id)
    REFERENCES semesters (semester_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_sp_decision FOREIGN KEY (decision_id)
    REFERENCES committee_decisions (committee_decision_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_sp_suggested_topic FOREIGN KEY (suggested_topic_id)
    REFERENCES suggested_topics (suggested_topic_id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-091..FR-099 | central hub for all workflow documents (BR-011)';

-- =====================================================================
-- PHASE 6 : RESEARCH WORKFLOW
-- =====================================================================

-- Suggestion Forms (FR-105..110 / Dictionary #12)
CREATE TABLE suggestion_forms (
  suggestion_form_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id INT UNSIGNED NOT NULL,
  submission_date    DATE NULL,
  research_type      VARCHAR(255) NULL,
  status             ENUM('draft','submitted','under_review','approved','rejected') NOT NULL DEFAULT 'draft',
  created_at         TIMESTAMP NULL DEFAULT NULL,
  updated_at         TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (suggestion_form_id),
  UNIQUE KEY uq_suggestion_program (student_program_id),
  CONSTRAINT fk_suggestion_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-105..FR-110 | one suggestion form per student program (BR-016)';

-- Suggested Topics (FR-107 / Dictionary n/a — per SRS)
CREATE TABLE suggested_topics (
  suggested_topic_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  suggestion_form_id    INT UNSIGNED NOT NULL,
  topic_name            VARCHAR(500) NOT NULL,
  confirmation_status   ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  student_verification  TINYINT(1) NOT NULL DEFAULT 0,
  created_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (suggested_topic_id),
  UNIQUE KEY uq_suggested_topic_form_topic (suggestion_form_id, suggested_topic_id),
  KEY idx_suggested_topic_form (suggestion_form_id),
  CONSTRAINT fk_suggested_topic_form FOREIGN KEY (suggestion_form_id)
    REFERENCES suggestion_forms (suggestion_form_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-107 | multivalued topics stored separately (FR-109)';

-- Suggested Supervisor Teachers (FR-108 / Dictionary n/a — per SRS)
CREATE TABLE suggested_supervisor_teachers (
  suggested_supervisor_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  suggestion_form_id      INT UNSIGNED NOT NULL,
  supervisor_teacher_id   INT UNSIGNED NOT NULL,
  confirmation_status     ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  created_at              TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (suggested_supervisor_id),
  UNIQUE KEY uq_suggested_supervisor (suggestion_form_id, supervisor_teacher_id),
  UNIQUE KEY uq_suggested_sup_form_sup (suggestion_form_id, suggested_supervisor_id),
  CONSTRAINT fk_suggested_sup_form FOREIGN KEY (suggestion_form_id)
    REFERENCES suggestion_forms (suggestion_form_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_suggested_sup_teacher FOREIGN KEY (supervisor_teacher_id)
    REFERENCES supervisor_teachers (supervisor_teacher_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-108 | multivalued supervisors stored separately (FR-109)';

-- Committees (FR-111..113 / Dictionary #29)
CREATE TABLE committees (
  committee_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  committee_name VARCHAR(255) NOT NULL,
  department_id  INT UNSIGNED NOT NULL,
  degree_id      INT UNSIGNED NOT NULL,
  academic_year  VARCHAR(20) NULL,
  status         ENUM('active','inactive') NOT NULL DEFAULT 'active',
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (committee_id),
  KEY idx_committees_department (department_id),
  CONSTRAINT fk_committees_department FOREIGN KEY (department_id)
    REFERENCES departments (department_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_committees_degree FOREIGN KEY (degree_id)
    REFERENCES degrees (degree_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-111..FR-113 | Committee 1-N CommitteeMember';

-- Committee Members (FR-112..113 / Dictionary #30)
CREATE TABLE committee_members (
  committee_member_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  committee_id          INT UNSIGNED NOT NULL,
  supervisor_teacher_id INT UNSIGNED NOT NULL,
  role                  VARCHAR(100) NULL,
  section               VARCHAR(100) NULL,
  created_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (committee_member_id),
  UNIQUE KEY uq_committee_member (committee_id, supervisor_teacher_id),
  CONSTRAINT fk_committee_member_committee FOREIGN KEY (committee_id)
    REFERENCES committees (committee_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_committee_member_teacher FOREIGN KEY (supervisor_teacher_id)
    REFERENCES supervisor_teachers (supervisor_teacher_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-112..FR-113 | members reference SupervisorTeacher records';

-- Committee Opinions (FR-114)
CREATE TABLE committee_opinions (
  committee_opinion_id  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  committee_id          INT UNSIGNED NOT NULL,
  supervisor_teacher_id INT UNSIGNED NOT NULL,
  opinion               TEXT NULL,
  recommendation        TEXT NULL,
  opinion_date          DATE NULL,
  created_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (committee_opinion_id),
  KEY idx_committee_opinions_committee (committee_id),
  -- FR-114: an opinion is written by a member of that committee. The composite
  -- FK ties the author to the committee_members junction, so a supervisor who
  -- is not on the committee cannot record an opinion.
  CONSTRAINT fk_committee_opinions_member FOREIGN KEY (committee_id, supervisor_teacher_id)
    REFERENCES committee_members (committee_id, supervisor_teacher_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-114 | record committee opinions and recommendations';

-- Committee Decisions (FR-115..116 / Roadmap Phase 6 #21)
CREATE TABLE committee_decisions (
  committee_decision_id     INT UNSIGNED NOT NULL AUTO_INCREMENT,
  suggestion_form_id        INT UNSIGNED NOT NULL,
  committee_id              INT UNSIGNED NOT NULL,
  approved_topic_id         INT UNSIGNED NULL,
  approved_supervisor_id    INT UNSIGNED NULL,
  decision_date             DATE NULL,
  remarks                   TEXT NULL,
  chairman_verification     ENUM('VERIFIED','NOT_VERIFIED') NULL,
  created_at                TIMESTAMP NULL DEFAULT NULL,
  updated_at                TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (committee_decision_id),
  UNIQUE KEY uq_committee_decision_form (suggestion_form_id),
  UNIQUE KEY uq_committee_decision_topic (approved_topic_id),
  KEY idx_committee_decisions_committee (committee_id),
  CONSTRAINT fk_committee_decision_form FOREIGN KEY (suggestion_form_id)
    REFERENCES suggestion_forms (suggestion_form_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_committee_decision_committee FOREIGN KEY (committee_id)
    REFERENCES committees (committee_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  -- FR-115/116: the approved topic and supervisor must belong to the SAME
  -- suggestion form as the decision (not another form's). Composite FKs make
  -- that a database invariant; the app also validates it with a clean 422.
  CONSTRAINT fk_committee_decision_topic FOREIGN KEY (suggestion_form_id, approved_topic_id)
    REFERENCES suggested_topics (suggestion_form_id, suggested_topic_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_committee_decision_supervisor FOREIGN KEY (suggestion_form_id, approved_supervisor_id)
    REFERENCES suggested_supervisor_teachers (suggestion_form_id, suggested_supervisor_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-115..FR-116 | approves one topic + one supervisor (referenced, not duplicated)';

-- Proposals (FR-117..121 / Dictionary #13)
CREATE TABLE proposals (
  proposal_id       INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id INT UNSIGNED NOT NULL,
  decision_id        INT UNSIGNED NULL,
  title             VARCHAR(500) NOT NULL,
  pdf_path          VARCHAR(500) NULL,
  word_path         VARCHAR(500) NULL,
  submission_date   DATE NULL,
  version           TINYINT UNSIGNED NOT NULL DEFAULT 1,
  created_at        TIMESTAMP NULL DEFAULT NULL,
  updated_at        TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (proposal_id),
  UNIQUE KEY uq_proposals_title (title),
  KEY idx_proposals_program (student_program_id),
  KEY idx_proposals_submission (submission_date),
  CONSTRAINT fk_proposals_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_proposals_decision FOREIGN KEY (decision_id)
    REFERENCES committee_decisions (committee_decision_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-117..FR-121 | only file paths stored; versioned replacement (FR-121)';

-- Research Progress Reports (FR-122..128 / Dictionary #14)
CREATE TABLE research_progress_reports (
  progress_report_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id INT UNSIGNED NOT NULL,
  report_date        DATE NOT NULL,
  supervisor_opinion TEXT NULL,
  approval_status    ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  remarks            TEXT NULL,
  created_at         TIMESTAMP NULL DEFAULT NULL,
  updated_at         TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (progress_report_id),
  KEY idx_progress_reports_program (student_program_id),
  KEY idx_progress_reports_date (report_date),
  CONSTRAINT fk_progress_reports_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-122..FR-128 | history preserved (FR-128)';

-- =====================================================================
-- PHASE 7 : DEFENSE WORKFLOW
-- =====================================================================

-- Verification Forms (FR-129..135 / Dictionary #38)
CREATE TABLE verification_forms (
  verification_form_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id   INT UNSIGNED NOT NULL,
  verification_date    DATE NULL,
  status               ENUM('pending','verified','rejected') NOT NULL DEFAULT 'pending',
  defense_date         DATE NULL,
  remarks              TEXT NULL,
  created_at           TIMESTAMP NULL DEFAULT NULL,
  updated_at           TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (verification_form_id),
  UNIQUE KEY uq_verification_program (student_program_id),
  CONSTRAINT fk_verification_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-129..FR-135 | only verified programs may proceed (FR-135)';

-- Declaration of Commitment / تعهد نامه (one per student program)
CREATE TABLE commitment_forms (
  commitment_form_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id   INT UNSIGNED NOT NULL,
  father_name          VARCHAR(150) NULL,
  job_title            VARCHAR(255) NULL,
  workplace            VARCHAR(255) NULL,
  ministry             VARCHAR(255) NULL,
  verified             TINYINT(1) NOT NULL DEFAULT 0,
  created_at           TIMESTAMP NULL DEFAULT NULL,
  updated_at           TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (commitment_form_id),
  UNIQUE KEY uq_commitment_program (student_program_id),
  CONSTRAINT fk_commitment_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Declaration of Commitment (تعهد نامه) per student program';

-- Commitment document template (تعهد نامه print conditions — editable by admins)
CREATE TABLE commitment_documents (
  commitment_document_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  title          TEXT NULL,
  clauses        JSON NULL,
  ending         TEXT NULL,
  sig_line_1     TEXT NULL,
  sig_line_2     TEXT NULL,
  sig_date       TEXT NULL,
  note_title     TEXT NULL,
  note_body      TEXT NULL,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (commitment_document_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Editable template for the تعهد نامه print document';

-- Defense Referees (FR-136..140 / Dictionary #39)
CREATE TABLE defense_referees (
  defense_referee_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  verification_form_id INT UNSIGNED NOT NULL,
  supervisor_teacher_id INT UNSIGNED NOT NULL,
  chairman_signature   TINYINT(1) NOT NULL DEFAULT 0,
  created_at           TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (defense_referee_id),
  UNIQUE KEY uq_defense_referee (verification_form_id, supervisor_teacher_id),
  CONSTRAINT fk_defense_referee_verification FOREIGN KEY (verification_form_id)
    REFERENCES verification_forms (verification_form_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_defense_referee_teacher FOREIGN KEY (supervisor_teacher_id)
    REFERENCES supervisor_teachers (supervisor_teacher_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-136..FR-140 | referees live in own entity (FR-133); no duplicates (FR-140)';

-- Table of Participants (FR-203..209 / Dictionary #37)
CREATE TABLE table_of_participants (
  participant_table_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id   INT UNSIGNED NOT NULL,
  created_at           TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (participant_table_id),
  KEY idx_participant_table_program (student_program_id),
  CONSTRAINT fk_participant_table_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-203..FR-209 | participant list per defense (Dictionary #37)';

-- Defense Participants (FR-203..209 / Dictionary #36)
CREATE TABLE defense_participants (
  participant_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  participant_table_id INT UNSIGNED NOT NULL,
  name                VARCHAR(150) NOT NULL,
  last_name           VARCHAR(150) NULL,
  job                 VARCHAR(150) NULL,
  workplace           VARCHAR(255) NULL,
  confirmation_status ENUM('pending','confirmed','not_confirmed') NOT NULL DEFAULT 'pending',
  created_at          TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (participant_id),
  KEY idx_defense_participants_table (participant_table_id),
  CONSTRAINT fk_defense_participants_table FOREIGN KEY (participant_table_id)
    REFERENCES table_of_participants (participant_table_id) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-203..FR-209 | confirmation status replaces handwritten signatures (FR-208)';

-- Defense Evaluations (FR-141..147 / Dictionary #21)
CREATE TABLE defense_evaluations (
  defense_evaluation_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id    INT UNSIGNED NOT NULL,
  location_id           INT UNSIGNED NULL,
  defense_date          DATE NULL,
  total_score           DECIMAL(5,2) NULL,
  max_score             DECIMAL(5,2) NULL,
  final_grade           VARCHAR(50) NULL,
  status                ENUM('pending','completed') NOT NULL DEFAULT 'pending',
  created_at            TIMESTAMP NULL DEFAULT NULL,
  updated_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (defense_evaluation_id),
  UNIQUE KEY uq_defense_evaluation_program (student_program_id),
  KEY idx_defense_evaluations_location (location_id),
  CONSTRAINT fk_defense_evaluation_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_defense_evaluation_location FOREIGN KEY (location_id)
    REFERENCES locations_of_presentation (location_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-141..FR-147 | total computed from scores (FR-145); grade automatic (FR-147)';

-- Evaluation Criteria (FR-148..150 / Dictionary #22)
CREATE TABLE evaluation_criteria (
  criterion_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  criterion_name VARCHAR(255) NOT NULL,
  category       VARCHAR(255) NULL,
  sort_order     INT UNSIGNED NOT NULL DEFAULT 0,
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  maximum_score  DECIMAL(5,2) NOT NULL,
  description    TEXT NULL,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (criterion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-148..FR-150 | reusable criteria (FR-150)';

-- Evaluation Scores (FR-151..155 / Dictionary #23)
CREATE TABLE evaluation_scores (
  evaluation_score_id  INT UNSIGNED NOT NULL AUTO_INCREMENT,
  defense_evaluation_id INT UNSIGNED NOT NULL,
  criterion_id         INT UNSIGNED NOT NULL,
  score                DECIMAL(5,2) NOT NULL,
  created_at           TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (evaluation_score_id),
  UNIQUE KEY uq_evaluation_score (defense_evaluation_id, criterion_id),
  KEY idx_evaluation_scores_criterion (criterion_id),
  CONSTRAINT fk_evaluation_score_evaluation FOREIGN KEY (defense_evaluation_id)
    REFERENCES defense_evaluations (defense_evaluation_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_evaluation_score_criterion FOREIGN KEY (criterion_id)
    REFERENCES evaluation_criteria (criterion_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT chk_evaluation_score_positive CHECK (score >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-151..FR-155 | one score per criterion (FR-154); capped in app layer (FR-155)';

-- Thesis Defense Score (0–60, per evaluation, distinct values)
CREATE TABLE student_thesis_score (
  student_thesis_score_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  evaluation_id           INT UNSIGNED NOT NULL,
  score                  DECIMAL(5,2) NOT NULL,
  created_at             TIMESTAMP NULL DEFAULT NULL,
  updated_at             TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (student_thesis_score_id),
  UNIQUE KEY uq_student_thesis_score (evaluation_id, score),
  CONSTRAINT fk_student_thesis_score_evaluation FOREIGN KEY (evaluation_id)
    REFERENCES defense_evaluations (defense_evaluation_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_student_thesis_score_range CHECK (score >= 0 AND score <= 60)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Thesis defense score (0-60); a score value can be recorded once per evaluation';

-- Defense Evaluation Referees (FR-156..161)
CREATE TABLE defense_evaluation_referees (
  defense_evaluation_referee_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  defense_evaluation_id         INT UNSIGNED NOT NULL,
  defense_referee_id            INT UNSIGNED NOT NULL,
  created_at                    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (defense_evaluation_referee_id),
  UNIQUE KEY uq_defense_eval_referee (defense_evaluation_id, defense_referee_id),
  CONSTRAINT fk_defense_eval_referee_evaluation FOREIGN KEY (defense_evaluation_id)
    REFERENCES defense_evaluations (defense_evaluation_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_defense_eval_referee_referee FOREIGN KEY (defense_referee_id)
    REFERENCES defense_referees (defense_referee_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-156..FR-161 | names resolved via relationships (FR-161)';

-- =====================================================================
-- PHASE 8 : DOCUMENT MANAGEMENT
-- =====================================================================

-- Receiving Documents (FR-162..168 / Dictionary #19)
CREATE TABLE receiving_documents (
  receiving_document_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id      INT UNSIGNED NOT NULL,
  teacher_id              INT UNSIGNED NULL,
  file_path               VARCHAR(500) NULL,
  received_date           DATE NULL,
  department_head_sign_date DATE NULL,
  supervisor_sign_date    DATE NULL,
  remarks                 TEXT NULL,
  created_at              TIMESTAMP NULL DEFAULT NULL,
  updated_at              TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (receiving_document_id),
  KEY idx_receiving_documents_program (student_program_id),
  CONSTRAINT fk_receiving_documents_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_receiving_documents_teacher FOREIGN KEY (teacher_id)
    REFERENCES supervisor_teachers (supervisor_teacher_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-162..FR-168 | history preserved (FR-168)';

-- Libraries (FR-169..172 / Dictionary #34)
CREATE TABLE libraries (
  library_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  library_name  VARCHAR(255) NOT NULL,
  library_type  ENUM('faculty','university') NOT NULL DEFAULT 'faculty',
  faculty_id    INT UNSIGNED NULL,
  university_id INT UNSIGNED NULL,
  created_at    TIMESTAMP NULL DEFAULT NULL,
  updated_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (library_id),
  KEY idx_libraries_faculty (faculty_id),
  KEY idx_libraries_university (university_id),
  CONSTRAINT fk_libraries_faculty FOREIGN KEY (faculty_id)
    REFERENCES faculties (faculty_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_libraries_university FOREIGN KEY (university_id)
    REFERENCES universities (university_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-169..FR-172 | belongs to exactly one org level (FR-170) — enforced by trg_libraries_org_level_*';

-- FR-170: a library must belong to EXACTLY ONE organization level.
-- Implemented as triggers: MariaDB rejects CHECK constraints that combine
-- FK columns on AUTO_INCREMENT tables, while triggers behave identically
-- on MySQL 8 and MariaDB.
DELIMITER $$
CREATE TRIGGER trg_libraries_org_level_bi
BEFORE INSERT ON libraries
FOR EACH ROW
BEGIN
  IF (NEW.faculty_id IS NOT NULL) = (NEW.university_id IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'FR-170: library must belong to exactly one organization level (faculty or university)';
  END IF;
END$$
CREATE TRIGGER trg_libraries_org_level_bu
BEFORE UPDATE ON libraries
FOR EACH ROW
BEGIN
  IF (NEW.faculty_id IS NOT NULL) = (NEW.university_id IS NOT NULL) THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'FR-170: library must belong to exactly one organization level (faculty or university)';
  END IF;
END$$
DELIMITER ;

-- Librarians (FR-173..177 / Dictionary #35)
CREATE TABLE librarians (
  librarian_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  librarian_name VARCHAR(150) NOT NULL,
  library_id     INT UNSIGNED NOT NULL,
  phone          VARCHAR(50) NULL,
  signature      VARCHAR(500) NULL,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (librarian_id),
  KEY idx_librarians_library (library_id),
  CONSTRAINT fk_librarians_library FOREIGN KEY (library_id)
    REFERENCES libraries (library_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-173..FR-177 | independent of SupervisorTeacher (FR-176)';

-- Document Library Approvals (FR-178..186 / Dictionary #20)
CREATE TABLE document_library_approvals (
  approval_id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  receiving_document_id INT UNSIGNED NOT NULL,
  library_id            INT UNSIGNED NOT NULL,
  librarian_id          INT UNSIGNED NOT NULL,
  approval_date         DATE NULL,
  status                ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  remarks               TEXT NULL,
  created_at            TIMESTAMP NULL DEFAULT NULL,
  updated_at            TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (approval_id),
  UNIQUE KEY uq_document_library_approval (receiving_document_id, library_id),
  KEY idx_document_approvals_library (library_id),
  KEY idx_document_approvals_librarian (librarian_id),
  CONSTRAINT fk_document_approval_document FOREIGN KEY (receiving_document_id)
    REFERENCES receiving_documents (receiving_document_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_document_approval_library FOREIGN KEY (library_id)
    REFERENCES libraries (library_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_document_approval_librarian FOREIGN KEY (librarian_id)
    REFERENCES librarians (librarian_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-178..FR-186 | one approval per library (FR-185); audit preserved (FR-186)';

-- =====================================================================
-- PHASE 9 : THESIS CHECKLIST
-- =====================================================================

-- Thesis Checklists (FR-187..192 / Dictionary #15)
CREATE TABLE thesis_checklists (
  checklist_id      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_program_id INT UNSIGNED NOT NULL,
  graduation_year   SMALLINT UNSIGNED NULL,
  create_date       DATE NULL,
  status            ENUM('draft','completed') NOT NULL DEFAULT 'draft',
  created_at        TIMESTAMP NULL DEFAULT NULL,
  updated_at        TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (checklist_id),
  UNIQUE KEY uq_checklist_program (student_program_id),
  CONSTRAINT fk_checklist_program FOREIGN KEY (student_program_id)
    REFERENCES student_programs (student_program_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-187..FR-192 | one checklist per student program';

-- Checklist Categories (FR-193..195 / Dictionary #16)
CREATE TABLE checklist_categories (
  category_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_name VARCHAR(255) NOT NULL,
  sort_order    INT UNSIGNED NOT NULL DEFAULT 0,
  created_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (category_id),
  UNIQUE KEY uq_checklist_categories_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-193..FR-195 | reusable categories (FR-195)';

-- Checklist Questions (FR-196..198 / Dictionary #17)
CREATE TABLE checklist_questions (
  question_id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
  category_id   INT UNSIGNED NOT NULL,
  question_text TEXT NOT NULL,
  created_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (question_id),
  KEY idx_checklist_questions_category (category_id),
  CONSTRAINT fk_checklist_questions_category FOREIGN KEY (category_id)
    REFERENCES checklist_categories (category_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-196..FR-198 | reusable questions (FR-198)';

-- Checklist Answers (FR-199..202 / Dictionary #18)
CREATE TABLE checklist_answers (
  answer_id    INT UNSIGNED NOT NULL AUTO_INCREMENT,
  checklist_id INT UNSIGNED NOT NULL,
  question_id  INT UNSIGNED NOT NULL,
  answer       ENUM('yes','no') NOT NULL,
  created_at   TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (answer_id),
  UNIQUE KEY uq_checklist_answer (checklist_id, question_id),
  KEY idx_checklist_answers_question (question_id),
  CONSTRAINT fk_checklist_answers_checklist FOREIGN KEY (checklist_id)
    REFERENCES thesis_checklists (checklist_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_checklist_answers_question FOREIGN KEY (question_id)
    REFERENCES checklist_questions (question_id) ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='FR-199..FR-202 | yes/no only (FR-201); unique per question (FR-202)';

-- =====================================================================
-- API TOKENS (Laravel Sanctum) — bearer tokens for authenticated APIs
-- =====================================================================

CREATE TABLE personal_access_tokens (
  id             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  tokenable_type VARCHAR(255) NOT NULL,
  tokenable_id   BIGINT UNSIGNED NOT NULL,
  name           VARCHAR(255) NOT NULL,
  token          VARCHAR(64) NOT NULL,
  abilities      TEXT NULL,
  last_used_at   TIMESTAMP NULL DEFAULT NULL,
  expires_at     TIMESTAMP NULL DEFAULT NULL,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_personal_access_tokens_token (token),
  KEY tokenable_index (tokenable_type, tokenable_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='Laravel Sanctum personal access tokens';

-- =====================================================================
-- AUXILIARY : AUDIT LOGGING (SEC-035..038)
-- =====================================================================

CREATE TABLE activity_logs (
  log_id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED NULL,
  action          VARCHAR(150) NOT NULL,
  affected_record VARCHAR(255) NULL,
  description     TEXT NULL,
  ip_address      VARCHAR(45) NULL COMMENT 'origin IP of the request (45 = IPv6 max)',
  logged_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (log_id),
  KEY idx_activity_logs_user (user_id),
  KEY idx_activity_logs_action (action),
  KEY idx_activity_logs_logged_at (logged_at),
  CONSTRAINT fk_activity_logs_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='SEC-035..SEC-038 | user, action, affected record, timestamp';

-- =====================================================================
-- AUXILIARY : TRIGGER-ENFORCED INVARIANTS
-- ---------------------------------------------------------------------
-- MariaDB rejects CHECK constraints that combine FK columns on
-- AUTO_INCREMENT tables, so cross-row rules use triggers (same pattern as
-- the libraries FR-170 triggers above).
-- =====================================================================

DELIMITER $$

-- SEC-015..019: one scope row must carry EXACTLY ONE organization level.
-- A row mixing university + department (or two levels) would make the
-- "deepest level governs" rule ambiguous.
CREATE TRIGGER trg_user_org_level_bi
BEFORE INSERT ON user_organizations
FOR EACH ROW
BEGIN
  IF (NEW.university_id IS NOT NULL) + (NEW.faculty_id IS NOT NULL) + (NEW.department_id IS NOT NULL) <> 1 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'SEC-015: user_organizations row must have exactly one organization level (university, faculty or department)';
  END IF;
END$$
CREATE TRIGGER trg_user_org_level_bu
BEFORE UPDATE ON user_organizations
FOR EACH ROW
BEGIN
  IF (NEW.university_id IS NOT NULL) + (NEW.faculty_id IS NOT NULL) + (NEW.department_id IS NOT NULL) <> 1 THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'SEC-015: user_organizations row must have exactly one organization level (university, faculty or department)';
  END IF;
END$$

-- FR-161: a defense referee attached to an evaluation must belong to the
-- same student program (their verification form's program = the evaluation's
-- program). Otherwise evaluations could mix referees from other programs.
CREATE TRIGGER trg_defense_eval_referee_program_bi
BEFORE INSERT ON defense_evaluation_referees
FOR EACH ROW
BEGIN
  DECLARE eval_program INT UNSIGNED;
  DECLARE ref_program INT UNSIGNED;
  SELECT student_program_id INTO eval_program
    FROM defense_evaluations WHERE defense_evaluation_id = NEW.defense_evaluation_id;
  SELECT vf.student_program_id INTO ref_program
    FROM defense_referees dr
    JOIN verification_forms vf ON vf.verification_form_id = dr.verification_form_id
    WHERE dr.defense_referee_id = NEW.defense_referee_id;
  IF eval_program IS NOT NULL AND ref_program IS NOT NULL AND eval_program <> ref_program THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'FR-161: defense referee must belong to the same student program as the evaluation';
  END IF;
END$$
CREATE TRIGGER trg_defense_eval_referee_program_bu
BEFORE UPDATE ON defense_evaluation_referees
FOR EACH ROW
BEGIN
  DECLARE eval_program INT UNSIGNED;
  DECLARE ref_program INT UNSIGNED;
  SELECT student_program_id INTO eval_program
    FROM defense_evaluations WHERE defense_evaluation_id = NEW.defense_evaluation_id;
  SELECT vf.student_program_id INTO ref_program
    FROM defense_referees dr
    JOIN verification_forms vf ON vf.verification_form_id = dr.verification_form_id
    WHERE dr.defense_referee_id = NEW.defense_referee_id;
  IF eval_program IS NOT NULL AND ref_program IS NOT NULL AND eval_program <> ref_program THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'FR-161: defense referee must belong to the same student program as the evaluation';
  END IF;
END$$

DELIMITER ;

-- About Us team members — contact info editable by the Super Admin
-- (the About page keeps member names/roles in frontend translations; only
-- these contact rows are DB-backed so the team can update them in-app).
CREATE TABLE about_team_members (
  team_member_id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  member_key     VARCHAR(50)  NOT NULL,
  linkedin       VARCHAR(255) NULL,
  github         VARCHAR(255) NULL,
  email          VARCHAR(255) NULL,
  phone          VARCHAR(50)  NULL,
  sort_order     INT UNSIGNED NOT NULL DEFAULT 0,
  created_at     TIMESTAMP NULL DEFAULT NULL,
  updated_at     TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (team_member_id),
  UNIQUE KEY uq_about_member_key (member_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  COMMENT='About Us page team contacts (editable by Super Admin)';

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- END OF SCHEMA — 48 tables
-- =====================================================================
