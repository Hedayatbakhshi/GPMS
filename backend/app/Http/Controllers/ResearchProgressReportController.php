<?php

namespace App\Http\Controllers;

use App\Models\ResearchProgressReport;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Research progress reports (FR-122..128). History is preserved (FR-128) —
 * reports are never deleted.
 */
class ResearchProgressReportController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = ResearchProgressReport::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.suggestedTopic', 'studentProgram.suggestionForm']);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }
        if ($request->filled('approval_status')) {
            $query->where('approval_status', $request->input('approval_status'));
        }
        if ($request->filled('search')) {
            $search = $this->escapeLike($request->input('search'));
            $query->where(function ($q) use ($search) {
                $q->where('supervisor_opinion', 'like', "%{$search}%")
                    ->orWhere('remarks', 'like', "%{$search}%");
            });
        }

        return $this->success(
            $query->orderByDesc('report_date')->paginate((int) $request->input('per_page', 15)),
            'Progress reports retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'report_date'        => ['required', 'date'],
            'supervisor_opinion' => ['nullable', 'string'],
            'remarks'            => ['nullable', 'string'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $report = ResearchProgressReport::create($data);

        ActivityLogger::log($request->user(), 'progress-report.create', "progress_report:{$report->progress_report_id}", 'Created research progress report');

        return $this->success(['id' => $report->progress_report_id], 'Progress report created', 201);
    }

    public function show(Request $request, ResearchProgressReport $researchProgressReport): JsonResponse
    {
        if (! $this->reportInScope($request->user(), $researchProgressReport)) {
            return $this->error('errors.progress_report_outside_your_organizational_scope', [], 403);
        }

        return $this->success($researchProgressReport->load([
            'studentProgram.student',
            'studentProgram.department.faculty.university',
            'studentProgram.degree',
            'studentProgram.supervisorTeacher',
            'studentProgram.educationalPlan',
            'studentProgram.class',
            'studentProgram.semester',
            'studentProgram.suggestedTopic',
            // `research_type` is an appended accessor read from the form.
            'studentProgram.suggestionForm',
        ]), 'Progress report retrieved');
    }

    public function update(Request $request, ResearchProgressReport $researchProgressReport): JsonResponse
    {
        if (! $this->reportInScope($request->user(), $researchProgressReport)) {
            return $this->error('errors.progress_report_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'report_date'        => ['sometimes', 'date'],
            'supervisor_opinion' => ['sometimes', 'nullable', 'string'],
            'approval_status'    => ['sometimes', 'in:pending,approved,rejected'],
            'remarks'            => ['sometimes', 'nullable', 'string'],
        ]);

        $researchProgressReport->update($data);

        ActivityLogger::log($request->user(), 'progress-report.update', "progress_report:{$researchProgressReport->progress_report_id}", "Progress report status: {$researchProgressReport->approval_status}");

        return $this->success(['id' => $researchProgressReport->progress_report_id], 'Progress report updated');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function reportInScope(User $user, ResearchProgressReport $report): bool
    {
        return $this->programInScope($user, $report->student_program_id);
    }
}
