<?php

namespace App\Http\Controllers;

use App\Models\DefenseEvaluation;
use App\Models\Degree;
use App\Models\Department;
use App\Models\LocationOfPresentation;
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
 * Reports and dashboard (FR-210..215, API spec §15). Every report is scoped
 * to the user's organizational units and gated by the report.view permission.
 * Related information is pulled through FK relationships (FR-211) and reports
 * can be filtered by university/faculty/department/degree/supervisor and
 * academic year (FR-213).
 */
class ReportController extends Controller
{
    use ApiResponse;

    /**
     * GET /reports/students — enrolled graduate students with program details.
     */
    public function students(Request $request): JsonResponse
    {
        $query = StudentProgram::query();
        OrgScopeService::scopeStudentProgramQuery($query, $request->user());
        $query->with(['student', 'department.faculty.university', 'degree', 'supervisorTeacher']);

        $this->applyProgramFilters($query, $request);
        $this->applySort($query, $request, [
            'student'    => fn () => Student::select('name')->whereColumn('students.student_id', 'student_programs.student_id'),
            'org'        => fn () => Department::select('department_name')->whereColumn('departments.department_id', 'student_programs.department_id'),
            'degree'     => fn () => Degree::select('degree_name')->whereColumn('degrees.degree_id', 'student_programs.degree_id'),
            'supervisor' => fn () => SupervisorTeacher::select('name')->whereColumn('supervisor_teachers.supervisor_teacher_id', 'student_programs.supervisor_teacher_id'),
            'status'     => 'academic_status',
            'year'       => 'graduation_year',
        ]);

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 20)),
            'Student report retrieved'
        );
    }

    /**
     * GET /reports/graduates — graduated programs.
     */
    public function graduates(Request $request): JsonResponse
    {
        $query = StudentProgram::query();
        OrgScopeService::scopeStudentProgramQuery($query, $request->user());
        $query->where('academic_status', 'graduated')
            ->with(['student', 'department.faculty.university', 'degree', 'supervisorTeacher']);

        $this->applyProgramFilters($query, $request);
        $this->applySort($query, $request, [
            'student'    => fn () => Student::select('name')->whereColumn('students.student_id', 'student_programs.student_id'),
            'org'        => fn () => Department::select('department_name')->whereColumn('departments.department_id', 'student_programs.department_id'),
            'degree'     => fn () => Degree::select('degree_name')->whereColumn('degrees.degree_id', 'student_programs.degree_id'),
            'supervisor' => fn () => SupervisorTeacher::select('name')->whereColumn('supervisor_teachers.supervisor_teacher_id', 'student_programs.supervisor_teacher_id'),
            'year'       => 'graduation_year',
        ]);

        return $this->success(
            $query->orderByDesc('graduation_year')->paginate((int) $request->input('per_page', 20)),
            'Graduates report retrieved'
        );
    }

    /**
     * GET /reports/defense — defense evaluations with computed grades.
     */
    public function defense(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = DefenseEvaluation::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.department.faculty.university', 'studentProgram.degree', 'location']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }
        if ($request->filled('final_grade')) {
            $query->where('final_grade', $request->input('final_grade'));
        }
        if ($request->filled('academic_year') && is_numeric($request->input('academic_year'))) {
            $query->whereYear('defense_date', (int) $request->input('academic_year'));
        }

        $this->applyDepartmentFilter($query, $request, viaProgram: true);
        $this->applyDegreeFilter($query, $request, viaProgram: true);
        $this->applySupervisorFilter($query, $request, viaProgram: true);
        $this->applySort($query, $request, [
            'student' => fn () => Student::select('name')
                ->whereColumn('students.student_id', 'student_programs.student_id')
                ->whereColumn('student_programs.student_program_id', 'defense_evaluations.student_program_id'),
            'location' => fn () => LocationOfPresentation::select('location_name')
                ->whereColumn('locations_of_presentation.location_id', 'defense_evaluations.location_id'),
            'total' => 'total_score',
            'grade' => 'final_grade',
            'status' => 'status',
            'date' => 'defense_date',
        ]);

        return $this->success(
            $query->orderByDesc('defense_date')->paginate((int) $request->input('per_page', 20)),
            'Defense report retrieved'
        );
    }

    /**
     * GET /reports/documents — received thesis documents with library approvals.
     */
    public function documents(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = ReceivingDocument::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.department.faculty.university', 'studentProgram.degree', 'teacher', 'approvals']);

        if ($request->filled('approval_status')) {
            $query->whereHas('approvals', fn ($q) => $q->where('status', $request->input('approval_status')));
        }

        $this->applyDepartmentFilter($query, $request, viaProgram: true);
        $this->applyDegreeFilter($query, $request, viaProgram: true);
        $this->applySupervisorFilter($query, $request, viaProgram: true);
        $this->applySort($query, $request, [
            'student' => fn () => Student::select('name')
                ->whereColumn('students.student_id', 'student_programs.student_id')
                ->whereColumn('student_programs.student_program_id', 'receiving_documents.student_program_id'),
            'received' => 'received_date',
        ]);

        return $this->success(
            $query->orderByDesc('received_date')->paginate((int) $request->input('per_page', 20)),
            'Documents report retrieved'
        );
    }

    /**
     * GET /reports/dashboard — summary statistics scoped to the user's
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

    /**
     * Whitelisted server-side sorting (used by the report tables). Maps the
     * frontend column keys to either a plain column name or a closure that
     * returns a correlated subquery Builder (Laravel wraps Builder values in
     * an ORDER BY (SELECT ...) — no joins needed, nothing injectable).
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    /**
     * Whitelisted server-side sorting (used by the report tables). Maps the
     * frontend column keys to either a plain column name or a closure that
     * returns a correlated subquery Builder (Laravel wraps Builder values in
     * an ORDER BY (SELECT ...) — no joins needed, nothing injectable).
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    private function applySort($query, Request $request, array $columns): void
    {
        $key = $request->input('sort_by');
        if (! $key || ! isset($columns[$key])) {
            return;
        }

        // Only allow 'asc' or 'desc' — anything else defaults to asc.
        $dir = strtolower((string) $request->input('sort_dir', 'asc')) === 'desc' ? 'desc' : 'asc';
        $target = $columns[$key];

        if (is_callable($target)) {
            // Closure returns a correlated subquery — Laravel wraps it in
            // ORDER BY (SELECT ...) automatically, no JOIN required.
            $query->orderBy($target($query->getModel()), $dir);
        } else {
            $query->orderBy($target, $dir);
        }
    }

    /**
     * Shared filters across program-based reports (FR-213).
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    private function applyProgramFilters($query, Request $request): void
    {
        if ($request->filled('academic_status')) {
            $query->where('academic_status', $request->input('academic_status'));
        }
        if ($request->filled('graduation_year') && is_numeric($request->input('graduation_year'))) {
            $query->where('graduation_year', (int) $request->input('graduation_year'));
        }
        if ($request->filled('search')) {
            $query->whereHas('student', fn ($q) => $q->where('name', 'like', "%{$request->input('search')}%")
                ->orWhere('registration_number', 'like', "%{$request->input('search')}%"));
        }

        $this->applyDepartmentFilter($query, $request);
        $this->applyDegreeFilter($query, $request);
        $this->applySupervisorFilter($query, $request);
        $this->applyUniversityFacultyFilter($query, $request);
    }

    /**
     * Filters target the student_programs columns directly for program-based
     * reports, or through the studentProgram relation when the report query
     * runs on a workflow table (defense/documents) that lacks those columns.
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    private function applyDepartmentFilter($query, Request $request, bool $viaProgram = false): void
    {
        if (! $request->filled('department_id')) {
            return;
        }

        $id = $request->integer('department_id');
        $query->when($viaProgram, fn ($q) => $q->whereHas('studentProgram', fn ($p) => $p->where('department_id', $id)), fn ($q) => $q->where('department_id', $id));
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    private function applyDegreeFilter($query, Request $request, bool $viaProgram = false): void
    {
        if (! $request->filled('degree_id')) {
            return;
        }

        $id = $request->integer('degree_id');
        $query->when($viaProgram, fn ($q) => $q->whereHas('studentProgram', fn ($p) => $p->where('degree_id', $id)), fn ($q) => $q->where('degree_id', $id));
    }

    /**
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    private function applySupervisorFilter($query, Request $request, bool $viaProgram = false): void
    {
        if (! $request->filled('supervisor_teacher_id')) {
            return;
        }

        $id = $request->integer('supervisor_teacher_id');
        $query->when($viaProgram, fn ($q) => $q->whereHas('studentProgram', fn ($p) => $p->where('supervisor_teacher_id', $id)), fn ($q) => $q->where('supervisor_teacher_id', $id));
    }

    /**
     * University and faculty filters are applied through the program's
     * department chain (FR-213).
     *
     * @param  \Illuminate\Database\Eloquent\Builder  $query
     */
    private function applyUniversityFacultyFilter($query, Request $request): void
    {
        if ($request->filled('university_id')) {
            $query->whereHas('department.faculty', fn ($q) => $q->where('university_id', $request->integer('university_id')));
        }
        if ($request->filled('faculty_id')) {
            $query->whereHas('department', fn ($q) => $q->where('faculty_id', $request->integer('faculty_id')));
        }
    }
}
