<?php

namespace App\Services;

use App\Models\Trip;
use App\Models\User;
use App\Notifications\TripNotification;
use Illuminate\Support\Facades\Notification;

class NotificationService
{
    public function send(
        User $user,
        string $type,
        string $title,
        string $body,
        array $data = [],
        string $preference = 'expense_activity',
    ): void {
        if (! $user->wantsNotification($preference)) {
            return;
        }

        Notification::send($user, new TripNotification($type, $title, $body, $data));
    }

    public function sendToMany(
        iterable $users,
        string $type,
        string $title,
        string $body,
        array $data = [],
        string $preference = 'expense_activity',
        ?int $exceptUserId = null,
    ): void {
        $seen = [];
        foreach ($users as $user) {
            if (! $user instanceof User) {
                continue;
            }
            if ($exceptUserId && $user->id === $exceptUserId) {
                continue;
            }
            if (isset($seen[$user->id])) {
                continue;
            }
            $seen[$user->id] = true;
            $this->send($user, $type, $title, $body, $data, $preference);
        }
    }

    public function tripUsers(Trip $trip): \Illuminate\Support\Collection
    {
        return $trip->members()
            ->where('status', 'active')
            ->with('user')
            ->get()
            ->pluck('user')
            ->filter()
            ->unique('id')
            ->values();
    }
}
