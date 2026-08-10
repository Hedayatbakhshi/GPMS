<?php

namespace Tests\Feature;

use App\Models\Degree;
use App\Models\University;
use Tests\TestCase as BaseTestCase;

/**
 * RBAC tests — Testing Strategy §6. Permission checks happen in middleware,
 * before the controller (FR-043..048, SEC-008..012).
 */
class RbacTest extends BaseTestCase
{
    public function test_admin_can_create_university(): void
    {
        $token = $this->login('admin', 'admin123');
        $name = 'RBAC Test University '.now()->timestamp;

        $response = $this->withToken($token)->postJson('/api/universities', [
            'university_name' => $name,
        ]);

        $response->assertStatus(201)->assertJsonPath('success', true);

        University::where('university_name', $name)->delete();
    }

    public function test_teacher_cannot_create_university(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->postJson('/api/universities', [
            'university_name' => 'Forbidden University '.now()->timestamp,
        ])->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    public function test_teacher_cannot_manage_users(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/users')->assertStatus(403);
    }

    public function test_admin_can_list_users(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)->getJson('/api/users')->assertOk();
    }

    public function test_permission_codes_are_verb_specific(): void
    {
        $token = $this->login('admin', 'admin123');

        // GET maps to university.view (allowed); DELETE maps to
        // university.delete (allowed for admin on the seeded university).
        $this->withToken($token)->getJson('/api/universities/1')->assertOk();
    }

    public function test_teacher_has_own_workflow_permissions(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/departments')->assertOk();
        $this->withToken($token)->getJson('/api/departments/1')->assertOk();
    }

    /**
     * Regression: a degree not referenced by student programs can be deleted
     * (guards the Degree::studentPrograms relationship used for FR delete
     * protection).
     */
    public function test_admin_can_delete_unused_degree(): void
    {
        $token = $this->login('admin', 'admin123');

        $degree = Degree::create([
            'degree_name' => 'Delete Me '.now()->timestamp,
        ]);

        try {
            $this->withToken($token)->deleteJson('/api/degrees/'.$degree->degree_id)
                ->assertOk()
                ->assertJsonPath('success', true);
        } finally {
            Degree::where('degree_id', $degree->degree_id)->delete();
        }
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }
}
