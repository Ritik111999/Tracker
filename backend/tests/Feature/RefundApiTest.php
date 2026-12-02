<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class RefundApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_a_refund_reduces_balances_and_can_be_voided(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $expenseId = $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);

        $refund = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses/'.$expenseId.'/refunds', [
                'amount_minor' => 20000,
                'type' => 'merchant',
                'received_by_member_id' => $ownerMember->id,
                'refund_date' => '2026-12-31',
                'reason' => 'Two dishes were cancelled',
            ]);

        $refund->assertCreated()
            ->assertJsonPath('data.amount_minor', 20000)
            ->assertJsonPath('data.status', 'recorded');

        $balances = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->assertOk();
        $rows = collect($balances->json('balances.members'))->keyBy('member_id');
        $this->assertSame(40000, $rows[$ownerMember->id]['net_minor']);
        $this->assertSame(-40000, $rows[$friendMember->id]['net_minor']);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/expenses/'.$expenseId)
            ->assertOk()
            ->assertJsonPath('data.refunded_minor', 20000);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/refunds/'.$refund->json('data.id').'/void', [
                'reason' => 'Refund was recorded by mistake',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'voided');

        $after = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->json('balances.members');
        $rows = collect($after)->keyBy('member_id');
        $this->assertSame(50000, $rows[$ownerMember->id]['net_minor']);
        $this->assertSame(-50000, $rows[$friendMember->id]['net_minor']);
    }

    public function test_cumulative_refunds_cannot_exceed_the_expense_total(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $expenseId = $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses/'.$expenseId.'/refunds', [
                'amount_minor' => 80000,
                'refund_date' => '2026-12-31',
            ])
            ->assertCreated();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses/'.$expenseId.'/refunds', [
                'amount_minor' => 30000,
                'refund_date' => '2026-12-31',
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['amount_minor']);
    }

    public function test_only_the_expense_creator_or_an_admin_can_record_refunds(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $expenseId = $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses/'.$expenseId.'/refunds', [
                'amount_minor' => 10000,
                'refund_date' => '2026-12-31',
            ])
            ->assertForbidden();
    }

    public function test_a_refund_on_a_fund_paid_expense_is_credited_back_to_the_fund(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/fund/contributions', ['amount_minor' => 100000])
            ->assertCreated();

        $expenseId = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Villa deposit',
                'amount_minor' => 50000,
                'transaction_date' => '2026-12-29',
                'split_method' => 'equal',
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
                'payers' => [['payer_type' => 'fund', 'amount_minor' => 50000]],
            ])
            ->json('data.id');

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/fund')
            ->assertOk()
            ->assertJsonPath('available_minor', 50000);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses/'.$expenseId.'/refunds', [
                'amount_minor' => 10000,
                'refund_date' => '2026-12-31',
                'reason' => 'Partial villa refund',
            ])
            ->assertCreated();

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/fund')
            ->assertOk()
            ->assertJsonPath('available_minor', 60000)
            ->assertJsonPath('refunded_minor', 10000);
    }
}
