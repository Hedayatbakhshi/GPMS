<?php

namespace Tests;

use Illuminate\Foundation\Testing\DatabaseTransactions;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;

abstract class TestCase extends BaseTestCase
{
    // Tests share the seeded dev database (phpunit.xml inherits .env DB
    // settings), so every test must run inside a transaction that is rolled
    // back afterward. Do NOT use RefreshDatabase here — it drops all tables
    // and would destroy the developer's real data.
    use DatabaseTransactions;
}
