<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->string('master_institution', 255)->nullable()->after('concours_score');
            $table->string('master_field', 255)->nullable()->after('master_institution');
            $table->smallInteger('master_graduation_year')->unsigned()->nullable()->after('master_field');
            $table->smallInteger('master_admission_year')->unsigned()->nullable()->after('master_graduation_year');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'master_institution', 'master_field',
                'master_graduation_year', 'master_admission_year',
            ]);
        });
    }
};
