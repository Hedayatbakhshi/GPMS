<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            // ---- Personal Information ----
            $table->string('grandfather_name', 150)->nullable()->after('father_name');
            $table->string('name_dari', 150)->nullable()->after('grandfather_name');
            $table->string('name_english', 150)->nullable()->after('name_dari');
            $table->string('whatsapp', 50)->nullable()->after('contact_information');
            $table->string('gender', 20)->nullable()->after('whatsapp');
            $table->string('photo_path', 500)->nullable()->after('gender');

            // ---- Birth Information ----
            $table->date('date_of_birth')->nullable()->after('photo_path');
            $table->string('birthplace', 255)->nullable()->after('date_of_birth');

            // ---- Address Information ----
            $table->string('province', 100)->nullable()->after('birthplace');
            $table->string('district', 100)->nullable()->after('province');
            $table->string('village', 255)->nullable()->after('district');
            $table->string('current_address', 500)->nullable()->after('village');
            $table->string('permanent_address', 500)->nullable()->after('current_address');

            // ---- Tazkira / Identification ----
            $table->string('tazkira_number', 50)->nullable()->after('permanent_address');
            $table->string('tazkira_volume', 50)->nullable()->after('tazkira_number');
            $table->string('tazkira_page', 50)->nullable()->after('tazkira_volume');

            // ---- Educational Background ----
            $table->string('bachelor_institution', 255)->nullable()->after('tazkira_page');
            $table->string('bachelor_field', 255)->nullable()->after('bachelor_institution');
            $table->smallInteger('bachelor_graduation_year')->unsigned()->nullable()->after('bachelor_field');

            // ---- Employment Information ----
            $table->string('job_title', 255)->nullable()->after('bachelor_graduation_year');
            $table->string('workplace', 255)->nullable()->after('job_title');
            $table->string('ministry', 255)->nullable()->after('workplace');
            $table->string('office_location', 255)->nullable()->after('ministry');

            // ---- Emergency Contact ----
            $table->string('emergency_contact_name', 150)->nullable()->after('office_location');
            $table->string('emergency_contact_relationship', 100)->nullable()->after('emergency_contact_name');
            $table->string('emergency_contact_phone', 50)->nullable()->after('emergency_contact_relationship');
            $table->string('emergency_contact_address', 500)->nullable()->after('emergency_contact_phone');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'grandfather_name', 'name_dari', 'name_english', 'whatsapp',
                'gender', 'photo_path', 'date_of_birth', 'birthplace',
                'province', 'district', 'village', 'current_address', 'permanent_address',
                'tazkira_number', 'tazkira_volume', 'tazkira_page',
                'bachelor_institution', 'bachelor_field', 'bachelor_graduation_year',
                'job_title', 'workplace', 'ministry', 'office_location',
                'emergency_contact_name', 'emergency_contact_relationship',
                'emergency_contact_phone', 'emergency_contact_address',
            ]);
        });
    }
};
