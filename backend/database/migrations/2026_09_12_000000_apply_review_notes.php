<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Review-notes schema changes (2026-09-12).
 *
 * Incremental migration — the baseline (2026_09_08_000000_baseline_schema)
 * stays untouched. Each statement is guarded by a column-existence check so
 * re-running against a partially-adopted database is safe.
 *
 * Summary:
 *   subjects            total_hours (generated = theory + practical);
 *                       book_information → remarks
 *   student_programs    phd_concours_id (nullable, unique — mirrors concours_id)
 *   supervisor_teachers last_name, gender, academic_degree, specialization
 *   suggestion_forms    submission_date → registration_date;
 *                       student_verification (VERIFIED | NOT_VERIFIED)
 *   proposals           submission_date → registration_date
 *   committee_members   drop section
 *   verification_forms  suggested_supervisor_verification (VERIFIED | NOT_VERIFIED)
 *   defense_evaluations chairman_verification (VERIFIED | NOT_VERIFIED)
 *   receiving_documents drop teacher_id (supervisor comes from the student program)
 */
return new class extends Migration
{
    public function up(): void
    {
        // ---- subjects -------------------------------------------------------
        if (Schema::hasColumn('subjects', 'book_information') && ! Schema::hasColumn('subjects', 'remarks')) {
            DB::statement('ALTER TABLE `subjects` RENAME COLUMN `book_information` TO `remarks`');
        }
        if (! Schema::hasColumn('subjects', 'total_hours')) {
            DB::statement(
                'ALTER TABLE `subjects` ADD COLUMN `total_hours` TINYINT UNSIGNED '
                .'GENERATED ALWAYS AS (`theory_hours` + `practical_hours`) STORED'
            );
        }

        // ---- student_programs ----------------------------------------------
        if (! Schema::hasColumn('student_programs', 'phd_concours_id')) {
            DB::statement(
                'ALTER TABLE `student_programs` ADD COLUMN `phd_concours_id` VARCHAR(50) NULL, '
                .'ADD UNIQUE KEY `uk_sp_phd_concours` (`phd_concours_id`)'
            );
        }

        // ---- supervisor_teachers -------------------------------------------
        if (! Schema::hasColumn('supervisor_teachers', 'last_name')) {
            DB::statement('ALTER TABLE `supervisor_teachers` ADD COLUMN `last_name` VARCHAR(150) NULL AFTER `name`');
        }
        if (! Schema::hasColumn('supervisor_teachers', 'gender')) {
            DB::statement("ALTER TABLE `supervisor_teachers` ADD COLUMN `gender` ENUM('MALE','FEMALE') NULL AFTER `last_name`");
        }
        if (! Schema::hasColumn('supervisor_teachers', 'academic_degree')) {
            DB::statement("ALTER TABLE `supervisor_teachers` ADD COLUMN `academic_degree` ENUM('MASTER','PHD') NULL AFTER `academic_rank`");
        }
        if (! Schema::hasColumn('supervisor_teachers', 'specialization')) {
            DB::statement('ALTER TABLE `supervisor_teachers` ADD COLUMN `specialization` VARCHAR(255) NULL AFTER `academic_degree`');
        }

        // ---- suggestion_forms ----------------------------------------------
        if (Schema::hasColumn('suggestion_forms', 'submission_date') && ! Schema::hasColumn('suggestion_forms', 'registration_date')) {
            DB::statement('ALTER TABLE `suggestion_forms` RENAME COLUMN `submission_date` TO `registration_date`');
        }
        if (! Schema::hasColumn('suggestion_forms', 'student_verification')) {
            DB::statement(
                "ALTER TABLE `suggestion_forms` ADD COLUMN `student_verification` ENUM('VERIFIED','NOT_VERIFIED') NULL"
            );
        }

        // ---- proposals ------------------------------------------------------
        if (Schema::hasColumn('proposals', 'submission_date') && ! Schema::hasColumn('proposals', 'registration_date')) {
            DB::statement('ALTER TABLE `proposals` RENAME COLUMN `submission_date` TO `registration_date`');
        }

        // ---- committee_members ----------------------------------------------
        if (Schema::hasColumn('committee_members', 'section')) {
            DB::statement('ALTER TABLE `committee_members` DROP COLUMN `section`');
        }

        // ---- verification_forms ---------------------------------------------
        if (! Schema::hasColumn('verification_forms', 'suggested_supervisor_verification')) {
            DB::statement(
                "ALTER TABLE `verification_forms` ADD COLUMN `suggested_supervisor_verification` ENUM('VERIFIED','NOT_VERIFIED') NULL"
            );
        }

        // ---- defense_evaluations --------------------------------------------
        if (! Schema::hasColumn('defense_evaluations', 'chairman_verification')) {
            DB::statement(
                "ALTER TABLE `defense_evaluations` ADD COLUMN `chairman_verification` ENUM('VERIFIED','NOT_VERIFIED') NULL"
            );
        }

        // ---- receiving_documents --------------------------------------------
        // The supervisor teacher is no longer stored here — it is read through
        // the student program (student_programs.supervisor_teacher_id).
        if (Schema::hasColumn('receiving_documents', 'teacher_id')) {
            DB::statement('ALTER TABLE `receiving_documents` DROP FOREIGN KEY `fk_receiving_documents_teacher`');
            DB::statement('ALTER TABLE `receiving_documents` DROP COLUMN `teacher_id`');
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('receiving_documents', 'teacher_id') === false) {
            DB::statement(
                'ALTER TABLE `receiving_documents` ADD COLUMN `teacher_id` INT UNSIGNED NULL, '
                .'ADD CONSTRAINT `fk_receiving_documents_teacher` FOREIGN KEY (`teacher_id`) '
                .'REFERENCES `supervisor_teachers` (`supervisor_teacher_id`) ON DELETE SET NULL ON UPDATE CASCADE'
            );
        }

        if (Schema::hasColumn('defense_evaluations', 'chairman_verification')) {
            DB::statement('ALTER TABLE `defense_evaluations` DROP COLUMN `chairman_verification`');
        }

        if (Schema::hasColumn('verification_forms', 'suggested_supervisor_verification')) {
            DB::statement('ALTER TABLE `verification_forms` DROP COLUMN `suggested_supervisor_verification`');
        }

        if (! Schema::hasColumn('committee_members', 'section')) {
            DB::statement('ALTER TABLE `committee_members` ADD COLUMN `section` VARCHAR(100) NULL');
        }

        if (Schema::hasColumn('proposals', 'registration_date') && ! Schema::hasColumn('proposals', 'submission_date')) {
            DB::statement('ALTER TABLE `proposals` RENAME COLUMN `registration_date` TO `submission_date`');
        }

        if (Schema::hasColumn('suggestion_forms', 'student_verification')) {
            DB::statement('ALTER TABLE `suggestion_forms` DROP COLUMN `student_verification`');
        }
        if (Schema::hasColumn('suggestion_forms', 'registration_date') && ! Schema::hasColumn('suggestion_forms', 'submission_date')) {
            DB::statement('ALTER TABLE `suggestion_forms` RENAME COLUMN `registration_date` TO `submission_date`');
        }

        if (Schema::hasColumn('supervisor_teachers', 'specialization')) {
            DB::statement('ALTER TABLE `supervisor_teachers` DROP COLUMN `specialization`');
        }
        if (Schema::hasColumn('supervisor_teachers', 'academic_degree')) {
            DB::statement('ALTER TABLE `supervisor_teachers` DROP COLUMN `academic_degree`');
        }
        if (Schema::hasColumn('supervisor_teachers', 'gender')) {
            DB::statement('ALTER TABLE `supervisor_teachers` DROP COLUMN `gender`');
        }
        if (Schema::hasColumn('supervisor_teachers', 'last_name')) {
            DB::statement('ALTER TABLE `supervisor_teachers` DROP COLUMN `last_name`');
        }

        if (Schema::hasColumn('student_programs', 'phd_concours_id')) {
            DB::statement('ALTER TABLE `student_programs` DROP INDEX `uk_sp_phd_concours`, DROP COLUMN `phd_concours_id`');
        }

        if (Schema::hasColumn('subjects', 'total_hours')) {
            DB::statement('ALTER TABLE `subjects` DROP COLUMN `total_hours`');
        }
        if (Schema::hasColumn('subjects', 'remarks') && ! Schema::hasColumn('subjects', 'book_information')) {
            DB::statement('ALTER TABLE `subjects` RENAME COLUMN `remarks` TO `book_information`');
        }
    }
};
