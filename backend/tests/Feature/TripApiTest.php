<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TripApiTest extends TestCase
{
    use RefreshDatabase;

    private function createTrip(User $owner, array $overrides = []): Trip
    {
        $response = $this->actingAs($owner)->postJson('/api/v1/trips', array_merge([
            'name' => 'Winter in Kerala',
            'destination' => 'Munnar and Alleppey',
            'description' => 'Backwaters, tea estates and a houseboat.',
            'start_date' => '2026-12-20',
            'end_date' => '2026-12-27',
            'currency' => 'INR',
            'planned_budget_minor' => 8000000,
        ], $overrides));

        $response->assertCreated();

        return Trip::findOrFail($response->json('data.id'));
    }

    public function test_creating_a_trip_bootstraps_membership_fund_and_default_categories(): void
    {
        $owner = User::factory()->create();
        $trip = $this->createTrip($owner);

        $this->assertDatabaseHas('trip_members', [
            'trip_id' => $trip->id,
            'user_id' => $owner->id,
            'role' => 'owner',
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('trip_funds', ['trip_id' => $trip->id, 'status' => 'active']);
        $this->assertGreaterThanOrEqual(5, Category::whereNull('trip_id')->where('is_default', true)->count());
        $this->assertDatabaseHas('activity_logs', ['trip_id' => $trip->id, 'action' => 'trip.created']);
    }

    public function test_a_member_can_view_the_trip_but_a_stranger_cannot(): void
    {
        $owner = User::factory()->create();
        $trip = $this->createTrip($owner);
        $member = User::factory()->create();
        TripMember::create([
            'trip_id' => $trip->id,
            'user_id' => $member->id,
            'display_name' => $member->name,
            'email' => $member->email,
            'role' => 'member',
            'status' => 'active',
            'is_placeholder' => false,
            'joined_at' => now(),
        ]);

        $this->actingAs($member)
            ->getJson('/api/v1/trips/'.$trip->id)
            ->assertOk()
            ->assertJsonPath('data.name', 'Winter in Kerala')
            ->assertJsonPath('data.my_member_id', $trip->members()->where('user_id', $member->id)->value('id'));

        $this->actingAs(User::factory()->create())
            ->getJson('/api/v1/trips/'.$trip->id)
            ->assertForbidden();

        $this->actingAs($owner)
            ->getJson('/api/v1/trips')
            ->assertOk()
            ->assertJsonCount(1, 'data');
    }

    public function test_trip_dates_are_validated(): void
    {
        $owner = User::factory()->create();

        $this->actingAs($owner)->postJson('/api/v1/trips', [
            'name' => 'Impossible trip',
            'destination' => 'Nowhere',
            'start_date' => '2026-12-27',
            'end_date' => '2026-12-20',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['end_date']);
    }

    public function test_an_admin_can_add_a_placeholder_member_and_only_admin_can_do_so(): void
    {
        $owner = User::factory()->create();
        $trip = $this->createTrip($owner);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/members', [
                'display_name' => 'Kabir',
                'email' => 'kabir@example.com',
            ])
            ->assertCreated()
            ->assertJsonPath('data.display_name', 'Kabir')
            ->assertJsonPath('data.is_placeholder', true);

        $memberUser = User::factory()->create();
        TripMember::create([
            'trip_id' => $trip->id,
            'user_id' => $memberUser->id,
            'display_name' => $memberUser->name,
            'email' => $memberUser->email,
            'role' => 'member',
            'status' => 'active',
            'is_placeholder' => false,
            'joined_at' => now(),
        ]);

        $this->actingAs($memberUser)
            ->postJson('/api/v1/trips/'.$trip->id.'/members', ['display_name' => 'Nope'])
            ->assertForbidden();
    }

    public function test_closing_a_trip_makes_writes_read_only_until_reopened(): void
    {
        $owner = User::factory()->create();
        $trip = $this->createTrip($owner);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/close')
            ->assertOk()
            ->assertJsonPath('data.is_read_only', true);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/expenses', [
                'title' => 'Late entry',
                'amount_minor' => 10000,
                'transaction_date' => '2026-12-21',
                'split_method' => 'equal',
            ])
            ->assertStatus(423);

        $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/reopen')
            ->assertOk()
            ->assertJsonPath('data.is_read_only', false);
    }

    public function test_only_the_owner_can_delete_a_trip(): void
    {
        $owner = User::factory()->create();
        $admin = User::factory()->create();
        $trip = $this->createTrip($owner);
        TripMember::create([
            'trip_id' => $trip->id,
            'user_id' => $admin->id,
            'display_name' => $admin->name,
            'email' => $admin->email,
            'role' => 'admin',
            'status' => 'active',
            'is_placeholder' => false,
            'joined_at' => now(),
        ]);

        $this->actingAs($admin)
            ->deleteJson('/api/v1/trips/'.$trip->id)
            ->assertForbidden();

        $this->actingAs($owner)
            ->deleteJson('/api/v1/trips/'.$trip->id)
            ->assertOk();

        $this->assertSoftDeleted('trips', ['id' => $trip->id]);
    }

    public function test_member_phone_numbers_are_stored_and_exposed_across_endpoints(): void
    {
        $owner = User::factory()->create(['mobile' => '+919820011001']);
        $friend = User::factory()->create(['mobile' => '+919820011002']);
        $trip = $this->createTrip($owner);

        TripMember::create([
            'trip_id' => $trip->id,
            'user_id' => $friend->id,
            'display_name' => $friend->name,
            'email' => $friend->email,
            'role' => 'member',
            'status' => 'active',
            'is_placeholder' => false,
            'joined_at' => now(),
        ]);

        $guest = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/members', [
                'display_name' => 'Rohan Guest',
                'mobile' => '+919820099999',
            ])
            ->assertCreated()
            ->assertJsonPath('data.mobile', '+919820099999');

        $guestId = $guest->json('data.id');

        $this->actingAs($owner)
            ->patchJson('/api/v1/trips/'.$trip->id.'/members/'.$guestId, [
                'mobile' => '+919820088888',
            ])
            ->assertOk()
            ->assertJsonPath('data.mobile', '+919820088888');

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/members')
            ->assertOk()
            ->assertJsonFragment(['display_name' => $friend->name, 'mobile' => '+919820011002'])
            ->assertJsonFragment(['display_name' => 'Rohan Guest', 'mobile' => '+919820088888']);

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/balances/members/'.$guestId)
            ->assertOk()
            ->assertJsonPath('member.mobile', '+919820088888');

        $this->actingAs($owner)
            ->getJson('/api/v1/trips/'.$trip->id.'/locations')
            ->assertOk()
            ->assertJsonFragment(['display_name' => $friend->name, 'mobile' => '+919820011002']);
    }
}
