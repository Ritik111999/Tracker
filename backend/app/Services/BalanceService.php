<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Settlement;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BalanceService
{
    public function __construct(
        private SplitService $splits,
        private DebtSimplifier $simplifier,
        private ExpenseService $expenses,
    ) {}

    /**
     * Net = paid - allocated share + settlements sent - settlements received.
     * Shares here are ledger shares, i.e. the member-paid portion of each expense.
     * Fund-paid portions are accounted for in the trip-fund ledger.
     */
    public function balances(Trip $trip): array
    {
        $members = $trip->members()->with('user')->get()->keyBy('id');
        $stats = [];
        foreach ($members as $member) {
            $stats[$member->id] = [
                'member_id' => $member->id,
                'user_id' => $member->user_id,
                'display_name' => $member->display_name,
                'avatar_url' => $member->avatar_url,
                'role' => $member->role,
                'status' => $member->status,
                'is_placeholder' => $member->is_placeholder,
                'paid_minor' => 0,
                'share_minor' => 0,
                'total_consumption_minor' => 0,
                'fund_consumption_minor' => 0,
                'settlements_sent_minor' => 0,
                'settlements_received_minor' => 0,
                'net_minor' => 0,
            ];
        }

        $expenses = Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->with(['payers', 'splits', 'refunds' => fn ($query) => $query->where('status', 'recorded')])
            ->get();

        $activeMemberIds = $members
            ->where('status', 'active')
            ->keys()
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();

        $totalSpent = 0;
        $unsplitEqualExpensesCount = 0;
        foreach ($expenses as $expense) {
            if (
                count($activeMemberIds) >= 2 &&
                $expense->split_method === Expense::SPLIT_EQUAL
            ) {
                $splitIds = $expense->splits->pluck('member_id')->map(fn ($id) => (int) $id)->all();
                if (array_diff($activeMemberIds, $splitIds) !== []) {
                    $unsplitEqualExpensesCount++;
                }
            }

            $effective = $this->effectiveExpense($expense);
            $totalSpent += $effective['total_minor'];
            foreach ($effective['paid'] as $memberId => $amount) {
                if (isset($stats[$memberId])) {
                    $stats[$memberId]['paid_minor'] += $amount;
                }
            }
            foreach ($effective['ledger_shares'] as $memberId => $amount) {
                if (isset($stats[$memberId])) {
                    $stats[$memberId]['share_minor'] += $amount;
                }
            }
            foreach ($effective['full_shares'] as $memberId => $amount) {
                if (isset($stats[$memberId])) {
                    $stats[$memberId]['total_consumption_minor'] += $amount;
                }
            }
            foreach ($effective['fund_shares'] as $memberId => $amount) {
                if (isset($stats[$memberId])) {
                    $stats[$memberId]['fund_consumption_minor'] += $amount;
                }
            }
        }

        $settlements = Settlement::where('trip_id', $trip->id)
            ->where('status', Settlement::STATUS_CONFIRMED)
            ->get();

        foreach ($settlements as $settlement) {
            if (isset($stats[$settlement->from_member_id])) {
                $stats[$settlement->from_member_id]['settlements_sent_minor'] += $settlement->amount_minor;
            }
            if (isset($stats[$settlement->to_member_id])) {
                $stats[$settlement->to_member_id]['settlements_received_minor'] += $settlement->amount_minor;
            }
        }

        $totalNet = 0;
        foreach ($stats as &$stat) {
            $stat['net_minor'] = $stat['paid_minor'] - $stat['share_minor']
                + $stat['settlements_sent_minor'] - $stat['settlements_received_minor'];
            $totalNet += $stat['net_minor'];
        }
        unset($stat);

        if ($totalNet !== 0) {
            report(new \RuntimeException('Trip balance ledger is not zero-sum: '.$totalNet));
        }

        $memberList = array_values($stats);
        usort($memberList, fn ($a, $b) => $b['net_minor'] <=> $a['net_minor'] ?: $a['member_id'] <=> $b['member_id']);

        $pairwise = $this->pairwise($trip, $expenses, $settlements, $members);
        $simplified = $this->simplifier->simplify(
            collect($stats)->mapWithKeys(fn ($row) => [$row['member_id'] => $row['net_minor']])->all()
        );

        return [
            'members' => $memberList,
            'totals' => [
                'paid_minor' => array_sum(array_column($memberList, 'paid_minor')),
                'share_minor' => array_sum(array_column($memberList, 'share_minor')),
                'settlements_confirmed_minor' => (int) $settlements->sum('amount_minor'),
                'total_spent_minor' => $totalSpent,
                'net_sum_minor' => $totalNet,
                'unsplit_equal_expenses_count' => $unsplitEqualExpensesCount,
            ],
            'pairwise' => $this->decorateDebts($pairwise, $members),
            'suggestions' => $this->decorateDebts($simplified, $members),
        ];
    }

    /**
     * Effective payer credits and shares after pro-rata refunds.
     * Returns amounts keyed by member id.
     */
    public function effectiveExpense(Expense $expense): array
    {
        $total = (int) $expense->base_amount_minor;
        $refund = (int) $expense->refunds->where('status', 'recorded')->sum('amount_minor');
        $memberPayers = [];
        $fundPaid = 0;
        foreach ($expense->payers as $payer) {
            if ($payer->payer_type === 'fund') {
                $fundPaid += (int) $payer->amount_minor;
            } else {
                $memberPayers[(int) $payer->member_id] = ($memberPayers[(int) $payer->member_id] ?? 0) + (int) $payer->amount_minor;
            }
        }
        $memberPaid = array_sum($memberPayers);

        $fundRefund = 0;
        $memberRefundPool = 0;
        if ($refund > 0) {
            $fundWeights = $this->splits->allocateProportionally($refund, [
                'members' => $memberPaid,
                'fund' => $fundPaid,
            ]);
            $fundRefund = $fundWeights['fund'] ?? 0;
            $memberRefundPool = $refund - $fundRefund;
        }

        $payerRefundReductions = $memberRefundPool > 0
            ? $this->splits->allocateProportionally($memberRefundPool, $memberPayers)
            : array_fill_keys(array_keys($memberPayers), 0);

        $paid = [];
        foreach ($memberPayers as $memberId => $amount) {
            $paid[$memberId] = $amount - ($payerRefundReductions[$memberId] ?? 0);
        }

        $splitWeights = $expense->splits->mapWithKeys(fn ($split) => [$split->member_id => (int) $split->amount_minor])->all();
        $ledgerWeights = $expense->splits->mapWithKeys(fn ($split) => [$split->member_id => (int) $split->ledger_share_minor])->all();
        $fundWeights = $expense->splits->mapWithKeys(fn ($split) => [$split->member_id => (int) $split->fund_share_minor])->all();

        $fullRefundAllocation = $refund > 0
            ? $this->splits->allocateProportionally($refund, $splitWeights)
            : array_fill_keys(array_keys($splitWeights), 0);
        $ledgerRefundAllocation = $memberRefundPool > 0
            ? $this->splits->allocateProportionally($memberRefundPool, $ledgerWeights)
            : array_fill_keys(array_keys($ledgerWeights), 0);
        $fundRefundAllocation = $fundRefund > 0
            ? $this->splits->allocateProportionally($fundRefund, $fundWeights)
            : array_fill_keys(array_keys($fundWeights), 0);

        $fullShares = [];
        $ledgerShares = [];
        $fundShares = [];
        foreach ($expense->splits as $split) {
            $id = (int) $split->member_id;
            $fullShares[$id] = max(0, (int) $split->amount_minor - ($fullRefundAllocation[$id] ?? 0));
            $ledgerShares[$id] = max(0, (int) $split->ledger_share_minor - ($ledgerRefundAllocation[$id] ?? 0));
            $fundShares[$id] = max(0, (int) $split->fund_share_minor - ($fundRefundAllocation[$id] ?? 0));
        }

        return [
            'total_minor' => max(0, $total - $refund),
            'refund_minor' => $refund,
            'paid' => $paid,
            'full_shares' => $fullShares,
            'ledger_shares' => $ledgerShares,
            'fund_shares' => $fundShares,
            'payer_weights' => $paid,
        ];
    }

    private function pairwise(Trip $trip, Collection $expenses, Collection $settlements, Collection $members): array
    {
        $debt = [];
        $memberIds = $members->keys()->all();
        foreach ($memberIds as $from) {
            foreach ($memberIds as $to) {
                $debt[$from][$to] = 0;
            }
        }

        foreach ($expenses as $expense) {
            $effective = $this->effectiveExpense($expense);
            $payerWeights = array_filter($effective['payer_weights'], fn ($amount) => $amount > 0);
            if ($payerWeights === []) {
                continue;
            }
            foreach ($effective['ledger_shares'] as $memberId => $share) {
                if ($share <= 0) {
                    continue;
                }
                $allocated = $this->splits->allocateProportionally($share, $payerWeights);
                foreach ($allocated as $payerId => $amount) {
                    $debt[$memberId][$payerId] = ($debt[$memberId][$payerId] ?? 0) + $amount;
                }
            }
        }

        foreach ($settlements as $settlement) {
            $from = $settlement->from_member_id;
            $to = $settlement->to_member_id;
            if (! isset($debt[$from][$to])) {
                continue;
            }
            $debt[$from][$to] -= $settlement->amount_minor;
        }

        $result = [];
        foreach ($memberIds as $i => $a) {
            foreach ($memberIds as $j => $b) {
                if ($j <= $i) {
                    continue;
                }
                $net = $debt[$a][$b] - $debt[$b][$a];
                if ($net > 0) {
                    $result[] = ['from_member_id' => $a, 'to_member_id' => $b, 'amount_minor' => $net];
                } elseif ($net < 0) {
                    $result[] = ['from_member_id' => $b, 'to_member_id' => $a, 'amount_minor' => -$net];
                }
            }
        }

        return $result;
    }

    private function decorateDebts(array $debts, Collection $members): array
    {
        return array_map(function ($debt) use ($members) {
            $from = $members->get($debt['from_member_id']);
            $to = $members->get($debt['to_member_id']);

            return array_merge($debt, [
                'from' => $from ? [
                    'member_id' => $from->id,
                    'display_name' => $from->display_name,
                    'avatar_url' => $from->avatar_url,
                ] : null,
                'to' => $to ? [
                    'member_id' => $to->id,
                    'display_name' => $to->display_name,
                    'avatar_url' => $to->avatar_url,
                ] : null,
            ]);
        }, array_values($debts));
    }

    /**
     * Re-allocate recorded expenses equally across all currently active trip members.
     *
     * @return array{updated_count: int, balances: array}
     */
    public function splitEquallyWithActiveMembers(Trip $trip, User $actor, bool $includeAll = false): array
    {
        $activeMemberIds = $trip->members()
            ->where('status', 'active')
            ->orderBy('id')
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();

        if (count($activeMemberIds) < 2) {
            throw ValidationException::withMessages([
                'members' => 'Add at least two active members before splitting trip expenses.',
            ]);
        }

        $participants = array_map(fn (int $id) => ['member_id' => $id], $activeMemberIds);

        $updatedCount = DB::transaction(function () use ($trip, $actor, $activeMemberIds, $participants, $includeAll): int {
            $expenses = Expense::query()
                ->recorded()
                ->where('trip_id', $trip->id)
                ->with(['payers', 'splits', 'items.members', 'receipts'])
                ->get();

            $count = 0;
            foreach ($expenses as $expense) {
                if (! $includeAll && $expense->split_method !== Expense::SPLIT_EQUAL) {
                    continue;
                }

                $splitMemberIds = $expense->splits->pluck('member_id')->map(fn ($id) => (int) $id)->all();
                $missingActive = array_diff($activeMemberIds, $splitMemberIds);

                if ($expense->split_method === Expense::SPLIT_EQUAL && $missingActive === [] && (! $includeAll || count($splitMemberIds) === count($activeMemberIds))) {
                    continue;
                }

                $this->expenses->update($trip, $expense, $actor, [
                    'split_method' => Expense::SPLIT_EQUAL,
                    'participants' => $participants,
                    'allow_duplicate' => true,
                ]);
                $count++;
            }

            return $count;
        });

        return [
            'updated_count' => $updatedCount,
            'balances' => $this->balances($trip),
        ];
    }

    public function memberDetail(Trip $trip, TripMember $member): array
    {
        $balances = $this->balances($trip);
        $stat = collect($balances['members'])->firstWhere('member_id', $member->id);

        $history = Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->where(function ($query) use ($member) {
                $query->whereHas('splits', fn ($q) => $q->where('member_id', $member->id))
                    ->orWhereHas('payers', fn ($q) => $q->where('member_id', $member->id));
            })
            ->with(['category', 'payers', 'splits'])
            ->latest('transaction_date')
            ->limit(30)
            ->get()
            ->map(function (Expense $expense) use ($member) {
                $split = $expense->splits->firstWhere('member_id', $member->id);
                $paid = $expense->payers->where('member_id', $member->id)->sum('amount_minor');

                return [
                    'expense_id' => $expense->id,
                    'title' => $expense->title,
                    'transaction_date' => $expense->transaction_date->toDateString(),
                    'base_amount_minor' => $expense->base_amount_minor,
                    'my_share_minor' => $split?->amount_minor,
                    'paid_minor' => $paid,
                    'role' => $split && $paid ? 'both' : ($paid ? 'payer' : 'participant'),
                ];
            });

        $settlements = Settlement::where('trip_id', $trip->id)
            ->where(function ($query) use ($member) {
                $query->where('from_member_id', $member->id)->orWhere('to_member_id', $member->id);
            })
            ->latest('payment_date')
            ->limit(30)
            ->get();

        return [
            'member' => $member->loadMissing('user'),
            'stats' => $stat,
            'participation' => $history,
            'settlements' => $settlements,
        ];
    }
}
