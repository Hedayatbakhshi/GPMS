<?php

namespace Tests\Feature;

use App\Models\Student;
use App\Models\StudentProgram;
use Tests\TestCase as BaseTestCase;

/**
 * The registration number is assigned manually by the registrar at
 * enrollment time: POST/PUT /api/student-programs require it and persist it
 * on the linked student row. It is never system-generated, so a student can
 * be created without one (the column is nullable).
 */
class StudentProgramRegistrationNumberTest extends BaseTestCase
{
    /** @var int[] students created by this test run, cleaned up in tearDown */
    private array $createdStudentIds = [];

    protected function tearDown(): void
    {
        foreach ($this->createdStudentIds as $id) {
            StudentProgram::where('student_id', $id)->delete();
            Student::find($id)?->delete();
        }

        parent::tearDown();
    }

    public function test_enrollment_persists_the_provided_registration_number_on_the_student(): void
    {
        $token = $this->login();
        $student = $this->makeTestStudent();

        $this->withToken($token)->postJson('/api/student-programs', $this->payload($student->student_id, 'MSC-2026-0042'))
            ->assertStatus(201);

        $this->assertDatabaseHas('students', [
            'student_id'          => $student->student_id,
            'registration_number' => 'MSC-2026-0042',
        ]);
    }

    public function test_blank_registration_number_is_rejected(): void
    {
        $token = $this->login();
        $student = $this->makeTestStudent();

        $this->withToken($token)->postJson('/api/student-programs', $this->payload($student->student_id, ''))
            ->assertStatus(422);
    }

    public function test_missing_registration_number_is_rejected(): void
    {
        $token = $this->login();
        $student = $this->makeTestStudent();

        $this->withToken($token)->postJson('/api/student-programs', [
            'student_id'          => $student->student_id,
            'department_id'       => 1,
            'degree_id'           => 1,
            'educational_plan_id' => 1,
        ])->assertStatus(422);
    }

    public function test_student_can_be_registered_without_a_registration_number(): void
    {
        $token = $this->login();

        $response = $this->withToken($token)->postJson('/api/students', [
            'name' => 'New Student '.now()->timestamp,
        ])->assertStatus(201);

        $id = $response->json('data.id');
        $this->createdStudentIds[] = $id;

        $this->assertDatabaseHas('students', [
            'student_id'          => $id,
            'registration_number' => null,
        ]);
    }

    public function test_update_changes_the_student_registration_number(): void
    {
        $token = $this->login();
        $student = $this->makeTestStudent('OLD-2026-0001');
        $program = $this->enroll($student);

        $this->withToken($token)->putJson('/api/student-programs/'.$program->student_program_id, [
            'registration_number' => 'MSC-2026-0099',
        ])->assertOk();

        $this->assertDatabaseHas('students', [
            'student_id'          => $student->student_id,
            'registration_number' => 'MSC-2026-0099',
        ]);
    }

    public function test_keeping_the_students_own_number_on_update_passes_uniqueness(): void
    {
        $token = $this->login();
        $student = $this->makeTestStudent('MSC-2026-0101');
        $program = $this->enroll($student);

        $this->withToken($token)->putJson('/api/student-programs/'.$program->student_program_id, [
            'registration_number' => 'MSC-2026-0101',
        ])->assertOk();

        $this->assertDatabaseHas('students', [
            'student_id'          => $student->student_id,
            'registration_number' => 'MSC-2026-0101',
        ]);
    }

    public function test_a_registration_number_used_by_another_student_is_rejected(): void
    {
        $token = $this->login();
        $other = $this->makeTestStudent('MSC-2026-7777');
        $student = $this->makeTestStudent();

        $this->withToken($token)->postJson('/api/student-programs', $this->payload($student->student_id, 'MSC-2026-7777'))
            ->assertStatus(422);
    }

    private function login(): string
    {
        $response = $this->postJson('/api/auth/login', ['username' => 'admin', 'password' => 'admin123']);
        $response->assertOk();

        return $response->json('data.token');
    }

    private function makeTestStudent(?string $registrationNumber = null): Student
    {
        $student = Student::create([
            'name'                => 'Test Student '.now()->timestamp.mt_rand(1, 99999),
            'father_name'         => 'Test Father',
            'contact_information' => '0700000000',
            'registration_number' => $registrationNumber ?? 'REG-'.mt_rand(10000, 99999),
        ]);
        $this->createdStudentIds[] = $student->student_id;

        return $student;
    }

    /** @return array<string, mixed> */
    private function payload(int $studentId, ?string $registrationNumber = null): array
    {
        $payload = [
            'student_id'          => $studentId,
            'department_id'       => 1,
            'degree_id'           => 1,
            'educational_plan_id' => 1,
        ];
        if ($registrationNumber !== null) {
            $payload['registration_number'] = $registrationNumber;
        }

        return $payload;
    }

    private function enroll(Student $student): StudentProgram
    {
        return StudentProgram::create([
            'student_id'          => $student->student_id,
            'department_id'       => 1,
            'degree_id'           => 1,
            'educational_plan_id' => 1,
        ]);
    }
}
