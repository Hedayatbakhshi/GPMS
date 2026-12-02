<?php

namespace Tests\Feature;

use App\Models\Committee;
use App\Models\CommitteeDecision;
use App\Models\CommitteeOpinion;
use App\Models\DefenseEvaluation;
use App\Models\DefenseReferee;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SupervisorTeacher;
use App\Models\User;
use App\Models\UserOrganization;
use App\Models\VerificationForm;
use Illuminate\Database\QueryException;
use Tests\TestCase as BaseTestCase;

/**
 * Database-level relationship invariants (FKs + triggers):
 *   - opinions may only be recorded by committee members (FR-114)
 *   - committee decisions reference only their own form's topic/supervisor (FR-115/116)
 *   - members with recorded opinions are protected from removal
 *   - topics/supervisors stay editable after a decision; replacing them
 *     releases the decision's approvals so no dangling references remain
 *   - user_organizations rows carry exactly one org level (SEC-015, trigger)
 *   - defense referees must match the evaluation's student program (FR-161, trigger)
 */
class DatabaseInvariantTest extends BaseTestCase
{
    public function test_opinion_requires_committee_membership(): void
    {
        $token = $this->login('admin', 'admin123');
        $outsider = SupervisorTeacher::create([
            'department_id' => 1,
            'name'          => 'Dr. Outsider '.now()->timestamp,
        ]);

        $committee = $this->postJson('/api/committees', [
            'committee_name' => 'Opinion Committee '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
            'members'        => [['supervisor_teacher_id' => 1, 'role' => 'Chairman']],
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        try {
            // A member may record an opinion.
            $this->postJson("/api/committees/{$committee}/opinions", [
                'supervisor_teacher_id' => 1,
                'opinion'               => 'Feasible',
            ], ['Authorization' => "Bearer $token"])->assertStatus(201);

            // A supervisor who is not on the committee cannot (422 + FK backstop).
            $this->postJson("/api/committees/{$committee}/opinions", [
                'supervisor_teacher_id' => $outsider->supervisor_teacher_id,
                'opinion'               => 'Not a member',
            ], ['Authorization' => "Bearer $token"])->assertStatus(422)
                ->assertJsonPath('message', 'errors.supervisor_is_not_a_member_of_this_committee');
        } finally {
            CommitteeOpinion::where('committee_id', $committee)->delete();
            Committee::where('committee_id', $committee)->delete();
            $outsider->delete();
        }
    }

    public function test_member_with_opinions_cannot_be_removed(): void
    {
        $token = $this->login('admin', 'admin123');

        $committee = $this->postJson('/api/committees', [
            'committee_name' => 'Protected Member '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
            'members'        => [['supervisor_teacher_id' => 1, 'role' => 'Chairman']],
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        $this->postJson("/api/committees/{$committee}/opinions", [
            'supervisor_teacher_id' => 1,
            'opinion'               => 'Historical opinion',
        ], ['Authorization' => "Bearer $token"])->assertStatus(201);

        $memberId = collect($this->getJson("/api/committees/{$committee}/members", ['Authorization' => "Bearer $token"])
            ->json('data'))->firstWhere('supervisor_teacher_id', 1)['committee_member_id'];

        try {
            // The opinion history protects the member from removal (RESTRICT FK).
            $this->deleteJson("/api/committees/{$committee}/members/{$memberId}", [], ['Authorization' => "Bearer $token"])
                ->assertStatus(409)
                ->assertJsonPath('message', 'errors.member_has_recorded_opinions_and_cannot_be_removed');
        } finally {
            CommitteeOpinion::where('committee_id', $committee)->delete();
            Committee::where('committee_id', $committee)->delete();
        }
    }

    public function test_topics_editable_even_after_verified_decision(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram();

        $form = $this->postJson('/api/suggestion-forms', [
            'student_program_id' => $program->student_program_id,
            'topics'             => [['topic_name' => 'Original Topic']],
            'supervisors'        => [['supervisor_teacher_id' => 1]],
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        $formData = $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])->json('data');

        $committee = $this->postJson('/api/committees', [
            'committee_name' => 'Decision Committee '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        try {
            $this->postJson('/api/committee-decisions', [
                'suggestion_form_id'      => $form,
                'committee_id'            => $committee,
                'approved_topic_id'       => $formData['topics'][0]['suggested_topic_id'],
                'approved_supervisor_id'  => $formData['suggested_supervisors'][0]['suggested_supervisor_id'],
                'chairman_verification'   => 'VERIFIED',
            ], ['Authorization' => "Bearer $token"])->assertStatus(201);

            // A chairman-verified decision no longer freezes the form.
            $this->putJson('/api/suggestion-forms/'.$form, [
                'topics' => [['topic_name' => 'Replacement Topic']],
            ], ['Authorization' => "Bearer $token"])->assertOk();

            $this->putJson('/api/suggestion-forms/'.$form, [
                'supervisors' => [['supervisor_teacher_id' => 1]],
            ], ['Authorization' => "Bearer $token"])->assertOk();

            $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])
                ->assertOk()
                ->assertJsonPath('data.topics.0.topic_name', 'Replacement Topic');

            // The approvals referencing the replaced rows are released, so
            // the decision keeps no dangling references.
            $this->assertDatabaseHas('committee_decisions', [
                'suggestion_form_id'     => $form,
                'approved_topic_id'      => null,
                'approved_supervisor_id' => null,
            ]);
        } finally {
            CommitteeDecision::where('suggestion_form_id', $form)->delete();
            Committee::where('committee_id', $committee)->delete();
            \App\Models\SuggestionForm::where('suggestion_form_id', $form)->delete();
            $program->delete();
        }
    }

    public function test_topics_editable_until_decision_is_verified(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram();

        $form = $this->postJson('/api/suggestion-forms', [
            'student_program_id' => $program->student_program_id,
            'topics'             => [['topic_name' => 'Original Topic']],
            'supervisors'        => [['supervisor_teacher_id' => 1]],
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        $formData = $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])->json('data');

        $committee = $this->postJson('/api/committees', [
            'committee_name' => 'Unverified Decision '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        try {
            // Decision approves topic + supervisor but the chairman has not
            // verified it yet — the opinion form's chairman_verification is
            // left blank, which matches how decisions are normally recorded.
            $this->postJson('/api/committee-decisions', [
                'suggestion_form_id'     => $form,
                'committee_id'           => $committee,
                'approved_topic_id'      => $formData['topics'][0]['suggested_topic_id'],
                'approved_supervisor_id' => $formData['suggested_supervisors'][0]['suggested_supervisor_id'],
            ], ['Authorization' => "Bearer $token"])->assertStatus(201);

            // The form's suggestions stay editable…
            $this->putJson('/api/suggestion-forms/'.$form, [
                'topics'      => [['topic_name' => 'Replacement Topic']],
                'supervisors' => [['supervisor_teacher_id' => 1]],
            ], ['Authorization' => "Bearer $token"])->assertOk();

            $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])
                ->assertOk()
                ->assertJsonPath('data.topics.0.topic_name', 'Replacement Topic');

            // …and the approvals referencing the replaced rows are released,
            // so the decision keeps no dangling references.
            $this->assertDatabaseHas('committee_decisions', [
                'suggestion_form_id'    => $form,
                'approved_topic_id'     => null,
                'approved_supervisor_id' => null,
            ]);
        } finally {
            CommitteeDecision::where('suggestion_form_id', $form)->delete();
            Committee::where('committee_id', $committee)->delete();
            \App\Models\SuggestionForm::where('suggestion_form_id', $form)->delete();
            $program->delete();
        }
    }

    public function test_suggestion_status_follows_chairman_verification(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram();

        $form = $this->postJson('/api/suggestion-forms', [
            'student_program_id' => $program->student_program_id,
            'topics'             => [['topic_name' => 'Original Topic']],
            'supervisors'        => [['supervisor_teacher_id' => 1]],
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        // The form is moved along by hand before the committee gets involved.
        $this->putJson('/api/suggestion-forms/'.$form, [
            'status' => 'submitted',
        ], ['Authorization' => "Bearer $token"])->assertOk();

        $formData = $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])->json('data');

        $committee = $this->postJson('/api/committees', [
            'committee_name' => 'Status Committee '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        try {
            // Recording a decision without a chairman verification does NOT
            // approve the form — its own status flow continues.
            $decision = $this->postJson('/api/committee-decisions', [
                'suggestion_form_id'     => $form,
                'committee_id'           => $committee,
                'approved_topic_id'      => $formData['topics'][0]['suggested_topic_id'],
                'approved_supervisor_id' => $formData['suggested_supervisors'][0]['suggested_supervisor_id'],
            ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

            $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])
                ->assertJsonPath('data.status', 'submitted');

            // Chairman verification is the single source of the final state.
            $this->putJson('/api/committee-decisions/'.$decision, [
                'chairman_verification' => 'VERIFIED',
            ], ['Authorization' => "Bearer $token"])->assertOk();

            $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])
                ->assertJsonPath('data.status', 'approved');

            $this->putJson('/api/committee-decisions/'.$decision, [
                'chairman_verification' => 'NOT_VERIFIED',
            ], ['Authorization' => "Bearer $token"])->assertOk();

            $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])
                ->assertJsonPath('data.status', 'rejected');

            // Clearing the verification leaves the last synced state as-is.
            $this->putJson('/api/committee-decisions/'.$decision, [
                'chairman_verification' => null,
            ], ['Authorization' => "Bearer $token"])->assertOk();

            $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])
                ->assertJsonPath('data.status', 'rejected');
        } finally {
            CommitteeDecision::where('suggestion_form_id', $form)->delete();
            Committee::where('committee_id', $committee)->delete();
            \App\Models\SuggestionForm::where('suggestion_form_id', $form)->delete();
            $program->delete();
        }
    }

