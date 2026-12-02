<?php

namespace Tests\Feature\Concerns;

use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;

trait BuildsTrips
{
    /**
     * Create a trip through the API and attach extra registered members directly.
     *
     * @param  array<int, string>  $names
     * @return array{0: Trip, 1: array<int, TripMember>, 2: array<int, User>}
     */
    protected function makeTripWithMembers(array $names = ['Aarav', 'Meera']): array
    {
        $users = array_map(fn (string $name) => User::factory()->create(['name' => $name]), $names);

        $response = $this->actingAs($users[0])->postJson('/api/v1/trips', [
            'name' => 'Goa New Year',
            'destination' => 'Anjuna, Goa',
            'start_date' => '2026-12-29',
            'end_date' => '2027-01-02',
            'currency' => 'INR',
        ]);
        $response->assertCreated();

        $trip = Trip::findOrFail($response->json('data.id'));
        $members = [$trip->members()->where('user_id', $users[0]->id)->firstOrFail()];

        foreach (array_slice($users, 1) as $user) {
            $members[] = TripMember::create([
                'trip_id' => $trip->id,
                'user_id' => $user->id,
                'display_name' => $user->name,
                'email' => $user->email,
                'role' => 'member',
                'status' => 'active',
                'is_placeholder' => false,
                'joined_at' => now(),
            ]);
        }

        return [$trip, $members, $users];
    }

    /**
     * Create an equal expense paid in full by the first member.
     *
     * @param  array<int, TripMember>  $participants
     */
    protected function createEqualExpense(
        Trip $trip,
        User $actor,
        TripMember $payer,
        array $participants,
        int $amountMinor = 100000,
        string $title = 'Beach shack dinner',
    ): int {
        $response = $this->actingAs($actor)->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
            'title' => $title,
            'amount_minor' => $amountMinor,
            'transaction_date' => '2026-12-30',
            'payment_method' => 'upi',
            'split_method' => 'equal',
            'participants' => array_map(fn (TripMember $member) => ['member_id' => $member->id], $participants),
            'payers' => [
                ['member_id' => $payer->id, 'amount_minor' => $amountMinor],
            ],
        ]);

        $response->assertCreated();

        return $response->json('data.id');
    }
}
