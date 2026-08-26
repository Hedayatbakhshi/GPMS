<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('students', function (Blueprint $table) {
            // Drop old address fields
            $table->dropColumn([
                'province', 'district', 'village',
                'current_address', 'permanent_address',
            ]);

            // سکونت اصلی (Permanent Address)
            $table->string('permanent_province', 100)->nullable()->after('birthplace_english');
            $table->string('permanent_district', 100)->nullable()->after('permanent_province');
            $table->string('permanent_village', 255)->nullable()->after('permanent_district');

            // سکونت فعلی (Current Address)
            $table->string('current_province', 100)->nullable()->after('permanent_village');
            $table->string('current_district', 100)->nullable()->after('current_province');
            $table->string('current_village', 255)->nullable()->after('current_district');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropColumn([
                'permanent_province', 'permanent_district', 'permanent_village',
                'current_province', 'current_district', 'current_village',
            ]);

            $table->string('province', 100)->nullable();
            $table->string('district', 100)->nullable();
            $table->string('village', 255)->nullable();
            $table->string('current_address', 500)->nullable();
            $table->string('permanent_address', 500)->nullable();
        });
    }
};
