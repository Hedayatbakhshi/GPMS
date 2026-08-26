<?php

namespace App\Http\Controllers;

use App\Models\Degree;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DegreeController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Degree::query();

        if ($request->filled('search')) {
            $query->where('degree_name', 'like', "%{$request->input('search')}%");
        }

        $degrees = $query->orderBy('degree_name')->paginate((int) $request->input('per_page', 15));

        return $this->success($degrees, 'Degrees retrieved');
    }

    /**
     * Degrees are a closed set: only Master's and PhD exist. The client picks
     * the level; the canonical degree_name is derived from it server-side so
     * naming stays consistent regardless of UI language.
     */
    public const NAMES_BY_LEVEL = [
        'masters' => "Master's",
        'phd'     => 'PhD',
    ];

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'level'       => ['required', 'in:masters,phd'],
            'description' => ['nullable', 'string'],
        ]);

        $data['degree_name'] = self::NAMES_BY_LEVEL[$data['level']];

        try {
            $degree = Degree::create($data);
        } catch (QueryException) {
            return $this->error('A degree with this level already exists', [], 409);
        }

        ActivityLogger::log($request->user(), 'degree.create', "degree:{$degree->degree_id}", "Created degree {$degree->degree_name}");

        return $this->success(['id' => $degree->degree_id], 'Degree created', 201);
    }

    public function show(Request $request, Degree $degree): JsonResponse
    {
        return $this->success($degree, 'Degree retrieved');
    }

    public function update(Request $request, Degree $degree): JsonResponse
    {
        $data = $request->validate([
            'level'       => ['sometimes', 'in:masters,phd'],
            'description' => ['sometimes', 'nullable', 'string'],
        ]);

        if (isset($data['level'])) {
            $data['degree_name'] = self::NAMES_BY_LEVEL[$data['level']];
        }

        try {
            $degree->update($data);
        } catch (QueryException) {
            return $this->error('A degree with this level already exists', [], 409);
        }

        ActivityLogger::log($request->user(), 'degree.update', "degree:{$degree->degree_id}", "Updated degree {$degree->degree_name}");

        return $this->success(['id' => $degree->degree_id], 'Degree updated');
    }

    /**
     * A degree referenced by student programs cannot be deleted (data integrity).
     */
    public function destroy(Request $request, Degree $degree): JsonResponse
    {
        if ($degree->studentPrograms()->exists()) {
            return $this->error('Degree is assigned to student programs and cannot be deleted', [], 409);
        }

        $degree->delete();

        ActivityLogger::log($request->user(), 'degree.delete', "degree:{$degree->degree_id}", "Deleted degree {$degree->degree_name}");

        return $this->success([], 'Degree deleted');
    }
}
