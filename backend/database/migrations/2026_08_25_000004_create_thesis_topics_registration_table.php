<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('thesis_topics_registration', function (Blueprint $table) {
            $table->unsignedInteger('thesis_topic_registration_id', true)->primary();
            $table->unsignedInteger('suggested_topic_id');
            $table->unsignedInteger('proposal_id');
            $table->string('thesis_topic', 300)->unique();
            $table->enum('remark', ['approved', 'not_approved'])->default('not_approved');
            $table->timestamps();

            // 1:1 → suggested_topics (topic title links the two)
            $table->foreign('suggested_topic_id')
                ->references('suggested_topic_id')
                ->on('suggested_topics')
                ->onDelete('restrict')
                ->onUpdate('cascade');

            // 1:1 → proposals (topic title links the two)
            $table->foreign('proposal_id')
                ->references('proposal_id')
                ->on('proposals')
                ->onDelete('restrict')
                ->onUpdate('cascade');

            // Enforce 1:1 — one registration per suggested_topic / proposal
            $table->unique('suggested_topic_id');
            $table->unique('proposal_id');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('thesis_topics_registration');
    }
};
