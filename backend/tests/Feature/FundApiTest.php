<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class FundApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_fund_contribution_and_fund_paid_expense_are_tracked_separately_from_member_debts(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/contributions', [
                'amount_minor' => 100000,
                'note' => 'Advance for the villa',
            ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'contribution')
            ->assertJsonPath('data.amount_minor', 100000);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Villa deposit',
                'amount_minor' => 100000,
                'transaction_date' => '2026-12-29',
                'split_method' => 'equal',
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
                'payers' => [
                    ['payer_type' => 'fund', 'amount_minor' => 100000],
                ],
            ])
            ->assertCreated()
            ->assertJsonPath('data.payers.0.payer_type', 'fund');

        $balances = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->assertOk();

        $rows = collect($balances->json('balances.members'))->keyBy('member_id');
        $this->assertSame(0, $rows[$ownerMember->id]['net_minor']);
        $this->assertSame(0, $rows[$friendMember->id]['net_minor']);
        $this->assertSame(50000, $rows[$ownerMember->id]['fund_consumption_minor']);
        $this->assertSame(50000, $rows[$friendMember->id]['fund_consumption_minor']);

        $fund = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/fund')
            ->assertOk()
            ->assertJsonPath('available_minor', 0)
            ->assertJsonPath('contributed_minor', 100000)
            ->assertJsonPath('spent_minor', 100000);

        $positions = collect($fund->json('positions'))->keyBy('member_id');
        $this->assertSame(50000, $positions[$ownerMember->id]['amount_minor']);
        $this->assertSame(-50000, $positions[$friendMember->id]['amount_minor']);
    }

    public function test_a_fund_payment_cannot_exceed_the_available_balance(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember] = $members;

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/contributions', ['amount_minor' => 50000])
            ->assertCreated();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Too expensive',
                'amount_minor' => 60000,
                'transaction_date' => '2026-12-29',
                'split_method' => 'individual',
                'participants' => [['member_id' => $ownerMember->id]],
                'payers' => [['payer_type' => 'fund', 'amount_minor' => 60000]],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payers']);

        $this->assertDatabaseCount('expenses', 0);
    }

    public function test_withdrawals_and_refunds_require_admin_and_respect_fund_ownership(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/contributions', ['amount_minor' => 200000])
            ->assertCreated();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Scooters',
                'amount_minor' => 100000,
                'transaction_date' => '2026-12-30',
                'split_method' => 'equal',
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
                'payers' => [['payer_type' => 'fund', 'amount_minor' => 100000]],
            ])
            ->assertCreated();

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/withdrawals', ['amount_minor' => 10000])
            ->assertForbidden();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/withdrawals', [
                'amount_minor' => 50000,
                'member_id' => $ownerMember->id,
                'note' => 'Cash returned to owner',
            ])
            ->assertCreated()
            ->assertJsonPath('data.type', 'withdrawal')
            ->assertJsonPath('data.amount_minor', -50000);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/fund')
            ->assertOk()
            ->assertJsonPath('available_minor', 50000)
            ->assertJsonPath('withdrawn_minor', 50000);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/refund', [
                'allocations' => [
                    ['member_id' => $ownerMember->id, 'amount_minor' => 50000],
                ],
            ])
            ->assertCreated();

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/fund')
            ->assertOk()
            ->assertJsonPath('available_minor', 0);
    }
}
