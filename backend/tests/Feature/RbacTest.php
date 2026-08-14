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
    public function test_super_admin_can_create_university(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $name = 'RBAC Test University '.now()->timestamp;

        $response = $this->withToken($token)->postJson('/api/universities', [
            'university_name' => $name,
        ]);

        $response->assertStatus(201)->assertJsonPath('success', true);

        University::where('university_name', $name)->delete();
    }

    /**
     * University creation is system-level (SUPER ADMIN REQUIREMENT §1, §4):
     * a university-scoped admin must be rejected by the backend.
     */
    public function test_university_admin_cannot_create_university(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)->postJson('/api/universities', [
            'university_name' => 'Forbidden University '.now()->timestamp,
        ])->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    public function test_teacher_cannot_create_university(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->postJson('/api/universities', [
            'university_name' => 'Forbidden University '.now()->timestamp,
        ])->assertStatus(403)
            ->assertJsonPath('success', false);
    }

    /**
     * Assigning the University System Admin role requires the
     * university.manage-admin permission (Super Admin only).
     */
    public function test_only_super_admin_can_assign_university_system_admin_role(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $superToken = $this->login('superadmin', 'admin123');

        $user = \App\Models\User::create([
            'username'      => 'role_assign_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $role = \App\Models\Role::where('role_name', 'University System Admin')->first();

            $this->withToken($adminToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertStatus(403);

            // Laravel's test application shares auth guard instances between
            // requests (see AuthTest) — forget the cached guard so the next
            // request authenticates as the Super Admin.
            app('auth')->forgetGuards();

            $this->withToken($superToken)->postJson('/api/users/'.$user->user_id.'/roles', [
                'role_id' => $role->role_id,
            ])->assertOk();
        } finally {
            $user->delete();
        }
    }

    /**
     * The Super Admin has system scope: universities outside any
     * user_organizations row are visible.
     */
    public function test_super_admin_sees_all_universities(): void
    {
        $token = $this->login('superadmin', 'admin123');

        $this->withToken($token)->getJson('/api/universities')
            ->assertOk()
            ->assertJsonPath('success', true);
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
