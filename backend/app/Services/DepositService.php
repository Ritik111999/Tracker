<?php

namespace App\Services;

use App\Models\Deposit;
use App\Models\Expense;
use App\Models\Refund;
use App\Models\Trip;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DepositService
{
    public function __construct(
        private ExpenseService $expenses,
        private ActivityLogger $activity,
        private NotificationService $notifications,
    ) {}

    public function create(Trip $trip, User $actor, array $data): Deposit
    {
        $payer = $trip->members()->find((int) ($data['paid_by_member_id'] ?? 0));
        if (! $payer) {
            throw ValidationException::withMessages(['paid_by_member_id' => 'Choose the member who paid the deposit.']);
        }
        $amount = (int) ($data['amount_minor'] ?? 0);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Deposit amount must be greater than zero.']);
        }
        $currency = strtoupper($data['currency'] ?? $trip->currency);
        if ($currency !== $trip->currency) {
            throw ValidationException::withMessages(['currency' => 'Deposits must use the trip currency.']);
        }

        $deposit = DB::transaction(function () use ($trip, $actor, $data, $payer, $amount, $currency) {
            $deposit = Deposit::create([
                'trip_id' => $trip->id,
                'title' => $data['title'],
                'amount_minor' => $amount,
                'currency' => $currency,
                'paid_by_member_id' => $payer->id,
                'deposit_date' => $data['deposit_date'],
                'status' => Deposit::STATUS_HELD,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'deposit.recorded', $deposit, [
                'amount_minor' => $amount,
                'member_id' => $payer->id,
            ]);

            return $deposit;
        });

        $this->notify($trip, $actor, 'Deposit tracked', sprintf(
            'A refundable deposit of %s is being held for "%s".',
            \App\Support\Money::format($amount, $trip->currency),
            $deposit->title
        ), $deposit);

        return $deposit;
    }

    public function recordReturn(Trip $trip, Deposit $deposit, User $actor, array $data): Deposit
    {
        if ($deposit->trip_id !== $trip->id) {
            abort(404);
        }

        $amount = (int) ($data['amount_minor'] ?? 0);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Returned amount must be greater than zero.']);
        }

        $updated = DB::transaction(function () use ($trip, $deposit, $actor, $data, $amount) {
            /** @var Deposit $locked */
            $locked = Deposit::whereKey($deposit->id)->lockForUpdate()->firstOrFail();
            if ($locked->returned_amount_minor + $locked->forfeited_amount_minor + $amount > $locked->amount_minor) {
                throw ValidationException::withMessages([
                    'amount_minor' => 'Returned plus forfeited amounts cannot exceed the deposit.',
                ]);
            }

            $returnAmount = $locked->returned_amount_minor + $amount;
            $status = $this->statusFor($locked->amount_minor, $returnAmount, $locked->forfeited_amount_minor);

            $locked->update([
                'returned_amount_minor' => $returnAmount,
                'status' => $status,
            ]);

            Refund::create([
                'trip_id' => $trip->id,
                'deposit_id' => $locked->id,
                'type' => Refund::TYPE_DEPOSIT,
                'amount_minor' => $amount,
                'currency' => $locked->currency,
                'received_by_member_id' => $locked->paid_by_member_id,
                'refund_date' => $data['refund_date'] ?? now()->toDateString(),
                'reason' => $data['reason'] ?? 'Deposit returned',
                'status' => 'recorded',
                'created_by' => $actor->id,
            ]);

            $this->activity->log($trip, $actor, 'deposit.returned', $locked, [
                'amount_minor' => $amount,
            ]);

            return $locked;
        });

        $this->notify($trip, $actor, 'Deposit returned', sprintf(
            '%s was returned for "%s".',
            \App\Support\Money::format($amount, $trip->currency),
            $deposit->title
        ), $deposit);

        return $updated;
    }

    public function forfeit(Trip $trip, Deposit $deposit, User $actor, array $data): Deposit
    {
        if ($deposit->trip_id !== $trip->id) {
            abort(404);
        }
        if ($deposit->forfeiture_expense_id) {
            throw ValidationException::withMessages(['deposit' => 'This deposit has already been partially or fully forfeited.']);
        }

        $amount = (int) ($data['amount_minor'] ?? 0);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Forfeited amount must be greater than zero.']);
        }

        $deposit = DB::transaction(function () use ($trip, $deposit, $actor, $data, $amount) {
            /** @var Deposit $locked */
            $locked = Deposit::whereKey($deposit->id)->lockForUpdate()->firstOrFail();
            if ($locked->returned_amount_minor + $locked->forfeited_amount_minor + $amount > $locked->amount_minor) {
                throw ValidationException::withMessages(['amount_minor' => 'Forfeited plus returned amounts cannot exceed the deposit.']);
            }

            $payer = $trip->members()->find($locked->paid_by_member_id);
            $participants = $data['participants'] ?? $trip->members()->where('status', 'active')
                ->get()->map(fn ($member) => ['member_id' => $member->id])->all();

            $expense = $this->expenses->create($trip, $actor, [
                'title' => 'Deposit forfeited: '.$locked->title,
                'description' => 'Portion of a refundable deposit converted into a consumed expense.',
                'category_id' => $data['category_id'] ?? null,
                'amount_minor' => $amount,
                'currency' => $trip->currency,
                'transaction_date' => $data['transaction_date'] ?? now()->toDateString(),
                'payment_method' => 'other',
                'split_method' => 'equal',
                'participants' => $participants,
                'payers' => [['member_id' => $payer->id, 'amount_minor' => $amount]],
                'notes' => $data['notes'] ?? 'Deposit forfeiture',
                'status' => Expense::STATUS_RECORDED,
                'allow_duplicate' => true,
            ]);

            $forfeited = $locked->forfeited_amount_minor + $amount;
            $locked->update([
                'forfeited_amount_minor' => $forfeited,
                'forfeiture_expense_id' => $expense->id,
                'status' => $this->statusFor($locked->amount_minor, $locked->returned_amount_minor, $forfeited),
            ]);

            $this->activity->log($trip, $actor, 'deposit.forfeited', $locked, [
                'amount_minor' => $amount,
                'expense_id' => $expense->id,
            ], $expense->id);

            return $locked;
        });

        $this->notify($trip, $actor, 'Deposit forfeited', sprintf(
            '%s of the "%s" deposit was converted into a shared expense.',
            \App\Support\Money::format($amount, $trip->currency),
            $deposit->title
        ), $deposit);

        return $deposit;
    }

    private function statusFor(int $total, int $returned, int $forfeited): string
    {
        if ($returned + $forfeited >= $total) {
            if ($returned > 0 && $forfeited > 0) {
                return Deposit::STATUS_PARTIALLY_RETURNED;
            }

            return $forfeited > 0 ? Deposit::STATUS_FORFEITED : Deposit::STATUS_RETURNED;
        }
        if ($forfeited > 0) {
            return Deposit::STATUS_PARTIALLY_FORFEITED;
        }
        if ($returned > 0) {
            return Deposit::STATUS_PARTIALLY_RETURNED;
        }

        return Deposit::STATUS_HELD;
    }

    private function notify(Trip $trip, User $actor, string $title, string $body, Deposit $deposit): void
    {
        try {
            $users = $trip->members()->where('status', 'active')->with('user')->get()->pluck('user')->filter();
            $this->notifications->sendToMany(
                $users,
                'deposit_update',
                $title,
                $body,
                ['trip_id' => $trip->id, 'deposit_id' => $deposit->id],
                'expense_activity',
                $actor->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }
    }
}
