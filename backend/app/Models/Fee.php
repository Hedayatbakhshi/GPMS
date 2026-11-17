<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Fees — the money side of a student program, one record per program.
 *
 * remaining_balance is derived (total_amount - amount_paid) and kept in sync
 * by the controller, so the stored figure can never drift from the two
 * amounts it is computed from.
 */
class Fee extends Model
{
    protected $table = 'fees';

    protected $primaryKey = 'fee_id';

    protected $fillable = [
        'student_program_id',
        'total_amount',
        'amount_paid',
        'remaining_balance',
    ];

    protected function casts(): array
    {
        return [
            'total_amount'      => 'decimal:2',
            'amount_paid'       => 'decimal:2',
            'remaining_balance' => 'decimal:2',
        ];
    }

    public function studentProgram(): BelongsTo
    {
        return $this->belongsTo(StudentProgram::class, 'student_program_id');
    }
}
