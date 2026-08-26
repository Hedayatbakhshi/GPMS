<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement("ALTER TABLE subjects MODIFY subject_type ENUM('asasi','ekhtesasi','pohantoon_shamul','hama_shamul','theory','practical','seminar','mixed') NOT NULL DEFAULT 'asasi'");
        DB::statement("UPDATE subjects SET subject_type = 'ekhtesasi' WHERE subject_type IN ('theory', 'practical', 'seminar', 'mixed')");
        DB::statement("ALTER TABLE subjects MODIFY subject_type ENUM('asasi','ekhtesasi','pohantoon_shamul','hama_shamul') NOT NULL DEFAULT 'asasi'");
    }

    public function down(): void
    {
        DB::statement("UPDATE subjects SET subject_type = 'theory' WHERE subject_type IN ('asasi', 'pohantoon_shamul', 'hama_shamul')");
        DB::statement("UPDATE subjects SET subject_type = 'mixed' WHERE subject_type = 'ekhtesasi'");
        DB::statement("ALTER TABLE subjects MODIFY subject_type ENUM('theory','practical','seminar','mixed') NOT NULL DEFAULT 'theory'");
    }
};
