<?php

namespace App\Services;

use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;

class TripAccessService
{
    public function member(Trip $trip, User $user): ?TripMember
    {
        return $trip->members()
            ->where('user_id', $user->id)
            ->where('status', 'active')
            ->first();
    }

    public function requireMember(Trip $trip, User $user): TripMember
    {
        $member = $this->member($trip, $user);
        if (! $member) {
            abort(403, 'You are not an active member of this trip.');
        }

        return $member;
    }

    public function requireAdmin(Trip $trip, User $user): TripMember
    {
        $member = $this->requireMember($trip, $user);
        if (! $member->isAdmin()) {
            abort(403, 'A trip admin is required for this action.');
        }

        return $member;
    }

    public function requireOwner(Trip $trip, User $user): TripMember
    {
        $member = $this->requireMember($trip, $user);
        if (! $member->isOwner()) {
            abort(403, 'Only the trip owner can perform this action.');
        }

        return $member;
    }

    public function requireWritable(Trip $trip): void
    {
        if ($trip->isReadOnly()) {
            abort(423, 'This trip is closed or archived and is read-only.');
        }
    }
}
