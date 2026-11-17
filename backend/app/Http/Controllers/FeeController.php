<?php

namespace App\Http\Controllers;

use App\Models\Fee;
use App\Models\StudentProgram;
use App\Models\User;
use App\Services\ActivityLogger;
use App\Services\OrgScopeService;
use App\Traits\ApiResponse;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Fees — one record per student program (1:1).
 *
 * The office records what the program costs and what the student has paid;
 * remaining_balance is computed here (total_amount - amount_paid) so the
 * stored figure always matches the two amounts, and the unique key on
 * student_program_id rejects a second fee record for the same program.
 */
class FeeController extends Controller
{
    use ApiResponse;

    public function index(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Fee::query()
            ->whereHas('studentProgram', function ($q) use ($user) {
                OrgScopeService::scopeStudentProgramQuery($q, $user);
            })
            ->with(['studentProgram.student', 'studentProgram.degree', 'studentProgram.department']);

        if ($request->filled('search')) {
            $term = $request->input('search');
            $query->whereHas('studentProgram.student', function ($q) use ($term) {
                $q->where('name', 'like', '%'.$this->escapeLike($term).'%')
                    ->orWhere('registration_number', 'like', '%'.$this->escapeLike($term).'%');
            });
        }

        return $this->success(
            $query->orderByDesc('created_at')->paginate((int) $request->input('per_page', 15)),
            'Fees retrieved'
        );
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'student_program_id' => ['required', 'integer', 'exists:student_programs,student_program_id'],
            'total_amount'       => ['required', 'numeric', 'min:0', 'max:9999999999.99'],
            'amount_paid'        => ['required', 'numeric', 'min:0', 'max:9999999999.99'],
        ]);

        if (! $this->programInScope($request->user(), (int) $data['student_program_id'])) {
            return $this->error('errors.student_program_outside_your_organizational_scope', [], 403);
        }

        if ((float) $data['amount_paid'] > (float) $data['total_amount']) {
            return $this->error('errors.amount_paid_cannot_exceed_the_total_amount', [], 422);
        }

        $data['remaining_balance'] = round((float) $data['total_amount'] - (float) $data['amount_paid'], 2);

        try {
            $fee = Fee::create($data);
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
            $fee->load(['studentProgram.student', 'studentProgram.degree', 'studentProgram.department']),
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
            'amount_paid'  => ['sometimes', 'numeric', 'min:0', 'max:9999999999.99'],
        ]);

        $total = (float) ($data['total_amount'] ?? $fee->total_amount);
        $paid  = (float) ($data['amount_paid'] ?? $fee->amount_paid);

        if ($paid > $total) {
            return $this->error('errors.amount_paid_cannot_exceed_the_total_amount', [], 422);
        }

        $fee->update([
            'total_amount'      => $total,
            'amount_paid'       => $paid,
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
