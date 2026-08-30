<?php

namespace Tests\Feature;

use App\Models\DefenseEvaluation;
use App\Models\DefenseEvaluationReferee;
use App\Models\Department;
use App\Models\DocumentLibraryApproval;
use App\Models\EvaluationScore;
use App\Models\ReceivingDocument;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SuggestionForm;
use App\Models\SupervisorTeacher;
use App\Models\User;
use App\Models\VerificationForm;
use App\Services\EvaluationService;
use Tests\TestCase as BaseTestCase;

/**
 * Reports and dashboard tests (FR-210..215, API spec §15).
 */
class ReportTest extends BaseTestCase
{
    protected function tearDown(): void
    {
        $programs = StudentProgram::pluck('student_program_id');

        foreach ($programs as $programId) {
            DocumentLibraryApproval::whereIn('receiving_document_id', ReceivingDocument::where('student_program_id', $programId)->pluck('receiving_document_id'))->delete();
            ReceivingDocument::where('student_program_id', $programId)->delete();
            DefenseEvaluationReferee::whereIn('defense_evaluation_id', DefenseEvaluation::where('student_program_id', $programId)->pluck('defense_evaluation_id'))->delete();
            EvaluationScore::whereIn('defense_evaluation_id', DefenseEvaluation::where('student_program_id', $programId)->pluck('defense_evaluation_id'))->delete();
            DefenseEvaluation::where('student_program_id', $programId)->delete();
            VerificationForm::where('student_program_id', $programId)->delete();
            SuggestionForm::where('student_program_id', $programId)->delete();
        }

        StudentProgram::where('student_program_id', '>', 1)->delete();
        Student::where('student_id', '>', 1)->delete();
        User::where('username', 'like', 'report_%')->delete();

        parent::tearDown();
    }

    public function test_students_report_is_scoped_and_filterable(): void
    {
        $adminToken = $this->login('admin', 'admin123');
        $teacherToken = $this->login('teacher01', '123456');

        // The seeded program 1 (department 1) is visible to both.
        $this->apiGet('/api/reports/students', $teacherToken)->assertOk();

        $response = $this->apiGet('/api/reports/students?department_id=1&search=Ahmad', $adminToken)
            ->assertOk()
            ->json('data');

        $this->assertSame(1, (int) $response['total']);

        // A program not assigned to teacher01's supervisor (SEC-019) must be
        // hidden from teacher01 but visible to the university-scoped admin.
        $department = Department::create([
            'faculty_id'      => 1,
            'department_name' => 'Report Dept '.now()->timestamp,
        ]);

        $otherSupervisor = SupervisorTeacher::create([
            'department_id' => 1,
            'name'          => 'Dr. Not Teacher01 '.now()->timestamp,
        ]);

        $outOfScope = StudentProgram::create([
            'student_id'            => $this->makeTestStudent()->student_id,
            'department_id'         => $department->department_id,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => $otherSupervisor->supervisor_teacher_id,
        ]);

        try {
            $teacherResponse = $this->apiGet('/api/reports/students', $teacherToken)->json('data');
            $ids = collect($teacherResponse['data'])->pluck('student_program_id')->all();
            $this->assertNotContains($outOfScope->student_program_id, $ids);

            $adminResponse = $this->apiGet('/api/reports/students', $adminToken)->json('data');
            $adminIds = collect($adminResponse['data'])->pluck('student_program_id')->all();
            $this->assertContains($outOfScope->student_program_id, $adminIds);
        } finally {
            $outOfScope->delete();
            $otherSupervisor->delete();
            $department->delete();
        }
    }

    public function test_graduates_report_filters_graduated_programs(): void
    {
        $token = $this->login('admin', 'admin123');

        $graduate = StudentProgram::create([
            'student_id'            => $this->makeTestStudent()->student_id,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
            'academic_status'       => 'graduated',
            'graduation_year'       => 2026,
        ]);

        $response = $this->apiGet('/api/reports/graduates?graduation_year=2026', $token)->assertOk()->json('data');

        // The seeded program (id 1) is also graduated in 2026, so assert the
        // created program is present and every returned row is a graduate.
        $this->assertGreaterThanOrEqual(1, (int) $response['total']);
        $ids = collect($response['data'])->pluck('student_program_id')->all();
        $this->assertContains($graduate->student_program_id, $ids);
        foreach ($response['data'] as $row) {
            $this->assertSame('graduated', $row['academic_status']);
        }

        // Cleaned up by tearDown.
    }

