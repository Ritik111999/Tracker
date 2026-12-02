<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class SyncApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_pull_returns_trips_expenses_and_deleted_records_for_offline_replay(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $expenseId = $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);
        $deletedId = $this->createEqualExpense(
            $trip,
            $owner,
            $ownerMember,
            [$ownerMember, $friendMember],
            20000,
            'Cocktails'
        );

        $this->actingAs($owner)
            ->deleteJson('/api/v1/trips/'.$trip->id.'/expenses/'.$deletedId)
            ->assertOk();

        $response = $this->actingAs($friend)
            ->getJson('/api/v1/sync/pull')
            ->assertOk();

        $response->assertJsonPath('trips.0.id', $trip->id)
            ->assertJsonStructure(['server_time', 'since', 'notes']);

        $expenses = collect($response->json('expenses'))->keyBy('id');
        $this->assertTrue($expenses->has($expenseId));
        $this->assertTrue($expenses->has($deletedId));
        $this->assertNotNull($expenses[$deletedId]['deleted_at']);
        $this->assertCount(1, $response->json('trips'));
        $this->assertGreaterThan(0, count($response->json('categories')));

        foreach ($response->json('expenses') as $expense) {
            $this->assertSame($trip->id, $expense['trip_id']);
        }
    }

    public function test_pull_with_a_future_since_returns_no_changes(): void
    {
        [$trip, , $users] = $this->makeTripWithMembers();

        $response = $this->actingAs($users[0])
            ->getJson('/api/v1/sync/pull?since='.urlencode(now()->addDay()->toIso8601String()))
            ->assertOk();

        $this->assertCount(0, $response->json('trips'));
        $this->assertCount(0, $response->json('expenses'));
        $this->assertCount(0, $response->json('settlements'));
    }

    public function test_pull_only_returns_trips_the_user_belongs_to(): void
    {
        [$trip, , $users] = $this->makeTripWithMembers();
        $stranger = \App\Models\User::factory()->create();

        $response = $this->actingAs($stranger)
            ->getJson('/api/v1/sync/pull')
            ->assertOk();

        $this->assertCount(0, $response->json('trips'));
        $this->assertCount(0, $response->json('expenses'));
        $this->assertNotContains($trip->id, collect($response->json('trips'))->pluck('id'));
    }
}
