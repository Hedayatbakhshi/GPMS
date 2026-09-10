<?php

namespace App\Http\Controllers;

use App\Models\University;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UniversityController extends Controller
{
    use ApiResponse;

    /**
     * GET /api/universities — scoped to the user's organizational scope.
     */
    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = University::query()
            ->whereIn('university_id', OrgScopeService::allowedUniversityIds($user));

        if ($request->filled('search')) {
            $query->where('university_name', 'like', '%'.$this->escapeLike($request->input('search')).'%');
        }

        $universities = $query->orderBy('university_name')->paginate((int) $request->input('per_page', 15));

        return $this->success($universities, 'Universities retrieved');
    }

    /**
     * POST /api/universities (FR-054)
     */
    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'university_name' => ['required', 'string', 'min:2', 'max:255', 'unique:universities,university_name'],
            'address'         => ['nullable', 'string', 'max:500'],
        ]);

        $university = University::create($data);

        ActivityLogger::log($request->user(), 'university.create', "university:{$university->university_id}", "Created university {$university->university_name}");

        return $this->success(['id' => $university->university_id], 'University created', 201);
    }

    /**
     * GET /api/universities/{university}
     */
    public function show(Request $request, University $university): JsonResponse
    {
        return $this->success($university->load('faculties'), 'University retrieved');
    }

    /**
     * PUT /api/universities/{university} (FR-055)
     */
    public function update(Request $request, University $university): JsonResponse
    {
        $data = $request->validate([
            'university_name' => ['sometimes', 'string', 'min:2', 'max:255', 'unique:universities,university_name,'.$university->university_id.',university_id'],
            'address'         => ['sometimes', 'nullable', 'string', 'max:500'],
            'status'          => ['sometimes', 'in:active,inactive'],
        ]);

        $university->update($data);

        ActivityLogger::log($request->user(), 'university.update', "university:{$university->university_id}", "Updated university {$university->university_name}");

        return $this->success(['id' => $university->university_id], 'University updated');
    }

    /**
     * DELETE /api/universities/{university} — blocked when faculties exist (FR-057).
     */
    public function destroy(Request $request, University $university): JsonResponse
    {
        if ($university->faculties()->exists()) {
            return $this->error('errors.university_has_faculties_and_cannot_be_deleted', [], 409);
        }

        $university->delete();

        ActivityLogger::log($request->user(), 'university.delete', "university:{$university->university_id}", "Deleted university {$university->university_name}");

        return $this->success([], 'University deleted');
    }

    /**
     * GET /api/universities/{university}/faculties (FR-059)
     */
    public function faculties(Request $request, University $university): JsonResponse
    {
        return $this->success(
            $university->faculties()->orderBy('faculty_name')->get(),
            'Faculties retrieved'
        );
    }
}