    public function test_defense_report_shows_verified_evaluations_with_grade(): void
    {
        $token = $this->login('admin', 'admin123');

        $program = StudentProgram::create([
            'student_id'            => $this->makeTestStudent()->student_id,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ]);

        VerificationForm::create([
            'student_program_id' => $program->student_program_id,
            'status'             => 'verified',
        ]);

        $evaluation = DefenseEvaluation::create([
            'student_program_id' => $program->student_program_id,
            'status'             => 'completed',
        ]);

        EvaluationScore::create([
            'defense_evaluation_id' => $evaluation->defense_evaluation_id,
            'criterion_id'          => 1,
            'score'                 => 4,
        ]);
        EvaluationService::recompute($evaluation);

        // FR-213: department/degree/supervisor filters must route through the
        // studentProgram relation (the evaluation table has no such columns).
        $response = $this->apiGet('/api/reports/defense?department_id=1&degree_id=1&supervisor_teacher_id=1', $token)
            ->assertOk()
            ->json('data');

        $matches = collect($response['data'])->firstWhere('student_program_id', $program->student_program_id);
        $this->assertNotNull($matches);
        $this->assertSame(4.0, (float) $matches['total_score']);
        $this->assertNull($matches['final_grade']);

        // Program + workflow docs cleaned up by tearDown.
    }

    public function test_documents_report_shows_approvals(): void
    {
        $token = $this->login('admin', 'admin123');

        $program = StudentProgram::create([
            'student_id'            => $this->makeTestStudent()->student_id,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ]);

        $document = ReceivingDocument::create([
            'student_program_id' => $program->student_program_id,
        ]);

        DocumentLibraryApproval::create([
            'receiving_document_id' => $document->receiving_document_id,
            'library_id'            => 1,
            'librarian_id'          => 1,
            'status'                => 'approved',
        ]);

        $response = $this->apiGet('/api/reports/documents?approval_status=approved', $token)->assertOk()->json('data');

        $this->assertSame(1, (int) $response['total']);
        $this->assertSame('approved', $response['data'][0]['approvals'][0]['status']);

        // Program + workflow docs cleaned up by tearDown.
    }

    public function test_dashboard_returns_scoped_statistics(): void
    {
        $token = $this->login('admin', 'admin123');

        $response = $this->apiGet('/api/reports/dashboard', $token)->assertOk()->json('data');

        $this->assertArrayHasKey('students', $response);
        $this->assertArrayHasKey('programs', $response);
        $this->assertArrayHasKey('defenses', $response);
        $this->assertArrayHasKey('documents', $response);
        $this->assertGreaterThanOrEqual(1, $response['students']['total']);
        $this->assertGreaterThanOrEqual(1, $response['programs']['total']);

        // teacher01 sees the same seeded data within their department scope.
        $teacherToken = $this->login('teacher01', '123456');
        $this->apiGet('/api/reports/dashboard', $teacherToken)->assertOk();
    }

    public function test_reports_require_report_permission(): void
    {
        // A user with no roles has no permissions → reports are denied.
        $user = User::create([
            'username'      => 'report_norole_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            $login = $this->postJson('/api/auth/login', [
                'username' => $user->username,
                'password' => 'password123',
            ])->assertOk();

            $this->withToken($login->json('data.token'))->getJson('/api/reports/students')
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

    private function makeTestStudent(): \App\Models\Student
    {
        return \App\Models\Student::create([
            'name' => 'Test Student ' . now()->timestamp . mt_rand(1, 99999),
            'father_name' => 'Test Father',
            'contact_information' => '0700000000',
            'registration_number' => 'REG-' . mt_rand(10000, 99999),
        ]);
    }
}
