<?php

namespace Tests\Feature;

use App\Models\ChecklistAnswer;
use App\Models\Committee;
use App\Models\CommitteeDecision;
use App\Models\CommitteeMember;
use App\Models\CommitteeOpinion;
use App\Models\DefenseEvaluation;
use App\Models\DefenseEvaluationReferee;
use App\Models\DefenseParticipant;
use App\Models\DefenseReferee;
use App\Models\Department;
use App\Models\DocumentLibraryApproval;
use App\Models\EvaluationScore;
use App\Models\Library;
use App\Models\Proposal;
use App\Models\ReceivingDocument;
use App\Models\ResearchProgressReport;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SuggestionForm;
use App\Models\SupervisorTeacher;
use App\Models\TableOfParticipants;
use App\Models\ThesisChecklist;
use App\Models\VerificationForm;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase as BaseTestCase;

/**
 * End-to-end workflow tests (FR-091..209): the full research pipeline from
 * suggestion form to thesis checklist, plus the DB-enforced business rules.
 */
class WorkflowTest extends BaseTestCase
{
    protected function tearDown(): void
    {
        $programs = StudentProgram::pluck('student_program_id');

        foreach ($programs as $programId) {
            ChecklistAnswer::whereIn('checklist_id', ThesisChecklist::where('student_program_id', $programId)->pluck('checklist_id'))->delete();
            ThesisChecklist::where('student_program_id', $programId)->delete();
            DocumentLibraryApproval::whereIn('receiving_document_id', ReceivingDocument::where('student_program_id', $programId)->pluck('receiving_document_id'))->delete();
            ReceivingDocument::where('student_program_id', $programId)->delete();
            DefenseParticipant::whereIn('participant_table_id', TableOfParticipants::where('student_program_id', $programId)->pluck('participant_table_id'))->delete();
            TableOfParticipants::where('student_program_id', $programId)->delete();
            DefenseEvaluationReferee::whereIn('defense_evaluation_id', DefenseEvaluation::where('student_program_id', $programId)->pluck('defense_evaluation_id'))->delete();
            EvaluationScore::whereIn('defense_evaluation_id', DefenseEvaluation::where('student_program_id', $programId)->pluck('defense_evaluation_id'))->delete();
            DefenseEvaluation::where('student_program_id', $programId)->delete();
            DefenseReferee::whereIn('verification_form_id', VerificationForm::where('student_program_id', $programId)->pluck('verification_form_id'))->delete();
            VerificationForm::where('student_program_id', $programId)->delete();
            ResearchProgressReport::where('student_program_id', $programId)->delete();
            Proposal::where('student_program_id', $programId)->delete();
            CommitteeDecision::whereIn('suggestion_form_id', SuggestionForm::where('student_program_id', $programId)->pluck('suggestion_form_id'))->delete();
        }

        CommitteeOpinion::query()->delete();
        CommitteeMember::query()->delete();
        Committee::query()->delete();
        SuggestionForm::query()->delete();
        StudentProgram::where('student_program_id', '>', 1)->delete();

        parent::tearDown();
    }

