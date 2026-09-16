<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // about_team_members contacts are already NULL in baseline/schema.sql,
        // but ensure they stay nullable on fresh or altered DBs (idempotent).
        // Using raw statement for MySQL/MariaDB — no doctrine/dbal needed.
        $driver = Schema::getConnection()->getDriverName();
        if ($driver === 'mysql') {
            DB::statement("ALTER TABLE about_team_members MODIFY COLUMN linkedin VARCHAR(255) NULL");
            DB::statement("ALTER TABLE about_team_members MODIFY COLUMN github VARCHAR(255) NULL");
            DB::statement("ALTER TABLE about_team_members MODIFY COLUMN email VARCHAR(255) NULL");
            DB::statement("ALTER TABLE about_team_members MODIFY COLUMN phone VARCHAR(50) NULL");
        }
    }

    public function down(): void
    {
        // No down — keep nullable (reverting would break superadmin clears).
    }
};
