<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A single payment against a fee record (the fee ledger).
 *
 * The fee's amount_paid and remaining_balance are derived from these rows by
 * Fee::recalculate(), so the paid total always has a matching history.
 */
class FeePayment extends Model
{
    protected $table = 'fee_payments';

    protected $primaryKey = 'payment_id';

    protected $fillable = [
        'fee_id',
        'amount',
        'paid_at',
        'method',
        'reference',
        'notes',
        'recorded_by',
    ];

    protected function casts(): array
    {
        return [
            'amount'  => 'decimal:2',
            'paid_at' => 'date:Y-m-d',
        ];
    }

    public function fee(): BelongsTo
    {
        return $this->belongsTo(Fee::class, 'fee_id');
    }

    public function recordedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'recorded_by', 'user_id');
    }
}
