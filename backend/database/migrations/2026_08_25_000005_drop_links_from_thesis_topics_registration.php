<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Constraint names differ between environments (schema.sql vs the
        // Laravel-created table), so resolve them dynamically.
        $fks = DB::select(
            "SELECT CONSTRAINT_NAME FROM information_schema.KEY_COLUMN_USAGE
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'thesis_topics_registration'
               AND REFERENCED_TABLE_NAME IS NOT NULL
               AND COLUMN_NAME IN ('suggested_topic_id', 'proposal_id')"
        );

        foreach ($fks as $fk) {
            DB::statement("ALTER TABLE `thesis_topics_registration` DROP FOREIGN KEY `{$fk->CONSTRAINT_NAME}`");
        }

        Schema::table('thesis_topics_registration', function (Blueprint $table) {
            $table->dropColumn(['suggested_topic_id', 'proposal_id']);
        });
    }

    public function down(): void
    {
        Schema::table('thesis_topics_registration', function (Blueprint $table) {
            $table->unsignedInteger('suggested_topic_id')->nullable()->after('thesis_topic_registration_id');
            $table->unsignedInteger('proposal_id')->nullable()->after('suggested_topic_id');
            $table->unique('suggested_topic_id');
            $table->unique('proposal_id');
            $table->foreign('suggested_topic_id')
                ->references('suggested_topic_id')->on('suggested_topics')->restrictOnDelete()->cascadeOnUpdate();
            $table->foreign('proposal_id')
                ->references('proposal_id')->on('proposals')->restrictOnDelete()->cascadeOnUpdate();
        });
    }
};
