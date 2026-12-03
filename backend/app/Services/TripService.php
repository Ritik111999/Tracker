<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Trip;
use App\Models\TripInvitation;
use App\Models\TripMember;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class TripService
{
    public function __construct(
        private ActivityLogger $activity,
        private NotificationService $notifications,
        private FundService $funds,
    ) {}

    public function create(User $actor, array $data): Trip
    {
        $this->validateDates($data['start_date'], $data['end_date']);
        $currency = strtoupper($data['currency'] ?? config('goasplit.defaults.currency', 'INR'));
        if (! in_array($currency, config('goasplit.supported_currencies'), true)) {
            throw ValidationException::withMessages(['currency' => 'This currency is not supported.']);
        }

        $trip = DB::transaction(function () use ($actor, $data, $currency) {
            $trip = Trip::create([
                'name' => trim($data['name']),
                'destination' => trim($data['destination']),
                'description' => isset($data['description']) ? trim((string) $data['description']) : null,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'currency' => $currency,
                'timezone' => $data['timezone'] ?? config('goasplit.defaults.timezone', 'Asia/Kolkata'),
                'planned_budget_minor' => $data['planned_budget_minor'] ?? null,
                'per_person_budget_minor' => $data['per_person_budget_minor'] ?? null,
                'status' => 'upcoming',
                'created_by' => $actor->id,
                'settings' => $data['settings'] ?? null,
            ]);

            TripMember::create([
                'trip_id' => $trip->id,
                'user_id' => $actor->id,
                'display_name' => $actor->name,
                'email' => $actor->email,
                'role' => 'owner',
                'status' => 'active',
                'is_placeholder' => false,
                'joined_at' => now(),
            ]);

            $this->ensureDefaultCategories();
            $this->funds->ensureFund($trip, $actor);
            $this->activity->log($trip, $actor, 'trip.created', $trip, [
                'name' => $trip->name,
                'destination' => $trip->destination,
            ]);

            return $trip;
        });

        return $trip->load(['members.user', 'creator', 'fund']);
    }

    public function update(Trip $trip, User $actor, array $data): Trip
    {
        $this->assertWritable($trip);
        $this->validateDates(
            $data['start_date'] ?? $trip->start_date->toDateString(),
            $data['end_date'] ?? $trip->end_date->toDateString()
        );

        $before = $trip->only(['name', 'destination', 'start_date', 'end_date', 'currency']);
        if (isset($data['currency'])) {
            $currency = strtoupper((string) $data['currency']);
            if (! in_array($currency, config('goasplit.supported_currencies'), true)) {
                throw ValidationException::withMessages(['currency' => 'This currency is not supported.']);
            }
            if ($currency !== $trip->currency && $trip->expenses()->exists()) {
                throw ValidationException::withMessages([
                    'currency' => 'The trip currency cannot change after expenses have been recorded.',
                ]);
            }
            $data['currency'] = $currency;
        }

        $trip->update(collect($data)->only([
            'name', 'destination', 'description', 'start_date', 'end_date', 'currency',
            'timezone', 'planned_budget_minor', 'per_person_budget_minor', 'settings',
        ])->all());

        $this->activity->log($trip, $actor, 'trip.updated', $trip, [
            'before' => $before,
            'after' => $trip->only(['name', 'destination', 'start_date', 'end_date', 'currency']),
        ]);

        return $trip->fresh(['members.user', 'creator', 'fund']);
    }

    public function close(Trip $trip, User $actor): Trip
    {
        if ($trip->closed_at) {
            return $trip;
        }

        $trip->update(['closed_at' => now(), 'status' => 'completed']);
        $this->activity->log($trip, $actor, 'trip.closed', $trip);

        return $trip->fresh();
    }

    public function reopen(Trip $trip, User $actor): Trip
    {
        $trip->update([
            'closed_at' => null,
            'archived_at' => null,
            'status' => 'upcoming',
        ]);
        $trip->update(['status' => $trip->effective_status]);
        $this->activity->log($trip, $actor, 'trip.reopened', $trip);

        return $trip->fresh();
    }

    public function archive(Trip $trip, User $actor): Trip
    {
        if (! $trip->archived_at) {
            $trip->update(['archived_at' => now(), 'status' => 'archived']);
            $this->activity->log($trip, $actor, 'trip.archived', $trip);
        }

        return $trip->fresh();
    }

    public function delete(Trip $trip, User $actor): void
    {
        $this->activity->log($trip, $actor, 'trip.deleted', $trip, ['name' => $trip->name]);
        $trip->delete();
    }

    public function addPlaceholderMember(Trip $trip, User $actor, array $data): TripMember
    {
        $this->assertWritable($trip);
        $name = trim((string) $data['display_name']);
        if ($name === '') {
            throw ValidationException::withMessages(['display_name' => 'Enter the member name.']);
        }

        $role = $data['role'] ?? 'member';
        if (! in_array($role, ['member', 'admin'], true)) {
            throw ValidationException::withMessages(['role' => 'Choose member or admin.']);
        }

        $email = isset($data['email']) ? strtolower(trim((string) $data['email'])) : null;
        $existing = $email
            ? $trip->members()->where('email', $email)->where('is_placeholder', false)->first()
            : null;
        if ($existing) {
            throw ValidationException::withMessages(['email' => 'This person is already a member of the trip.']);
        }

        $mobile = isset($data['mobile']) ? trim((string) $data['mobile']) : null;
        $mobile = $mobile !== '' ? $mobile : null;

        $member = TripMember::create([
            'trip_id' => $trip->id,
            'user_id' => null,
            'display_name' => $name,
            'email' => $email,
            'mobile' => $mobile,
            'role' => $role,
            'status' => 'active',
            'is_placeholder' => true,
            'joined_at' => now(),
            'invited_by' => $actor->id,
        ]);

        $this->activity->log($trip, $actor, 'member.added', $member, [
            'display_name' => $member->display_name,
            'role' => $role,
        ]);

        return $member;
    }

    public function updateMember(Trip $trip, User $actor, TripMember $member, array $data): TripMember
    {
        if ($member->trip_id !== $trip->id) {
            abort(404);
        }
        if ($member->isOwner() && isset($data['role'])) {
            throw ValidationException::withMessages(['role' => 'The trip owner role cannot be changed.']);
        }

        $before = $member->only(['display_name', 'mobile', 'role', 'status']);

        if (isset($data['display_name'])) {
            $name = trim((string) $data['display_name']);
            if ($name === '') {
                throw ValidationException::withMessages(['display_name' => 'Enter the member name.']);
            }
            $member->display_name = $name;
        }
        if (array_key_exists('mobile', $data)) {
            $mobile = isset($data['mobile']) ? trim((string) $data['mobile']) : null;
            $member->mobile = ($mobile !== null && $mobile !== '') ? $mobile : null;
        }
        if (isset($data['role']) && ! $member->isOwner()) {
            if (! in_array($data['role'], ['member', 'admin'], true)) {
                throw ValidationException::withMessages(['role' => 'Choose member or admin.']);
            }
            $member->role = $data['role'];
        }
        if (isset($data['status'])) {
            if (! in_array($data['status'], ['active', 'inactive'], true)) {
                throw ValidationException::withMessages(['status' => 'Choose active or inactive.']);
            }
            if ($member->isOwner() && $data['status'] !== 'active') {
                throw ValidationException::withMessages(['status' => 'The trip owner must remain active.']);
            }
            $member->status = $data['status'];
        }
        $member->save();

        $this->activity->log($trip, $actor, 'member.updated', $member, [
            'before' => $before,
            'after' => $member->only(['display_name', 'mobile', 'role', 'status']),
        ]);

        return $member;
    }

    public function removeMember(Trip $trip, User $actor, TripMember $member): void
    {
        if ($member->trip_id !== $trip->id) {
            abort(404);
        }
        if ($member->isOwner()) {
            throw ValidationException::withMessages(['member' => 'The trip owner cannot be removed.']);
        }

        $hasLedger = $member->payerRows()->exists()
            || $member->splits()->exists()
            || $member->outgoingSettlements()->exists()
            || $member->incomingSettlements()->exists()
            || $trip->fund?->transactions()->where('member_id', $member->id)->exists();

        if ($hasLedger) {
            $member->update(['status' => 'inactive']);
            $action = 'member.deactivated';
        } else {
            $member->delete();
            $action = 'member.removed';
        }

        $this->activity->log($trip, $actor, $action, $member, ['display_name' => $member->display_name]);
    }

    /** @return array{0: TripInvitation, 1: string} */
    public function createInvitation(Trip $trip, User $actor, array $data): array
    {
        $this->assertWritable($trip);
        $role = $data['role'] ?? 'member';
        if (! in_array($role, ['member', 'admin'], true)) {
            throw ValidationException::withMessages(['role' => 'Choose member or admin.']);
        }

        $email = isset($data['invited_email']) ? strtolower(trim((string) $data['invited_email'])) : null;
        $member = null;
        if (! empty($data['member_id'])) {
            $member = $trip->members()->whereKey((int) $data['member_id'])->first();
            if (! $member) {
                throw ValidationException::withMessages(['member_id' => 'Choose a member from this trip.']);
            }
            if ($member->user_id) {
                throw ValidationException::withMessages(['member_id' => 'This member is already linked to an account.']);
            }
        }

        $expiresInDays = (int) ($data['expires_in_days'] ?? 7);
        if ($expiresInDays < 1 || $expiresInDays > 30) {
            throw ValidationException::withMessages(['expires_in_days' => 'Invitations can last between 1 and 30 days.']);
        }

        $maxUses = (int) ($data['max_uses'] ?? 1);
        if ($maxUses < 1 || $maxUses > 50) {
            throw ValidationException::withMessages(['max_uses' => 'Invitations can have between 1 and 50 uses.']);
        }

        $token = Str::random(48);
        $code = $this->uniqueCode();

        $invitation = TripInvitation::create([
            'trip_id' => $trip->id,
            'token_hash' => hash('sha256', $token),
            'code' => $code,
            'role' => $role,
            'invited_email' => $email,
            'member_id' => $member?->id,
            'created_by' => $actor->id,
            'expires_at' => now()->addDays($expiresInDays),
            'max_uses' => $maxUses,
        ]);

        $this->activity->log($trip, $actor, 'invitation.created', $invitation, [
            'role' => $role,
            'email' => $email,
            'max_uses' => $maxUses,
        ]);

        return [$invitation, $token];
    }

    public function revokeInvitation(Trip $trip, User $actor, TripInvitation $invitation): TripInvitation
    {
        if ($invitation->trip_id !== $trip->id) {
            abort(404);
        }
        if (! $invitation->revoked_at) {
            $invitation->update(['revoked_at' => now()]);
            $this->activity->log($trip, $actor, 'invitation.revoked', $invitation);
        }

        return $invitation;
    }

    public function findInvitation(string $tokenOrCode): ?TripInvitation
    {
        $tokenOrCode = trim($tokenOrCode);
        if ($tokenOrCode === '') {
            return null;
        }

        return TripInvitation::with(['trip', 'creator', 'member'])
            ->where('token_hash', hash('sha256', $tokenOrCode))
            ->orWhere('code', strtoupper($tokenOrCode))
            ->first();
    }

    public function acceptInvitation(User $actor, string $tokenOrCode): TripMember
    {
        $invitation = $this->findInvitation($tokenOrCode);
        if (! $invitation) {
            throw ValidationException::withMessages(['invitation' => 'This invitation link is invalid.']);
        }
        if (! $invitation->isUsable()) {
            throw ValidationException::withMessages(['invitation' => 'This invitation has expired or is no longer available.']);
        }

        $trip = $invitation->trip;
        if ($invitation->invited_email && strcasecmp($invitation->invited_email, $actor->email) !== 0) {
            throw ValidationException::withMessages([
                'invitation' => 'This invitation was sent to a different email address.',
            ]);
        }

        $member = DB::transaction(function () use ($invitation, $trip, $actor) {
            /** @var TripInvitation $locked */
            $locked = TripInvitation::whereKey($invitation->id)->lockForUpdate()->firstOrFail();
            if (! $locked->isUsable()) {
                throw ValidationException::withMessages(['invitation' => 'This invitation is no longer available.']);
            }

            $existing = $trip->members()->where('user_id', $actor->id)->first();
            if ($existing) {
                if ($locked->max_uses > $locked->uses) {
                    $locked->increment('uses');
                }

                return $existing;
            }

            $member = null;
            if ($locked->member_id) {
                $member = $trip->members()
                    ->whereKey($locked->member_id)
                    ->whereNull('user_id')
                    ->lockForUpdate()
                    ->first();
            }

            if ($member) {
                $member->update([
                    'user_id' => $actor->id,
                    'email' => $actor->email,
                    'display_name' => $member->display_name ?: $actor->name,
                    'is_placeholder' => false,
                    'status' => 'active',
                    'joined_at' => now(),
                ]);
            } else {
                $member = TripMember::create([
                    'trip_id' => $trip->id,
                    'user_id' => $actor->id,
                    'display_name' => $actor->name,
                    'email' => $actor->email,
                    'role' => $locked->role,
                    'status' => 'active',
                    'is_placeholder' => false,
                    'joined_at' => now(),
                    'invited_by' => $locked->created_by,
                ]);
            }

            $locked->increment('uses');
            $this->activity->log($trip, $actor, 'member.joined', $member, [
                'invitation_id' => $locked->id,
                'role' => $member->role,
            ]);

            return $member;
        });

        try {
            $admins = $trip->members()->whereIn('role', ['owner', 'admin'])->whereNotNull('user_id')->with('user')->get()->pluck('user');
            $this->notifications->sendToMany(
                $admins,
                'member_joined',
                'New trip member',
                $actor->name.' joined '.$trip->name.'.',
                ['trip_id' => $trip->id, 'member_id' => $member->id],
                'invitations',
                $actor->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }

        return $member->load('user');
    }

    public function ensureDefaultCategories(): void
    {
        foreach (config('goasplit.default_categories', []) as $index => $category) {
            Category::withTrashed()->firstOrCreate(
                ['trip_id' => null, 'slug' => $category['slug']],
                [
                    'name' => $category['name'],
                    'icon' => $category['icon'] ?? 'receipt',
                    'color' => $category['color'] ?? '#0F766E',
                    'is_default' => true,
                    'sort_order' => $index,
                ]
            );
        }
    }

    public function previewInvitation(TripInvitation $invitation): array
    {
        return [
            'valid' => $invitation->isUsable(),
            'trip' => [
                'id' => $invitation->trip->id,
                'name' => $invitation->trip->name,
                'destination' => $invitation->trip->destination,
                'start_date' => $invitation->trip->start_date->toDateString(),
                'end_date' => $invitation->trip->end_date->toDateString(),
                'currency' => $invitation->trip->currency,
                'cover_image_url' => null,
            ],
            'inviter' => [
                'name' => $invitation->creator?->name,
            ],
            'role' => $invitation->role,
            'expires_at' => $invitation->expires_at->toIso8601String(),
            'uses_left' => max(0, $invitation->max_uses - $invitation->uses),
            'requires_email' => $invitation->invited_email,
        ];
    }

    private function uniqueCode(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $code = '';
            for ($i = 0; $i < 8; $i++) {
                $code .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
            if (! TripInvitation::where('code', $code)->exists()) {
                return $code;
            }
        }

        throw new \RuntimeException('Unable to generate a unique invitation code.');
    }

    private function validateDates(string $start, string $end): void
    {
        $startDate = Carbon::parse($start);
        $endDate = Carbon::parse($end);
        if ($endDate->lt($startDate)) {
            throw ValidationException::withMessages(['end_date' => 'The end date must be on or after the start date.']);
        }
        if ($startDate->diffInDays($endDate) > 365) {
            throw ValidationException::withMessages(['end_date' => 'A trip cannot be longer than 365 days.']);
        }
    }

    private function assertWritable(Trip $trip): void
    {
        if ($trip->isReadOnly()) {
            throw ValidationException::withMessages(['trip' => 'This trip is closed or archived and cannot be changed.']);
        }
    }
}
