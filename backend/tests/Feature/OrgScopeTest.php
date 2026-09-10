<?php

namespace Tests\Feature;

use App\Models\Department;
use App\Models\DefenseEvaluation;
use App\Models\EducationalPlan;
use App\Models\Faculty;
use App\Models\Library;
use App\Models\Proposal;
use App\Models\ResearchProgressReport;
use App\Models\Role;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SupervisorTeacher;
use App\Models\University;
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
                'faculty_id' => 1,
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
            'faculty_id' => 1,
            'department_name' => 'Other Dept '.now()->timestamp,
        ]);

        $teacher = SupervisorTeacher::create([
            'department_id' => $department->department_id,
            'name' => 'Dr. Out Of Scope',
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
            'title' => 'Assigned Proposal '.now()->timestamp,
        ]);
        $otherProposal = Proposal::create([
            'student_program_id' => $other->student_program_id,
            'title' => 'Other Proposal '.now()->timestamp,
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
     * Tenant-boundary matrix: a University Admin may neither discover nor
     * mutate records owned by another university, even when they know IDs.
     */
    public function test_university_admin_cannot_access_another_university(): void
    {
        $token = $this->login('admin', 'admin123');
        $tenant = $this->createOtherUniversityData();

        try {
            $paginatedIndexes = [
                '/api/universities' => ['university_id', $tenant['university']->university_id],
                '/api/faculties' => ['faculty_id', $tenant['faculty']->faculty_id],
                '/api/departments' => ['department_id', $tenant['department']->department_id],
                '/api/students' => ['student_id', $tenant['student']->student_id],
                '/api/student-programs' => ['student_program_id', $tenant['program']->student_program_id],
                '/api/proposals' => ['proposal_id', $tenant['proposal']->proposal_id],
            ];

            foreach ($paginatedIndexes as $url => [$key, $foreignId]) {
                $ids = collect($this->withToken($token)->getJson($url)->assertOk()->json('data.data'))
                    ->pluck($key)
                    ->all();
                $this->assertNotContains($foreignId, $ids, "{$url} leaked a cross-university record");
            }

            $libraryIds = collect($this->withToken($token)->getJson('/api/libraries')->assertOk()->json('data'))
                ->pluck('library_id')
                ->all();
            $this->assertNotContains($tenant['library']->library_id, $libraryIds);

            $blockedRequests = [
                ['getJson', '/api/universities/'.$tenant['university']->university_id, []],
                ['getJson', '/api/faculties/'.$tenant['faculty']->faculty_id, []],
                ['putJson', '/api/faculties/'.$tenant['faculty']->faculty_id, ['faculty_name' => 'Forbidden rename']],
                ['getJson', '/api/departments/'.$tenant['department']->department_id, []],
                ['putJson', '/api/departments/'.$tenant['department']->department_id, ['department_name' => 'Forbidden rename']],
                ['getJson', '/api/students/'.$tenant['student']->student_id, []],
                ['putJson', '/api/students/'.$tenant['student']->student_id, ['name' => 'Forbidden rename']],
                ['getJson', '/api/student-programs/'.$tenant['program']->student_program_id, []],
                ['putJson', '/api/student-programs/'.$tenant['program']->student_program_id, ['academic_status' => 'suspended']],
                ['getJson', '/api/proposals/'.$tenant['proposal']->proposal_id, []],
                ['putJson', '/api/proposals/'.$tenant['proposal']->proposal_id, ['title' => 'Forbidden rename']],
                ['getJson', '/api/libraries/'.$tenant['library']->library_id, []],
                ['putJson', '/api/libraries/'.$tenant['library']->library_id, ['library_name' => 'Forbidden rename']],
            ];

            foreach ($blockedRequests as [$method, $url, $payload]) {
                $this->withToken($token)->{$method}($url, $payload)->assertForbidden();
            }

            $this->withToken($token)->postJson('/api/faculties', [
                'university_id' => $tenant['university']->university_id,
                'faculty_name' => 'Forbidden faculty',
            ])->assertForbidden();
            $this->withToken($token)->postJson('/api/departments', [
                'faculty_id' => $tenant['faculty']->faculty_id,
                'department_name' => 'Forbidden department',
            ])->assertForbidden();
            $this->withToken($token)->postJson('/api/student-programs', [
                // Un-enrolled student + fresh registration number: validation
                // passes, so the 403 below proves the scope check ran.
                'student_id' => $tenant['student2']->student_id,
                'registration_number' => 'ENROLL-'.uniqid(),
                'department_id' => $tenant['department']->department_id,
                'degree_id' => 1,
                'educational_plan_id' => $tenant['plan']->educational_plan_id,
                'supervisor_teacher_id' => $tenant['teacher']->supervisor_teacher_id,
            ])->assertForbidden();
            $this->withToken($token)->postJson('/api/proposals', [
                'student_program_id' => $tenant['program']->student_program_id,
                'title' => 'Forbidden proposal',
            ])->assertForbidden();
            $this->withToken($token)->postJson('/api/libraries', [
                'library_name' => 'Forbidden library',
                'library_type' => 'university',
                'university_id' => $tenant['university']->university_id,
            ])->assertForbidden();

            // IDOR-style single-record requests on defense-evaluations and
            // progress-reports must be denied for out-of-scope IDs too.
            $defense = DefenseEvaluation::create([
                'student_program_id' => $tenant['program']->student_program_id,
                'max_score' => 100,
            ]);
            $report = ResearchProgressReport::create([
                'student_program_id' => $tenant['program']->student_program_id,
                'report_date' => now()->toDateString(),
            ]);

            try {
                $this->withToken($token)->getJson('/api/defense-evaluations/'.$defense->defense_evaluation_id)
                    ->assertForbidden();
                $this->withToken($token)->putJson('/api/defense-evaluations/'.$defense->defense_evaluation_id, [
                    'defense_date' => '2026-01-01',
                ])->assertForbidden();
                $this->withToken($token)->postJson('/api/defense-evaluations/'.$defense->defense_evaluation_id.'/scores', [
                    'criterion_id' => 1,
                    'score' => 1,
                ])->assertForbidden();
                $this->withToken($token)->getJson('/api/progress-reports/'.$report->progress_report_id)
                    ->assertForbidden();
                $this->withToken($token)->putJson('/api/progress-reports/'.$report->progress_report_id, [
                    'remarks' => 'Forbidden edit',
                ])->assertForbidden();
            } finally {
                $defense->delete();
                $report->delete();
            }

            $ownLibrary = Library::create([
                'library_name' => 'Scope move test '.uniqid(),
                'library_type' => 'faculty',
                'faculty_id' => 1,
            ]);
            try {
                $this->withToken($token)->putJson('/api/libraries/'.$ownLibrary->library_id, [
                    'library_type' => 'university',
                    'faculty_id' => null,
                    'university_id' => $tenant['university']->university_id,
                ])->assertForbidden();
                $this->assertSame(1, $ownLibrary->fresh()->faculty_id);
            } finally {
                $ownLibrary->delete();
            }
        } finally {
            $this->cleanupOtherUniversityData($tenant);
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
            'name' => 'Dr. Other Supervisor '.now()->timestamp,
        ]);

        $student = Student::create([
            'registration_number' => 'STU-OTHER-'.now()->timestamp,
            'name' => 'Other Student',
        ]);

        return StudentProgram::create([
            'student_id' => $student->student_id,
            'department_id' => 1,
            'degree_id' => 1,
            'educational_plan_id' => 1,
            'supervisor_teacher_id' => $otherTeacher->supervisor_teacher_id,
            'academic_status' => 'active',
            'graduation_year' => 2028,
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

    /** @return array<string, object> */
    private function createOtherUniversityData(): array
    {
        $suffix = uniqid();
        $university = University::create(['university_name' => "Other University {$suffix}"]);
        $faculty = Faculty::create([
            'university_id' => $university->university_id,
            'faculty_name' => "Other Faculty {$suffix}",
        ]);
        $department = Department::create([
            'faculty_id' => $faculty->faculty_id,
            'department_name' => "Other Department {$suffix}",
        ]);
        $plan = EducationalPlan::create([
            'department_id' => $department->department_id,
            'degree_id' => 1,
            'plan_name' => "Other Plan {$suffix}",
        ]);
        $teacher = SupervisorTeacher::create([
            'department_id' => $department->department_id,
            'name' => "Other Teacher {$suffix}",
        ]);
        $student = Student::create([
            'registration_number' => "OTHER-{$suffix}",
            'name' => "Other Student {$suffix}",
        ]);
        // A second, not-yet-enrolled student so the tenant-boundary test can
        // POST an enrollment that passes input validation and therefore
        // actually reaches the authorization check (an enrolled student
        // fails the student_id uniqueness rule with 422 before scope runs).
        $student2 = Student::create([
            'registration_number' => "OTHER2-{$suffix}",
            'name' => "Other Unenrolled Student {$suffix}",
        ]);
        $program = StudentProgram::create([
            'student_id' => $student->student_id,
            'department_id' => $department->department_id,
            'degree_id' => 1,
            'educational_plan_id' => $plan->educational_plan_id,
            'supervisor_teacher_id' => $teacher->supervisor_teacher_id,
        ]);
        $proposal = Proposal::create([
            'student_program_id' => $program->student_program_id,
            'title' => "Other Proposal {$suffix}",
        ]);
        $library = Library::create([
            'library_name' => "Other Library {$suffix}",
            'library_type' => 'university',
            'university_id' => $university->university_id,
        ]);

        return compact('university', 'faculty', 'department', 'plan', 'teacher', 'student', 'student2', 'program', 'proposal', 'library');
    }

    /** @param array<string, object> $tenant */
    private function cleanupOtherUniversityData(array $tenant): void
    {
        $tenant['proposal']->delete();
        $tenant['program']->delete();
        $tenant['student']->delete();
        $tenant['student2']->delete();
        $tenant['teacher']->delete();
        $tenant['plan']->delete();
        $tenant['library']->delete();
        $tenant['department']->delete();
        $tenant['faculty']->delete();
        $tenant['university']->delete();
    }

    /**
     * Create a Department Admin user scoped to department 1 (department.view
     * is granted to roles 3/4, so scope filtering can be exercised through
     * the departments API).
     */
    private function createDepartmentScopedUser(): User
    {
        $user = User::create([
            'username' => 'dept_admin_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email' => null,
            'status' => 'active',
        ]);

        $role = Role::where('role_name', 'Department Admin')->first();
        $user->roles()->attach($role->role_id);
        UserOrganization::create([
            'user_id' => $user->user_id,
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
