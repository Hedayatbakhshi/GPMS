<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('suggested_topics', function (Blueprint $table) {
            // Drop FK first
            $hasFk = false;
            foreach (Schema::getForeignKeys('suggested_topics') as $fk) {
                if (in_array('thesis_topic_registration_id', $fk['columns'])) {
                    $hasFk = true;
                    break;
                }
            }
            if ($hasFk) {
                $table->dropForeign(['thesis_topic_registration_id']);
            }

            // Drop column
            if (Schema::hasColumn('suggested_topics', 'thesis_topic_registration_id')) {
                $table->dropColumn('thesis_topic_registration_id');
            }
        });
    }

    public function down(): void
    {
        Schema::table('suggested_topics', function (Blueprint $table) {
            if (!Schema::hasColumn('suggested_topics', 'thesis_topic_registration_id')) {
                $table->unsignedInteger('thesis_topic_registration_id')->nullable()->after('topic_name');
            }
            $hasFk = false;
            foreach (Schema::getForeignKeys('suggested_topics') as $fk) {
                if (in_array('thesis_topic_registration_id', $fk['columns'])) {
                    $hasFk = true;
                    break;
                }
            }
            if (!$hasFk) {
                $table->foreign('thesis_topic_registration_id')
                    ->references('thesis_topic_registration_id')
                    ->on('thesis_topics_registration')
                    ->onDelete('set null');
            }
        });
    }
};
