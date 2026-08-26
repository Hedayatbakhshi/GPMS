<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->string('birthplace_dari', 255)->nullable()->after('birthplace');
            $table->string('birthplace_english', 255)->nullable()->after('birthplace_dari');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn(['birthplace_dari', 'birthplace_english']);
        });
    }
};
