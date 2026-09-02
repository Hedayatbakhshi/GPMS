<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * supervisor_teacher_id becomes nullable: the program's supervisor is the
 * committee-approved supervisor from its decision, and a program exists
 * before any decision is recorded.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('student_programs', function (Blueprint $table) {
            $table->unsignedInteger('supervisor_teacher_id')->nullable()->change();
        });
    }

    public function down(): void
    {
        $hasNull = DB::table('student_programs')->whereNull('supervisor_teacher_id')->exists();

        if (! $hasNull) {
            Schema::table('student_programs', function (Blueprint $table) {
                $table->unsignedInteger('supervisor_teacher_id')->nullable(false)->change();
            });
        }
    }
};
