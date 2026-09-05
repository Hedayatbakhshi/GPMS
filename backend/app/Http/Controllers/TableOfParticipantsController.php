<?php

namespace App\Http\Controllers;

use App\Models\DefenseParticipant;
use App\Models\StudentProgram;
use App\Models\TableOfParticipants;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Table of participants (FR-203..209): the defense attendance list with
 * confirmation status replacing handwritten signatures (FR-208).
 */
class TableOfParticipantsController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = TableOfParticipants::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.suggestedTopic', 'participants']);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Participant tables retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $table = TableOfParticipants::create($data);

        ActivityLogger::log($request->user(), 'participants.table-create', "participant_table:{$table->participant_table_id}", 'Created participant table');

        return $this->success(['id' => $table->participant_table_id], 'Participant table created', 201);
    }

    public function show(Request $request, TableOfParticipants $tableOfParticipants): JsonResponse
    {
        if (! $this->tableInScope($request->user(), $tableOfParticipants)) {
            return $this->error('errors.participant_table_outside_your_organizational_scope', [], 403);
        }

        return $this->success(            $tableOfParticipants->load(['studentProgram.student', 'studentProgram.suggestedTopic', 'studentProgram.department.faculty.university', 'participants']), 'Participant table retrieved');
    }

    // ---- participants (FR-203..209) ----

    public function participants(Request $request, TableOfParticipants $tableOfParticipants): JsonResponse
    {
        if (! $this->tableInScope($request->user(), $tableOfParticipants)) {
            return $this->error('errors.participant_table_outside_your_organizational_scope', [], 403);
        }

        return $this->success($tableOfParticipants->participants()->orderBy('name')->get(), 'Participants retrieved');
    }

    public function storeParticipant(Request $request, TableOfParticipants $tableOfParticipants): JsonResponse
    {
        if (! $this->tableInScope($request->user(), $tableOfParticipants)) {
            return $this->error('errors.participant_table_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'name'                => ['required', 'string', 'min:2', 'max:150'],
            'last_name'           => ['nullable', 'string', 'max:150'],
            'job'                 => ['nullable', 'string', 'max:150'],
            'workplace'           => ['nullable', 'string', 'max:255'],
            'confirmation_status' => ['sometimes', 'in:pending,confirmed,not_confirmed'],
        ]);

        $participant = $tableOfParticipants->participants()->create($data);

        ActivityLogger::log($request->user(), 'participants.add', "participant:{$participant->participant_id}", "Added participant {$participant->name}");

        return $this->success(['id' => $participant->participant_id], 'Participant added', 201);
    }

    public function updateParticipant(Request $request, TableOfParticipants $tableOfParticipants, DefenseParticipant $participant): JsonResponse
    {
        if (! $this->tableInScope($request->user(), $tableOfParticipants)) {
            return $this->error('errors.participant_table_outside_your_organizational_scope', [], 403);
        }

        if ($participant->participant_table_id !== $tableOfParticipants->participant_table_id) {
            return $this->error('errors.participant_does_not_belong_to_this_table', [], 422);
        }

        $data = $request->validate([
            'name'                => ['sometimes', 'string', 'min:2', 'max:150'],
            'last_name'           => ['sometimes', 'nullable', 'string', 'max:150'],
            'job'                 => ['sometimes', 'nullable', 'string', 'max:150'],
            'workplace'           => ['sometimes', 'nullable', 'string', 'max:255'],
            'confirmation_status' => ['sometimes', 'in:pending,confirmed,not_confirmed'],
        ]);

        $participant->update($data);

        ActivityLogger::log($request->user(), 'participants.update', "participant:{$participant->participant_id}", "Confirmation: {$participant->confirmation_status}");

        return $this->success(['id' => $participant->participant_id], 'Participant updated');
    }

    public function destroyParticipant(Request $request, TableOfParticipants $tableOfParticipants, DefenseParticipant $participant): JsonResponse
    {
        if (! $this->tableInScope($request->user(), $tableOfParticipants)) {
            return $this->error('errors.participant_table_outside_your_organizational_scope', [], 403);
        }

        if ($participant->participant_table_id !== $tableOfParticipants->participant_table_id) {
            return $this->error('errors.participant_does_not_belong_to_this_table', [], 422);
        }

        $participant->delete();

        ActivityLogger::log($request->user(), 'participants.remove', "participant:{$participant->participant_id}", 'Removed participant');

        return $this->success([], 'Participant removed');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function tableInScope(User $user, TableOfParticipants $table): bool
    {
        return $this->programInScope($user, $table->student_program_id);
    }
}
