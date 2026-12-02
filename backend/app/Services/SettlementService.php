<?php

namespace App\Services;

use App\Models\Settlement;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SettlementService
{
    public function __construct(
        private ActivityLogger $activity,
        private NotificationService $notifications,
    ) {}

    public function create(Trip $trip, User $actor, array $data, ?string $screenshotPath = null): Settlement
    {
        if (! empty($data['client_uuid'])) {
            $existing = Settlement::withTrashed()
                ->where('trip_id', $trip->id)
                ->where('client_uuid', $data['client_uuid'])
                ->first();
            if ($existing && ! $existing->trashed()) {
                return $existing->load(['fromMember.user', 'toMember.user']);
            }
        }

        $from = $trip->members()->find((int) ($data['from_member_id'] ?? 0));
        $to = $trip->members()->find((int) ($data['to_member_id'] ?? 0));
        if (! $from || ! $to) {
            throw ValidationException::withMessages(['from_member_id' => 'Both settlement members must belong to this trip.']);
        }
        if ($from->id === $to->id) {
            throw ValidationException::withMessages(['to_member_id' => 'You cannot settle a payment with yourself.']);
        }
        if (! in_array($from->status, ['active', 'inactive'], true) || ! in_array($to->status, ['active', 'inactive'], true)) {
            throw ValidationException::withMessages(['from_member_id' => 'Settlement members must be trip members.']);
        }

        $amount = (int) ($data['amount_minor'] ?? 0);
        if ($amount <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Settlement amount must be greater than zero.']);
        }
        if ($amount > config('goasplit.max_expense_minor')) {
            throw ValidationException::withMessages(['amount_minor' => 'Settlement amount is too large.']);
        }

        $currency = strtoupper($data['currency'] ?? $trip->currency);
        if ($currency !== $trip->currency) {
            throw ValidationException::withMessages(['currency' => 'Settlements must use the trip currency.']);
        }

        $method = $data['payment_method'] ?? 'upi';
        if (! in_array($method, config('goasplit.payment_methods'), true)) {
            throw ValidationException::withMessages(['payment_method' => 'Unsupported payment method.']);
        }

        $actorMember = $trip->members()->where('user_id', $actor->id)->first();
        $isAdmin = $actorMember?->isAdmin() ?? false;
        if ((! $actorMember || $actorMember->id !== $from->id) && ! $isAdmin) {
            throw ValidationException::withMessages([
                'from_member_id' => 'Only the payer or a trip admin can record this payment.',
            ]);
        }

        $settlement = DB::transaction(function () use ($trip, $actor, $data, $from, $to, $amount, $currency, $method, $screenshotPath) {
            $settlement = Settlement::create([
                'trip_id' => $trip->id,
                'from_member_id' => $from->id,
                'to_member_id' => $to->id,
                'amount_minor' => $amount,
                'currency' => $currency,
                'payment_method' => $method,
                'payment_date' => $data['payment_date'],
                'transaction_reference' => $data['transaction_reference'] ?? null,
                'screenshot_path' => $screenshotPath,
                'notes' => $data['notes'] ?? null,
                'status' => Settlement::STATUS_PENDING,
                'created_by' => $actor->id,
                'client_uuid' => $data['client_uuid'] ?? null,
            ]);

            $this->activity->log($trip, $actor, 'settlement.recorded', $settlement, [
                'from_member_id' => $from->id,
                'to_member_id' => $to->id,
                'amount_minor' => $amount,
            ]);

            return $settlement;
        });

        $this->notifyCounterpart($trip, $settlement, $actor, 'settlement_recorded', 'Payment recorded');
        $this->notifyAdminsIfPlaceholder($trip, $to, $actor);

        return $settlement->load(['fromMember.user', 'toMember.user']);
    }

    public function confirm(Trip $trip, Settlement $settlement, User $actor): Settlement
    {
        $settlement = DB::transaction(function () use ($trip, $settlement, $actor) {
            /** @var Settlement $locked */
            $locked = Settlement::whereKey($settlement->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if ($locked->status !== Settlement::STATUS_PENDING) {
                throw ValidationException::withMessages(['status' => 'Only pending settlements can be confirmed.']);
            }

            $actorMember = $trip->members()->where('user_id', $actor->id)->first();
            $isRecipient = $actorMember?->id === $locked->to_member_id;
            $isAdmin = $actorMember?->isAdmin() ?? false;
            if (! $isRecipient && ! $isAdmin) {
                abort(403, 'Only the recipient or a trip admin can confirm this payment.');
            }

            $locked->update([
                'status' => Settlement::STATUS_CONFIRMED,
                'confirmed_by' => $actor->id,
                'confirmed_at' => now(),
            ]);

            $this->activity->log($trip, $actor, 'settlement.confirmed', $locked, [
                'assisted' => ! $isRecipient,
                'amount_minor' => $locked->amount_minor,
            ]);

            return $locked;
        });

        $this->notifyCounterpart($trip, $settlement, $actor, 'settlement_confirmed', 'Payment confirmed');
        $this->notifyAdminsIfPlaceholder($trip, $settlement->fromMember, $actor);

        return $settlement->load(['fromMember.user', 'toMember.user']);
    }

    public function reject(Trip $trip, Settlement $settlement, User $actor, string $reason): Settlement
    {
        $settlement = DB::transaction(function () use ($trip, $settlement, $actor, $reason) {
            /** @var Settlement $locked */
            $locked = Settlement::whereKey($settlement->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if ($locked->status !== Settlement::STATUS_PENDING) {
                throw ValidationException::withMessages(['status' => 'Only pending settlements can be rejected.']);
            }

            $actorMember = $trip->members()->where('user_id', $actor->id)->first();
            $isRecipient = $actorMember?->id === $locked->to_member_id;
            $isAdmin = $actorMember?->isAdmin() ?? false;
            if (! $isRecipient && ! $isAdmin) {
                abort(403, 'Only the recipient or a trip admin can reject this payment.');
            }

            $locked->update([
                'status' => Settlement::STATUS_REJECTED,
                'rejected_by' => $actor->id,
                'rejected_at' => now(),
                'rejection_reason' => $reason,
            ]);

            $this->activity->log($trip, $actor, 'settlement.rejected', $locked, [
                'reason' => $reason,
                'amount_minor' => $locked->amount_minor,
            ]);

            return $locked;
        });

        $this->notifyCounterpart($trip, $settlement, $actor, 'settlement_rejected', 'Payment rejected');

        return $settlement->load(['fromMember.user', 'toMember.user']);
    }

    public function cancel(Trip $trip, Settlement $settlement, User $actor): Settlement
    {
        $settlement = DB::transaction(function () use ($trip, $settlement, $actor) {
            /** @var Settlement $locked */
            $locked = Settlement::whereKey($settlement->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if ($locked->status !== Settlement::STATUS_PENDING) {
                throw ValidationException::withMessages(['status' => 'Only pending settlements can be cancelled.']);
            }

            $actorMember = $trip->members()->where('user_id', $actor->id)->first();
            $isPayer = $actorMember?->id === $locked->from_member_id;
            $isAdmin = $actorMember?->isAdmin() ?? false;
            if ($locked->created_by !== $actor->id && ! $isPayer && ! $isAdmin) {
                abort(403, 'You cannot cancel this settlement.');
            }

            $locked->update(['status' => Settlement::STATUS_CANCELLED]);
            $this->activity->log($trip, $actor, 'settlement.cancelled', $locked, [
                'amount_minor' => $locked->amount_minor,
            ]);

            return $locked;
        });

        $this->notifyCounterpart($trip, $settlement, $actor, 'settlement_cancelled', 'Payment cancelled');

        return $settlement->load(['fromMember.user', 'toMember.user']);
    }

    public function reverse(Trip $trip, Settlement $settlement, User $actor, string $reason): Settlement
    {
        $settlement = DB::transaction(function () use ($trip, $settlement, $actor, $reason) {
            /** @var Settlement $locked */
            $locked = Settlement::whereKey($settlement->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if ($locked->status !== Settlement::STATUS_CONFIRMED) {
                throw ValidationException::withMessages(['status' => 'Only confirmed settlements can be reversed.']);
            }

            $actorMember = $trip->members()->where('user_id', $actor->id)->first();
            $isParticipant = in_array($actorMember?->id, [$locked->from_member_id, $locked->to_member_id], true);
            $isAdmin = $actorMember?->isAdmin() ?? false;
            if (! $isParticipant && ! $isAdmin) {
                abort(403, 'Only a settlement participant or trip admin can reverse this payment.');
            }

            $locked->update([
                'status' => Settlement::STATUS_REVERSED,
                'reversed_by' => $actor->id,
                'reversed_at' => now(),
                'reversal_reason' => $reason,
            ]);

            $this->activity->log($trip, $actor, 'settlement.reversed', $locked, [
                'reason' => $reason,
                'amount_minor' => $locked->amount_minor,
                'assisted' => ! $isParticipant,
            ]);

            return $locked;
        });

        $this->notifyCounterpart($trip, $settlement, $actor, 'settlement_reversed', 'Payment reversed');

        return $settlement->load(['fromMember.user', 'toMember.user']);
    }

    private function notifyCounterpart(Trip $trip, Settlement $settlement, User $actor, string $type, string $title): void
    {
        try {
            $settlement->loadMissing(['fromMember.user', 'toMember.user']);
            $recipients = collect([$settlement->fromMember?->user, $settlement->toMember?->user])->filter()->unique('id');
            $this->notifications->sendToMany(
                $recipients,
                $type,
                $title,
                sprintf(
                    '%s: %s from %s to %s.',
                    $title,
                    \App\Support\Money::format($settlement->amount_minor, $settlement->currency),
                    $settlement->fromMember?->display_name,
                    $settlement->toMember?->display_name
                ),
                ['trip_id' => $trip->id, 'settlement_id' => $settlement->id],
                'settlements',
                $actor->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }
    }

    private function notifyAdminsIfPlaceholder(Trip $trip, ?TripMember $member, User $actor): void
    {
        if (! $member || $member->user_id) {
            return;
        }
        try {
            $admins = $trip->members()->whereIn('role', ['owner', 'admin'])->whereNotNull('user_id')->with('user')->get()->pluck('user');
            $this->notifications->sendToMany(
                $admins,
                'placeholder_settlement',
                'Settlement needs attention',
                'A settlement involves placeholder member '.$member->display_name.'.',
                ['trip_id' => $trip->id],
                'settlements',
                $actor->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }
    }
}
