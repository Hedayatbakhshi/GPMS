<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * registration_number is assigned manually by the registrar at enrollment
 * time (it encodes the degree program, e.g. MS/PhD), so students may be
 * created before a number exists — the column becomes nullable.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->string('registration_number', 50)->nullable()->change();
        });
    }

    public function down(): void
    {
        $hasNull = DB::table('students')->whereNull('registration_number')->exists();

        if (! $hasNull) {
            Schema::table('students', function (Blueprint $table) {
                $table->string('registration_number', 50)->nullable(false)->change();
            });
        }
    }
};
