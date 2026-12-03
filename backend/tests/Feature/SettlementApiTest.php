<?php

namespace Tests\Feature;

use App\Models\Settlement;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class SettlementApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_recording_and_confirming_a_settlement_clears_the_balance(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);

        $settlement = $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements', [
                'from_member_id' => $friendMember->id,
                'to_member_id' => $ownerMember->id,
                'amount_minor' => 50000,
                'payment_date' => '2026-12-31',
                'payment_method' => 'upi',
                'transaction_reference' => 'UPI-9241',
            ]);

        $settlement->assertCreated()
            ->assertJsonPath('data.status', Settlement::STATUS_PENDING)
            ->assertJsonPath('data.amount_minor', 50000);

        $settlementId = $settlement->json('data.id');

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements/'.$settlementId.'/confirm')
            ->assertForbidden();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements/'.$settlementId.'/confirm')
            ->assertOk()
            ->assertJsonPath('data.status', Settlement::STATUS_CONFIRMED)
            ->assertJsonPath('data.confirmed_by', $owner->id);

        $balances = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->assertOk();

        $rows = collect($balances->json('balances.members'))->keyBy('member_id');
        $this->assertSame(0, $rows[$ownerMember->id]['net_minor']);
        $this->assertSame(0, $rows[$friendMember->id]['net_minor']);
        $this->assertCount(0, $balances->json('balances.suggestions'));
    }

    public function test_a_pending_settlement_can_be_cancelled_by_the_payer(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $id = $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements', [
                'from_member_id' => $friendMember->id,
                'to_member_id' => $ownerMember->id,
                'amount_minor' => 25000,
                'payment_date' => '2026-12-31',
            ])
            ->json('data.id');

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements/'.$id.'/cancel')
            ->assertOk()
            ->assertJsonPath('data.status', Settlement::STATUS_CANCELLED);
    }

    public function test_a_confirmed_settlement_can_be_reversed_by_a_participant(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $id = $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements', [
                'from_member_id' => $friendMember->id,
                'to_member_id' => $ownerMember->id,
                'amount_minor' => 25000,
                'payment_date' => '2026-12-31',
            ])
            ->json('data.id');

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements/'.$id.'/confirm')
            ->assertOk();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements/'.$id.'/reverse', [
                'reason' => 'Bank transfer failed',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', Settlement::STATUS_REVERSED)
            ->assertJsonPath('data.reversal_reason', 'Bank transfer failed');
    }

    public function test_a_settlement_cannot_use_a_member_from_another_trip(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [, $otherMembers] = $this->makeTripWithMembers(['Someone', 'Else']);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/settlements', [
                'from_member_id' => $members[0]->id,
                'to_member_id' => $otherMembers[0]->id,
                'amount_minor' => 10000,
                'payment_date' => '2026-12-31',
            ])
            ->assertUnprocessable();
    }

    public function test_split_equally_includes_newly_added_guest_members_in_past_equal_expenses(): void
    {
        $owner = \App\Models\User::factory()->create();
        $tripResponse = $this->actingAs($owner)->postJson('/api/v1/trips', [
            'name' => 'Goa',
            'destination' => 'North Goa',
            'start_date' => '2026-12-29',
            'end_date' => '2026-12-31',
            'currency' => 'INR',
        ])->assertCreated();

        $tripId = $tripResponse->json('data.id');
        $ownerMemberId = $tripResponse->json('data.members.0.id');

        $this->actingAs($owner)->postJson('/api/v1/trips/'.$tripId.'/expenses', [
            'title' => 'Petrol',
            'amount_minor' => 700000,
            'currency' => 'INR',
            'transaction_date' => '2026-12-29',
            'split_method' => 'equal',
            'payers' => [['payer_type' => 'member', 'member_id' => $ownerMemberId, 'amount_minor' => 700000]],
            'participants' => [['member_id' => $ownerMemberId]],
        ])->assertCreated();

        $guest = $this->actingAs($owner)->postJson('/api/v1/trips/'.$tripId.'/members', [
            'display_name' => 'Sagar',
        ])->assertCreated();
        $guestMemberId = $guest->json('data.id');

        $before = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$tripId.'/balances')
            ->assertOk();
        $before->assertJsonPath('balances.totals.unsplit_equal_expenses_count', 1);
        $this->assertCount(0, $before->json('balances.suggestions'));

        $after = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$tripId.'/balances/split-equally')
            ->assertOk();

        $after->assertJsonPath('updated_count', 1)
            ->assertJsonPath('balances.totals.unsplit_equal_expenses_count', 0)
            ->assertJsonPath('balances.suggestions.0.from_member_id', $guestMemberId)
            ->assertJsonPath('balances.suggestions.0.to_member_id', $ownerMemberId)
            ->assertJsonPath('balances.suggestions.0.amount_minor', 350000);
    }
}