    /**
     * The full research pipeline (FR-105..209), driven through the API.
     */
    public function test_full_workflow_pipeline(): void
    {
        $token = $this->login('admin', 'admin123');

        // 1. Student program (FR-091..099)
        $student = $this->makeTestStudent();
        $program = $this->apiPost('/api/student-programs', [
            'student_id'            => $student->student_id,
            'registration_number'   => $student->registration_number,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ], $token)->assertStatus(201)->json('data.id');

        // 2. Suggestion form with two topics and one supervisor (FR-105..110)
        $form = $this->apiPost('/api/suggestion-forms', [
            'student_program_id' => $program,
            'topics'             => [['topic_name' => 'AI in Education'], ['topic_name' => 'Blockchain']],
            'supervisors'        => [['supervisor_teacher_id' => 1]],
        ], $token)->assertStatus(201)->json('data.id');

        $formData = $this->apiGet('/api/suggestion-forms/'.$form, $token)->assertOk()->json('data');
        $this->assertCount(2, $formData['topics']);
        $this->assertCount(1, $formData['suggested_supervisors']);

        // 3. Committee (FR-111..114)
        $committee = $this->apiPost('/api/committees', [
            'committee_name' => 'MSc Committee '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
            'members'        => [['supervisor_teacher_id' => 1, 'role' => 'Chairman']],
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPost("/api/committees/{$committee}/opinions", [
            'supervisor_teacher_id' => 1,
            'opinion'               => 'Topic is feasible',
        ], $token)->assertStatus(201);

        // 4. Committee decision approving topic + supervisor (FR-115..116);
        // the chairman's verification is what moves the form to approved.
        $this->apiPost('/api/committee-decisions', [
            'suggestion_form_id'      => $form,
            'committee_id'            => $committee,
            'approved_topic_id'       => $formData['topics'][0]['suggested_topic_id'],
            'approved_supervisor_id'  => $formData['suggested_supervisors'][0]['suggested_supervisor_id'],
            'chairman_verification'   => 'VERIFIED',
            'remarks'                 => 'Approved',
        ], $token)->assertStatus(201);

        $this->apiGet('/api/suggestion-forms/'.$form, $token)
            ->assertJsonPath('data.status', 'approved');

        // 5. Proposal upload with versioning (FR-117..121)
        Storage::fake('local');
        $pdf = UploadedFile::fake()->create('proposal.pdf', 100, 'application/pdf');

        $this->freshRequest();
        $v1 = $this->withToken($token)->post('/api/proposals', [
            'student_program_id' => $program,
            'title'              => 'My Thesis',
            'pdf'                => $pdf,
        ])->assertStatus(201)->json('data');

        $this->assertSame(1, $v1['version']);

        $this->freshRequest();
        $v2 = $this->withToken($token)->post('/api/proposals/upload', [
            'student_program_id' => $program,
            'title'              => 'My Thesis v2',
            'pdf'                => $pdf,
        ])->assertStatus(201)->json('data');

        $this->assertSame(2, $v2['version']);

        // 6. Progress report (FR-122..128)
        $this->apiPost('/api/progress-reports', [
            'student_program_id' => $program,
            'report_date'        => now()->toDateString(),
            'supervisor_opinion' => 'On track',
        ], $token)->assertStatus(201);

        // 7. Verification form + referee (FR-129..140)
        $verification = $this->apiPost('/api/verification-forms', [
            'student_program_id' => $program,
            'defense_date'       => now()->addMonth()->toDateString(),
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPut("/api/verification-forms/{$verification}", [
            'status' => 'verified',
        ], $token)->assertOk();

        $this->apiPost("/api/verification-forms/{$verification}/referees", [
            'supervisor_teacher_id' => 1,
        ], $token)->assertStatus(201);

        // 8. Defense evaluation with auto-computed grade (FR-141..155)
        $evaluation = $this->apiPost('/api/defense-evaluations', [
            'student_program_id' => $program,
            'location_id'        => 1,
            'defense_date'       => now()->addMonth()->toDateString(),
        ], $token)->assertStatus(201)->json('data.id');

        $score1 = $this->apiPost("/api/defense-evaluations/{$evaluation}/scores", [
            'criterion_id' => 1,
            'score'        => 4,
        ], $token)->assertOk()->json('data');

        $this->assertSame(4.0, (float) $score1['total_score']);
        $this->assertNull($score1['final_grade']);

        $score2 = $this->apiPost("/api/defense-evaluations/{$evaluation}/scores", [
            'criterion_id' => 2,
            'score'        => 3,
        ], $token)->assertOk()->json('data');

        $this->assertSame(7.0, (float) $score2['total_score']);
        $this->assertNull($score2['final_grade']);

        $score3 = $this->apiPost("/api/defense-evaluations/{$evaluation}/scores", [
            'criterion_id' => 3,
            'score'        => 5,
        ], $token)->assertOk()->json('data');

        $this->assertSame(12.0, (float) $score3['total_score']);
        $this->assertNull($score3['final_grade']);

        $this->apiPost("/api/defense-evaluations/{$evaluation}/complete", [], $token)->assertOk();

        // 9. Participants (FR-203..209)
        $table = $this->apiPost('/api/participant-tables', [
            'student_program_id' => $program,
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPost("/api/participant-tables/{$table}/participants", [
            'name' => 'Guest Speaker',
        ], $token)->assertStatus(201);

        // 10. Receiving document + library approval (FR-162..186)
        $document = $this->apiPost('/api/receiving-documents', [
            'student_program_id' => $program,
            'teacher_id'         => 1,
            'received_date'      => now()->toDateString(),
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPost('/api/document-approvals', [
            'receiving_document_id' => $document,
            'library_id'            => 1,
            'librarian_id'          => 1,
            'status'                => 'approved',
        ], $token)->assertStatus(201);

        // 11. Thesis checklist (FR-187..202)
        $checklist = $this->apiPost('/api/checklists', [
            'student_program_id' => $program,
            'graduation_year'    => 2028,
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPost("/api/checklists/{$checklist}/answers", [
            'question_id' => 1,
            'answer'      => 'yes',
        ], $token)->assertOk();

        $this->apiGet('/api/checklist/questions', $token)->assertOk();
    }

    /**
     * BR-016: one suggestion form per student program.
     */
    public function test_only_one_suggestion_form_per_program(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram();

        $this->apiPost('/api/suggestion-forms', [
            'student_program_id' => $program,
            'topics'             => [['topic_name' => 'First']],
        ], $token)->assertStatus(201);

        $this->apiPost('/api/suggestion-forms', [
            'student_program_id' => $program,
            'topics'             => [['topic_name' => 'Second']],
        ], $token)->assertStatus(409);
    }

    /**
     * FR-115: a decision may only approve topics suggested on that same form.
     */
    public function test_decision_rejects_topic_from_other_form(): void
    {
        $token = $this->login('admin', 'admin123');
        $committee = $this->makeCommittee($token);

        $programA = $this->makeProgram();
        $formA = $this->apiPost('/api/suggestion-forms', [
            'student_program_id' => $programA,
            'topics'             => [['topic_name' => 'Topic A']],
        ], $token)->assertStatus(201)->json('data.id');

        $topicA = $this->apiGet('/api/suggestion-forms/'.$formA, $token)
            ->json('data.topics.0.suggested_topic_id');

        $programB = $this->makeProgram();
        $formB = $this->apiPost('/api/suggestion-forms', [
            'student_program_id' => $programB,
            'topics'             => [['topic_name' => 'Topic B']],
        ], $token)->assertStatus(201)->json('data.id');

        // Approving form A's topic on form B must be rejected.
        $this->apiPost('/api/committee-decisions', [
            'suggestion_form_id' => $formB,
            'committee_id'       => $committee,
            'approved_topic_id'  => $topicA,
        ], $token)->assertStatus(422);

        // A decision per form is still possible with form B's own topic.
        $topicB = $this->apiGet('/api/suggestion-forms/'.$formB, $token)
            ->json('data.topics.0.suggested_topic_id');

        $this->apiPost('/api/committee-decisions', [
            'suggestion_form_id' => $formB,
            'committee_id'       => $committee,
            'approved_topic_id'  => $topicB,
        ], $token)->assertStatus(201);
    }

    /**
     * One decision per form; a decided form cannot be deleted.
     */
    public function test_decided_suggestion_form_is_protected(): void
    {
        $token = $this->login('admin', 'admin123');
        $committee = $this->makeCommittee($token);

        $program = $this->makeProgram();
        $form = $this->apiPost('/api/suggestion-forms', [
            'student_program_id' => $program,
            'topics'             => [['topic_name' => 'Protected Topic']],
        ], $token)->assertStatus(201)->json('data.id');

        $topic = $this->apiGet('/api/suggestion-forms/'.$form, $token)
            ->json('data.topics.0.suggested_topic_id');

        $this->apiPost('/api/committee-decisions', [
            'suggestion_form_id' => $form,
            'committee_id'       => $committee,
            'approved_topic_id'  => $topic,
        ], $token)->assertStatus(201);

        // A second decision on the same form is blocked (unique key).
        $this->apiPost('/api/committee-decisions', [
            'suggestion_form_id' => $form,
            'committee_id'       => $committee,
            'approved_topic_id'  => $topic,
        ], $token)->assertStatus(409);

        // The decided form cannot be deleted.
        $this->apiDelete('/api/suggestion-forms/'.$form, $token)->assertStatus(409);
    }

    /**
     * FR-170: a library must belong to exactly one organization level.
     */
    public function test_library_requires_exactly_one_org_level(): void
    {
        $token = $this->login('admin', 'admin123');

        $this->apiPost('/api/libraries', [
            'library_name'  => 'Both Levels '.now()->timestamp,
            'library_type'  => 'faculty',
            'faculty_id'    => 1,
            'university_id' => 1,
        ], $token)->assertStatus(422);

        $this->apiPost('/api/libraries', [
            'library_name' => 'No Level '.now()->timestamp,
            'library_type' => 'faculty',
        ], $token)->assertStatus(422);

        $library = Library::create([
            'library_name' => 'Faculty Only '.now()->timestamp,
            'library_type' => 'faculty',
            'faculty_id'   => 1,
        ]);

        $this->withToken($token)->deleteJson('/api/libraries/'.$library->library_id)->assertOk();
    }

    /**
     * FR-155: scores are validated on the 1-5 scale (no capping — 5 is the max).
     */
    public function test_score_is_validated_on_one_to_five_scale(): void
    {
        $token = $this->login('admin', 'admin123');

        // FR-135: the program must be verified before evaluation is allowed.
        $verification = $this->apiPost('/api/verification-forms', [
            'student_program_id' => 1,
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPut("/api/verification-forms/{$verification}", [
            'status' => 'verified',
        ], $token)->assertOk();

        $evaluation = $this->apiPost('/api/defense-evaluations', [
            'student_program_id' => 1,
        ], $token)->assertStatus(201)->json('data.id');

        // Scores are on a 1-5 scale — 5 is the maximum for any criterion.
        $response = $this->apiPost("/api/defense-evaluations/{$evaluation}/scores", [
            'criterion_id' => 1,
            'score'        => 5,
        ], $token)->assertOk()->json('data');

        $this->assertSame(5.0, (float) $response['total_score']);

        // Out-of-range scores are rejected outright.
        $this->apiPost("/api/defense-evaluations/{$evaluation}/scores", [
            'criterion_id' => 1,
            'score'        => 9,
        ], $token)->assertStatus(422);
    }

    /**
     * SEC-013..019: a department-scoped user cannot touch workflow records of
     * a program in another department.
     */
    public function test_workflow_records_respect_org_scope(): void
    {
        $department = Department::create([
            'faculty_id'      => 1,
            'department_name' => 'Scoped Dept '.now()->timestamp,
        ]);

        try {
            // Supervised by a different teacher — not one of teacher01's
            // assigned programs (SEC-019), regardless of department.
            $otherSupervisor = SupervisorTeacher::create([
                'department_id' => 1,
                'name'          => 'Dr. Not Teacher01 '.now()->timestamp,
            ]);

            $program = StudentProgram::create([
                'student_id'            => $this->makeTestStudent()->student_id,
                'department_id'         => $department->department_id,
                'degree_id'             => 1,
                'educational_plan_id'   => 1,
                'supervisor_teacher_id' => $otherSupervisor->supervisor_teacher_id,
            ]);

            $teacherToken = $this->login('teacher01', '123456');
            $adminToken = $this->login('admin', 'admin123');

            $form = $this->apiPost('/api/suggestion-forms', [
                'student_program_id' => $program->student_program_id,
                'topics'             => [['topic_name' => 'Out of scope topic']],
            ], $adminToken)->assertStatus(201)->json('data.id');

            // teacher01 only accesses assigned programs — this one is not
            // assigned to their supervisor.
            $this->apiGet('/api/suggestion-forms/'.$form, $teacherToken)->assertStatus(403);
        } finally {
            SuggestionForm::query()->delete();
            $program->delete();
            $otherSupervisor->delete();
            $department->delete();
        }
    }

    /**
     * Proposal titles must be unique across the system (duplicate check on
     * create, edit, and file-replacement). A user may keep their own title,
     * but may not reuse another proposal's title.
     */
    public function test_proposal_titles_must_be_unique(): void
    {
        $token = $this->login('admin', 'admin123');

        $programA = $this->makeProgram();
        $programB = $this->makeProgram();

        // First submission is accepted.
        $this->apiPost('/api/proposals', [
            'student_program_id' => $programA,
            'title'              => 'Unique Thesis Title',
        ], $token)->assertStatus(201);

        // A second submission reusing the title is rejected.
        $this->apiPost('/api/proposals', [
            'student_program_id' => $programB,
            'title'              => 'Unique Thesis Title',
        ], $token)->assertStatus(422);

        // Editing a proposal may keep its own title.
        $proposal = Proposal::where('student_program_id', $programA)->first();
        $this->apiPut('/api/proposals/'.$proposal->proposal_id, [
            'title' => 'Unique Thesis Title',
        ], $token)->assertOk();

        // Editing may not adopt another proposal's title.
        $this->apiPost('/api/proposals', [
            'student_program_id' => $programB,
            'title'              => 'Another Thesis Title',
        ], $token)->assertStatus(201);

        $this->apiPut('/api/proposals/'.$proposal->proposal_id, [
            'title' => 'Another Thesis Title',
        ], $token)->assertStatus(422);

        // File replacement may keep its own title, but not take another's.
        Storage::fake('local');
        $pdf = UploadedFile::fake()->create('proposal.pdf', 100, 'application/pdf');

        $this->apiPost('/api/proposals/upload', [
            'student_program_id' => $programA,
            'title'              => 'Unique Thesis Title',
            'pdf'                => $pdf,
        ], $token)->assertStatus(200);

        $this->apiPost('/api/proposals/upload', [
            'student_program_id' => $programA,
            'title'              => 'Another Thesis Title',
            'pdf'                => $pdf,
        ], $token)->assertStatus(422);
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }

    private function makeProgram(): int
    {
        // Use a fresh student to avoid unique constraint on student_id
        $student = \App\Models\Student::create([
            'name'         => 'Test Student ' . now()->timestamp,
            'father_name'  => 'Test Father',
            'contact_information' => '0700000000',
            'registration_number' => 'REG-' . mt_rand(10000, 99999),
        ]);

        $program = StudentProgram::create([
            'student_id'            => $student->student_id,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ]);

        return $program->student_program_id;
    }

    private function makeCommittee(string $token): int
    {
        return $this->apiPost('/api/committees', [
            'committee_name' => 'Test Committee '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
        ], $token)->assertStatus(201)->json('data.id');
    }

    /**
     * The test application shares guard instances between requests, so the
     * guard caches the previous request's user. Resetting the guards before
     * each request simulates real per-request processes (see AuthTest).
     */
    private function freshRequest(): void
    {
        app('auth')->forgetGuards();
    }

    private function apiPost(string $uri, array $data, string $token)
    {
        $this->freshRequest();

        return $this->withToken($token)->postJson($uri, $data);
    }

    private function apiGet(string $uri, string $token)
    {
        $this->freshRequest();

        return $this->withToken($token)->getJson($uri);
    }

    private function apiPut(string $uri, array $data, string $token)
    {
        $this->freshRequest();

        return $this->withToken($token)->putJson($uri, $data);
    }

    private function apiDelete(string $uri, string $token)
    {
        $this->freshRequest();

        return $this->withToken($token)->deleteJson($uri);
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
