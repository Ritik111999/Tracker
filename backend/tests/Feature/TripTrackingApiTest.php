<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class TripTrackingApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_members_can_save_list_and_delete_journeys_with_cross_trip_isolation(): void
    {
        [$trip, , $users] = $this->makeTripWithMembers(['Aarav', 'Meera']);
        $outsider = User::factory()->create();

        $create = $this->actingAs($users[0])->postJson("/api/v1/trips/{$trip->id}/journeys", [
            'title' => 'Anjuna to Chapora ride',
            'mode' => 'bike',
            'duration_seconds' => 920,
            'points' => [
                ['lng' => 73.7407, 'lat' => 15.5736, 'recorded_at' => '2026-12-30T10:00:00Z'],
                ['lng' => 73.7380, 'lat' => 15.5880, 'recorded_at' => '2026-12-30T10:07:00Z'],
                ['lng' => 73.7367, 'lat' => 15.6033, 'recorded_at' => '2026-12-30T10:15:20Z'],
            ],
        ]);

        $create->assertCreated()
            ->assertJsonPath('data.title', 'Anjuna to Chapora ride')
            ->assertJsonPath('data.mode', 'bike')
            ->assertJsonPath('data.points_count', 3);

        $this->assertGreaterThan(3000, $create->json('data.distance_meters'));
        $journeyId = $create->json('data.id');

        $this->actingAs($users[1])->getJson("/api/v1/trips/{$trip->id}/journeys")
            ->assertOk()
            ->assertJsonCount(1, 'data');

        // Non-creator non-admin cannot delete creator's journey
        $this->actingAs($users[1])->deleteJson("/api/v1/trips/{$trip->id}/journeys/{$journeyId}")
            ->assertForbidden();

        // Outsider cannot read journeys
        $this->actingAs($outsider)->getJson("/api/v1/trips/{$trip->id}/journeys")
            ->assertForbidden();

        // Creator can delete
        $this->actingAs($users[0])->deleteJson("/api/v1/trips/{$trip->id}/journeys/{$journeyId}")
            ->assertOk();

        $this->actingAs($users[0])->getJson("/api/v1/trips/{$trip->id}/journeys")
            ->assertOk()
            ->assertJsonCount(0, 'data');
    }

    public function test_member_location_sharing_and_geofence_enter_exit_alerts(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers(['Aarav', 'Meera']);

        // Create a geofence at Anjuna Beach (500m radius)
        $fenceResp = $this->actingAs($users[0])->postJson("/api/v1/trips/{$trip->id}/geofences", [
            'name' => 'Anjuna Beach Meetup',
            'latitude' => 15.5736,
            'longitude' => 73.7407,
            'radius_meters' => 500,
            'notify_on_enter' => true,
            'notify_on_exit' => true,
        ]);
        $fenceResp->assertCreated()->assertJsonPath('data.name', 'Anjuna Beach Meetup');

        // Meera starts sharing outside the zone (Panaji, ~12 km away) -> no transition
        $this->actingAs($users[1])->postJson("/api/v1/trips/{$trip->id}/locations/me", [
            'is_sharing' => true,
            'latitude' => 15.4989,
            'longitude' => 73.8278,
        ])->assertOk()->assertJsonCount(0, 'geofence_transitions');

        // Snapshot shows Meera's coordinates while Aarav is not sharing
        $snap = $this->actingAs($users[0])->getJson("/api/v1/trips/{$trip->id}/locations")->assertOk();
        $meeraRow = collect($snap->json('members'))->firstWhere('member_id', $members[1]->id);
        $aaravRow = collect($snap->json('members'))->firstWhere('member_id', $members[0]->id);
        $this->assertTrue($meeraRow['is_sharing']);
        $this->assertEquals(15.4989, $meeraRow['latitude']);
        $this->assertFalse($aaravRow['is_sharing']);
        $this->assertNull($aaravRow['latitude']);

        // Meera moves inside Anjuna Beach zone -> triggers ENTERED once
        $enterResp = $this->actingAs($users[1])->postJson("/api/v1/trips/{$trip->id}/locations/me", [
            'is_sharing' => true,
            'latitude' => 15.5740,
            'longitude' => 73.7409,
        ])->assertOk();
        $this->assertSame('entered', $enterResp->json('geofence_transitions.0.event'));

        // Repeated ping inside same zone -> no duplicate notification
        $this->actingAs($users[1])->postJson("/api/v1/trips/{$trip->id}/locations/me", [
            'is_sharing' => true,
            'latitude' => 15.5738,
            'longitude' => 73.7406,
        ])->assertOk()->assertJsonCount(0, 'geofence_transitions');

        // Meera moves outside to Vagator (~3.3 km north) -> triggers EXITED
        $exitResp = $this->actingAs($users[1])->postJson("/api/v1/trips/{$trip->id}/locations/me", [
            'is_sharing' => true,
            'latitude' => 15.6033,
            'longitude' => 73.7367,
        ])->assertOk();
        $this->assertSame('exited', $exitResp->json('geofence_transitions.0.event'));

        // Aarav received 2 notifications (entered + exited)
        $this->assertSame(2, DB::table('notifications')->where('notifiable_id', $users[0]->id)->count());

        // Meera turns sharing OFF -> coordinates hidden from snapshot
        $this->actingAs($users[1])->postJson("/api/v1/trips/{$trip->id}/locations/me", [
            'is_sharing' => false,
        ])->assertOk();

        $afterPause = $this->actingAs($users[0])->getJson("/api/v1/trips/{$trip->id}/locations")->assertOk();
        $meeraPaused = collect($afterPause->json('members'))->firstWhere('member_id', $members[1]->id);
        $this->assertFalse($meeraPaused['is_sharing']);
        $this->assertNull($meeraPaused['latitude']);
    }

    public function test_missing_member_alert_trigger_and_acknowledge_flow(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers(['Aarav', 'Meera']);

        // Aarav triggers missing-member ring alert on Meera
        $trigger = $this->actingAs($users[0])->postJson(
            "/api/v1/trips/{$trip->id}/members/{$members[1]->id}/alert",
            ['message' => 'Where are you? Meet at Chapora gate!']
        );
        $trigger->assertCreated()
            ->assertJsonPath('data.status', 'ringing')
            ->assertJsonPath('data.target_member_id', $members[1]->id);

        $alertId = $trigger->json('data.id');

        // Meera sees incoming ringing alert globally
        $this->actingAs($users[1])->getJson('/api/v1/location-alerts/incoming')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $alertId);

        // Aarav does not see Meera's incoming alert as his own incoming alert
        $this->actingAs($users[0])->getJson('/api/v1/location-alerts/incoming')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Meera acknowledges and shares current coordinates
        $ack = $this->actingAs($users[1])->postJson(
            "/api/v1/trips/{$trip->id}/location-alerts/{$alertId}/acknowledge",
            ['latitude' => 15.5915, 'longitude' => 73.8104]
        );
        $ack->assertOk()->assertJsonPath('data.status', 'acknowledged');

        // Incoming ringing alerts now empty for Meera
        $this->actingAs($users[1])->getJson('/api/v1/location-alerts/incoming')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        // Meera's location is now shared on map snapshot
        $snap = $this->actingAs($users[0])->getJson("/api/v1/trips/{$trip->id}/locations")->assertOk();
        $meeraRow = collect($snap->json('members'))->firstWhere('member_id', $members[1]->id);
        $this->assertTrue($meeraRow['is_sharing']);
        $this->assertEquals(15.5915, $meeraRow['latitude']);
    }
}
