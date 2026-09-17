<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Provision the GPMS database at backend startup.
 *
 * Single entry point used by start.sh and the Docker backend container:
 *   1. runs any pending Laravel migrations (idempotent — no-op when up to date),
 *   2. seeds ONLY when the users table is empty, so a database that already
 *      contains data is never re-seeded or altered. Reference data (roles,
 *      permissions, criteria) is always loaded; the demo/sample blocks of
 *      seed.sql are loaded everywhere except production, where a single
 *      administrator account is bootstrapped instead (see DatabaseSeeder).
 *
 * The baseline migration is written with CREATE TABLE IF NOT EXISTS, so
 * databases provisioned from the pre-migration schema.sql are adopted
 * as-is: existing tables and rows are left untouched.
 */
class ProvisionDatabase extends Command
{
    protected $signature = 'app:provision-db';

    protected $description = 'Run pending migrations and seed a fresh database (idempotent, never touches existing rows)';

    public function handle(): int
    {
        $this->info('Running pending migrations…');
        $migrate = $this->call('migrate', ['--force' => true]);

        if ($migrate !== self::SUCCESS) {
            $this->error('Migrations failed — aborting provisioning.');

            return self::FAILURE;
        }

        if (! Schema::hasTable('users')) {
            $this->error('The users table does not exist after migrating — aborting provisioning.');

            return self::FAILURE;
        }

        if (DB::table('users')->exists()) {
            $this->info('Database already contains users — skipping seed (existing data is never re-seeded).');

            return self::SUCCESS;
        }

        $this->info('Fresh database — loading reference data (database/seed.sql)…');
        $seed = $this->call('db:seed', ['--force' => true]);

        if ($seed !== self::SUCCESS) {
            $this->error('Seeding failed — aborting provisioning.');

            return self::FAILURE;
        }

        $this->info('Provisioning complete.');

        return self::SUCCESS;
    }
}
