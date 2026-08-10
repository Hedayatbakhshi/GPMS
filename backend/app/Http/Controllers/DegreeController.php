<?php

namespace App\Http\Controllers;

use App\Models\Degree;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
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

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'degree_name' => ['required', 'string', 'min:2', 'max:150', 'unique:degrees,degree_name'],
            'description' => ['nullable', 'string'],
        ]);

        $degree = Degree::create($data);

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
            'degree_name' => ['sometimes', 'string', 'min:2', 'max:150', 'unique:degrees,degree_name,'.$degree->degree_id.',degree_id'],
            'description' => ['sometimes', 'nullable', 'string'],
        ]);

        $degree->update($data);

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
