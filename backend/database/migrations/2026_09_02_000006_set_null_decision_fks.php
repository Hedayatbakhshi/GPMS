<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * student_programs.decision_id and proposals.decision_id point back at
 * committee_decisions. Deleting a decision must release those references
 * (a decision's history can be removed independently), so the FKs switch
 * from RESTRICT to SET NULL — the database clears the links automatically.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            $table->dropForeign(['decision_id']);
            $table->foreign('decision_id')
                ->references('committee_decision_id')
                ->on('committee_decisions')
                ->nullOnDelete()
                ->cascadeOnUpdate();
        });

        Schema::table('proposals', function (Blueprint $table) {
            $table->dropForeign(['decision_id']);
            $table->foreign('decision_id')
                ->references('committee_decision_id')
                ->on('committee_decisions')
                ->nullOnDelete()
                ->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            $table->dropForeign(['decision_id']);
            $table->foreign('decision_id')
                ->references('committee_decision_id')
                ->on('committee_decisions')
                ->restrictOnDelete()
                ->cascadeOnUpdate();
        });

        Schema::table('proposals', function (Blueprint $table) {
            $table->dropForeign(['decision_id']);
            $table->foreign('decision_id')
                ->references('committee_decision_id')
                ->on('committee_decisions')
                ->restrictOnDelete()
                ->cascadeOnUpdate();
        });
    }
};
