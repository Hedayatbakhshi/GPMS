<?php

namespace App\Http\Controllers;

use App\Models\DocumentLibraryApproval;
use App\Models\Library;
use App\Models\ReceivingDocument;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Document library approvals (FR-178..186): each receiving document is
 * approved per library (FR-185) and the audit trail is preserved (FR-186).
 */
class DocumentLibraryApprovalController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = DocumentLibraryApproval::query()
            ->whereHas('receivingDocument.studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['receivingDocument.studentProgram.student', 'receivingDocument.studentProgram.suggestedTopic', 'library', 'librarian']);

        if ($request->filled('status')) {
            $query->where('status', $request->input('status'));
        }

        return $this->success($query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)), 'Document approvals retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'receiving_document_id' => ['required', 'integer', 'exists:receiving_documents,receiving_document_id'],
            'library_id'            => ['required', 'integer', 'exists:libraries,library_id'],
            'librarian_id'          => ['required', 'integer', 'exists:librarians,librarian_id'],
            'status'                => ['sometimes', 'in:pending,approved,rejected'],
            'approval_date'         => ['nullable', 'date'],
            'remarks'               => ['nullable', 'string'],
        ]);

        $document = ReceivingDocument::findOrFail($data['receiving_document_id']);
        if (! $this->documentInScope($request->user(), $document)) {
            return $this->error('errors.receiving_document_outside_your_organizational_scope', [], 403);
        }

        $library = Library::findOrFail($data['library_id']);
        $inLibraryScope = ($library->university_id !== null
                && in_array($library->university_id, OrgScopeService::allowedUniversityIds($request->user()), true))
            || ($library->faculty_id !== null
                && in_array($library->faculty_id, OrgScopeService::allowedFacultyIds($request->user()), true));
        if (! $inLibraryScope) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        try {
            $approval = DocumentLibraryApproval::create($data);
        } catch (\Illuminate\Database\QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.an_approval_already_exists_for_this_document_in_this_library', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'document-approval.create', "approval:{$approval->approval_id}", "Document approval status: {$approval->status}");

        return $this->success(['id' => $approval->approval_id], 'Document approval created', 201);
    }

    public function show(Request $request, DocumentLibraryApproval $documentLibraryApproval): JsonResponse
    {
        if (! $this->approvalInScope($request->user(), $documentLibraryApproval)) {
            return $this->error('errors.approval_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $documentLibraryApproval->load(['receivingDocument.studentProgram.student', 'receivingDocument.studentProgram.suggestedTopic', 'library', 'librarian']),
            'Document approval retrieved'
        );
    }

    public function update(Request $request, DocumentLibraryApproval $documentLibraryApproval): JsonResponse
    {
        if (! $this->approvalInScope($request->user(), $documentLibraryApproval)) {
            return $this->error('errors.approval_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'library_id'    => ['sometimes', 'integer', 'exists:libraries,library_id'],
            'librarian_id'  => ['sometimes', 'integer', 'exists:librarians,librarian_id'],
            'status'        => ['sometimes', 'in:pending,approved,rejected'],
            'approval_date' => ['sometimes', 'nullable', 'date'],
            'remarks'       => ['sometimes', 'nullable', 'string'],
        ]);

        // The library/librarian assignment is part of the audit trail
        // (FR-186) and is fixed once the approval is recorded — it can only
        // be corrected while the record is still pending.
        $reassigning = array_key_exists('library_id', $data) || array_key_exists('librarian_id', $data);
        if ($reassigning && $documentLibraryApproval->status !== 'pending') {
            return $this->error('errors.approval_already_finalized_cannot_change_library', [], 409);
        }

        if (isset($data['library_id']) && ! $this->libraryInScope($request->user(), $data['library_id'])) {
            return $this->error('errors.library_outside_your_organizational_scope', [], 403);
        }

        $documentLibraryApproval->update($data);

        ActivityLogger::log($request->user(), 'document-approval.update', "approval:{$documentLibraryApproval->approval_id}", "Approval status: {$documentLibraryApproval->status}");

        return $this->success(['id' => $documentLibraryApproval->approval_id], 'Document approval updated');
    }

    private function libraryInScope(User $user, int $libraryId): bool
    {
        $library = Library::find($libraryId);
        if ($library === null) {
            return false;
        }

        return ($library->university_id !== null
                && in_array($library->university_id, OrgScopeService::allowedUniversityIds($user), true))
            || ($library->faculty_id !== null
                && in_array($library->faculty_id, OrgScopeService::allowedFacultyIds($user), true));
    }

    private function documentInScope(User $user, ReceivingDocument $document): bool
    {
        $program = $document->studentProgram;

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function approvalInScope(User $user, DocumentLibraryApproval $approval): bool
    {
        return $this->documentInScope($user, $approval->receivingDocument);
    }
}
