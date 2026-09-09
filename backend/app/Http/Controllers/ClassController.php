<?php

namespace App\Http\Controllers;

use App\Models\AcademicClass;
use App\Models\EducationalPlan;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ClassController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $allowedPlans = EducationalPlan::whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))
            ->pluck('educational_plan_id');

        $query = AcademicClass::query()
            ->whereIn('educational_plan_id', $allowedPlans)
            ->with('educationalPlan');

        if ($request->filled('educational_plan_id')) {
            $query->where('educational_plan_id', $request->integer('educational_plan_id'));
        }

        $classes = $query->orderBy('class_name')->paginate((int) $request->input('per_page', 15));

        return $this->success($classes, 'Classes retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'educational_plan_id' => ['required', 'integer', 'exists:educational_plans,educational_plan_id'],
            'class_name'          => ['required', 'string', 'min:2', 'max:150'],
            // Two-year program: 1=First Year (semesters 1-2), 2=Second Year (semesters 3-4).
            'year'                => ['required', 'integer', 'in:1,2'],
        ]);

        $plan = EducationalPlan::find($data['educational_plan_id']);

        if ($plan && ! OrgScopeService::canAccess($request->user(), 'department', $plan->department_id)) {
            return $this->error('errors.educational_plan_outside_your_organizational_scope', [], 403);
        }

        try {
            $class = AcademicClass::create($data);
        } catch (QueryException) {
            return $this->error('errors.a_class_with_this_name_already_exists_in_the_educational_plan', [], 409);
        }

        ActivityLogger::log($request->user(), 'class.create', "class:{$class->class_id}", "Created class {$class->class_name}");

        return $this->success(['id' => $class->class_id], 'Class created', 201);
    }

    public function show(Request $request, AcademicClass $class): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $class->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.class_outside_your_organizational_scope', [], 403);
        }

        return $this->success($class->load('educationalPlan', 'semesters'), 'Class retrieved');
    }

    public function update(Request $request, AcademicClass $class): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $class->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.class_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'class_name' => ['sometimes', 'string', 'min:2', 'max:150'],
            'year'       => ['sometimes', 'integer', 'in:1,2'],
        ]);

        // The year decides which semesters (1-2 or 3-4) the class may hold;
        // refuse a switch that would contradict semesters already created.
        if (isset($data['year']) && (int) $data['year'] !== (int) $class->year) {
            $range = (int) $data['year'] === 1 ? [1, 2] : [3, 4];
            if ($class->semesters()->whereNotIn('semester_number', $range)->exists()) {
                return $this->error('errors.class_has_semesters_outside_this_year_range_and_cannot_be_switched', [], 409);
            }
        }

        try {
            $class->update($data);
        } catch (QueryException) {
            return $this->error('errors.a_class_with_this_name_already_exists_in_the_educational_plan', [], 409);
        }

        ActivityLogger::log($request->user(), 'class.update', "class:{$class->class_id}", "Updated class {$class->class_name}");

        return $this->success(['id' => $class->class_id], 'Class updated');
    }
}
