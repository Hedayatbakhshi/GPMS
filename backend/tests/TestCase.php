<?php

namespace Tests;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use RuntimeException;

abstract class TestCase extends BaseTestCase
{
    // Every test starts from a database that was just rebuilt and seeded, so
    // results never depend on the state of a developer's local data — the
    // suite used to inherit the `gpms` development database, which made
    // 20+ tests fail as soon as someone renamed a role through the Roles page.
    use RefreshDatabase;

    /**
     * Run the seeder once per test run (migrate:fresh --seed), so the suite
     * sees exactly what a fresh install provisions: reference data plus the
     * demo accounts and sample records.
     */
    protected $seed = true;

    /**
     * RefreshDatabase drops and rebuilds every table in the configured
     * database. Refuse to run against anything that is not clearly a test
     * database, so a stray configuration can never destroy real data.
     */
    protected function beforeRefreshingDatabase(): void
    {
        $connection = config('database.default');
        $database = (string) config("database.connections.{$connection}.database");

        if (! str_ends_with($database, '_test')) {
            throw new RuntimeException(
                "Refusing to run tests against database '{$database}': this suite drops and "
                .'rebuilds every table. Point DB_DATABASE at a database whose name ends in '
                .'_test (see phpunit.xml) and create it first.'
            );
        }
    }
}
