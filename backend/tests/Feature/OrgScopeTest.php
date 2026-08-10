<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\SupervisorTeacher;
use Tests\TestCase as BaseTestCase;

/**
 * Organizational scope tests (SEC-013..019). A user may only access records
 * within their hierarchical scope (university → faculty → department).
 */
class OrgScopeTest extends BaseTestCase
{
    /**
     * teacher01 is department-scoped: can access department 1 but not a
     * department created outside that scope.
     */
    public function test_department_scoped_user_cannot_access_other_department(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/departments/1')->assertOk();

        $department = Department::create([
            'faculty_id'      => 1,
            'department_name' => 'Out of Scope '.now()->timestamp,
        ]);

        try {
            $this->withToken($token)->getJson('/api/departments/'.$department->department_id)
                ->assertStatus(403)
                ->assertJsonPath('success', false);
        } finally {
            $department->delete();
        }
    }

    /**
     * Admin holds university-level scope, so every department of the
     * university is accessible.
     */
    public function test_university_scoped_user_can_access_departments(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->withToken($token)->getJson('/api/departments/1')->assertOk();
    }

    /**
     * Index endpoints are filtered by scope rather than returning 403.
     */
    public function test_index_is_filtered_by_scope(): void
    {
        $token = $this->login('teacher01', '123456');

        $response = $this->withToken($token)->getJson('/api/departments')->assertOk();

        $ids = collect($response->json('data.data'))->pluck('department_id')->all();

        $this->assertContains(1, $ids);
        $this->assertNotContains(999, $ids);
    }

    /**
     * Single-record endpoints enforce scope too (SEC-013): a department-
     * scoped user cannot read a supervisor teacher from another department.
     */
    public function test_department_scoped_user_cannot_access_other_supervisor(): void
    {
        $token = $this->login('teacher01', '123456');

        $department = Department::create([
            'faculty_id'      => 1,
            'department_name' => 'Other Dept '.now()->timestamp,
        ]);

        $teacher = SupervisorTeacher::create([
            'department_id' => $department->department_id,
            'name'          => 'Dr. Out Of Scope',
        ]);

        try {
            $this->withToken($token)->getJson('/api/supervisor-teachers/'.$teacher->supervisor_teacher_id)
                ->assertStatus(403);
        } finally {
            $teacher->delete();
            $department->delete();
        }
    }

    /**
     * A department-scoped user can read their own supervisor teacher.
     */
    public function test_department_scoped_user_can_access_own_supervisor(): void
    {
        $token = $this->login('teacher01', '123456');

        $this->withToken($token)->getJson('/api/supervisor-teachers/1')->assertOk();
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }
}
