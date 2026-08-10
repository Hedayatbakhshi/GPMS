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
        ]);

        $plan = EducationalPlan::find($data['educational_plan_id']);

        if ($plan && ! OrgScopeService::canAccess($request->user(), 'department', $plan->department_id)) {
            return $this->error('Educational plan outside your organizational scope', [], 403);
        }

        try {
            $class = AcademicClass::create($data);
        } catch (QueryException) {
            return $this->error('A class with this name already exists in the educational plan', [], 409);
        }

        ActivityLogger::log($request->user(), 'class.create', "class:{$class->class_id}", "Created class {$class->class_name}");

        return $this->success(['id' => $class->class_id], 'Class created', 201);
    }

    public function show(Request $request, AcademicClass $class): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $class->educationalPlan?->department_id ?? 0)) {
            return $this->error('Class outside your organizational scope', [], 403);
        }

        return $this->success($class->load('educationalPlan', 'semesters'), 'Class retrieved');
    }

    public function update(Request $request, AcademicClass $class): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $class->educationalPlan?->department_id ?? 0)) {
            return $this->error('Class outside your organizational scope', [], 403);
        }

        $data = $request->validate([
            'class_name' => ['sometimes', 'string', 'min:2', 'max:150'],
        ]);

        $class->update($data);

        ActivityLogger::log($request->user(), 'class.update', "class:{$class->class_id}", "Updated class {$class->class_name}");

        return $this->success(['id' => $class->class_id], 'Class updated');
    }
}
