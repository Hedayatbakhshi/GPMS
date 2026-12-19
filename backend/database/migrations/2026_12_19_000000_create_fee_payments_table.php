<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Fee payments — the ledger behind fees.amount_paid.
 *
 * Every payment a student makes against a fee record is a row here, so the
 * paid amount has a history (when, how much, by which method, who recorded
 * it) instead of being a single number that can be overwritten. The fee's
 * amount_paid / remaining_balance are recomputed from this ledger.
 *
 * Existing fee rows keep their amount_paid: each one becomes a single
 * "opening balance" payment so the ledger always sums to the stored figure.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('fee_payments', function (Blueprint $table) {
            $table->increments('payment_id');
            $table->unsignedInteger('fee_id');
            $table->decimal('amount', 12, 2);
            $table->date('paid_at');
            $table->string('method', 20)->nullable();
            $table->string('reference', 100)->nullable();
            $table->string('notes', 255)->nullable();
            $table->unsignedInteger('recorded_by')->nullable();
            $table->timestamps();

            $table->foreign('fee_id', 'fk_fee_payments_fee')
                ->references('fee_id')->on('fees')
                ->cascadeOnDelete()
                ->cascadeOnUpdate();

            $table->foreign('recorded_by', 'fk_fee_payments_user')
                ->references('user_id')->on('users')
                ->nullOnDelete()
                ->cascadeOnUpdate();
        });

        // Adopt existing balances into the ledger, so amount_paid is always
        // the sum of the payments from this point on.
        $fees = DB::table('fees')
            ->where('amount_paid', '>', 0)
            ->orderBy('fee_id')
            ->get(['fee_id', 'amount_paid', 'created_at']);

        foreach ($fees as $fee) {
            DB::table('fee_payments')->insert([
                'fee_id'      => $fee->fee_id,
                'amount'      => $fee->amount_paid,
                'paid_at'     => $fee->created_at ? substr((string) $fee->created_at, 0, 10) : now()->toDateString(),
                'method'      => null,
                'reference'   => null,
                'notes'       => 'Opening balance',
                'recorded_by' => null,
                'created_at'  => now(),
                'updated_at'  => now(),
            ]);
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('fee_payments');
    }
};
