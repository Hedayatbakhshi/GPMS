<?php

namespace App\Http\Controllers;

use App\Models\Fee;
use App\Models\FeePayment;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Fees — one record per student program (1:1).
 *
 * The office records what the program costs; payments are recorded against
 * the fee in the fee_payments ledger (FeePaymentController). amount_paid is
 * the sum of that ledger and remaining_balance = total_amount - amount_paid,
 * both recomputed here / by Fee::recalculate() so stored figures can never
 * drift from the payments they come from.
 */
class FeeController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $query = Fee::query()
            ->whereHas('studentProgram', function ($q) use ($request) {
                OrgScopeService::scopeStudentProgramQuery($q, $request->user());
            })
            ->with(['studentProgram.student', 'studentProgram.degree', 'studentProgram.department'])
            ->withCount('payments');

        $this->applySearch($query, $request);
        $this->applyStatusFilter($query, $request);

        $sortable = ['total_amount', 'amount_paid', 'remaining_balance', 'created_at', 'updated_at'];
        $sortBy = (string) $request->input('sort_by', '');
        $sortDir = strtolower((string) $request->input('sort_dir', 'asc')) === 'desc' ? 'desc' : 'asc';
        if (in_array($sortBy, $sortable, true)) {
            $query->orderBy($sortBy, $sortDir);
        } else {
            $query->orderByDesc('created_at');
        }

        return $this->success(
            $query->paginate((int) $request->input('per_page', 15)),
            'Fees retrieved'
        );
    }

    /**
     * Totals for the fee overview cards, scoped to the user's organization
     * and narrowed by the same search term as the list (status/sort do not
     * change the overall expected / collected / outstanding figures).
     */
    public function summary(Request $request): JsonResponse
    {
        $query = Fee::query()
            ->whereHas('studentProgram', function ($q) use ($request) {
                OrgScopeService::scopeStudentProgramQuery($q, $request->user());
            });

        $this->applySearch($query, $request);

        $row = $query->selectRaw(
            'COUNT(*) as total_records,
             COALESCE(SUM(total_amount), 0) as total_expected,
             COALESCE(SUM(amount_paid), 0) as total_collected,
             COALESCE(SUM(remaining_balance), 0) as total_outstanding,
             COALESCE(SUM(CASE WHEN remaining_balance <= 0 THEN 1 ELSE 0 END), 0) as paid_records,
             COALESCE(SUM(CASE WHEN amount_paid > 0 AND remaining_balance > 0 THEN 1 ELSE 0 END), 0) as partial_records,
             COALESCE(SUM(CASE WHEN amount_paid <= 0 THEN 1 ELSE 0 END), 0) as unpaid_records'
        )->first();

        return $this->success([
            'total_records'     => (int) ($row->total_records ?? 0),
            'total_expected'    => (float) ($row->total_expected ?? 0),
            'total_collected'   => (float) ($row->total_collected ?? 0),
            'total_outstanding' => (float) ($row->total_outstanding ?? 0),
            'paid_records'      => (int) ($row->paid_records ?? 0),
            'partial_records'   => (int) ($row->partial_records ?? 0),
            'unpaid_records'    => (int) ($row->unpaid_records ?? 0),
        ], 'Fee summary retrieved');
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'total_amount'       => ['required', 'numeric', 'min:0', 'max:9999999999.99'],
            'amount_paid'        => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
        ]);

        if (! $this->programInScope($request->user(), (int) $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $total = round((float) $data['total_amount'], 2);
        $paid  = round((float) ($data['amount_paid'] ?? 0), 2);

        if ($paid > $total) {
            return $this->error('errors.amount_paid_cannot_exceed_the_total_amount', [], 422);
        }

        try {
            $fee = DB::transaction(function () use ($data, $request, $total, $paid) {
                $fee = Fee::create([
                    'student_program_id' => $data['student_program_id'],
                    'total_amount'       => $total,
                    'amount_paid'        => $paid,
                    'remaining_balance'  => round($total - $paid, 2),
                ]);

                // An initial payment on creation is still an entry in the
                // ledger, so the paid amount always has a history.
                if ($paid > 0) {
                    FeePayment::create([
                        'fee_id'      => $fee->fee_id,
                        'amount'      => $paid,
                        'paid_at'     => now()->toDateString(),
                        'method'      => null,
                        'reference'   => null,
                        'notes'       => 'Initial payment',
                        'recorded_by' => $request->user()->user_id,
                    ]);
                }

                return $fee;
            });
        } catch (QueryException $e) {
            if ($e->getCode() === '23000') {
                return $this->error('errors.a_fee_record_already_exists_for_this_student_program', [], 409);
            }
            throw $e;
        }

        ActivityLogger::log($request->user(), 'fee.create', "fee:{$fee->fee_id}", 'Created fee record');

        return $this->success(['id' => $fee->fee_id], 'Fee record created', 201);
    }

    public function show(Request $request, Fee $fee): JsonResponse
    {
        if (! $this->feeInScope($request->user(), $fee)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        return $this->success(
            $fee->load([
                'studentProgram.student',
                'studentProgram.degree',
                'studentProgram.department',
                'payments.recordedBy',
            ]),
            'Fee record retrieved'
        );
    }

    public function update(Request $request, Fee $fee): JsonResponse
    {
        if (! $this->feeInScope($request->user(), $fee)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $data = $request->validate([
            'total_amount' => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
        ]);

        // amount_paid belongs to the payment ledger now. Reject a direct
        // change so paid money can never disappear without a payment record
        // being removed (identical value is harmless, e.g. older clients).
        if ($request->has('amount_paid')
            && round((float) $request->input('amount_paid'), 2) !== round((float) $fee->amount_paid, 2)) {
            return $this->error('errors.amount_paid_is_managed_by_payments', [], 422);
        }

        $total = round((float) ($data['total_amount'] ?? $fee->total_amount), 2);
        $paid  = round((float) $fee->amount_paid, 2);

        if ($paid > $total) {
            return $this->error('errors.total_amount_cannot_be_less_than_the_amount_paid', [], 422);
        }

        $fee->update([
            'total_amount'      => $total,
            'remaining_balance' => round($total - $paid, 2),
        ]);

        ActivityLogger::log($request->user(), 'fee.update', "fee:{$fee->fee_id}", 'Updated fee record');

        return $this->success(['id' => $fee->fee_id], 'Fee record updated');
    }

    public function destroy(Request $request, Fee $fee): JsonResponse
    {
        if (! $this->feeInScope($request->user(), $fee)) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        $fee->delete();

        ActivityLogger::log($request->user(), 'fee.delete', "fee:{$fee->fee_id}", 'Deleted fee record');

        return $this->success([], 'Fee record deleted');
    }

    private function applySearch(Builder $query, Request $request): void
    {
        if (! $request->filled('search')) {
            return;
        }

        $term = (string) $request->input('search');
        $escaped = $this->escapeLike($term);

        $query->whereHas('studentProgram.student', function ($q) use ($escaped) {
            $q->where('name', 'like', '%'.$escaped.'%')
                ->orWhere('registration_number', 'like', '%'.$escaped.'%');
        });
    }

    private function applyStatusFilter(Builder $query, Request $request): void
    {
        $status = $request->input('status');

        if ($status === 'paid') {
            $query->where('remaining_balance', '<=', 0);
        } elseif ($status === 'partial') {
            $query->where('amount_paid', '>', 0)->where('remaining_balance', '>', 0);
        } elseif ($status === 'unpaid') {
            $query->where('amount_paid', '<=', 0);
        }
    }

    private function programInScope(User $user, int $studentProgramId): bool
    {
        $program = StudentProgram::find($studentProgramId);

        return $program !== null && OrgScopeService::canAccessStudentProgram($user, $program);
    }

    private function feeInScope(User $user, Fee $fee): bool
    {
        return $this->programInScope($user, (int) $fee->student_program_id);
    }
}
