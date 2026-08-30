<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            if (!Schema::hasColumn('student_programs', 'suggested_topic_id')) {
                $table->unsignedInteger('suggested_topic_id')->nullable()->after('supervisor_teacher_id');
            }
            // Only add FK if it doesn't already exist
            $hasFk = DB::select("SELECT COUNT(*) AS cnt FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = 'student_programs' AND CONSTRAINT_NAME = 'student_programs_suggested_topic_id_foreign' AND CONSTRAINT_TYPE = 'FOREIGN KEY'")[0]->cnt ?? 0;
            if (!$hasFk) {
                $table->foreign('suggested_topic_id')->references('suggested_topic_id')->on('suggested_topics')->nullOnDelete();
            }
        });
    }

    public function down(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            $table->dropForeign(['suggested_topic_id']);
            $table->dropColumn('suggested_topic_id');
        });
    }
};