    public function test_decision_links_program_and_is_inherited_by_proposals(): void
    {
        $token = $this->login('admin', 'admin123');
        $program = $this->makeProgram();

        $form = $this->postJson('/api/suggestion-forms', [
            'student_program_id' => $program->student_program_id,
            'topics'             => [['topic_name' => 'Original Topic']],
            'supervisors'        => [['supervisor_teacher_id' => 1]],
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        $formData = $this->getJson('/api/suggestion-forms/'.$form, ['Authorization' => "Bearer $token"])->json('data');

        $committee = $this->postJson('/api/committees', [
            'committee_name' => 'Link Committee '.now()->timestamp,
            'department_id'  => 1,
            'degree_id'      => 1,
        ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

        try {
            // A program has no supervisor before the committee approves one
            // (the picker was removed) — clear it so the mirror is provably
            // written by the decision, not pre-existing data.
            $this->putJson('/api/student-programs/'.$program->student_program_id, [
                'supervisor_teacher_id' => null,
            ], ['Authorization' => "Bearer $token"])->assertOk();

            // Recording a decision links the student program to it (1–1) and
            // mirrors the approved topic + supervisor, so the program exposes
            // the committee-approved values without a manual picker.
            $decision = $this->postJson('/api/committee-decisions', [
                'suggestion_form_id'      => $form,
                'committee_id'            => $committee,
                'approved_topic_id'       => $formData['topics'][0]['suggested_topic_id'],
                'approved_supervisor_id'  => $formData['suggested_supervisors'][0]['suggested_supervisor_id'],
                'chairman_verification'   => 'VERIFIED',
            ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

            $this->assertDatabaseHas('student_programs', [
                'student_program_id' => $program->student_program_id,
                'decision_id'        => $decision,
                'suggested_topic_id' => $formData['topics'][0]['suggested_topic_id'],
                'supervisor_teacher_id' => 1,
            ]);

            // A proposal created without an explicit decision inherits the
            // program's decision so its approved topic is joinable.
            $proposal = $this->postJson('/api/proposals', [
                'student_program_id' => $program->student_program_id,
                'title'              => 'Proposal of Decision '.now()->timestamp,
            ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

            $this->assertDatabaseHas('proposals', [
                'proposal_id'     => $proposal,
                'decision_id'     => $decision,
            ]);

            // Deleting the decision releases both references (SET NULL FKs)
            // and clears the program's topic + supervisor mirrors.
            $this->deleteJson('/api/committee-decisions/'.$decision, [], ['Authorization' => "Bearer $token"])->assertOk();

            $this->assertDatabaseHas('student_programs', [
                'student_program_id'     => $program->student_program_id,
                'decision_id'            => null,
                'suggested_topic_id'     => null,
                'supervisor_teacher_id'  => null,
            ]);
            $this->assertDatabaseHas('proposals', [
                'proposal_id' => $proposal,
                'decision_id' => null,
            ]);
        } finally {
            \App\Models\Proposal::where('student_program_id', $program->student_program_id)->delete();
            Committee::where('committee_id', $committee)->delete();
            \App\Models\SuggestionForm::where('suggestion_form_id', $form)->delete();
            $program->delete();
        }
    }

    public function test_user_organization_row_must_have_single_level(): void
    {
        $user = User::create([
            'username'      => 'org_trigger_'.now()->timestamp,
            'password_hash' => bcrypt('password123'),
            'email'         => null,
            'status'        => 'active',
        ]);

        try {
            // Direct insert bypasses the controller — only the trigger can stop it.
            try {
                UserOrganization::create([
                    'user_id'       => $user->user_id,
                    'university_id' => 1,
                    'department_id' => 1,
                ]);
                $this->fail('Expected the user_organizations single-level trigger to reject this row');
            } catch (QueryException $e) {
                $this->assertSame('45000', $e->getCode());
            }

            // A single-level row is accepted.
            UserOrganization::create([
                'user_id'       => $user->user_id,
                'university_id' => 1,
            ]);
            $this->assertDatabaseHas('user_organizations', ['user_id' => $user->user_id, 'university_id' => 1]);
        } finally {
            UserOrganization::where('user_id', $user->user_id)->delete();
            $user->delete();
        }
    }

    public function test_defense_referee_must_match_evaluation_program(): void
    {
        $token = $this->login('admin', 'admin123');
        $programB = StudentProgram::create([
            'student_id'            => $this->makeTestStudent()->student_id,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ]);

        $vfB = VerificationForm::create(['student_program_id' => $programB->student_program_id, 'status' => 'verified']);
        $refereeB = DefenseReferee::create(['verification_form_id' => $vfB->verification_form_id, 'supervisor_teacher_id' => 1]);

        // The program must be verified before its evaluation can exist, but the
        // form has to carry no referees yet: store() auto-carries whatever the
        // form already has, and the attach below must be a first-time link.
        $vf1 = VerificationForm::create(['student_program_id' => 1, 'status' => 'verified']);

        try {
            $evaluation = $this->postJson('/api/defense-evaluations', [
                'student_program_id' => 1,
            ], ['Authorization' => "Bearer $token"])->assertStatus(201)->json('data.id');

            $referee1 = DefenseReferee::create(['verification_form_id' => $vf1->verification_form_id, 'supervisor_teacher_id' => 1]);

            // Referee from another program's verification form → 422.
            $this->postJson("/api/defense-evaluations/{$evaluation}/referees", [
                'defense_referee_id' => $refereeB->defense_referee_id,
            ], ['Authorization' => "Bearer $token"])->assertStatus(422)
                ->assertJsonPath('message', 'errors.referee_belongs_to_a_different_student_program');

            // Referee from the evaluation's own program → accepted.
            $this->postJson("/api/defense-evaluations/{$evaluation}/referees", [
                'defense_referee_id' => $referee1->defense_referee_id,
            ], ['Authorization' => "Bearer $token"])->assertStatus(201);
        } finally {
            DefenseEvaluation::where('student_program_id', 1)->delete();
            DefenseReferee::whereIn('verification_form_id', [$vfB->verification_form_id, $vf1->verification_form_id])->delete();
            VerificationForm::whereIn('verification_form_id', [$vfB->verification_form_id, $vf1->verification_form_id])->delete();
            $programB->delete();
        }
    }

    private function makeProgram(): StudentProgram
    {
        return StudentProgram::create([
            'student_id'            => $this->makeTestStudent()->student_id,
            'department_id'         => 1,
            'degree_id'             => 1,
            'educational_plan_id'   => 1,
            'supervisor_teacher_id' => 1,
        ]);
    }

    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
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
