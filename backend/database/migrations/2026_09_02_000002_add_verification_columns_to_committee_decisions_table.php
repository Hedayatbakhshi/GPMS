<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('committee_decisions', function (Blueprint $table) {
            $table->enum('chairman_verification', ['VERIFIED', 'NOT_VERIFIED'])->nullable()->after('decision_date');
            $table->enum('verification', ['VERIFIED', 'NOT_VERIFIED'])->nullable()->after('chairman_verification');
            $table->unique('approved_topic_id', 'uq_committee_decision_topic');
        });
    }

    public function down(): void
    {
        Schema::table('committee_decisions', function (Blueprint $table) {
            $table->dropUnique('uq_committee_decision_topic');
            $table->dropColumn(['verification', 'chairman_verification']);
        });
    }
};
