<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/**
 * Editable template for the printable تعهد نامه (Declaration of
 * Commitment) document. A single row holds the pledge title, conditions,
 * signature lines and note; the print builder falls back to the Word
 * template's verbatim text when the row has not been customized yet.
 */
class CommitmentDocument extends Model
{
    protected $primaryKey = 'commitment_document_id';

    public $timestamps = true;

    protected $fillable = [
        'title',
        'clauses',
        'ending',
        'sig_line_1',
        'sig_line_2',
        'sig_date',
        'note_title',
        'note_body',
    ];

    protected $casts = [
        'clauses' => 'array',
    ];
}