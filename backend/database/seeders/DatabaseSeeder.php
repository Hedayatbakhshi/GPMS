<?php

namespace Database\Seeders;

use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use RuntimeException;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     *
     * GPMS uses raw SQL files instead of Laravel migrations, so the standard
     * `php artisan db:seed` must apply the same database/seed.sql that the
     * README's manual setup imports. That file provisions the role/permission
     * matrix and the demo accounts — including the Super Admin — and is
     * idempotent (INSERT IGNORE + guarded DELETEs), so re-seeding is safe.
     * The schema itself must be loaded first (schema.sql, or ./start.sh).
     */
    public function run(): void
    {
        $seedFile = base_path('../database/seed.sql');

        if (! is_file($seedFile)) {
            throw new RuntimeException("Seed file not found: {$seedFile} — expected at GPMS/database/seed.sql");
        }

        DB::unprepared(file_get_contents($seedFile));
    }
}
