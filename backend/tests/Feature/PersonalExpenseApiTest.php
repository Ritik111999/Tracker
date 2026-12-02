<?php

namespace Tests\Feature;

use App\Models\PersonalExpense;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class PersonalExpenseApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_personal_expenses_are_private_and_can_be_converted_to_a_shared_expense(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $categoryId = $this->actingAs($friend)
            ->getJson('/api/v1/trips/'.$trip->id.'/categories')
            ->json('categories.0.id');

        $created = $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/personal-expenses', [
                'title' => 'Souvenir magnets',
                'amount_minor' => 30000,
                'category_id' => $categoryId,
                'transaction_date' => '2026-12-30',
                'payment_method' => 'cash',
            ]);

        $created->assertCreated()
            ->assertJsonPath('data.amount_minor', 30000)
            ->assertJsonPath('data.user_id', $friend->id);

        $personalId = $created->json('data.id');

        $this->actingAs($friend)
            ->getJson('/api/v1/trips/'.$trip->id.'/personal-expenses')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/personal-expenses')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/personal-expenses/'.$personalId)
            ->assertNotFound();

        $shared = $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/personal-expenses/'.$personalId.'/share', [
                'split_method' => 'equal',
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
            ]);

        $shared->assertCreated()
            ->assertJsonPath('data.amount_minor', 30000)
            ->assertJsonPath('data.source', 'personal')
            ->assertJsonPath('data.splits.0.amount_minor', 15000)
            ->assertJsonPath('data.splits.1.amount_minor', 15000);

        $this->assertSame(
            $shared->json('data.id'),
            PersonalExpense::findOrFail($personalId)->converted_expense_id
        );

        $this->actingAs($friend)
            ->deleteJson('/api/v1/trips/'.$trip->id.'/personal-expenses/'.$personalId)
            ->assertUnprocessable();

        $balances = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances')
            ->assertOk();
        $rows = collect($balances->json('balances.members'))->keyBy('member_id');
        $this->assertSame(-15000, $rows[$ownerMember->id]['net_minor']);
        $this->assertSame(15000, $rows[$friendMember->id]['net_minor']);
    }

    public function test_personal_expense_totals_appear_in_member_reports_and_personal_budgets(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$friend] = [$users[1]];
        [, $friendMember] = $members;

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/personal-expenses', [
                'title' => 'Spa afternoon',
                'amount_minor' => 40000,
                'transaction_date' => '2026-12-30',
                'payment_method' => 'credit_card',
            ])
            ->assertCreated();

        $report = $this->actingAs($friend)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/summary')
            ->assertOk();

        $this->assertSame(40000, $report->json('personal_spend_minor'));

        $members = $this->actingAs($friend)
            ->getJson('/api/v1/trips/'.$trip->id.'/reports/members')
            ->assertOk()
            ->json('members');

        $row = collect($members)->firstWhere('member_id', $friendMember->id);
        $this->assertSame(40000, $row['personal_spend_minor']);
        $this->assertSame(40000, $row['total_cost_minor']);
    }
}
