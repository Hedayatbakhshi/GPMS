<?php

namespace App\Http\Controllers;

use App\Models\AcademicClass;
use App\Models\EducationalPlan;
use App\Models\Semester;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SemesterController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $allowedPlans = EducationalPlan::whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))
            ->pluck('educational_plan_id');

        $allowedClasses = AcademicClass::whereIn('educational_plan_id', $allowedPlans)->pluck('class_id');

        $query = Semester::query()
            ->whereIn('class_id', $allowedClasses)
            ->with('class.educationalPlan');

        if ($request->filled('class_id')) {
            $query->where('class_id', $request->integer('class_id'));
        }

        $semesters = $query->orderBy('semester_number')->paginate((int) $request->input('per_page', 15));

        return $this->success($semesters, 'Semesters retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'class_id'        => ['required', 'integer', 'exists:classes,class_id'],
            // Two-year program: year 1 holds semesters 1-2, year 2 holds 3-4.
            'semester_number' => ['required', 'integer', 'min:1', 'max:4'],
        ]);

        $class = AcademicClass::find($data['class_id']);

        if ($class && ! OrgScopeService::canAccess($request->user(), 'department', $class->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.class_outside_your_organizational_scope', [], 403);
        }

        try {
            $semester = Semester::create($data);
        } catch (QueryException) {
            return $this->error('errors.a_semester_with_this_number_already_exists_in_the_class', [], 409);
        }

        ActivityLogger::log($request->user(), 'semester.create', "semester:{$semester->semester_id}", "Created semester {$semester->semester_number}");

        return $this->success(['id' => $semester->semester_id], 'Semester created', 201);
    }

    public function show(Request $request, Semester $semester): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $semester->class?->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.semester_outside_your_organizational_scope', [], 403);
        }

        return $this->success($semester->load('class'), 'Semester retrieved');
    }
}
