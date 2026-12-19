<?php

namespace Tests\Feature;

use App\Models\Fee;
use App\Models\FeePayment;
use App\Models\StudentProgram;
use Tests\TestCase as BaseTestCase;

/**
 * Fees + payment ledger tests.
 *
 * Covers the ledger contract: amount_paid/remaining_balance always equal the
 * sum of recorded payments, overpayment is rejected, the summary totals and
 * status filter match the list, and permissions/scope are enforced.
 */
class FeesTest extends BaseTestCase
{
    private function login(string $username, string $password): string
    {
        $response = $this->postJson('/api/auth/login', compact('username', 'password'));

        $response->assertOk();

        return $response->json('data.token');
    }

    private function createFee(string $token, float $total, float $initialPaid = 0): int
    {
        $program = StudentProgram::query()->firstOrFail();

        $response = $this->withToken($token)->postJson('/api/fees', [
            'student_program_id' => $program->student_program_id,
            'total_amount'       => $total,
            'amount_paid'        => $initialPaid,
        ]);

        $response->assertCreated();
        $this->assertTrue($response->json('success'));

        return (int) $response->json('data.id');
    }

    public function test_fee_create_with_initial_payment_creates_ledger_entry_and_balance(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($token, 1000, 250);

        $fee = Fee::findOrFail($feeId);
        $this->assertEquals(250.00, (float) $fee->amount_paid);
        $this->assertEquals(750.00, (float) $fee->remaining_balance);
        $this->assertCount(1, $fee->payments);
    }

    public function test_duplicate_fee_for_same_student_program_is_rejected(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $this->createFee($token, 1000, 0);

        $program = StudentProgram::query()->firstOrFail();

        $this->withToken($token)->postJson('/api/fees', [
            'student_program_id' => $program->student_program_id,
            'total_amount'       => 500,
        ])->assertStatus(409);
    }

    public function test_recording_payments_updates_paid_and_balance_and_rejects_overpayment(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($token, 1000, 0);

        // Partial payment.
        $this->withToken($token)->postJson("/api/fees/{$feeId}/payments", [
            'amount'    => 400,
            'paid_at'   => '2026-12-19',
            'method'    => 'cash',
            'reference' => 'RCPT-1',
        ])->assertCreated();

        $fee = Fee::findOrFail($feeId);
        $this->assertEquals(400.00, (float) $fee->amount_paid);
        $this->assertEquals(600.00, (float) $fee->remaining_balance);

        // Overpayment is rejected and nothing is written.
        $this->withToken($token)->postJson("/api/fees/{$feeId}/payments", [
            'amount'  => 600.01,
            'paid_at' => '2026-12-19',
        ])->assertStatus(422);

        $this->assertEquals(1, FeePayment::where('fee_id', $feeId)->count());

        // Pay the rest.
        $this->withToken($token)->postJson("/api/fees/{$feeId}/payments", [
            'amount'  => 600,
            'paid_at' => '2026-12-20',
            'method'  => 'bank_transfer',
        ])->assertCreated();

        $fee->refresh();
        $this->assertEquals(1000.00, (float) $fee->amount_paid);
        $this->assertEquals(0.00, (float) $fee->remaining_balance);

        // Deleting the last payment re-derives the balance.
        $paymentId = (int) FeePayment::where('fee_id', $feeId)->orderByDesc('payment_id')->value('payment_id');
        $this->withToken($token)->deleteJson("/api/fees/{$feeId}/payments/{$paymentId}")->assertOk();

        $fee->refresh();
        $this->assertEquals(400.00, (float) $fee->amount_paid);
        $this->assertEquals(600.00, (float) $fee->remaining_balance);
    }

    public function test_payment_must_be_positive(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($token, 500, 0);

        $this->withToken($token)->postJson("/api/fees/{$feeId}/payments", [
            'amount'  => 0,
            'paid_at' => '2026-12-19',
        ])->assertStatus(422);
    }

