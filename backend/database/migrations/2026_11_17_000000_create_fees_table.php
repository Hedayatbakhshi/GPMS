<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Fees — one record per student program (1:1).
 *
 * A student program carries exactly one fee record: what the program costs
 * (total_amount), what has been paid so far (amount_paid) and what is still
 * outstanding (remaining_balance). The unique key on student_program_id is
 * what makes the relationship one-to-one; the FK keeps a fee from outliving
 * the program it belongs to (RESTRICT, like every other workflow document).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fees', function (Blueprint $table) {
            $table->increments('fee_id');
            $table->unsignedInteger('student_program_id');
            $table->decimal('total_amount', 12, 2)->default(0);
            $table->decimal('amount_paid', 12, 2)->default(0);
            $table->decimal('remaining_balance', 12, 2)->default(0);
            $table->timestamps();

            $table->unique('student_program_id', 'uq_fees_program');
            $table->foreign('student_program_id', 'fk_fees_program')
                ->references('student_program_id')->on('student_programs')
                ->restrictOnDelete()
                ->cascadeOnUpdate();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('fees');
    }
};
