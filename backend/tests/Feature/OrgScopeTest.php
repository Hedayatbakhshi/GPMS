<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\Proposal;
use App\Models\Role;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SupervisorTeacher;
use App\Models\User;
use App\Models\UserOrganization;
use Tests\TestCase as BaseTestCase;

/**
 * Organizational scope tests (SEC-013..019). A user may only access records
 * within their hierarchical scope (university → faculty → department).
 */
class OrgScopeTest extends BaseTestCase
{
    /**
     * A department-scoped Department Admin can access department 1 but not a
     * department created outside that scope. (The Supervisor Teacher role no
     * longer holds department.view — SEC-019 — so scope is tested through a
     * role that legitimately manages departments.)
     */
    public function test_department_scoped_user_cannot_access_other_department(): void
    {
        $user = $this->createDepartmentScopedUser();

        try {
            $token = $this->login($user->username, 'password123');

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
        } finally {
            $user->delete();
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
        $user = $this->createDepartmentScopedUser();

        try {
            $token = $this->login($user->username, 'password123');

            $response = $this->withToken($token)->getJson('/api/departments')->assertOk();

            $ids = collect($response->json('data.data'))->pluck('department_id')->all();

            $this->assertContains(1, $ids);
            $this->assertNotContains(999, $ids);
        } finally {
            $user->delete();
        }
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

    /**
     * SEC-019: a Supervisor Teacher sees only the Student Programs assigned
     * to their supervisor record — not every program in their department.
     */
    public function test_teacher_index_shows_only_assigned_programs(): void
    {
        $token = $this->login('teacher01', '123456');
        $other = $this->createOtherTeachersProgram();

        try {
            $ids = collect($this->withToken($token)->getJson('/api/student-programs')->json('data.data'))
                ->pluck('student_program_id')->all();

            // Program 1 is supervised by teacher01's linked supervisor (1).
            $this->assertContains(1, $ids);
            // The same-department program supervised by another teacher is hidden.
            $this->assertNotContains($other->student_program_id, $ids);
        } finally {
            $this->cleanupOtherTeachersProgram($other);
        }
    }

    /**
     * SEC-019: single-record endpoints enforce the assigned-students scope —
     * the teacher's own program resolves, another supervisor's does not.
     */
    public function test_teacher_cannot_show_unassigned_program(): void
    {
        $token = $this->login('teacher01', '123456');
        $other = $this->createOtherTeachersProgram();

        try {
            $this->withToken($token)->getJson('/api/student-programs/1')->assertOk();
            $this->withToken($token)->getJson('/api/student-programs/'.$other->student_program_id)
                ->assertStatus(403);
        } finally {
            $this->cleanupOtherTeachersProgram($other);
        }
    }

    /**
     * SEC-019: workflow records (proposals) follow the assigned-program
     * scope — records of another supervisor's students are invisible.
     */
    public function test_teacher_workflow_records_scoped_to_assigned_programs(): void
    {
        $token = $this->login('teacher01', '123456');
        $other = $this->createOtherTeachersProgram();

        $ownProposal = Proposal::create([
            'student_program_id' => 1,
            'title'              => 'Assigned Proposal '.now()->timestamp,
        ]);
        $otherProposal = Proposal::create([
            'student_program_id' => $other->student_program_id,
            'title'              => 'Other Proposal '.now()->timestamp,
        ]);

        try {
            $ids = collect($this->withToken($token)->getJson('/api/proposals')->json('data.data'))
                ->pluck('proposal_id')->all();

            $this->assertContains($ownProposal->proposal_id, $ids);
            $this->assertNotContains($otherProposal->proposal_id, $ids);

            $this->withToken($token)->getJson('/api/proposals/'.$otherProposal->proposal_id)
                ->assertStatus(403);
        } finally {
            $ownProposal->delete();
            $otherProposal->delete();
            $this->cleanupOtherTeachersProgram($other);
        }
    }

    /**
     * SEC-019: the students list is limited to the teacher's assigned
     * students as well.
     */
    public function test_teacher_students_list_only_assigned(): void
    {
        $token = $this->login('teacher01', '123456');
        $other = $this->createOtherTeachersProgram();

        try {
            $ids = collect($this->withToken($token)->getJson('/api/students')->json('data.data'))
                ->pluck('student_id')->all();

            $this->assertContains(1, $ids);
            $this->assertNotContains($other->student_id, $ids);
        } finally {
            $this->cleanupOtherTeachersProgram($other);
        }
    }

    /**
     * Regression: the Super Admin holds EVERY permission, including
     * teacher.assigned-only — the students list must NOT treat them as an
     * assigned-students-only teacher (that hid every student from them).
     */
    public function test_superadmin_students_list_is_not_teacher_scoped(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $other = $this->createOtherTeachersProgram();

        try {
            $ids = collect($this->withToken($token)->getJson('/api/students')->json('data.data'))
                ->pluck('student_id')->all();

            $this->assertContains(1, $ids);
            $this->assertContains($other->student_id, $ids);
        } finally {
            $this->cleanupOtherTeachersProgram($other);
        }
    }

    /**
     * Create a student + program in the same department (1) supervised by a
     * different supervisor teacher than the one linked to teacher01.
     */
    private function createOtherTeachersProgram(): StudentProgram
    {
        $otherTeacher = SupervisorTeacher::create([
            'department_id' => 1,
            'name'          => 'Dr. Other Supervisor '.now()->timestamp,
        ]);

        $student = Student::create([
            'registration_number' => 'STU-OTHER-'.now()->timestamp,
            'name'                => 'Other Student',
        ]);

        return StudentProgram::create([
            'student_id'           => $student->student_id,
            'department_id'        => 1,
            'degree_id'            => 1,
            'educational_plan_id'  => 1,
            'supervisor_teacher_id' => $otherTeacher->supervisor_teacher_id,
            'academic_status'      => 'active',
            'graduation_year'      => 2028,
        ]);
    }

    private function cleanupOtherTeachersProgram(StudentProgram $program): void
    {
        $student = $program->student;
        $teacher = $program->supervisorTeacher;
        $program->delete();
        $student?->delete();
        $teacher?->delete();
    }

    /**
     * Create a Department Admin user scoped to department 1 (department.view
     * is granted to roles 3/4, so scope filtering can be exercised through
     * the departments API).
     */
    private function createDepartmentScopedUser(): User
    {
        $user = User::create([
            'username'      => 'dept_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        $role = Role::where('role_name', 'Department Admin')->first();
        $user->roles()->attach($role->role_id);
        UserOrganization::create([
            'user_id'       => $user->user_id,
            'department_id' => 1,
        ]);

        return $user;
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }
}
