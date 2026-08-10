<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DocumentLibraryApproval extends Model
{
    protected $table = 'document_library_approvals';

    protected $primaryKey = 'approval_id';

    protected $fillable = [
        'receiving_document_id',
        'library_id',
        'librarian_id',
        'approval_date',
        'status',
        'remarks',
    ];

    protected function casts(): array
    {
        return [
            'approval_date' => 'date',
        ];
    }

    public function receivingDocument(): BelongsTo
    {
        return $this->belongsTo(ReceivingDocument::class, 'receiving_document_id');
    }

    public function library(): BelongsTo
    {
        return $this->belongsTo(Library::class, 'library_id');
    }

    public function librarian(): BelongsTo
    {
        return $this->belongsTo(Librarian::class, 'librarian_id');
    }
}
