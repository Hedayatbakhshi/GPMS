<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            $table->unsignedInteger('decision_id')->nullable()->after('supervisor_teacher_id');
            $table->foreign('decision_id')
                ->references('committee_decision_id')
                ->on('committee_decisions')
                ->onDelete('restrict')
                ->onUpdate('cascade');
        });
    }

    public function down(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            $table->dropForeign(['decision_id']);
            $table->dropColumn('decision_id');
        });
    }
};
