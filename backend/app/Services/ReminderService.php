<?php

namespace App\Services;

use App\Models\Settlement;
use App\Models\Trip;
use App\Models\User;
use App\Notifications\TripNotification;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Support\Collection;

/**
 * Sends balance and pending-settlement reminders. Notifications are database
 * notifications and are de-duplicated per user, per subject, per day so the
 * scheduler can safely run several times without spamming anyone.
 */
class ReminderService
{
    public function __construct(
        private BalanceService $balances,
        private NotificationService $notifications,
    ) {}

    /** @return array{trips_scanned:int, reminders:int, skipped:int} */
    public function sendDue(?Trip $onlyTrip = null, bool $dryRun = false): array
    {
        $today = now()->startOfDay();
        $before = (int) config('goasplit.reminders.days_before_trip_end', 3);
        $after = (int) config('goasplit.reminders.days_after_trip_end', 14);

        $query = Trip::query()
            ->whereNull('archived_at')
            ->whereDate('end_date', '>=', $today->copy()->subDays($after)->toDateString())
            ->whereDate('end_date', '<=', $today->copy()->addDays($before)->toDateString())
            ->orderBy('id');

        if ($onlyTrip) {
            $query->whereKey($onlyTrip->id);
        }

        $stats = ['trips_scanned' => 0, 'reminders' => 0, 'skipped' => 0];

        foreach ($query->cursor() as $trip) {
            $stats['trips_scanned']++;
            $this->remindBalances($trip, $dryRun, $stats);
            $this->remindPendingSettlements($trip, $dryRun, $stats);
        }

        return $stats;
    }

    /** @param array{trips_scanned:int, reminders:int, skipped:int} $stats */
    private function remindBalances(Trip $trip, bool $dryRun, array &$stats): void
    {
        $balances = $this->balances->balances($trip);
        $suggestions = collect($balances['suggestions']);
        $members = $trip->members()->with('user')->get()->keyBy('id');
        $currency = $trip->currency;

        foreach ($balances['members'] as $row) {
            if ($row['net_minor'] >= 0 || $row['status'] !== 'active') {
                continue;
            }

            $member = $members->get($row['member_id']);
            $user = $member?->user;
            if (! $user) {
                continue;
            }

            $owed = $suggestions->where('from_member_id', $row['member_id']);
            if ($owed->isEmpty()) {
                continue;
            }

            $key = 'balance:'.$trip->id.':'.$this->dateKey();
            if ($this->alreadySentToday($user, $key)) {
                $stats['skipped']++;

                continue;
            }

            if ($dryRun) {
                $stats['reminders']++;

                continue;
            }

            $payees = $owed
                ->take(3)
                ->map(fn (array $suggestion) => sprintf(
                    '%s %s',
                    $suggestion['to']['display_name'] ?? 'Member',
                    Money::format((int) $suggestion['amount_minor'], $currency),
                ))
                ->implode(', ');

            $body = sprintf(
                'Your %s balance is %s. Settle up with %s.',
                $trip->name,
                Money::format(abs((int) $row['net_minor']), $currency),
                $payees,
            );

            if ($owed->count() > 3) {
                $body .= ' Open the trip for the full list.';
            }

            $this->notifications->send(
                $user,
                'settlement_reminder',
                'Time to settle up',
                $body,
                [
                    'trip_id' => $trip->id,
                    'trip_uuid' => $trip->uuid,
                    'reminder_key' => $key,
                    'net_minor' => $row['net_minor'],
                ],
                'reminders',
            );
            $stats['reminders']++;
        }
    }

    /** @param array{trips_scanned:int, reminders:int, skipped:int} $stats */
    private function remindPendingSettlements(Trip $trip, bool $dryRun, array &$stats): void
    {
        $hours = (int) config('goasplit.reminders.pending_settlement_hours', 24);
        $cutoff = now()->subHours($hours);

        $settlements = $trip->settlements()
            ->where('status', Settlement::STATUS_PENDING)
            ->where('created_at', '<=', $cutoff)
            ->with(['fromMember.user', 'toMember.user'])
            ->get();

        foreach ($settlements as $settlement) {
            $amount = Money::format((int) $settlement->amount_minor, $settlement->currency);
            $from = $settlement->fromMember;
            $to = $settlement->toMember;

            $targets = [
                [$from?->user, 'settlement_pending_sender', 'Settlement awaiting confirmation', 'Your settlement of '.$amount.' to '.($to?->display_name ?? 'a trip member').' is waiting for confirmation.'],
                [$to?->user, 'settlement_pending_receiver', 'Confirm the settlement you received', ($from?->display_name ?? 'A trip member').' recorded a '.$amount.' settlement to you. Confirm it once the money arrives.'],
            ];

            foreach ($targets as [$user, $type, $title, $message]) {
                if (! $user instanceof User) {
                    continue;
                }

                $key = 'settlement:'.$settlement->id.':'.$user->id.':'.$this->dateKey();
                if ($this->alreadySentToday($user, $key)) {
                    $stats['skipped']++;

                    continue;
                }

                if ($dryRun) {
                    $stats['reminders']++;

                    continue;
                }

                $this->notifications->send(
                    $user,
                    $type,
                    $title,
                    $message,
                    [
                        'trip_id' => $trip->id,
                        'trip_uuid' => $trip->uuid,
                        'settlement_id' => $settlement->id,
                        'reminder_key' => $key,
                    ],
                    'reminders',
                );
                $stats['reminders']++;
            }
        }
    }

    private function alreadySentToday(User $user, string $key): bool
    {
        return $user->notifications()
            ->where('type', TripNotification::class)
            ->where('created_at', '>=', Carbon::now()->startOfDay())
            ->get()
            ->contains(fn ($notification) => ($notification->data['reminder_key'] ?? null) === $key);
    }

    private function dateKey(): string
    {
        return now()->toDateString();
    }

    /** @return Collection<int, User> */
    public function tripUsers(Trip $trip): Collection
    {
        return $this->notifications->tripUsers($trip);
    }
}
