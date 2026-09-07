<?php

namespace Tests\Feature;

use App\Models\DefenseEvaluation;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\VerificationForm;
use Tests\TestCase as BaseTestCase;

/**
 * Thesis score (student_thesis_score) tests — 0-60 range, unique per
 * evaluation, and the combined total capped at 100.
 */
class ThesisScoreTest extends BaseTestCase
{
    protected function tearDown(): void
    {
        foreach (StudentProgram::where('student_program_id', '>', 1)->get() as $program) {
            DefenseEvaluation::where('student_program_id', $program->student_program_id)->delete();
            VerificationForm::where('student_program_id', $program->student_program_id)->delete();
            $program->delete();
        }

        Student::where('student_id', '>', 1)->delete();

        parent::tearDown();
    }

    public function test_thesis_scores_are_saved_and_loaded(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram($token);
        $evaluation = $this->makeEvaluation($token, $program);

        $response = $this->apiPost("/api/defense-evaluations/{$evaluation}/thesis-scores", [
            'scores' => [['score' => 50], ['score' => 40]],
        ], $token)->assertOk()->json('data');

        $this->assertSame(90.0, (float) $response['total_score']);
        $this->assertCount(2, $response['thesis_scores']);

        // The show payload exposes thesis scores too.
        $show = $this->apiGet("/api/defense-evaluations/{$evaluation}", $token)->assertOk()->json('data');
        $this->assertCount(2, $show['thesis_scores']);
    }

    public function test_combined_total_is_capped_at_100(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram($token);
        $evaluation = $this->makeEvaluation($token, $program);

        $response = $this->apiPost("/api/defense-evaluations/{$evaluation}/thesis-scores", [
            'scores' => [['score' => 60], ['score' => 50]],
        ], $token)->assertOk()->json('data');

        $this->assertSame(100.0, (float) $response['total_score']);
    }

    public function test_duplicate_thesis_score_is_rejected(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram($token);
        $evaluation = $this->makeEvaluation($token, $program);

        $this->apiPost("/api/defense-evaluations/{$evaluation}/thesis-scores", [
            'scores' => [['score' => 30], ['score' => 30]],
        ], $token)->assertStatus(422)->assertJsonPath('success', false);
    }

    public function test_out_of_range_thesis_score_is_rejected(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram($token);
        $evaluation = $this->makeEvaluation($token, $program);

        $this->apiPost("/api/defense-evaluations/{$evaluation}/thesis-scores", [
            'scores' => [['score' => 61]],
        ], $token)->assertStatus(422);

        $this->apiPost("/api/defense-evaluations/{$evaluation}/thesis-scores", [
            'scores' => [['score' => -1]],
        ], $token)->assertStatus(422);
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }

    private function makeProgram(string $token): int
    {
        $student = Student::create([
            'name'                => 'Thesis Test Student ' . now()->timestamp . mt_rand(1, 99999),
            'father_name'         => 'Test Father',
            'contact_information' => '0700000000',
            'registration_number' => 'REG-' . mt_rand(10000, 99999),
        ]);

        return $this->apiPost('/api/student-programs', [
            'student_id'            => $student->student_id,
            'registration_number'   => $student->registration_number,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ], $token)->assertStatus(201)->json('data.id');
    }

    private function makeEvaluation(string $token, int $program): int
    {
        $verification = $this->apiPost('/api/verification-forms', [
            'student_program_id' => $program,
            'defense_date'       => now()->addMonth()->toDateString(),
        ], $token)->assertStatus(201)->json('data.id');

        $this->apiPut("/api/verification-forms/{$verification}", [
            'status' => 'verified',
        ], $token)->assertOk();

        return $this->apiPost('/api/defense-evaluations', [
            'student_program_id' => $program,
            'location_id'        => 1,
            'defense_date'       => now()->addMonth()->toDateString(),
        ], $token)->assertStatus(201)->json('data.id');
    }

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
}
