<?php

namespace App\Http\Controllers;

use App\Models\Fee;
use App\Models\FeePayment;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Fee payments — the ledger behind fees.amount_paid.
 *
 * Payments are recorded against one fee (nested under /fees/{fee}/payments)
 * and may not exceed what is still owed. Every write holds a row lock on the
 * fee inside a transaction and then calls Fee::recalculate(), so the fee's
 * amount_paid / remaining_balance always equal the sum of its payments and
 * two concurrent cashiers cannot both spend the same remaining balance.
 */
class FeePaymentController extends Controller
{
    use ApiResponse;

    public function index(Request $request, Fee $fee): JsonResponse
    {
        if (! $this->feeInScope($request->user(), $fee)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $fee->payments()
                ->with('recordedBy')
                ->orderByDesc('paid_at')
                ->orderByDesc('payment_id')
                ->get(),
            'Fee payments retrieved'
        );
    }

    public function store(Request $request, Fee $fee): JsonResponse
    {
        if (! $this->feeInScope($request->user(), $fee)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'amount'    => ['required', 'numeric', 'min:0.01', 'max:9999999999.99'],
            'paid_at'   => ['required', 'date'],
            'method'    => ['nullable', Rule::in(['cash', 'bank_transfer', 'card', 'other'])],
            'reference' => ['nullable', 'string', 'max:100'],
            'notes'     => ['nullable', 'string', 'max:255'],
        ]);

        $payment = DB::transaction(function () use ($fee, $request, $data) {
            /** @var Fee $locked */
            $locked = Fee::query()->lockForUpdate()->findOrFail($fee->fee_id);
            $amount = round((float) $data['amount'], 2);

            if ($amount > round((float) $locked->remaining_balance, 2)) {
                return null;
            }

            $payment = FeePayment::create([
                'fee_id'      => $locked->fee_id,
                'amount'      => $amount,
                'paid_at'     => $data['paid_at'],
                'method'      => $data['method'] ?? null,
                'reference'   => isset($data['reference']) ? trim((string) $data['reference']) : null,
                'notes'       => isset($data['notes']) ? trim((string) $data['notes']) : null,
                'recorded_by' => $request->user()->user_id,
            ]);

            $locked->recalculate();

            return $payment;
        });

        if ($payment === null) {
            return $this->error('errors.payment_exceeds_the_remaining_balance', [], 422);
        }

        ActivityLogger::log($request->user(), 'fee.payment', "fee:{$fee->fee_id}", 'Recorded fee payment');

        return $this->success(['id' => $payment->payment_id], 'Fee payment recorded', 201);
    }

    public function destroy(Request $request, Fee $fee, FeePayment $payment): JsonResponse
    {
        if (! $this->feeInScope($request->user(), $fee)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        if ((int) $payment->fee_id !== (int) $fee->fee_id) {
            return $this->error('errors.payment_not_found', [], 404);
        }

        DB::transaction(function () use ($fee, $payment) {
            $locked = Fee::query()->lockForUpdate()->findOrFail($fee->fee_id);
            $payment->delete();
            $locked->recalculate();
        });

        ActivityLogger::log($request->user(), 'fee.payment-delete', "fee:{$fee->fee_id}", 'Deleted fee payment');

        return $this->success([], 'Fee payment deleted');
    }

    private function feeInScope(User $user, Fee $fee): bool
    {
        $program = StudentProgram::find($fee->student_program_id);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }
}
