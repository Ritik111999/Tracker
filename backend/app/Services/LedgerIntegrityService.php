<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\FundTransaction;
use App\Models\Settlement;
use App\Models\Trip;
use App\Models\TripFund;

/**
 * Read-only consistency audit of the double-entry style ledger. It is used by
 * the `goasplit:audit-ledger` command and can be called after data imports.
 */
class LedgerIntegrityService
{
    public function __construct(
        private BalanceService $balances,
        private FundService $funds,
    ) {}

    /** @return array<string, mixed> */
    public function auditTrip(Trip $trip): array
    {
        $issues = [];

        $expenses = $trip->expenses()
            ->recorded()
            ->with(['payers', 'splits', 'refunds'])
            ->get();

        foreach ($expenses as $expense) {
            $payerTotal = (int) $expense->payers->sum('amount_minor');
            $memberPaid = (int) $expense->payers->where('payer_type', 'member')->sum('amount_minor');
            $fundPaid = (int) $expense->payers->where('payer_type', 'fund')->sum('amount_minor');
            $splitTotal = (int) $expense->splits->sum('amount_minor');
            $ledgerTotal = (int) $expense->splits->sum('ledger_share_minor');
            $fundShareTotal = (int) $expense->splits->sum('fund_share_minor');

            if ($payerTotal !== (int) $expense->base_amount_minor) {
                $issues[] = $this->issue('expense_payers_mismatch', $expense->id, [
                    'payers_minor' => $payerTotal,
                    'base_amount_minor' => (int) $expense->base_amount_minor,
                ]);
            }
            if ($splitTotal !== (int) $expense->base_amount_minor) {
                $issues[] = $this->issue('expense_splits_mismatch', $expense->id, [
                    'splits_minor' => $splitTotal,
                    'base_amount_minor' => (int) $expense->base_amount_minor,
                ]);
            }
            if ($memberPaid + $fundPaid !== $payerTotal) {
                $issues[] = $this->issue('expense_payer_types_mismatch', $expense->id);
            }
            if ($ledgerTotal !== $memberPaid) {
                $issues[] = $this->issue('expense_ledger_shares_mismatch', $expense->id, [
                    'ledger_minor' => $ledgerTotal,
                    'member_paid_minor' => $memberPaid,
                ]);
            }
            if ($fundShareTotal !== $fundPaid) {
                $issues[] = $this->issue('expense_fund_shares_mismatch', $expense->id, [
                    'fund_shares_minor' => $fundShareTotal,
                    'fund_paid_minor' => $fundPaid,
                ]);
            }

            foreach ($expense->splits as $split) {
                if ((int) $split->ledger_share_minor + (int) $split->fund_share_minor !== (int) $split->amount_minor) {
                    $issues[] = $this->issue('split_allocation_mismatch', $expense->id, [
                        'member_id' => $split->member_id,
                    ]);
                }
                if ($split->amount_minor < 0 || $split->ledger_share_minor < 0 || $split->fund_share_minor < 0) {
                    $issues[] = $this->issue('negative_split', $expense->id, ['member_id' => $split->member_id]);
                }
            }

            $refunded = (int) $expense->refunds->where('status', 'recorded')->sum('amount_minor');
            if ($refunded > (int) $expense->base_amount_minor) {
                $issues[] = $this->issue('refund_exceeds_expense', $expense->id, [
                    'refunded_minor' => $refunded,
                ]);
            }
        }

        if ($trip->fund) {
            $issues = array_merge($issues, $this->auditFund($trip, $trip->fund));
        }

        $settlements = $trip->settlements()
            ->where('status', Settlement::STATUS_CONFIRMED)
            ->get();
        foreach ($settlements as $settlement) {
            if ($settlement->from_member_id === $settlement->to_member_id) {
                $issues[] = $this->issue('settlement_self_payment', null, ['settlement_id' => $settlement->id]);
            }
            if ($settlement->amount_minor <= 0) {
                $issues[] = $this->issue('settlement_non_positive', null, ['settlement_id' => $settlement->id]);
            }
        }

        $balances = $this->balances->balances($trip);
        if ($balances['totals']['net_sum_minor'] !== 0) {
            $issues[] = $this->issue('balance_not_zero_sum', null, [
                'net_sum_minor' => $balances['totals']['net_sum_minor'],
            ]);
        }

        return [
            'trip_id' => $trip->id,
            'trip_uuid' => $trip->uuid,
            'checked_expenses' => $expenses->count(),
            'checked_settlements' => $settlements->count(),
            'checked_fund_transactions' => $trip->fund ? $trip->fund->transactions()->count() : 0,
            'balanced' => $issues === [],
            'issues' => $issues,
            'net_sum_minor' => $balances['totals']['net_sum_minor'],
            'fund_available_minor' => $trip->fund ? $this->funds->available($trip->fund) : null,
            'checked_at' => now()->toIso8601String(),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    private function auditFund(Trip $trip, TripFund $fund): array
    {
        $issues = [];

        $available = $this->funds->available($fund);
        if ($available < 0) {
            $issues[] = $this->issue('fund_negative_balance', null, [
                'available_minor' => $available,
            ]);
        }

        $positions = $this->funds->positions($fund);
        if (array_sum($positions) !== $available) {
            $issues[] = $this->issue('fund_positions_mismatch', null, [
                'positions_sum_minor' => array_sum($positions),
                'available_minor' => $available,
            ]);
        }

        $expenseTransactions = FundTransaction::query()
            ->where('trip_fund_id', $fund->id)
            ->where('type', FundTransaction::TYPE_EXPENSE)
            ->get();

        $expectedByExpense = Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->with('payers')
            ->get()
            ->mapWithKeys(fn (Expense $expense) => [
                $expense->id => (int) $expense->payers->where('payer_type', 'fund')->sum('amount_minor'),
            ])
            ->filter(fn (int $amount) => $amount > 0);

        $recordedByExpense = $expenseTransactions->mapWithKeys(fn (FundTransaction $transaction) => [
            $transaction->expense_id => (int) -$transaction->amount_minor,
        ]);

        foreach ($expectedByExpense as $expenseId => $expected) {
            if (($recordedByExpense[$expenseId] ?? 0) !== $expected) {
                $issues[] = $this->issue('fund_expense_sync_mismatch', $expenseId, [
                    'expected_minor' => $expected,
                    'recorded_minor' => $recordedByExpense[$expenseId] ?? 0,
                ]);
            }
        }

        foreach ($recordedByExpense as $expenseId => $recorded) {
            if (! $expectedByExpense->has($expenseId)) {
                $issues[] = $this->issue('orphan_fund_expense_transaction', $expenseId, [
                    'recorded_minor' => $recorded,
                ]);
            }
        }

        return $issues;
    }

    /** @param array<string, mixed> $details */
    private function issue(string $code, ?int $expenseId, array $details = []): array
    {
        return [
            'code' => $code,
            'expense_id' => $expenseId,
            'details' => $details,
        ];
    }
}
