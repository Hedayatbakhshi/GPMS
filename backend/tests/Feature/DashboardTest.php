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
