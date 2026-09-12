<?php

namespace App\Http\Controllers;

use App\Models\AcademicClass;
use App\Models\EducationalPlan;
use App\Models\Semester;
use App\Models\Subject;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubjectController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $allowedPlans = EducationalPlan::whereIn('department_id', OrgScopeService::allowedDepartmentIds($user))
            ->pluck('educational_plan_id');

        $allowedClasses = AcademicClass::whereIn('educational_plan_id', $allowedPlans)->pluck('class_id');

        $allowedSemesters = Semester::whereIn('class_id', $allowedClasses)->pluck('semester_id');

        $query = Subject::query()
            ->whereIn('semester_id', $allowedSemesters)
            ->with('semester.class');

        if ($request->filled('semester_id')) {
            $query->where('semester_id', $request->integer('semester_id'));
        }
        if ($request->filled('search')) {
            $query->where(function ($q) use ($request) {
                $q->where('subject_name', 'like', '%'.$this->escapeLike($request->input('search')).'%')
                    ->orWhere('subject_code', 'like', '%'.$this->escapeLike($request->input('search')).'%');
            });
        }

        $subjects = $query->orderBy('subject_code')->paginate((int) $request->input('per_page', 15));

        return $this->success($subjects, 'Subjects retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'semester_id'      => ['required', 'integer', 'exists:semesters,semester_id'],
            'subject_code'     => ['required', 'string', 'max:30'],
            'subject_name'     => ['required', 'string', 'min:2', 'max:255'],
            'credit_hours'     => ['sometimes', 'numeric', 'min:0', 'max:10'],
            'subject_type'     => ['sometimes', 'in:asasi,ekhtesasi,pohantoon_shamul,hama_shamul'],
            'theory_hours'     => ['sometimes', 'nullable', 'integer', 'min:0'],
            'practical_hours'  => ['sometimes', 'nullable', 'integer', 'min:0'],
            'remarks'          => ['sometimes', 'nullable', 'string'],
        ]);

        $semester = Semester::find($data['semester_id']);

        if ($semester && ! OrgScopeService::canAccess($request->user(), 'department', $semester->class?->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.semester_outside_your_organizational_scope', [], 403);
        }

        try {
            $subject = Subject::create($data);
        } catch (QueryException) {
            return $this->error('errors.a_subject_with_this_code_already_exists_in_the_semester', [], 409);
        }

        ActivityLogger::log($request->user(), 'subject.create', "subject:{$subject->subject_id}", "Created subject {$subject->subject_name}");

        return $this->success(['id' => $subject->subject_id], 'Subject created', 201);
    }

    public function show(Request $request, Subject $subject): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $subject->semester?->class?->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.subject_outside_your_organizational_scope', [], 403);
        }

        return $this->success($subject->load('semester'), 'Subject retrieved');
    }

    public function update(Request $request, Subject $subject): JsonResponse
    {
        if (! OrgScopeService::canAccess($request->user(), 'department', $subject->semester?->class?->educationalPlan?->department_id ?? 0)) {
            return $this->error('errors.subject_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'subject_name'     => ['sometimes', 'string', 'min:2', 'max:255'],
            'subject_code'     => ['sometimes', 'string', 'max:30'],
            'credit_hours'     => ['sometimes', 'numeric', 'min:0', 'max:10'],
            'subject_type'     => ['sometimes', 'in:asasi,ekhtesasi,pohantoon_shamul,hama_shamul'],
            'theory_hours'     => ['sometimes', 'nullable', 'integer', 'min:0'],
            'practical_hours'  => ['sometimes', 'nullable', 'integer', 'min:0'],
            'remarks'          => ['sometimes', 'nullable', 'string'],
        ]);

        try {
            $subject->update($data);
        } catch (QueryException) {
            return $this->error('errors.a_subject_with_this_code_already_exists_in_the_semester', [], 409);
        }

        ActivityLogger::log($request->user(), 'subject.update', "subject:{$subject->subject_id}", "Updated subject {$subject->subject_name}");

        return $this->success(['id' => $subject->subject_id], 'Subject updated');
    }
}
