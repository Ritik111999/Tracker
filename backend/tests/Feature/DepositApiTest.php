<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class DepositApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_a_held_deposit_does_not_change_member_balances(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember] = $members;

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits', [
                'title' => 'Villa security deposit',
                'amount_minor' => 50000,
                'paid_by_member_id' => $ownerMember->id,
                'deposit_date' => '2026-12-29',
                'notes' => 'Refundable on checkout',
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'held')
            ->assertJsonPath('data.held_amount_minor', 50000);

        $balances = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->assertOk();

        foreach ($balances->json('balances.members') as $row) {
            $this->assertSame(0, $row['net_minor']);
        }
    }

    public function test_returning_and_forfeiting_a_deposit_updates_status_and_creates_a_shared_expense(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $depositId = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits', [
                'title' => 'Scooter deposit',
                'amount_minor' => 50000,
                'paid_by_member_id' => $ownerMember->id,
                'deposit_date' => '2026-12-29',
            ])
            ->json('data.id');

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits/'.$depositId.'/return', [
                'amount_minor' => 20000,
                'refund_date' => '2027-01-01',
                'reason' => 'Returned part of the deposit',
            ])
            ->assertOk()
            ->assertJsonPath('data.returned_amount_minor', 20000)
            ->assertJsonPath('data.status', 'partially_returned')
            ->assertJsonPath('data.held_amount_minor', 30000);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits/'.$depositId.'/forfeit', [
                'amount_minor' => 30000,
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
                'transaction_date' => '2027-01-02',
                'notes' => 'Scratched the scooter',
            ])
            ->assertOk()
            ->assertJsonPath('data.forfeited_amount_minor', 30000)
            ->assertJsonPath('data.held_amount_minor', 0);

        $this->assertDatabaseHas('expenses', [
            'trip_id' => $trip->id,
            'title' => 'Deposit forfeited: Scooter deposit',
            'amount_minor' => 30000,
        ]);

        $balances = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->assertOk();
        $rows = collect($balances->json('balances.members'))->keyBy('member_id');
        $this->assertSame(15000, $rows[$ownerMember->id]['net_minor']);
        $this->assertSame(-15000, $rows[$friendMember->id]['net_minor']);
    }

    public function test_only_an_admin_can_return_or_forfeit_a_deposit(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember] = $members;

        $depositId = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits', [
                'title' => 'Bike deposit',
                'amount_minor' => 20000,
                'paid_by_member_id' => $ownerMember->id,
                'deposit_date' => '2026-12-29',
            ])
            ->json('data.id');

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits/'.$depositId.'/return', [
                'amount_minor' => 10000,
            ])
            ->assertForbidden();

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/deposits/'.$depositId.'/forfeit', [
                'amount_minor' => 10000,
            ])
            ->assertForbidden();
    }
}
