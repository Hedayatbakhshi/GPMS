<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('degrees', function (Blueprint $table) {
            $table->enum('level', ['masters', 'phd'])->notNullable()->default('masters')->after('degree_name');
        });

        // Backfill existing rows from the degree name.
        DB::table('degrees')
            ->where(DB::raw("LOWER(degree_name)"), 'REGEXP', 'phd|doctor')
            ->update(['level' => 'phd']);
    }

    public function down(): void
    {
        Schema::table('degrees', function (Blueprint $table) {
            $table->dropColumn('level');
        });
    }
};
