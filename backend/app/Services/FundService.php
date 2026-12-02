<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\FundTransaction;
use App\Models\Trip;
use App\Models\TripFund;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class FundService
{
    public function __construct(
        private SplitService $splitService,
        private ActivityLogger $activity,
    ) {}

    public function ensureFund(Trip $trip, ?User $actor = null, ?int $custodianMemberId = null): TripFund
    {
        $fund = $trip->fund;
        if ($fund) {
            return $fund;
        }

        $custodian = $custodianMemberId
            ? $trip->members()->find($custodianMemberId)
            : $trip->members()->where('role', 'owner')->first();

        return TripFund::create([
            'trip_id' => $trip->id,
            'name' => 'Trip fund',
            'custodian_member_id' => $custodian?->id,
            'status' => 'active',
            'created_by' => $actor?->id ?? $trip->created_by,
        ]);
    }

    public function available(TripFund $fund): int
    {
        return (int) $fund->transactions()->sum('amount_minor');
    }

    /**
     * Current fund ownership per member, derived from transaction allocations
     * minus the fund-paid share of recorded expenses.
     *
     * @return array<int, int>
     */
    public function positions(TripFund $fund): array
    {
        $positions = [];

        $transactions = $fund->transactions()->get();
        foreach ($transactions as $transaction) {
            if ($transaction->allocations) {
                foreach ($transaction->allocations as $memberId => $amount) {
                    $positions[(int) $memberId] = ($positions[(int) $memberId] ?? 0) + (int) $amount;
                }
            } elseif ($transaction->member_id) {
                $positions[$transaction->member_id] = ($positions[$transaction->member_id] ?? 0) + $transaction->amount_minor;
            }
        }

        $fundShares = \App\Models\ExpenseSplit::query()
            ->join('expenses', 'expenses.id', '=', 'expense_splits.expense_id')
            ->where('expenses.trip_id', $fund->trip_id)
            ->where('expenses.status', Expense::STATUS_RECORDED)
            ->whereNull('expenses.deleted_at')
            ->where('expense_splits.fund_share_minor', '>', 0)
            ->selectRaw('expense_splits.member_id, SUM(expense_splits.fund_share_minor) as total')
            ->groupBy('expense_splits.member_id')
            ->pluck('total', 'member_id');

        foreach ($fundShares as $memberId => $amount) {
            $positions[(int) $memberId] = ($positions[(int) $memberId] ?? 0) - (int) $amount;
        }

        $memberIds = $fund->trip->members()->pluck('id');
        foreach ($memberIds as $memberId) {
            $positions[$memberId] ??= 0;
        }
        ksort($positions);

        return $positions;
    }

    public function contribute(Trip $trip, User $actor, TripMember $member, int $amountMinor, ?string $note = null): FundTransaction
    {
        if ($amountMinor <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Contribution must be greater than zero.']);
        }
        if (! $member->isActive() || $member->trip_id !== $trip->id) {
            throw ValidationException::withMessages(['member_id' => 'The contributing member is not active in this trip.']);
        }

        return DB::transaction(function () use ($trip, $actor, $member, $amountMinor, $note) {
            $fund = $this->ensureFund($trip, $actor);
            $transaction = FundTransaction::create([
                'trip_fund_id' => $fund->id,
                'type' => FundTransaction::TYPE_CONTRIBUTION,
                'amount_minor' => $amountMinor,
                'member_id' => $member->id,
                'allocations' => [(string) $member->id => $amountMinor],
                'note' => $note,
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'fund.contribution', $transaction, [
                'member_id' => $member->id,
                'amount_minor' => $amountMinor,
            ]);

            return $transaction;
        });
    }

    public function withdraw(Trip $trip, User $actor, int $amountMinor, ?int $memberId = null, ?string $note = null): FundTransaction
    {
        return DB::transaction(function () use ($trip, $actor, $amountMinor, $memberId, $note) {
            $fund = $this->ensureFund($trip, $actor);
            $fund = TripFund::whereKey($fund->id)->lockForUpdate()->firstOrFail();
            $available = $this->available($fund);
            if ($amountMinor <= 0 || $amountMinor > $available) {
                throw ValidationException::withMessages(['amount_minor' => 'Withdrawal exceeds the available trip fund balance.']);
            }

            $memberId ??= $fund->custodian_member_id;
            $member = $trip->members()->find($memberId);
            if (! $member) {
                throw ValidationException::withMessages(['member_id' => 'Choose a valid fund custodian.']);
            }

            $positions = $this->positions($fund);
            if (($positions[$member->id] ?? 0) < $amountMinor) {
                throw ValidationException::withMessages(['member_id' => 'This member does not own enough of the remaining fund.']);
            }

            $transaction = FundTransaction::create([
                'trip_fund_id' => $fund->id,
                'type' => FundTransaction::TYPE_WITHDRAWAL,
                'amount_minor' => -$amountMinor,
                'member_id' => $member->id,
                'allocations' => [(string) $member->id => -$amountMinor],
                'note' => $note,
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'fund.withdrawal', $transaction, [
                'member_id' => $member->id,
                'amount_minor' => $amountMinor,
            ]);

            return $transaction;
        });
    }

    /**
     * Refund remaining fund ownership to members.
     *
     * @param  array<int, int>  $allocations positive amounts keyed by member id
     */
    public function refundToMembers(Trip $trip, User $actor, array $allocations, ?string $note = null): FundTransaction
    {
        return DB::transaction(function () use ($trip, $actor, $allocations, $note) {
            $fund = $this->ensureFund($trip, $actor);
            $fund = TripFund::whereKey($fund->id)->lockForUpdate()->firstOrFail();
            $amount = array_sum($allocations);
            $available = $this->available($fund);
            $positions = $this->positions($fund);

            if ($amount <= 0 || $amount > $available) {
                throw ValidationException::withMessages(['allocations' => 'Refund exceeds the available fund balance.']);
            }

            foreach ($allocations as $memberId => $share) {
                if ($share < 0 || $share > ($positions[$memberId] ?? 0)) {
                    throw ValidationException::withMessages(['allocations' => 'A member cannot be refunded more than their remaining fund ownership.']);
                }
                if (! $trip->members()->whereKey($memberId)->exists()) {
                    throw ValidationException::withMessages(['allocations' => 'Unknown member in refund allocation.']);
                }
            }

            $transaction = FundTransaction::create([
                'trip_fund_id' => $fund->id,
                'type' => FundTransaction::TYPE_WITHDRAWAL,
                'amount_minor' => -$amount,
                'allocations' => collect($allocations)->mapWithKeys(fn ($v, $k) => [(string) $k => -$v])->all(),
                'note' => $note ?? 'Remaining fund refund',
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'fund.refund', $transaction, [
                'allocations' => $allocations,
            ]);

            return $transaction;
        });
    }

    /**
     * Record cash paid back into the fund (for example a deposit return on a
     * fund-paid expense). Ownership is distributed pro-rata to current claims.
     */
    public function creditFund(Trip $trip, User $actor, int $amountMinor, ?Expense $expense = null, ?string $note = null): FundTransaction
    {
        return DB::transaction(function () use ($trip, $actor, $amountMinor, $expense, $note) {
            if ($amountMinor <= 0) {
                throw ValidationException::withMessages(['amount_minor' => 'Fund credit must be greater than zero.']);
            }

            $fund = $this->ensureFund($trip, $actor);
            $fund = TripFund::whereKey($fund->id)->lockForUpdate()->firstOrFail();
            $positions = $this->positions($fund);
            $positive = array_filter($positions, fn ($v) => $v > 0);

            if ($positive === []) {
                $positive = array_fill_keys($trip->members()->where('status', 'active')->pluck('id')->all(), 1);
            }

            $allocations = $this->splitService->allocateProportionally($amountMinor, $positive);

            $transaction = FundTransaction::create([
                'trip_fund_id' => $fund->id,
                'type' => FundTransaction::TYPE_REFUND,
                'amount_minor' => $amountMinor,
                'expense_id' => $expense?->id,
                'allocations' => $allocations,
                'note' => $note ?? 'Refund credited to trip fund',
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'fund.credit', $transaction, [
                'amount_minor' => $amountMinor,
                'expense_id' => $expense?->id,
            ]);

            return $transaction;
        });
    }

    /**
     * Remove ownership from the fund proportionally to current positive
     * claims. Used when a previously credited refund is voided.
     */
    public function debitFund(Trip $trip, User $actor, int $amountMinor, ?Expense $expense = null, ?string $note = null): FundTransaction
    {
        return DB::transaction(function () use ($trip, $actor, $amountMinor, $expense, $note) {
            if ($amountMinor <= 0) {
                throw ValidationException::withMessages(['amount_minor' => 'Fund debit must be greater than zero.']);
            }

            $fund = $this->ensureFund($trip, $actor);
            $fund = TripFund::whereKey($fund->id)->lockForUpdate()->firstOrFail();
            if ($amountMinor > $this->available($fund)) {
                throw ValidationException::withMessages([
                    'amount_minor' => 'The trip fund no longer holds enough money to reverse this refund.',
                ]);
            }

            $positive = array_filter($this->positions($fund), fn (int $value) => $value > 0);
            if ($positive === []) {
                throw ValidationException::withMessages([
                    'amount_minor' => 'The trip fund has no positive ownership to reverse.',
                ]);
            }

            $allocations = collect($this->splitService->allocateProportionally($amountMinor, $positive))
                ->map(fn (int $value) => -$value)
                ->all();

            $transaction = FundTransaction::create([
                'trip_fund_id' => $fund->id,
                'type' => FundTransaction::TYPE_ADJUSTMENT,
                'amount_minor' => -$amountMinor,
                'expense_id' => $expense?->id,
                'allocations' => $allocations,
                'note' => $note ?? 'Refund reversal debited from trip fund',
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'fund.debit', $transaction, [
                'amount_minor' => $amountMinor,
                'expense_id' => $expense?->id,
            ]);

            return $transaction;
        });
    }

    public function syncExpensePayment(Expense $expense): void
    {
        DB::transaction(function () use ($expense) {
            $trip = $expense->trip;
            $fund = $trip->fund;
            $existing = $fund
                ? FundTransaction::where('expense_id', $expense->id)
                    ->where('type', FundTransaction::TYPE_EXPENSE)
                    ->first()
                : null;

            $fundPaid = $expense->status === Expense::STATUS_RECORDED
                ? (int) $expense->payers()->where('payer_type', 'fund')->sum('amount_minor')
                : 0;

            if ($fundPaid > 0 && ! $fund) {
                throw ValidationException::withMessages(['payers' => 'Create a trip fund before recording an expense paid from the fund.']);
            }

            if (! $fund) {
                return;
            }

            $fund = TripFund::whereKey($fund->id)->lockForUpdate()->firstOrFail();
            $available = $this->available($fund);
            if ($existing) {
                $available -= $existing->amount_minor;
            }

            if ($fundPaid > $available) {
                throw ValidationException::withMessages([
                    'payers' => 'The trip fund does not have enough available balance for this payment.',
                ]);
            }

            if ($existing) {
                $existing->delete();
            }

            if ($fundPaid > 0) {
                FundTransaction::create([
                    'trip_fund_id' => $fund->id,
                    'type' => FundTransaction::TYPE_EXPENSE,
                    'amount_minor' => -$fundPaid,
                    'expense_id' => $expense->id,
                    'note' => 'Expense paid from trip fund',
                    'created_by' => $expense->updated_by ?? $expense->created_by,
                ]);
            }
        });
    }

    public function summary(Trip $trip): array
    {
        $fund = $trip->fund ?? $this->ensureFund($trip);
        $positions = $this->positions($fund);
        $members = $trip->members()->with('user')->get()->keyBy('id');

        $memberPositions = [];
        foreach ($positions as $memberId => $amount) {
            $member = $members->get($memberId);
            if (! $member) {
                continue;
            }
            $memberPositions[] = [
                'member_id' => $memberId,
                'display_name' => $member->display_name,
                'amount_minor' => $amount,
            ];
        }

        $transactions = $fund->transactions()->with('member.user')->latest()->limit(30)->get();

        return [
            'fund' => $fund,
            'available_minor' => $this->available($fund),
            'contributed_minor' => (int) $fund->transactions()->where('type', FundTransaction::TYPE_CONTRIBUTION)->sum('amount_minor'),
            'spent_minor' => (int) -$fund->transactions()->where('type', FundTransaction::TYPE_EXPENSE)->sum('amount_minor'),
            'withdrawn_minor' => (int) -$fund->transactions()->where('type', FundTransaction::TYPE_WITHDRAWAL)->sum('amount_minor'),
            'refunded_minor' => (int) $fund->transactions()->where('type', FundTransaction::TYPE_REFUND)->sum('amount_minor'),
            'positions' => $memberPositions,
            'transactions' => $transactions,
        ];
    }
}
