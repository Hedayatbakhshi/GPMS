<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * Fees — the money side of a student program, one record per program.
 *
 * remaining_balance is derived (total_amount - amount_paid) and kept in sync
 * by FeeController / FeePaymentController, so the stored figure can never
 * drift from the two amounts it is computed from. amount_paid itself is the
 * sum of the payment ledger (fee_payments); Fee::recalculate() refreshes both
 * columns whenever a payment is recorded or removed.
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

    public function payments(): HasMany
    {
        return $this->hasMany(FeePayment::class, 'fee_id');
    }

    /**
     * Re-derive amount_paid from the payment ledger and refresh the balance.
     * Callers hold a row lock on the fee inside a transaction when recording
     * or removing a payment, so concurrent payments cannot overpay.
     */
    public function recalculate(): void
    {
        $paid = round((float) $this->payments()->sum('amount'), 2);

        $this->update([
            'amount_paid'       => $paid,
            'remaining_balance' => round((float) $this->total_amount - $paid, 2),
        ]);
    }
}
