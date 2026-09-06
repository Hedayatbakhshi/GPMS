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
use Illuminate\Support\Facades\Storage;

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
                'studentProgram.supervisorTeacher',
                'teacher',
                'approvals',
            ]);

        if ($request->filled('student_program_id')) {
            $query->where('student_program_id', $request->integer('student_program_id'));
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
            'teacher_id'         => ['nullable', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'file'               => ['nullable', 'file', 'mimes:pdf,doc,docx', 'max:20480'],
            'received_date'      => ['nullable', 'date'],
            'remarks'            => ['nullable', 'string'],
        ]);

        if (! $this->programInScope($request->user(), $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $filePath = null;
        if ($request->hasFile('file')) {
            $filePath = Storage::disk('local')->putFile('uploads/receiving-documents', $request->file('file'));
        }

        $document = ReceivingDocument::create([
            'student_program_id' => $data['student_program_id'],
            'teacher_id'         => $data['teacher_id'] ?? null,
            'file_path'          => $filePath,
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
                'studentProgram.supervisorTeacher',
                'teacher',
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
            'teacher_id'               => ['sometimes', 'nullable', 'integer', 'exists:supervisor_teachers,supervisor_teacher_id'],
            'received_date'            => ['sometimes', 'nullable', 'date'],
            'department_head_sign_date' => ['sometimes', 'nullable', 'date'],
            'supervisor_sign_date'     => ['sometimes', 'nullable', 'date'],
            'remarks'                  => ['sometimes', 'nullable', 'string'],
        ]);

        $receivingDocument->update($data);

        ActivityLogger::log($request->user(), 'receiving-document.update', "receiving_document:{$receivingDocument->receiving_document_id}", 'Updated receiving document');

        return $this->success(['id' => $receivingDocument->receiving_document_id], 'Receiving document updated');
    }

    /**
     * GET /receiving-documents/{receivingDocument}/download — stream the
     * stored thesis document (FR-162..168: view/download). The path always
     * comes from the database, never from user input.
     */
    public function download(Request $request, ReceivingDocument $receivingDocument)
    {
        if (! $this->documentInScope($request->user(), $receivingDocument)) {
            return $this->error('errors.receiving_document_outside_your_organizational_scope', [], 403);
        }

        if ($receivingDocument->file_path === null || ! Storage::disk('local')->exists($receivingDocument->file_path)) {
            return $this->error('errors.receiving_document_file_not_found', [], 404);
        }

        $name = 'receiving-document-'.$receivingDocument->receiving_document_id.'-'.basename((string) $receivingDocument->file_path);
        $disposition = str_ends_with(strtolower((string) $receivingDocument->file_path), '.pdf') ? 'inline' : 'attachment';

        return Storage::disk('local')->response($receivingDocument->file_path, $name, [], $disposition);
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
