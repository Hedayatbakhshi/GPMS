<?php

namespace App\Http\Controllers;

use App\Models\Faculty;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FacultyController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/faculties — scoped to the user's organizational scope.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Faculty::query()
            ->whereIn('faculty_id', OrgScopeService::allowedFacultyIds($user))
            ->with('university');

        if ($request->filled('search')) {
            $query->where('faculty_name', 'like', "%{$request->input('search')}%");
        }
        if ($request->filled('university_id')) {
            $query->where('university_id', $request->integer('university_id'));
        }

        $faculties = $query->orderBy('faculty_name')->paginate((int) $request->input('per_page', 15));

        return $this->success($faculties, 'Faculties retrieved');
    }

    /**
     * POST /api/faculties (FR-060)
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'university_id' => ['required', 'integer', 'exists:universities,university_id'],
            'faculty_name'  => ['required', 'string', 'min:2', 'max:255'],
            'status'        => ['sometimes', 'in:active,inactive'],
        ]);

        if (! OrgScopeService::canAccess($request->user(), 'university', $data['university_id'])) {
            return $this->error('University outside your organizational scope', [], 403);
        }

        try {
            $faculty = Faculty::create($data);
        } catch (QueryException) {
            return $this->error('A faculty with this name already exists in the university', [], 409);
        }

        ActivityLogger::log($request->user(), 'faculty.create', "faculty:{$faculty->faculty_id}", "Created faculty {$faculty->faculty_name}");

        return $this->success(['id' => $faculty->faculty_id], 'Faculty created', 201);
    }

    /**
     * GET /api/faculties/{faculty}
     */
    public function show(Request $request, Faculty $faculty): JsonResponse
    {
        return $this->success($faculty->load('university', 'departments'), 'Faculty retrieved');
    }

    /**
     * PUT /api/faculties/{faculty} (FR-061)
     */
    public function update(Request $request, Faculty $faculty): JsonResponse
    {
        $data = $request->validate([
            'faculty_name' => ['sometimes', 'string', 'min:2', 'max:255'],
            'status'       => ['sometimes', 'in:active,inactive'],
        ]);

        $faculty->update($data);

        ActivityLogger::log($request->user(), 'faculty.update', "faculty:{$faculty->faculty_id}", "Updated faculty {$faculty->faculty_name}");

        return $this->success(['id' => $faculty->faculty_id], 'Faculty updated');
    }

    /**
     * DELETE /api/faculties/{faculty} — blocked when departments exist (FR-062).
     */
    public function destroy(Request $request, Faculty $faculty): JsonResponse
    {
        if ($faculty->departments()->exists()) {
            return $this->error('Faculty has departments and cannot be deleted', [], 409);
        }

        $faculty->delete();

        ActivityLogger::log($request->user(), 'faculty.delete', "faculty:{$faculty->faculty_id}", "Deleted faculty {$faculty->faculty_name}");

        return $this->success([], 'Faculty deleted');
    }

    /**
     * GET /api/faculties/{faculty}/departments (FR-063)
     */
    public function departments(Request $request, Faculty $faculty): JsonResponse
    {
        return $this->success(
            $faculty->departments()->orderBy('department_name')->get(),
            'Departments retrieved'
        );
    }
}
