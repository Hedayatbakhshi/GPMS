<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Research type belongs to the suggestion (proposal) stage, not to each
 * monthly progress report. Move the column: add it to suggestion_forms,
 * backfill from the student program's latest progress report, then drop it
 * from research_progress_reports.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suggestion_forms', function (Blueprint $table) {
            $table->string('research_type')->nullable()->after('submission_date');
        });

        // Backfill: carry over the value recorded on the program's most
        // recent progress report (one suggestion form per student program).
        DB::statement(<<<'SQL'
            UPDATE suggestion_forms s
            JOIN (
                SELECT r.student_program_id, r.research_type
                FROM research_progress_reports r
                JOIN (
                    SELECT student_program_id, MAX(progress_report_id) AS latest_id
                    FROM research_progress_reports
                    GROUP BY student_program_id
                ) latest ON latest.latest_id = r.progress_report_id
                WHERE r.research_type IS NOT NULL AND r.research_type <> ''
            ) moved ON moved.student_program_id = s.student_program_id
            SET s.research_type = moved.research_type
        SQL);

        Schema::table('research_progress_reports', function (Blueprint $table) {
            $table->dropColumn('research_type');
        });
    }

    public function down(): void
    {
        Schema::table('research_progress_reports', function (Blueprint $table) {
            $table->string('research_type')->nullable()->after('report_date');
        });

        // Reverse backfill: copy the value back onto each progress report of
        // the student program.
        DB::statement(<<<'SQL'
            UPDATE research_progress_reports r
            JOIN suggestion_forms s ON s.student_program_id = r.student_program_id
            SET r.research_type = s.research_type
            WHERE s.research_type IS NOT NULL AND s.research_type <> ''
        SQL);

        Schema::table('suggestion_forms', function (Blueprint $table) {
            $table->dropColumn('research_type');
        });
    }
};
