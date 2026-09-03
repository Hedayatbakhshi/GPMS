<?php

namespace App\Http\Controllers;

use App\Models\CommitmentDocument;
use App\Services\ActivityLogger;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * The editable تعهد نامه print document template. One global row (id 1):
 * the pledge title, conditions (clauses), signature lines and note that the
 * print builder uses. An empty payload means "still using the Word
 * template's default text" — the frontend fills the blanks from the docx
 * defaults until the office customizes them here.
 */
class CommitmentDocumentController extends Controller
{
    use ApiResponse;

    public function show(): JsonResponse
    {
        return $this->success(
            CommitmentDocument::query()->first() ?? (object) [],
            'Commitment document retrieved'
        );
    }

    public function update(Request $request): JsonResponse
    {
        $data = $request->validate([
            'title'      => ['nullable', 'string', 'max:2000'],
            'clauses'    => ['nullable', 'array', 'max:50'],
            'clauses.*'  => ['nullable', 'string', 'max:2000'],
            'ending'     => ['nullable', 'string', 'max:1000'],
            'sig_line_1' => ['nullable', 'string', 'max:2000'],
            'sig_line_2' => ['nullable', 'string', 'max:2000'],
            'sig_date'   => ['nullable', 'string', 'max:1000'],
            'note_title' => ['nullable', 'string', 'max:500'],
            'note_body'  => ['nullable', 'string', 'max:2000'],
        ]);

        $document = CommitmentDocument::query()->firstOrNew([]);
        $document->fill($data);
        $document->save();

        ActivityLogger::log($request->user(), 'commitment.manage', "commitment_document:{$document->commitment_document_id}", 'Updated the تعهد نامه print document template');

        return $this->success($document, 'Commitment document updated');
    }
}