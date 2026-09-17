<?php

namespace Tests\Unit;

use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use ReflectionMethod;

/**
 * The demo blocks of database/seed.sql carry the account passwords published
 * in the README (admin/admin123, superadmin/admin123, teacher01/123456) plus
 * the sample organization and records. A production database must therefore
 * never receive them by default.
 *
 * These tests pin both halves of that guarantee:
 *   1. the decision (DatabaseSeeder::shouldSeedDemoData), and
 *   2. the statement filter that implements it — reference data survives,
 *      demo statements are dropped.
 *
 * They deliberately do not touch the database: no RefreshDatabase here, only
 * the application up far enough to read APP_ENV.
 */
class DatabaseSeederDemoGateTest extends BaseTestCase
{
    public function test_demo_data_is_seeded_outside_production(): void
    {
        // The suite runs with APP_ENV=testing, like every developer machine.
        $this->assertTrue(DatabaseSeeder::shouldSeedDemoData());
    }

    public function test_demo_data_is_skipped_in_production_unless_explicitly_enabled(): void
    {
        $originalEnv = $this->app['env'];

        try {
            $this->app['env'] = 'production';
            $this->forgetDemoFlag();

            $this->assertFalse(
                DatabaseSeeder::shouldSeedDemoData(),
                'A production database must not receive the demo accounts by default.'
            );

            // …unless the operator opts in, deliberately.
            $_ENV['GPMS_SEED_DEMO_DATA'] = 'true';
            $_SERVER['GPMS_SEED_DEMO_DATA'] = 'true';

            $this->assertTrue(DatabaseSeeder::shouldSeedDemoData());
        } finally {
            $this->forgetDemoFlag();
            $this->app['env'] = $originalEnv;
        }
    }

    public function test_the_filter_drops_demo_statements_and_keeps_reference_data(): void
    {
        $sql = file_get_contents(base_path('../database/seed.sql'));
        $this->assertIsString($sql, 'database/seed.sql must be present');

        $split = new ReflectionMethod(DatabaseSeeder::class, 'splitStatements');
        $split->setAccessible(true);

        $seeder = new DatabaseSeeder;
        $production = implode("\n", $split->invoke($seeder, $sql, false));
        $development = implode("\n", $split->invoke($seeder, $sql, true));

        // Reference data the application cannot run without.
        foreach (['INSERT IGNORE INTO roles', 'INSERT IGNORE INTO permissions', 'INSERT IGNORE INTO role_permission'] as $statement) {
            $this->assertStringContainsString($statement, $production, "{$statement} is reference data and must always be seeded");
        }

        // Demo-only rows: the published accounts and the sample records.
        foreach ([
            'admin123',
            'INSERT IGNORE INTO users',
            'INSERT IGNORE INTO user_role',
            'INSERT IGNORE INTO user_organizations',
            'INSERT IGNORE INTO universities',
            'INSERT IGNORE INTO students',
            'INSERT IGNORE INTO supervisor_teachers',
            'INSERT IGNORE INTO student_programs',
            'INSERT IGNORE INTO libraries',
        ] as $demoOnly) {
            $this->assertStringNotContainsString($demoOnly, $production, "{$demoOnly} belongs to the demo data and must be skipped in production");
        }

        // The inclusive run is the richer one — nothing is filtered out by accident.
        $this->assertStringContainsString('admin123', $development);
        $this->assertGreaterThan(
            substr_count($production, ';'),
            substr_count($development, ';'),
            'Seeding with demo data must execute more statements than without it.'
        );
    }

    private function forgetDemoFlag(): void
    {
        putenv('GPMS_SEED_DEMO_DATA');
        unset($_ENV['GPMS_SEED_DEMO_DATA'], $_SERVER['GPMS_SEED_DEMO_DATA']);
    }
}
