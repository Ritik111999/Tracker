<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class BudgetApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_group_budgets_are_admin_only_and_can_be_updated_in_place(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;

        $first = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'trip',
                'amount_minor' => 500000,
                'alert_thresholds' => [50, 75, 90, 100],
            ]);

        $first->assertCreated()
            ->assertJsonPath('data.scope', 'trip')
            ->assertJsonPath('data.amount_minor', 500000);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'trip',
                'amount_minor' => 600000,
            ])
            ->assertOk()
            ->assertJsonPath('data.amount_minor', 600000);

        $this->assertDatabaseCount('budgets', 1);

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'trip',
                'amount_minor' => 900000,
            ])
            ->assertForbidden();
    }

    public function test_personal_and_category_budgets_flow_into_the_summary(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'trip',
                'amount_minor' => 500000,
            ])
            ->assertCreated();

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'personal',
                'member_id' => $friendMember->id,
                'amount_minor' => 100000,
            ])
            ->assertCreated();

        $categoryId = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/categories')
            ->json('categories.0.id');

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'category',
                'category_id' => $categoryId,
                'amount_minor' => 80000,
            ])
            ->assertCreated();

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Beach shack dinner',
                'category_id' => $categoryId,
                'amount_minor' => 100000,
                'transaction_date' => '2026-12-30',
                'split_method' => 'equal',
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
                'payers' => [['member_id' => $ownerMember->id, 'amount_minor' => 100000]],
            ])
            ->assertCreated();

        $summary = $this->actingAs($friend)
            ->getJson('/api/v1/trips/'.$trip->id.'/budgets')
            ->assertOk();

        $data = $summary->json('summary');
        $this->assertSame(100000, $data['group_spent_minor']);
        $this->assertSame(500000, $data['group_budget_minor']);
        $this->assertSame(400000, $data['group_remaining_minor']);
        $this->assertSame(20, $data['group_percent']);
        $this->assertSame(50000, $data['my_shared_consumption_minor']);
        $this->assertSame(50000, $data['personal_remaining_minor']);
        $this->assertSame(80000, $data['categories'][0]['budget_minor']);
        $this->assertSame(100000, $data['categories'][0]['spent_minor']);
    }

    public function test_a_member_cannot_set_a_budget_for_someone_else(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->actingAs($friend)
            ->postJson('/api/v1/trips/'.$trip->id.'/budgets', [
                'scope' => 'personal',
                'member_id' => $ownerMember->id,
                'amount_minor' => 100000,
            ])
            ->assertForbidden();
    }

    public function test_budget_summary_computes_exact_integer_days_in_non_utc_timezone(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $trip->update([
            'timezone' => 'Asia/Kolkata',
            'start_date' => now('Asia/Kolkata')->subDay()->toDateString(),
            'end_date' => now('Asia/Kolkata')->addDays(4)->toDateString(),
            'planned_budget_minor' => 5000000,
        ]);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Villa Booking',
                'amount_minor' => 2945000,
                'transaction_date' => now('Asia/Kolkata')->toDateString(),
                'split_method' => 'equal',
                'participants' => [
                    ['member_id' => $ownerMember->id],
                    ['member_id' => $friendMember->id],
                ],
                'payers' => [['member_id' => $ownerMember->id, 'amount_minor' => 2945000]],
            ])
            ->assertCreated();

        $summary = $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/budgets')
            ->assertOk()
            ->json('summary');

        $this->assertSame(6, $summary['days']);
        $this->assertSame(2, $summary['elapsed_days']);
        $this->assertSame(4, $summary['remaining_days']);
        $this->assertSame(1472500, $summary['average_daily_spend_minor']);
        $this->assertSame(5890000, $summary['estimated_remaining_cost_minor']);
        $this->assertSame(513750, $summary['remaining_daily_allowance_minor']);
    }
}
