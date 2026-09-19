<?php

namespace App\Http\Controllers;

use App\Models\ReceivingDocument;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Receiving documents (FR-162..168). History is preserved (FR-168) — records
 * are never deleted.
 */
class ReceivingDocumentController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = ReceivingDocument::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with([
                'studentProgram.student',
                'studentProgram.suggestedTopic',
                'studentProgram.department.faculty.university',
                // `teacher` is an appended accessor on the model, resolved
                // from the program's supervisor — eager load the chain so it
                // does not trigger an N+1.
                'studentProgram.supervisorTeacher',
                'approvals',
            ]);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
        }
        if ($request->filled('search')) {
            $search = $this->escapeLike($request->input('search'));
            $query->whereHas('studentProgram.student', fn ($q) => $q->where('name', 'like', "%{$search}%")
                ->orWhere('registration_number', 'like', "%{$search}%"));
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Receiving documents retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'received_date'      => ['nullable', 'date'],
            'remarks'            => ['nullable', 'string'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $document = ReceivingDocument::create([
            'student_program_id' => $data['student_program_id'],
            'received_date'      => $data['received_date'] ?? null,
            'remarks'            => $data['remarks'] ?? null,
        ]);

        ActivityLogger::log($request->user(), 'receiving-document.create', "receiving_document:{$document->receiving_document_id}", 'Received document');

        return $this->success(['id' => $document->receiving_document_id], 'Receiving document created', 201);
    }

    public function show(Request $request, ReceivingDocument $receivingDocument): JsonResponse
    {
        if (! $this->documentInScope($request->user(), $receivingDocument)) {
            return $this->error('errors.receiving_document_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $receivingDocument->load([
                'studentProgram.student',
                'studentProgram.suggestedTopic',
                'studentProgram.department',
                'studentProgram.department.faculty',
                'studentProgram.department.faculty.university',
                // `teacher` is an appended accessor (see index()).
                'studentProgram.supervisorTeacher',
                'approvals.library',
                'approvals.librarian',
            ]),
            'Receiving document retrieved'
        );
    }

    public function update(Request $request, ReceivingDocument $receivingDocument): JsonResponse
    {
        if (! $this->documentInScope($request->user(), $receivingDocument)) {
            return $this->error('errors.receiving_document_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'received_date'            => ['sometimes', 'nullable', 'date'],
            'department_head_sign_date' => ['sometimes', 'nullable', 'date'],
            'supervisor_sign_date'     => ['sometimes', 'nullable', 'date'],
            'remarks'                  => ['sometimes', 'nullable', 'string'],
        ]);

        $receivingDocument->update($data);

        ActivityLogger::log($request->user(), 'receiving-document.update', "receiving_document:{$receivingDocument->receiving_document_id}", 'Updated receiving document');

        return $this->success(['id' => $receivingDocument->receiving_document_id], 'Receiving document updated');
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function documentInScope(User $user, ReceivingDocument $document): bool
    {
        return $this->programInScope($user, $document->student_program_id);
    }
}
