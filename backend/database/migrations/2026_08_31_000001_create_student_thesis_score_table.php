<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('student_thesis_score')) {
            return;
        }

        Schema::create('student_thesis_score', function (Blueprint $table) {
            $table->id('student_thesis_score_id');
            $table->unsignedBigInteger('evaluation_id');
            $table->decimal('score', 5, 2);
            $table->timestamps();

            $table->unique(['evaluation_id', 'score'], 'uq_student_thesis_score');
            $table->foreign('evaluation_id')
                ->references('defense_evaluation_id')
                ->on('defense_evaluations')
                ->cascadeOnDelete()
                ->cascadeOnUpdate();
            $table->check('score >= 0 AND score <= 60');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('student_thesis_score');
    }
};
