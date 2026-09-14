<?php

namespace Tests\Feature;

use App\Models\DocumentLibraryApproval;
use App\Models\Librarian;
use App\Models\Library;
use App\Models\ReceivingDocument;
use App\Models\University;
use Tests\TestCase as BaseTestCase;

/**
 * The library/librarian assignment of a document approval is an audit-trail
 * fact (FR-186): it can only be corrected while the record is still pending.
 * Status/date/remarks stay editable regardless.
 */
class DocumentApprovalAssignmentTest extends BaseTestCase
{
    /** @var int[] */
    private array $createdApprovalIds = [];

    /** @var int[] */
    private array $createdDocumentIds = [];

    /** @var int[] */
    private array $createdLibrarianIds = [];

    /** @var int[] */
    private array $createdLibraryIds = [];

    /** @var int[] */
    private array $createdUniversityIds = [];

    protected function tearDown(): void
    {
        DocumentLibraryApproval::whereIn('approval_id', $this->createdApprovalIds)->delete();
        ReceivingDocument::whereIn('receiving_document_id', $this->createdDocumentIds)->delete();
        Librarian::whereIn('librarian_id', $this->createdLibrarianIds)->delete();
        Library::whereIn('library_id', $this->createdLibraryIds)->delete();
        University::whereIn('university_id', $this->createdUniversityIds)->delete();

        parent::tearDown();
    }

    /**
     * An in-scope library for the admin account. The seed ships library 1
     * (faculty-scoped), but the dev database may have edited it — take the
     * first library in the admin's scope rather than a hardcoded id.
     */
    private function inScopeLibraryId(): int
    {
        $library = Library::where(function ($query) {
            $query->whereNotNull('faculty_id')->orWhereNotNull('university_id');
        })->first();

        if ($library === null) {
            $this->fail('No library exists to attach document approvals to');
        }

        return $library->library_id;
    }

    public function test_librarian_can_be_changed_while_pending(): void
    {
        $token = $this->login();
        $approval = $this->makeApproval('pending', $this->inScopeLibraryId(), 1);
        $librarian = $this->makeLibrarian();

        $this->withToken($token)->putJson('/api/document-approvals/'.$approval->approval_id, [
            'librarian_id' => $librarian->librarian_id,
        ])->assertOk();

        $this->assertDatabaseHas('document_library_approvals', [
            'approval_id' => $approval->approval_id,
            'librarian_id' => $librarian->librarian_id,
        ]);
    }

    public function test_library_and_librarian_cannot_be_changed_after_finalization(): void
    {
        $token = $this->login();
        $approval = $this->makeApproval('approved', $this->inScopeLibraryId(), 1);
        $librarian = $this->makeLibrarian();

        $this->withToken($token)->putJson('/api/document-approvals/'.$approval->approval_id, [
            'librarian_id' => $librarian->librarian_id,
        ])->assertStatus(409)
            ->assertJsonPath('message', 'errors.approval_already_finalized_cannot_change_library');
    }

    public function test_library_change_to_an_out_of_scope_library_is_rejected(): void
    {
        $token = $this->login();
        $approval = $this->makeApproval('pending', $this->inScopeLibraryId(), 1);

        $university = University::create(['university_name' => 'Other University '.uniqid()]);
        $this->createdUniversityIds[] = $university->university_id;
        $library = Library::create([
            'library_name' => 'Other Library '.uniqid(),
            'library_type' => 'university',
            'university_id' => $university->university_id,
        ]);
        $this->createdLibraryIds[] = $library->library_id;

        $this->withToken($token)->putJson('/api/document-approvals/'.$approval->approval_id, [
            'library_id' => $library->library_id,
        ])->assertStatus(403)
            ->assertJsonPath('message', 'errors.library_outside_your_organizational_scope');
    }

    public function test_status_remarks_and_date_stay_editable_after_finalization(): void
    {
        $token = $this->login();
        $approval = $this->makeApproval('approved', $this->inScopeLibraryId(), 1);

        $this->withToken($token)->putJson('/api/document-approvals/'.$approval->approval_id, [
            'remarks' => 're-checked',
        ])->assertOk();

        $this->assertDatabaseHas('document_library_approvals', [
            'approval_id' => $approval->approval_id,
            'remarks' => 're-checked',
        ]);
    }

    private function login(): string
    {
        $response = $this->postJson('/api/auth/login', ['username' => 'admin', 'password' => 'admin123']);
        $response->assertOk();

        return $response->json('data.token');
    }

    private function makeDocument(): ReceivingDocument
    {
        $document = ReceivingDocument::create([
            'student_program_id' => 1,
            'received_date' => now()->toDateString(),
        ]);
        $this->createdDocumentIds[] = $document->receiving_document_id;

        return $document;
    }

    private function makeApproval(string $status, int $libraryId, int $librarianId): DocumentLibraryApproval
    {
        $approval = DocumentLibraryApproval::create([
            'receiving_document_id' => $this->makeDocument()->receiving_document_id,
            'library_id' => $libraryId,
            'librarian_id' => $librarianId,
            'status' => $status,
        ]);
        $this->createdApprovalIds[] = $approval->approval_id;

        return $approval;
    }

    private function makeLibrarian(): Librarian
    {
        $librarian = Librarian::create([
            'librarian_name' => 'Test Librarian '.now()->timestamp,
            'library_id' => $this->inScopeLibraryId(),
        ]);
        $this->createdLibrarianIds[] = $librarian->librarian_id;

        return $librarian;
    }
}
