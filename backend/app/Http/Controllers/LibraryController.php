<?php

namespace App\Http\Controllers;

use App\Models\DocumentLibraryApproval;
use App\Models\Librarian;
use App\Models\Library;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Libraries (FR-169..177). A library belongs to exactly one organization
 * level (FR-170) — validated here and enforced by DB triggers.
 */
class LibraryController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Library::query()->with(['faculty', 'university'])->withCount('librarians');

        if ($request->filled('library_type')) {
            $query->where('library_type', $request->input('library_type'));
        }
        if ($request->filled('faculty_id')) {
            $query->where('faculty_id', $request->integer('faculty_id'));
        }

        // SEC-013..019: only libraries inside the user's organizational scope
        // (libraries hang off universities and faculties, not departments).
        $universityIds = OrgScopeService::allowedUniversityIds($request->user());
        $facultyIds = OrgScopeService::allowedFacultyIds($request->user());

        $query->where(function ($q) use ($universityIds, $facultyIds) {
            $q->whereIn('university_id', $universityIds)
                ->orWhereIn('faculty_id', $facultyIds);
        });

        return $this->success($query->orderBy('library_name')->get(), 'Libraries retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $this->validated($request);

        $error = $this->orgLevelError($data);
        if ($error !== null) {
            return $this->error($error, [], 422);
        }

        if (! $this->organizationInScope($request->user(), $data)) {
            return $this->error('errors.library_organization_outside_your_organizational_scope', [], 403);
        }

        $library = Library::create($data);

        ActivityLogger::log($request->user(), 'library.create', "library:{$library->library_id}", "Created library {$library->library_name}");

        return $this->success(['id' => $library->library_id], 'Library created', 201);
    }

    public function show(Request $request, Library $library): JsonResponse
    {
        if (! $this->libraryInScope($request->user(), $library)) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        return $this->success($library->load(['faculty', 'university', 'librarians']), 'Library retrieved');
    }

    public function update(Request $request, Library $library): JsonResponse
    {
        if (! $this->libraryInScope($request->user(), $library)) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        $data = $this->validated($request, true);

        $merged = array_merge([
            'faculty_id' => $library->faculty_id,
            'university_id' => $library->university_id,
        ], $data);

        $error = $this->orgLevelError($merged);
        if ($error !== null) {
            return $this->error($error, [], 422);
        }

        if (! $this->organizationInScope($request->user(), $merged)) {
            return $this->error('errors.library_organization_outside_your_organizational_scope', [], 403);
        }

        $library->update($data);

        ActivityLogger::log($request->user(), 'library.update', "library:{$library->library_id}", 'Updated library');

        return $this->success(['id' => $library->library_id], 'Library updated');
    }

    public function destroy(Request $request, Library $library): JsonResponse
    {
        if (! $this->libraryInScope($request->user(), $library)) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        if ($library->librarians()->exists()
            || DocumentLibraryApproval::where('library_id', $library->library_id)->exists()) {
            return $this->error('errors.library_has_librarians_or_approvals_and_cannot_be_deleted', [], 409);
        }

        $library->delete();

        ActivityLogger::log($request->user(), 'library.delete', "library:{$library->library_id}", 'Deleted library');

        return $this->success([], 'Library deleted');
    }

    // ---- librarians (FR-173..177) ----

    public function librarians(Request $request, Library $library): JsonResponse
    {
        if (! $this->libraryInScope($request->user(), $library)) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        return $this->success($library->librarians()->get(), 'Librarians retrieved');
    }

    public function storeLibrarian(Request $request, Library $library): JsonResponse
    {
        if (! $this->libraryInScope($request->user(), $library)) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'librarian_name' => ['required', 'string', 'min:2', 'max:150'],
            'phone' => ['nullable', 'string', 'max:50'],
            'signature' => ['nullable', 'string', 'max:500'],
        ]);

        $librarian = $library->librarians()->create($data);

        ActivityLogger::log($request->user(), 'library.librarian-add', "librarian:{$librarian->librarian_id}", "Added librarian {$librarian->librarian_name}");

        return $this->success(['id' => $librarian->librarian_id], 'Librarian added', 201);
    }

    public function destroyLibrarian(Request $request, Library $library, Librarian $librarian): JsonResponse
    {
        if (! $this->libraryInScope($request->user(), $library)) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        if ($librarian->library_id !== $library->library_id) {
            return $this->error('errors.librarian_does_not_belong_to_this_library', [], 422);
        }

        if (DocumentLibraryApproval::where('librarian_id', $librarian->librarian_id)->exists()) {
            return $this->error('errors.librarian_has_recorded_approvals_and_cannot_be_deleted', [], 409);
        }

        $librarian->delete();

        ActivityLogger::log($request->user(), 'library.librarian-remove', "librarian:{$librarian->librarian_id}", 'Removed librarian');

        return $this->success([], 'Librarian removed');
    }

    /**
     * @return array<string, mixed>
     */
    private function validated(Request $request, bool $partial = false): array
    {
        $rules = [
            'library_name' => ['required', 'string', 'min:2', 'max:255'],
            'library_type' => ['required', 'in:faculty,university'],
            'faculty_id' => ['nullable', 'integer', 'exists:faculties,faculty_id'],
            'university_id' => ['nullable', 'integer', 'exists:universities,university_id'],
        ];

        if ($partial) {
            foreach ($rules as $key => $rule) {
                if (! in_array('sometimes', $rule, true)) {
                    $rules[$key][] = 'sometimes';
                }
            }
        }

        return $request->validate($rules);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function orgLevelError(array $data): ?string
    {
        $hasFaculty = ! empty($data['faculty_id']);
        $hasUniversity = ! empty($data['university_id']);

        if ($hasFaculty && $hasUniversity) {
            return 'Library must belong to exactly one organization level (faculty or university), not both';
        }
        if (! $hasFaculty && ! $hasUniversity) {
            return 'Library must belong to exactly one organization level (faculty or university)';
        }
        if ($hasFaculty && ($data['library_type'] ?? null) === 'university') {
            return 'University library cannot belong to a faculty';
        }
        if ($hasUniversity && ($data['library_type'] ?? null) === 'faculty') {
            return 'Faculty library cannot belong to a university';
        }

        return null;
    }

    private function libraryInScope(User $user, Library $library): bool
    {
        return $this->organizationInScope($user, [
            'university_id' => $library->university_id,
            'faculty_id' => $library->faculty_id,
        ]);
    }

    /** @param array<string, mixed> $organization */
    private function organizationInScope(User $user, array $organization): bool
    {
        if (! empty($organization['university_id'])) {
            return in_array((int) $organization['university_id'], OrgScopeService::allowedUniversityIds($user), true);
        }
        if (! empty($organization['faculty_id'])) {
            return in_array((int) $organization['faculty_id'], OrgScopeService::allowedFacultyIds($user), true);
        }

        return false;
    }
}