    public function test_payment_cannot_be_deleted_through_a_different_fee(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($token, 500, 100);
        $paymentId = (int) FeePayment::where('fee_id', $feeId)->value('payment_id');

        // A fee id that does not exist → 404 route binding, not a delete.
        $this->withToken($token)->deleteJson("/api/fees/999999/payments/{$paymentId}")->assertStatus(404);
        $this->assertDatabaseHas('fee_payments', ['payment_id' => $paymentId]);
    }

    public function test_amount_paid_cannot_be_changed_directly_and_total_cannot_drop_below_paid(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($token, 1000, 300);

        // Direct edit of amount_paid is rejected — it belongs to the ledger.
        $this->withToken($token)->putJson("/api/fees/{$feeId}", [
            'total_amount' => 1000,
            'amount_paid'  => 100,
        ])->assertStatus(422);

        // Total below what is already paid is rejected.
        $this->withToken($token)->putJson("/api/fees/{$feeId}", [
            'total_amount' => 200,
        ])->assertStatus(422);

        // Updating the total recomputes the balance from the ledger.
        $this->withToken($token)->putJson("/api/fees/{$feeId}", [
            'total_amount' => 1200,
        ])->assertOk();

        $fee = Fee::findOrFail($feeId);
        $this->assertEquals(1200.00, (float) $fee->total_amount);
        $this->assertEquals(300.00, (float) $fee->amount_paid);
        $this->assertEquals(900.00, (float) $fee->remaining_balance);
    }

    public function test_summary_totals_and_status_filter_match_the_fees(): void
    {
        $token = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($token, 1000, 250);

        $summary = $this->withToken($token)->getJson('/api/fees/summary')->assertOk();
        $this->assertEquals(1, $summary->json('data.total_records'));
        $this->assertEquals(1000, $summary->json('data.total_expected'));
        $this->assertEquals(250, $summary->json('data.total_collected'));
        $this->assertEquals(750, $summary->json('data.total_outstanding'));
        $this->assertEquals(1, $summary->json('data.partial_records'));
        $this->assertEquals(0, $summary->json('data.paid_records'));
        $this->assertEquals(0, $summary->json('data.unpaid_records'));

        $partial = $this->withToken($token)->getJson('/api/fees?status=partial')->assertOk();
        $this->assertEquals(1, $partial->json('data.total'));
        $this->assertEquals($feeId, $partial->json('data.data.0.fee_id'));

        $this->withToken($token)->getJson('/api/fees?status=paid')->assertOk()
            ->assertJsonPath('data.total', 0);
        $this->withToken($token)->getJson('/api/fees?status=unpaid')->assertOk()
            ->assertJsonPath('data.total', 0);

        // Server-side sorting is accepted and keeps the list intact.
        $sorted = $this->withToken($token)->getJson('/api/fees?sort_by=remaining_balance&sort_dir=desc')->assertOk();
        $this->assertEquals($feeId, $sorted->json('data.data.0.fee_id'));

        // list includes payments count
        $this->assertEquals(1, $sorted->json('data.data.0.payments_count'));
    }

    public function test_payment_endpoints_enforce_permissions(): void
    {
        $admin = $this->login('superadmin', 'admin123');
        $feeId = $this->createFee($admin, 500, 100);
        $paymentId = (int) FeePayment::where('fee_id', $feeId)->value('payment_id');

        // Supervisor teacher has fee.view only — can read payments, cannot record.
        $teacher = $this->login('teacher01', '123456');
        app('auth')->forgetGuards();

        $this->withToken($teacher)->getJson("/api/fees/{$feeId}/payments")->assertOk();
        $this->withToken($teacher)->postJson("/api/fees/{$feeId}/payments", [
            'amount'  => 50,
            'paid_at' => '2026-12-19',
        ])->assertStatus(403);
        $this->withToken($teacher)->deleteJson("/api/fees/{$feeId}/payments/{$paymentId}")->assertStatus(403);
    }
}
