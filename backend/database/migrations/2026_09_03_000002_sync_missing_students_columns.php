<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Brings the students table in sync with the columns the application code
 * writes (fillable list, controllers, frontend form). Earlier migrations
 * defined these columns, but some databases never received them (their
 * migration log marks them Ran while the table lacks the columns). Each
 * addition is guarded by hasColumn so re-running is safe on databases that
 * already have them.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            if (! Schema::hasColumn('students', 'last_name_english')) {
                $table->string('last_name_english', 150)->nullable()->after('name_english');
            }
            if (! Schema::hasColumn('students', 'father_name_english')) {
                $table->string('father_name_english', 150)->nullable()->after('last_name_english');
            }
            if (! Schema::hasColumn('students', 'grandfather_name_english')) {
                $table->string('grandfather_name_english', 150)->nullable()->after('father_name_english');
            }

            if (! Schema::hasColumn('students', 'admission_year')) {
                $table->smallInteger('admission_year')->unsigned()->nullable()->after('bachelor_graduation_year');
            }
            if (! Schema::hasColumn('students', 'concours_score')) {
                $table->decimal('concours_score', 5, 2)->nullable()->after('admission_year');
            }

            if (! Schema::hasColumn('students', 'master_institution')) {
                $table->string('master_institution', 255)->nullable()->after('concours_score');
            }
            if (! Schema::hasColumn('students', 'master_field')) {
                $table->string('master_field', 255)->nullable()->after('master_institution');
            }
            if (! Schema::hasColumn('students', 'master_graduation_year')) {
                $table->smallInteger('master_graduation_year')->unsigned()->nullable()->after('master_field');
            }
            if (! Schema::hasColumn('students', 'master_admission_year')) {
                $table->smallInteger('master_admission_year')->unsigned()->nullable()->after('master_graduation_year');
            }

            if (! Schema::hasColumn('students', 'province_dari')) {
                $table->string('province_dari', 100)->nullable()->after('birthplace_english');
            }
            if (! Schema::hasColumn('students', 'province_english')) {
                $table->string('province_english', 100)->nullable()->after('province_dari');
            }

            if (! Schema::hasColumn('students', 'tazkira_electronic')) {
                $table->string('tazkira_electronic', 100)->nullable()->after('tazkira_page');
            }
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'last_name_english', 'father_name_english', 'grandfather_name_english',
                'admission_year', 'concours_score',
                'master_institution', 'master_field', 'master_graduation_year', 'master_admission_year',
                'province_dari', 'province_english', 'tazkira_electronic',
            ]);
        });
    }
};
