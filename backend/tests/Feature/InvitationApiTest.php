<?php

namespace Tests\Feature;

use App\Models\Trip;
use App\Models\TripInvitation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InvitationApiTest extends TestCase
{
    use RefreshDatabase;

    private function tripFor(User $owner): Trip
    {
        $response = $this->actingAs($owner)->postJson('/api/v1/trips', [
            'name' => 'Goa New Year',
            'destination' => 'Anjuna, Goa',
            'start_date' => '2026-12-29',
            'end_date' => '2027-01-02',
        ]);
        $response->assertCreated();

        return Trip::findOrFail($response->json('data.id'));
    }

    public function test_a_placeholder_member_can_be_linked_through_an_invitation(): void
    {
        $owner = User::factory()->create(['name' => 'Aarav']);
        $trip = $this->tripFor($owner);

        $memberId = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/members', [
                'display_name' => 'Meera',
                'email' => 'meera@example.com',
            ])
            ->json('data.id');

        $invite = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/invitations', [
                'member_id' => $memberId,
                'invited_email' => 'meera@example.com',
                'max_uses' => 2,
            ]);

        $invite->assertCreated()
            ->assertJsonPath('invitation.member.id', $memberId)
            ->assertJsonPath('invitation.uses_left', 2);

        $token = $invite->json('invitation.token');
        $this->assertNotEmpty($token);
        $this->assertNotEmpty($invite->json('invitation.code'));

        $this->getJson('/api/v1/invitations/'.$token)
            ->assertOk()
            ->assertJsonPath('valid', true)
            ->assertJsonPath('trip.name', 'Goa New Year')
            ->assertJsonPath('requires_email', 'meera@example.com');

        $invitee = User::factory()->create(['email' => 'meera@example.com', 'name' => 'Meera']);

        $this->actingAs($invitee)
            ->postJson('/api/v1/invitations/accept', ['token' => $token])
            ->assertOk()
            ->assertJsonPath('member.id', $memberId)
            ->assertJsonPath('trip_id', $trip->id);

        $this->assertDatabaseHas('trip_members', [
            'id' => $memberId,
            'user_id' => $invitee->id,
            'is_placeholder' => false,
            'status' => 'active',
        ]);
        $this->assertDatabaseHas('activity_logs', [
            'trip_id' => $trip->id,
            'action' => 'member.joined',
        ]);

        $this->actingAs($invitee)
            ->getJson('/api/v1/trips/'.$trip->id)
            ->assertOk()
            ->assertJsonPath('data.my_role', 'member');
    }

    public function test_invitation_is_scoped_to_the_invited_email(): void
    {
        $owner = User::factory()->create();
        $trip = $this->tripFor($owner);

        $token = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/invitations', [
                'invited_email' => 'invited@example.com',
            ])
            ->json('invitation.token');

        $this->actingAs(User::factory()->create(['email' => 'someone-else@example.com']))
            ->postJson('/api/v1/invitations/accept', ['token' => $token])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['invitation']);
    }

    public function test_an_invitation_code_joins_the_trip_once_and_cannot_be_reused_past_max_uses(): void
    {
        $owner = User::factory()->create();
        $trip = $this->tripFor($owner);

        $invite = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/invitations', [
                'role' => 'admin',
                'max_uses' => 1,
            ]);

        $code = $invite->json('invitation.code');

        $first = User::factory()->create();
        $this->actingAs($first)
            ->postJson('/api/v1/invitations/accept', ['code' => $code])
            ->assertOk()
            ->assertJsonPath('member.role', 'admin');

        $this->actingAs(User::factory()->create())
            ->postJson('/api/v1/invitations/accept', ['code' => $code])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['invitation']);
    }

    public function test_only_admins_can_create_or_revoke_invitations(): void
    {
        $owner = User::factory()->create();
        $trip = $this->tripFor($owner);
        $invitee = User::factory()->create();
        $token = $this->actingAs($owner)
            ->postJson('/api/v1/trips/'.$trip->id.'/invitations')
            ->json('invitation.token');

        $this->actingAs($invitee)
            ->postJson('/api/v1/invitations/accept', ['token' => $token])
            ->assertOk();

        $this->actingAs($invitee)
            ->postJson('/api/v1/trips/'.$trip->id.'/invitations')
            ->assertForbidden();

        $invitation = TripInvitation::where('trip_id', $trip->id)->latest('id')->firstOrFail();
        $this->actingAs($invitee)
            ->deleteJson('/api/v1/trips/'.$trip->id.'/invitations/'.$invitation->id)
            ->assertForbidden();
    }
}
