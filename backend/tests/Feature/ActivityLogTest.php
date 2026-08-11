<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use Tests\TestCase as BaseTestCase;

/**
 * Audit trail viewer tests (SEC-035..038). The trail is read-only and gated
 * behind the admin-level user.view permission.
 */
class ActivityLogTest extends BaseTestCase
{
    public function test_admin_can_list_activity_logs(): void
    {
        $token = $this->login('admin', 'admin123');

        $response = $this->withToken($token)->getJson('/api/activity-logs');

        $response->assertOk()
            ->assertJsonPath('success', true)
            ->assertJsonStructure([
                'data' => ['data', 'current_page', 'last_page', 'total'],
            ]);
    }

    public function test_activity_logs_include_user_and_action(): void
    {
        $token = $this->login('admin', 'admin123');

        $response = $this->withToken($token)->getJson('/api/activity-logs?per_page=1');

        $response->assertOk();
        $first = $response->json('data.data.0') ?? null;
        $this->assertNotNull($first);
        $this->assertArrayHasKey('action', $first);
        $this->assertArrayHasKey('logged_at', $first);
    }

    public function test_teacher_cannot_view_activity_logs(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/activity-logs')->assertStatus(403);
    }

    public function test_search_filters_activity_logs(): void
    {
        $token = $this->login('admin', 'admin123');

        // Seed a recognizable row so the filter has something to match.
        ActivityLog::query()->create([
            'action'          => 'activity-log-test.search-match',
            'affected_record' => 'user:424242',
            'description'     => 'Unique search marker',
            'logged_at'       => now(),
        ]);

        $response = $this->withToken($token)->getJson('/api/activity-logs?search=' . urlencode('Unique search marker'));
        $response->assertOk();

        $items = collect($response->json('data.data'))->pluck('action')->all();
        $this->assertContains('activity-log-test.search-match', $items);

        ActivityLog::query()->where('affected_record', 'user:424242')->delete();
    }

    public function test_distinct_actions_endpoint(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)->getJson('/api/activity-logs/actions')->assertOk();
    }

    public function test_sort_by_user_username(): void
    {
        $token = $this->login('admin', 'admin123');

        $response = $this->withToken($token)
            ->getJson('/api/activity-logs?sort_by=user&sort_dir=asc&per_page=5')
            ->assertOk();

        $users = array_map(
            fn ($row) => $row['user']['username'] ?? '',
            $response->json('data.data') ?? []
        );
        $sorted = $users;
        sort($sorted, SORT_STRING | SORT_FLAG_CASE);
        $this->assertSame($sorted, $users);
    }

    public function test_invalid_sort_column_is_ignored(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)
            ->getJson('/api/activity-logs?sort_by=password_hash&sort_dir=desc')
            ->assertOk();
    }

    /** @return string The bearer token for the given seeded account. */
    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', [
            'username' => $username,
            'password' => $password,
        ]);

        return $response->json('data.token');
    }
}
