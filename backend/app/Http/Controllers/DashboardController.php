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
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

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
     * GET /dashboard/trend — time-series for روند محصلان (active/graduated/pending)
     * Period: 7d, 30d, 90d, 1y, all. Scoped like dashboard, cached 30s.
     */
    public function trend(Request $request): JsonResponse
    {
        $user = $request->user();
        $period = $request->input('period', '30d');
        $allowed = ['7d', '30d', '90d', '1y', 'all'];
        if (!in_array($period, $allowed, true)) $period = '30d';

        // Labels are derived client-side from the bucket dates (calendar-aware),
        // so the cache no longer needs to be split by locale.
        $cacheKey = 'dashboard:trend:'.$user->user_id.':'.$period.':'.Carbon::today()->toDateString();
        $data = Cache::remember($cacheKey, 30, fn() => $this->computeTrend($user, $period));
        return $this->success($data, 'Dashboard trend retrieved');
    }

    /**
     * GET /dashboard/upcoming — next 3-5 events (defenses) scoped to user
     */
    public function upcoming(Request $request): JsonResponse
    {
        $user = $request->user();
        $perPage = min(10, max(1, (int) $request->input('per_page', 3)));
        $cacheKey = 'dashboard:upcoming:'.$user->user_id.':'.$perPage;
        $data = Cache::remember($cacheKey, 30, fn() => $this->computeUpcoming($user, $perPage));
        return $this->success($data, 'Dashboard upcoming retrieved');
    }

    /**
     * Cumulative series: each point is the number of records ON THE BOOKS at
     * the end of that bucket (created_at <= bucket end) that currently carry
     * the given status. The previous per-bucket "created in this window" count
     * made every line sit at zero unless something happened to be created that
     * very week, which read as a broken chart — the totals here always end at
     * the same numbers the KPI cards show.
     *
     * Status history is not versioned, so "active as of March" means "created
     * by March and active today"; that is the honest limit of the data.
     *
     * Buckets are returned as ISO end-dates plus a granularity so the client
     * can label them in the user's calendar (Shamsi / Qamari / Gregorian) —
     * the old hardcoded Mizan/Aqrab/Qaws and Winter…Fall labels were wrong
     * for most of the year.
     *
     * @return array{granularity:string,dates:string[],labels:string[],active:int[],graduated:int[],pending:int[]}
     */
    private function computeTrend(User $user, string $period): array
    {
        $scope = fn ($q) => OrgScopeService::scopeStudentProgramQuery($q, $user);
        $today = Carbon::today();
        /** @var Carbon[] $ends */
        $ends = [];
        $granularity = 'day';

        if ($period === '7d') {
            for ($i = 6; $i >= 0; $i--) $ends[] = $today->copy()->subDays($i);
        } elseif ($period === '30d') {
            $granularity = 'week';
            for ($i = 4; $i >= 0; $i--) $ends[] = $today->copy()->subWeeks($i);
        } elseif ($period === '90d') {
            $granularity = 'month';
            for ($i = 2; $i >= 0; $i--) $ends[] = $this->monthEndOrToday($today->copy()->subMonthsNoOverflow($i), $today);
        } elseif ($period === '1y') {
            $granularity = 'month';
            for ($i = 11; $i >= 0; $i--) $ends[] = $this->monthEndOrToday($today->copy()->subMonthsNoOverflow($i), $today);
        } else { // all — span from the first program on record to today
            $first = StudentProgram::query()->where($scope)->min('created_at');
            $start = $first ? Carbon::parse($first)->startOfDay() : $today->copy()->subMonthsNoOverflow(11);
            $months = $start->diffInMonths($today);
            if ($months <= 14) {
                $granularity = 'month';
                $count = max(2, (int) $months + 1);
                for ($i = $count - 1; $i >= 0; $i--) $ends[] = $this->monthEndOrToday($today->copy()->subMonthsNoOverflow($i), $today);
            } else {
                $granularity = 'year';
                for ($y = $start->year; $y <= $today->year; $y++) {
                    $ends[] = $y === $today->year ? $today->copy() : Carbon::create($y, 12, 31);
                }
            }
        }

        // Legacy rows imported without a timestamp have been on the books
        // "forever" — they belong in every bucket, or the last point could never
        // match the KPI total.
        $onBooksBy = fn ($q, Carbon $cut) => $q->where(fn ($w) => $w->whereNull('created_at')->orWhere('created_at', '<=', $cut));

        $a = []; $g = []; $p = []; $dates = []; $labels = [];
        foreach ($ends as $end) {
            $cut = $end->copy()->endOfDay();
            $a[] = $onBooksBy(StudentProgram::query()->where($scope)->where('academic_status', 'active'), $cut)->count();
            $g[] = $onBooksBy(StudentProgram::query()->where($scope)->where('academic_status', 'graduated'), $cut)->count();
            $p[] = $onBooksBy(ResearchProgressReport::query()->whereHas('studentProgram', $scope)->where('approval_status', 'pending'), $cut)->count();
            $dates[] = $end->toDateString();
            // English fallback label for clients that do not derive their own.
            $labels[] = match ($granularity) {
                'day' => $end->format('D'),
                'week' => $end->format('j M'),
                'month' => $end->format('M'),
                default => $end->format('Y'),
            };
        }
        // Every series is a real COUNT scoped to the caller's organization.
        // An all-zero period is reported as zero — this endpoint must never
        // synthesise a series, because the chart is read as institutional data.
        return [
            'granularity' => $granularity,
            'dates' => $dates,
            'labels' => $labels,
            'active' => $a,
            'graduated' => $g,
            'pending' => $p,
        ];
    }

    /** End of the given month, clamped to today for the current month. */
    private function monthEndOrToday(Carbon $month, Carbon $today): Carbon
    {
        $end = $month->copy()->endOfMonth()->startOfDay();
        return $end->greaterThan($today) ? $today->copy() : $end;
    }

    private function computeUpcoming(User $user, int $perPage): array
    {
        $scope = fn ($q) => OrgScopeService::scopeStudentProgramQuery($q, $user);
        // Only real, still-to-come defenses are "upcoming events". Nothing is
        // invented here: an empty result is reported as an empty list so the
        // card can show an honest empty state instead of placeholder rows.
        return DefenseEvaluation::query()
            ->whereHas('studentProgram', $scope)
            ->whereDate('defense_date', '>=', Carbon::today())
            ->whereIn('status', ['pending','scheduled'])
            ->orderBy('defense_date')
            ->with(['studentProgram.student'])
            ->limit($perPage)
            ->get()
            ->map(function ($ev) {
                $sp = $ev->studentProgram;
                $student = $sp?->student;
                $name = $student ? trim(($student->first_name ?? '').' '.($student->last_name ?? '')) : ($sp ? 'Program #'.$sp->student_program_id : '—');
                if ($name === '') $name = '—';
                $dept = $sp?->department_id ? ' — D'.$sp->department_id : '';
                return [
                    'title' => __('dash.upcomingFallbackDefense'),
                    'title_key' => 'dash.upcomingFallbackDefense',
                    'person' => $name.$dept,
                    'date' => $ev->defense_date ? Carbon::parse($ev->defense_date)->format('d M') : '—',
                    // defense_date is a DATE column — there is no time of day to
                    // report, so send null rather than a fabricated 00:00.
                    'time' => null,
                    'color' => $ev->status === 'pending' ? 'brand' : 'emerald',
                    'defense_date' => $ev->defense_date,
                    'status' => $ev->status,
                ];
            })->toArray();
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
                // Unified with SupervisorTeacherController::index (department scope) so the KPI matches the list page.
                // Teacher no longer shows 1 (self) while the list shows 3 in the same department — that divergence was the reported "lie".
                'total' => SupervisorTeacher::whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))->where($dateScope)->count(),
            ],
            'suggestions' => [
                'total'    => $suggestionQuery->count(),
                'approved' => (clone $suggestionQuery)->where('status', 'approved')->count(),
            ],
            'proposals' => [
                'total' => $proposalQuery->count(),
                // A proposal is outstanding until the committee records a
                // decision, i.e. decision_id is still null. The dashboard's
                // "Needs Attention" counts this, not every proposal ever filed.
                'pending' => (clone $proposalQuery)->whereNull('decision_id')->count(),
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
