<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('checklist_categories', function (Blueprint $table) {
            $table->integer('sort_order')->default(0)->after('category_name');
        });
    }

    public function down(): void
    {
        Schema::table('checklist_categories', function (Blueprint $table) {
            $table->dropColumn('sort_order');
        });
    }
};