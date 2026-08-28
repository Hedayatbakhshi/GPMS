<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'whatsapp', 'gender',
            ]);
        });

        Schema::table('students', function (Blueprint $table) {
            $table->string('last_name_english', 150)->nullable()->after('name_english');
            $table->string('father_name_english', 150)->nullable()->after('last_name_english');
            $table->string('grandfather_name_english', 150)->nullable()->after('father_name_english');
        });

        Schema::table('students', function (Blueprint $table) {
            $table->smallInteger('admission_year')->unsigned()->nullable()->after('bachelor_graduation_year');
            $table->decimal('concours_score', 5, 2)->nullable()->after('admission_year');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'admission_year', 'concours_score',
            ]);
        });

        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'last_name_english', 'father_name_english', 'grandfather_name_english',
            ]);
        });

        Schema::table('students', function (Blueprint $table) {
            $table->string('whatsapp', 50)->nullable();
            $table->string('gender', 20)->nullable();
        });
    }
};
