<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('defense_evaluations', function (Blueprint $table) {
            $table->decimal('max_score', 5, 2)->nullable()->after('total_score');
        });
    }

    public function down(): void
    {
        Schema::table('defense_evaluations', function (Blueprint $table) {
            $table->dropColumn('max_score');
        });
    }
};
