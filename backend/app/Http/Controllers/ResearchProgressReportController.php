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
            ->with(['studentProgram.student', 'studentProgram.suggestedTopic']);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }
        if ($request->filled('approval_status')) {
            $query->where('approval_status', $request->input('approval_status'));
        }
        if ($request->filled('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('supervisor_opinion', 'like', "%{$request->input('search')}%")
                    ->orWhere('remarks', 'like', "%{$request->input('search')}%");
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
            'research_type'      => ['nullable', 'string', 'max:255'],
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
        ]), 'Progress report retrieved');
    }

    public function update(Request $request, ResearchProgressReport $researchProgressReport): JsonResponse
    {
        if (! $this->reportInScope($request->user(), $researchProgressReport)) {
            return $this->error('errors.progress_report_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'report_date'        => ['sometimes', 'date'],
            'research_type'      => ['sometimes', 'nullable', 'string', 'max:255'],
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
