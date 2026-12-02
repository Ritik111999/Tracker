<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Refund;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RefundService
{
    public function __construct(
        private SplitService $splits,
        private FundService $fund,
        private ActivityLogger $activity,
        private NotificationService $notifications,
    ) {}

    public function record(
        Trip $trip,
        Expense $expense,
        User $actor,
        array $data,
        ?string $receiptPath = null,
    ): Refund {
        if ($expense->trip_id !== $trip->id || $expense->trashed()) {
            abort(404);
        }
        if ($expense->status !== Expense::STATUS_RECORDED) {
            throw ValidationException::withMessages(['expense' => 'Only recorded expenses can be refunded.']);
        }

        $amount = (int) ($data['amount_minor'] ?? 0);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Refund amount must be greater than zero.']);
        }

        $type = $data['type'] ?? Refund::TYPE_MERCHANT;
        if (! in_array($type, [Refund::TYPE_MERCHANT, Refund::TYPE_CANCELLATION], true)) {
            throw ValidationException::withMessages(['type' => 'Use the deposit flow for refundable deposits.']);
        }

        $receivedBy = isset($data['received_by_member_id'])
            ? $trip->members()->find((int) $data['received_by_member_id'])
            : null;
        if (! empty($data['received_by_member_id']) && ! $receivedBy) {
            throw ValidationException::withMessages(['received_by_member_id' => 'Unknown member.']);
        }

        $refund = DB::transaction(function () use ($trip, $expense, $actor, $data, $amount, $type, $receivedBy, $receiptPath) {
            /** @var Expense $locked */
            $locked = Expense::whereKey($expense->id)->lockForUpdate()->firstOrFail();
            $already = (int) Refund::where('expense_id', $locked->id)->where('status', 'recorded')->sum('amount_minor');
            if ($already + $amount > $locked->base_amount_minor) {
                throw ValidationException::withMessages([
                    'amount_minor' => 'Cumulative refunds cannot exceed the original expense amount.',
                ]);
            }

            $refund = Refund::create([
                'trip_id' => $trip->id,
                'expense_id' => $locked->id,
                'type' => $type,
                'amount_minor' => $amount,
                'currency' => $trip->currency,
                'received_by_member_id' => $receivedBy?->id,
                'refund_date' => $data['refund_date'],
                'reason' => $data['reason'] ?? null,
                'status' => 'recorded',
                'receipt_path' => $receiptPath,
                'created_by' => $actor->id,
            ]);

            // A refund attributable to fund-paid money is returned to the fund.
            $payerWeights = ['members' => 0, 'fund' => 0];
            foreach ($locked->payers as $payer) {
                $key = $payer->payer_type === 'fund' ? 'fund' : 'members';
                $payerWeights[$key] += (int) $payer->amount_minor;
            }
            if (($payerWeights['fund'] ?? 0) > 0) {
                $split = $this->splits->allocateProportionally($amount, $payerWeights);
                $fundShare = $split['fund'] ?? 0;
                if ($fundShare > 0) {
                    $this->fund->creditFund($trip, $actor, $fundShare, $locked, 'Merchant refund returned to trip fund');
                }
            }

            $this->activity->log($trip, $actor, 'refund.recorded', $refund, [
                'expense_id' => $locked->id,
                'amount_minor' => $amount,
                'type' => $type,
            ], $locked->id);

            return $refund;
        });

        try {
            $expense->loadMissing(['splits.member.user', 'payers.member.user']);
            $memberIds = $expense->splits->pluck('member_id')->merge($expense->payers->pluck('member_id'))->filter()->unique();
            $users = $trip->members()->whereIn('id', $memberIds)->with('user')->get()->pluck('user')->filter();
            $this->notifications->sendToMany(
                $users,
                'refund_recorded',
                'Refund recorded',
                sprintf(
                    'A refund of %s was recorded for "%s".',
                    \App\Support\Money::format($amount, $trip->currency),
                    $expense->title
                ),
                ['trip_id' => $trip->id, 'expense_id' => $expense->id, 'refund_id' => $refund->id],
                'expense_activity',
                $actor->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }

        return $refund;
    }

    public function void(Trip $trip, Refund $refund, User $actor, string $reason): Refund
    {
        if ($refund->trip_id !== $trip->id) {
            abort(404);
        }
        if ($refund->status !== 'recorded') {
            throw ValidationException::withMessages(['refund' => 'Only recorded refunds can be voided.']);
        }

        return DB::transaction(function () use ($trip, $refund, $actor, $reason) {
            /** @var Refund $locked */
            $locked = Refund::whereKey($refund->id)->lockForUpdate()->firstOrFail();
            if ($locked->status !== 'recorded') {
                throw ValidationException::withMessages(['refund' => 'This refund was already voided.']);
            }

            if ($locked->expense_id) {
                $expense = Expense::with(['payers'])->find($locked->expense_id);
                if ($expense) {
                    $fundPaid = (int) $expense->payers->where('payer_type', 'fund')->sum('amount_minor');
                    $memberPaid = (int) $expense->payers->where('payer_type', 'member')->sum('amount_minor');
                    if ($fundPaid > 0) {
                        $split = $this->splits->allocateProportionally($locked->amount_minor, [
                            'members' => $memberPaid,
                            'fund' => $fundPaid,
                        ]);
                        $fundShare = (int) ($split['fund'] ?? 0);
                        if ($fundShare > 0) {
                            $this->fund->debitFund(
                                $trip,
                                $actor,
                                $fundShare,
                                $expense,
                                'Refund voided: '.$reason
                            );
                        }
                    }
                }
            }

            $locked->update([
                'status' => 'voided',
                'reason' => trim($reason.' · '.($locked->reason ?? ''), ' ·'),
            ]);

            $this->activity->log($trip, $actor, 'refund.voided', $locked, [
                'reason' => $reason,
                'amount_minor' => $locked->amount_minor,
            ], $locked->expense_id);

            return $locked->refresh();
        });
    }
}
