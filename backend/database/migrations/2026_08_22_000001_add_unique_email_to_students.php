<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Remove duplicate emails before adding the unique constraint.
        // Keep the row with the lowest student_id for each email.
        DB::statement('
            UPDATE students s1
            INNER JOIN (
                SELECT MIN(student_id) AS min_id, email
                FROM students
                WHERE email IS NOT NULL AND email != \'\'
                GROUP BY email
                HAVING COUNT(*) > 1
            ) s2 ON s1.email = s2.email AND s1.student_id != s2.min_id
            SET s1.email = NULL
        ');

        Schema::table('students', function (Blueprint $table) {
            $table->unique('email');
        });
    }

    public function down(): void
    {
        Schema::table('students', function (Blueprint $table) {
            $table->dropUnique(['email']);
        });
    }
};
