<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('committee_decisions', function (Blueprint $table) {
            $table->dropColumn('verification');
        });
    }

    public function down(): void
    {
        Schema::table('committee_decisions', function (Blueprint $table) {
            $table->enum('verification', ['VERIFIED', 'NOT_VERIFIED'])->nullable()->after('chairman_verification');
        });
    }
};
