<?php

namespace App\Http\Controllers;

use App\Models\ChecklistQuestion;
use App\Models\StudentProgram;
use App\Models\ThesisChecklist;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Thesis checklists (FR-187..202): one checklist per student program; the
 * questions are reusable (FR-198) and answers are yes/no only (FR-201).
 */
class ThesisChecklistController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $allowedDepartments = OrgScopeService::allowedDepartmentIds($request->user());

        $query = ThesisChecklist::query()
            ->whereHas('studentProgram', fn ($q) => $q->whereIn('department_id', $allowedDepartments))
            ->with(['studentProgram.student', 'answers.question']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('graduation_year')) {
            $query->where('graduation_year', $request->integer('graduation_year'));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Thesis checklists retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'graduation_year'    => ['nullable', 'integer', 'min:1990', 'max:2100'],
            'create_date'        => ['nullable', 'date'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('Student program outside your organizational scope', [], 403);
        }

        try {
            $checklist = ThesisChecklist::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('A thesis checklist already exists for this student program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'checklist.create', "checklist:{$checklist->checklist_id}", 'Created thesis checklist');

        return $this->success(['id' => $checklist->checklist_id], 'Thesis checklist created', 201);
    }

    public function show(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('Checklist outside your organizational scope', [], 403);
        }

        return $this->success(
            $thesisChecklist->load(['studentProgram.student', 'answers.question.category']),
            'Thesis checklist retrieved'
        );
    }

    public function update(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('Checklist outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'graduation_year' => ['sometimes', 'nullable', 'integer', 'min:1990', 'max:2100'],
            'status'          => ['sometimes', 'in:draft,completed'],
        ]);

        $thesisChecklist->update($data);

        ActivityLogger::log($request->user(), 'checklist.update', "checklist:{$thesisChecklist->checklist_id}", "Checklist status: {$thesisChecklist->status}");

        return $this->success(['id' => $thesisChecklist->checklist_id], 'Thesis checklist updated');
    }

    /**
     * DELETE — blocked once answers have been recorded (audit preservation).
     */
    public function destroy(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('Checklist outside your organizational scope', [], 403);
        }

        if ($thesisChecklist->answers()->exists()) {
            return $this->error('Checklist has recorded answers and cannot be deleted', [], 409);
        }

        $thesisChecklist->delete();

        ActivityLogger::log($request->user(), 'checklist.delete', "checklist:{$thesisChecklist->checklist_id}", 'Deleted thesis checklist');

        return $this->success([], 'Thesis checklist deleted');
    }

    // ---- answers (FR-199..202) ----

    public function answers(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('Checklist outside your organizational scope', [], 403);
        }

        return $this->success($thesisChecklist->answers()->with('question.category')->get(), 'Checklist answers retrieved');
    }

    public function storeAnswer(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('Checklist outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'question_id' => ['required', 'integer', 'exists:checklist_questions,question_id'],
            'answer'      => ['required', 'in:yes,no'],
        ]);

        $answer = $thesisChecklist->answers()->updateOrCreate(
            ['question_id' => $data['question_id']],
            ['answer' => $data['answer']]
        );

        ActivityLogger::log($request->user(), 'checklist.answer', "checklist_answer:{$answer->answer_id}", "Answered question #{$data['question_id']}");

        return $this->success(['id' => $answer->answer_id], 'Checklist answer recorded');
    }

    // ---- reusable questions (FR-196..198) ----

    public function questions(): JsonResponse
    {
        $questions = ChecklistQuestion::query()
            ->with('category')
            ->orderBy('category_id')
            ->orderBy('question_id')
            ->get();

        return $this->success($questions, 'Checklist questions retrieved');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null
            && in_array($program->department_id, OrgScopeService::allowedDepartmentIds($user), true);
    }

    private function checklistInScope(User $user, ThesisChecklist $checklist): bool
    {
        return $this->programInScope($user, $checklist->student_program_id);
    }
}
