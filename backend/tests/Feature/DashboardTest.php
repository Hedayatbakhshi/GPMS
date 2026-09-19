<?php

namespace Tests\Feature;

use App\Models\User;
use Tests\TestCase as BaseTestCase;

/**
 * Role dashboard tests (FR-212, API spec §15).
 */
class DashboardTest extends BaseTestCase
{
    public function test_dashboard_returns_scoped_statistics(): void
    {
        $token = $this->login('admin', 'admin123');

        $response = $this->apiGet('/api/dashboard', $token)->assertOk()->json('data');

        $this->assertArrayHasKey('students', $response);
        $this->assertArrayHasKey('programs', $response);
        $this->assertArrayHasKey('defenses', $response);
        $this->assertArrayHasKey('documents', $response);
        $this->assertGreaterThanOrEqual(1, $response['students']['total']);
        $this->assertGreaterThanOrEqual(1, $response['programs']['total']);

        // teacher01 sees the same seeded data within their department scope.
        $teacherToken = $this->login('teacher01', '123456');
        $this->apiGet('/api/dashboard', $teacherToken)->assertOk();
    }

    public function test_trend_is_cumulative_and_ends_at_the_kpi_totals(): void
    {
        $token = $this->login('admin', 'admin123');
        $stats = $this->apiGet('/api/dashboard', $token)->assertOk()->json('data');

        foreach (['7d' => 7, '30d' => 5, '90d' => 3, '1y' => 12] as $period => $points) {
            $trend = $this->apiGet('/api/dashboard/trend?period='.$period, $token)->assertOk()->json('data');

            $this->assertCount($points, $trend['dates'], $period);
            $this->assertCount($points, $trend['labels'], $period);
            $this->assertCount($points, $trend['active'], $period);
            $this->assertCount($points, $trend['graduated'], $period);
            $this->assertCount($points, $trend['pending'], $period);
            $this->assertContains($trend['granularity'], ['day', 'week', 'month', 'year']);
            $this->assertSame(now()->toDateString(), end($trend['dates']), 'last bucket is today');

            // Cumulative: never decreases, and the last point equals the KPI count.
            foreach (['active', 'graduated'] as $series) {
                $prev = -1;
                foreach ($trend[$series] as $v) {
                    $this->assertGreaterThanOrEqual($prev, $v, "$period $series is monotonic");
                    $prev = $v;
                }
                $this->assertSame($stats['programs'][$series], end($trend[$series]), "$period $series ends at KPI");
            }
        }

        // "all" spans back to the first program on record, so its first bucket
        // is no later than the earliest program and it still ends today.
        $all = $this->apiGet('/api/dashboard/trend?period=all', $token)->assertOk()->json('data');
        $this->assertGreaterThanOrEqual(2, count($all['dates']));
        $this->assertSame(now()->toDateString(), end($all['dates']));
        $this->assertSame($stats['programs']['active'], end($all['active']));

        // Unknown periods fall back to 30d instead of erroring.
        $this->apiGet('/api/dashboard/trend?period=bogus', $token)->assertOk()->assertJsonPath('data.granularity', 'week');
    }

    public function test_dashboard_requires_dashboard_permission(): void
    {
        // A user with no roles has no permissions → dashboard is denied.
        $user = User::create([
            'username'      => 'dash_norole_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $login = $this->postJson('/api/auth/login', [
                'username' => $user->username,
                'password' => 'password123',
            ])->assertOk();

            $this->withToken($login->json('data.token'))->getJson('/api/dashboard')
                ->assertStatus(403)
                ->assertJsonPath('success', false);
        } finally {
            $user->delete();
        }
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }

    private function apiGet(string $uri, string $token)
    {
        app('auth')->forgetGuards();

        return $this->withToken($token)->getJson($uri);
    }
}
