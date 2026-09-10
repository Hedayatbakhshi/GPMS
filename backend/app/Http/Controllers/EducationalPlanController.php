<?php

namespace App\Http\Controllers;

use App\Models\EducationalPlan;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class EducationalPlanController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = EducationalPlan::query()
            ->whereIn('department_id', OrgScopeService::allowedDepartmentIds($request->user()))
            ->with('department', 'degree');

        if ($request->filled('department_id')) {
            $query->where('department_id', $request->integer('department_id'));
        }
        if ($request->filled('search')) {
            $query->where('plan_name', 'like', '%'.$this->escapeLike($request->input('search')).'%');
        }

        $plans = $query->orderBy('plan_name')->paginate((int) $request->input('per_page', 15));

        return $this->success($plans, 'Educational plans retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'department_id' => ['required', 'integer', 'exists:departments,department_id'],
            'degree_id'     => ['required', 'integer', 'exists:degrees,degree_id'],
            'plan_name'     => ['required', 'string', 'min:2', 'max:255'],
            'approval_date' => ['nullable', 'date'],
        ]);

        if (! OrgScopeService::canAccess($request->user(), 'department', $data['department_id'])) {
            return $this->error('errors.department_outside_your_organizational_scope', [], 403);
        }

        if (EducationalPlan::where('department_id', $data['department_id'])->where('degree_id', $data['degree_id'])->exists()) {
            return $this->error('errors.an_educational_plan_already_exists_for_this_department_and_degree_br_005', [], 409);
        }

        $plan = EducationalPlan::create($data);

        ActivityLogger::log($request->user(), 'educational-plan.create', "educational_plan:{$plan->educational_plan_id}", "Created plan {$plan->plan_name}");

        return $this->success(['id' => $plan->educational_plan_id], 'Educational plan created', 201);
    }

    public function show(Request $request, EducationalPlan $educationalPlan): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $educationalPlan->department_id)) {
            return $this->error('errors.educational_plan_outside_your_organizational_scope', [], 403);
        }

        return $this->success($educationalPlan->load('department', 'degree', 'classes'), 'Educational plan retrieved');
    }

    public function update(Request $request, EducationalPlan $educationalPlan): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $educationalPlan->department_id)) {
            return $this->error('errors.educational_plan_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'plan_name'     => ['sometimes', 'string', 'min:2', 'max:255'],
            'approval_date' => ['sometimes', 'nullable', 'date'],
        ]);

        $educationalPlan->update($data);

        ActivityLogger::log($request->user(), 'educational-plan.update', "educational_plan:{$educationalPlan->educational_plan_id}", "Updated plan {$educationalPlan->plan_name}");

        return $this->success(['id' => $educationalPlan->educational_plan_id], 'Educational plan updated');
    }
}
