<?php

namespace App\Http\Controllers;

use App\Models\DefenseEvaluation;
use App\Models\Proposal;
use App\Models\ReceivingDocument;
use App\Models\ResearchProgressReport;
use App\Models\Student;
use App\Models\StudentProgram;
use App\Models\SuggestionForm;
use App\Models\SupervisorTeacher;
use App\Models\ThesisChecklist;
use App\Models\User;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

/**
 * Role dashboard (FR-212). Summary statistics scoped to the user's
 * organizational units, gated by the dashboard.view permission.
 */
class DashboardController extends Controller
{
    use ApiResponse;

    /**
     * GET /dashboard — summary statistics scoped to the user's
     * organization (FR-212). Counts respect the same department scope as the
     * rest of the system.
     */
    public function dashboard(Request $request): JsonResponse
    {
        $user = $request->user();

        // The dashboard runs ~18 COUNT queries against the database; cache
        // the result per user + date range for 30s so every page load / pill
        // switch doesn't re-execute the whole batch. Staleness of ≤30s is
        // acceptable for aggregate statistics.
        $from = $request->input('from');
        $to = $request->input('to');
        $stats = Cache::remember(
            'dashboard:'.$user->user_id.':'.($from ?? 'all').':'.($to ?? 'all'),
            30,
            fn () => $this->computeDashboardStats($user, $from, $to)
        );

        return $this->success($stats, 'Dashboard statistics retrieved');
    }

    /**
     * The COUNT batch behind the dashboard, scoped to the user's organization
     * (FR-212). SEC-019: Supervisor Teachers count only their assigned
     * programs.
     *
     * @return array<string, mixed>
     */
    private function computeDashboardStats(User $user, ?string $from, ?string $to): array
    {
        // Reusable scope closure — applies the user's organizational access
        // (department / teacher-assigned / system-wide) to any StudentProgram query.
        $scope = fn ($q) => OrgScopeService::scopeStudentProgramQuery($q, $user);

        // Optional created_at window (inclusive full days) so the dashboard
        // can be scoped to a period, e.g. the current semester.
        $dateScope = function ($q) use ($from, $to) {
            if ($from) {
                $q->whereDate('created_at', '>=', $from);
            }
            if ($to) {
                $q->whereDate('created_at', '<=', $to);
            }
        };

        $programQuery = StudentProgram::query()->where($scope)->where($dateScope);

        $suggestionQuery = SuggestionForm::query()->whereHas('studentProgram', $scope)->where($dateScope);
        $proposalQuery = Proposal::query()->whereHas('studentProgram', $scope)->where($dateScope);
        $progressQuery = ResearchProgressReport::query()->whereHas('studentProgram', $scope)->where($dateScope);
        $evaluationQuery = DefenseEvaluation::query()->whereHas('studentProgram', $scope)->where($dateScope);
        $documentQuery = ReceivingDocument::query()->whereHas('studentProgram', $scope)->where($dateScope);
        $checklistQuery = ThesisChecklist::query()->whereHas('studentProgram', $scope)->where($dateScope);

        $averageScore = (clone $evaluationQuery)->avg('total_score');

        return [
            'students' => [
                'total' => Student::whereHas('studentPrograms', $scope)->where($dateScope)->count(),
            ],
            'programs' => [
                'total'      => $programQuery->count(),
                'active'     => (clone $programQuery)->where('academic_status', 'active')->count(),
                'graduated'  => (clone $programQuery)->where('academic_status', 'graduated')->count(),
                'suspended'  => (clone $programQuery)->where('academic_status', 'suspended')->count(),
                'withdrawn'  => (clone $programQuery)->where('academic_status', 'withdrawn')->count(),
            ],
            'supervisors' => [
                'total' => OrgScopeService::isAssignedStudentsOnly($user)
                    ? (OrgScopeService::supervisorTeacherFor($user) === null ? 0 : 1)
                    : SupervisorTeacher::whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))->where($dateScope)->count(),
            ],
            'suggestions' => [
                'total'    => $suggestionQuery->count(),
                'approved' => (clone $suggestionQuery)->where('status', 'approved')->count(),
            ],
            'proposals' => [
                'total' => $proposalQuery->count(),
            ],
            'progress_reports' => [
                'total'     => $progressQuery->count(),
                'pending'   => (clone $progressQuery)->where('approval_status', 'pending')->count(),
            ],
            'defenses' => [
                'total'     => $evaluationQuery->count(),
                'pending'   => (clone $evaluationQuery)->where('status', 'pending')->count(),
                'completed' => (clone $evaluationQuery)->where('status', 'completed')->count(),
                'average_total_score' => $averageScore === null ? null : round((float) $averageScore, 2),
            ],
            'documents' => [
                'total'    => $documentQuery->count(),
                'approved' => ReceivingDocument::whereHas('studentProgram', $scope)->where($dateScope)
                    ->whereHas('approvals', fn ($q) => $q->where('status', 'approved'))->count(),
            ],
            'checklists' => [
                'total'     => $checklistQuery->count(),
                'completed' => (clone $checklistQuery)->where('status', 'completed')->count(),
            ],
        ];
    }
}
