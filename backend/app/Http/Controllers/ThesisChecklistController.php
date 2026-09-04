<?php

namespace App\Http\Controllers;

use App\Models\ChecklistCategory;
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
        $user = $request->user();

        $query = ThesisChecklist::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.suggestedTopic', 'studentProgram.department.faculty.university', 'answers.question']);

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
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        try {
            $checklist = ThesisChecklist::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_thesis_checklist_already_exists_for_this_student_program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'checklist.create', "checklist:{$checklist->checklist_id}", 'Created thesis checklist');

        return $this->success(['id' => $checklist->checklist_id], 'Thesis checklist created', 201);
    }

    public function show(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('errors.checklist_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $thesisChecklist->load(['studentProgram.student', 'studentProgram.suggestedTopic', 'studentProgram.department.faculty.university', 'answers.question.category']),
            'Thesis checklist retrieved'
        );
    }

    public function update(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('errors.checklist_outside_your_organizational_scope', [], 403);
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
            return $this->error('errors.checklist_outside_your_organizational_scope', [], 403);
        }

        if ($thesisChecklist->answers()->exists()) {
            return $this->error('errors.checklist_has_recorded_answers_and_cannot_be_deleted', [], 409);
        }

        $thesisChecklist->delete();

        ActivityLogger::log($request->user(), 'checklist.delete', "checklist:{$thesisChecklist->checklist_id}", 'Deleted thesis checklist');

        return $this->success([], 'Thesis checklist deleted');
    }

    // ---- answers (FR-199..202) ----

    public function answers(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('errors.checklist_outside_your_organizational_scope', [], 403);
        }

        return $this->success($thesisChecklist->answers()->with('question.category')->get(), 'Checklist answers retrieved');
    }

    public function storeAnswer(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('errors.checklist_outside_your_organizational_scope', [], 403);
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

    public function destroyAnswer(Request $request, ThesisChecklist $thesisChecklist): JsonResponse
    {
        if (! $this->checklistInScope($request->user(), $thesisChecklist)) {
            return $this->error('errors.checklist_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'question_id' => ['required', 'integer', 'exists:checklist_questions,question_id'],
        ]);

        $deleted = $thesisChecklist->answers()
            ->where('question_id', $data['question_id'])
            ->delete();

        if ($deleted) {
            ActivityLogger::log($request->user(), 'checklist.answer.delete', "checklist:{$thesisChecklist->checklist_id}", "Removed answer for question #{$data['question_id']}");
        }

        return $this->success([], 'Checklist answer removed');
    }

    // ---- reusable questions (FR-196..198) ----

    public function questions(): JsonResponse
    {
        $questions = ChecklistQuestion::query()
            ->with('category')
            ->orderBy('question_id')
            ->get();

        return $this->success($questions, 'Checklist questions retrieved');
    }

    public function storeQuestion(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category_id'   => ['sometimes', 'integer', 'exists:checklist_categories,category_id'],
            'question_text' => ['required', 'string', 'min:2', 'max:2000'],
        ]);

        if (! isset($data['category_id'])) {
            $default = ChecklistCategory::query()->orderBy('category_id')->first();
            $data['category_id'] = $default?->category_id;

            if ($data['category_id'] === null) {
                return $this->error('errors.no_checklist_category_exists_to_assign_this_question_to', [], 409);
            }
        }

        $question = ChecklistQuestion::create($data);

        ActivityLogger::log($request->user(), 'checklist.question.create', "checklist_question:{$question->question_id}", 'Created checklist question');

        return $this->success(['id' => $question->question_id], 'Checklist question created', 201);
    }

    public function updateQuestion(Request $request, ChecklistQuestion $checklistQuestion): JsonResponse
    {
        $data = $request->validate([
            'category_id'   => ['sometimes', 'integer', 'exists:checklist_categories,category_id'],
            'question_text' => ['sometimes', 'required', 'string', 'min:2', 'max:2000'],
        ]);

        $checklistQuestion->update($data);

        ActivityLogger::log($request->user(), 'checklist.question.update', "checklist_question:{$checklistQuestion->question_id}", 'Updated checklist question');

        return $this->success(['id' => $checklistQuestion->question_id], 'Checklist question updated');
    }

    public function destroyQuestion(Request $request, ChecklistQuestion $checklistQuestion): JsonResponse
    {
        $checklistQuestion->answers()->delete();

        $checklistQuestion->delete();

        ActivityLogger::log($request->user(), 'checklist.question.delete', "checklist_question:{$checklistQuestion->question_id}", 'Deleted checklist question');

        return $this->success([], 'Checklist question deleted');
    }

    public function categories(): JsonResponse
    {
        return $this->success(
            ChecklistCategory::orderBy('sort_order')->orderBy('category_id')->get(),
            'Checklist categories retrieved'
        );
    }

    public function storeCategory(Request $request): JsonResponse
    {
        $data = $request->validate([
            'category_name' => ['required', 'string', 'min:2', 'max:255'],
        ]);

        $maxSortOrder = ChecklistCategory::max('sort_order') ?? 0;

        $category = ChecklistCategory::create([
            'category_name' => $data['category_name'],
            'sort_order'    => $maxSortOrder + 1,
        ]);

        return $this->success(['id' => $category->category_id], 'Category created', 201);
    }

    public function updateCategory(Request $request, ChecklistCategory $checklistCategory): JsonResponse
    {
        $data = $request->validate([
            'category_name' => ['sometimes', 'required', 'string', 'min:2', 'max:255'],
        ]);

        $checklistCategory->update($data);

        return $this->success(['id' => $checklistCategory->category_id], 'Category updated');
    }

    public function destroyCategory(Request $request, ChecklistCategory $checklistCategory): JsonResponse
    {
        if ($checklistCategory->questions()->exists()) {
            return $this->error('errors.category_has_questions_and_cannot_be_deleted', [], 409);
        }

        $checklistCategory->delete();

        return $this->success([], 'Category deleted');
    }

    /**
     * PUT /checklist/categories/reorder — reorder categories.
     * Expects: { order: [category_id, category_id, ...] }
     */
    public function reorderCategories(Request $request): JsonResponse
    {
        $data = $request->validate([
            'order'   => ['required', 'array'],
            'order.*' => ['required', 'integer', 'exists:checklist_categories,category_id'],
        ]);

        foreach ($data['order'] as $index => $categoryId) {
            ChecklistCategory::where('category_id', $categoryId)->update(['sort_order' => $index + 1]);
        }

        return $this->success([], 'Categories reordered');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function checklistInScope(User $user, ThesisChecklist $checklist): bool
    {
        return $this->programInScope($user, $checklist->student_program_id);
    }
}
