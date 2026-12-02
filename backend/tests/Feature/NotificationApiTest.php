<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Feature\Concerns\BuildsTrips;
use Tests\TestCase;

class NotificationApiTest extends TestCase
{
    use BuildsTrips, RefreshDatabase;

    public function test_expense_activity_creates_notifications_that_can_be_read(): void
    {
        [$trip, $members, $users] = $this->makeTripWithMembers();
        [$owner, $friend] = $users;
        [$ownerMember, $friendMember] = $members;

        $this->createEqualExpense($trip, $owner, $ownerMember, [$ownerMember, $friendMember]);

        $this->assertDatabaseHas('notifications', [
            'notifiable_id' => $friend->id,
            'notifiable_type' => \App\Models\User::class,
        ]);

        $list = $this->actingAs($friend)
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('meta.unread_count', 1);

        $this->assertCount(1, $list->json('notifications'));
        $this->assertSame('expense_created', $list->json('notifications.0.type'));
        $this->assertStringContainsString('Beach shack dinner', $list->json('notifications.0.body'));

        $notificationId = $list->json('notifications.0.id');

        $this->actingAs($friend)
            ->getJson('/api/v1/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 1);

        $this->actingAs($friend)
            ->postJson('/api/v1/notifications/'.$notificationId.'/read')
            ->assertOk();

        $this->actingAs($friend)
            ->getJson('/api/v1/notifications/unread-count')
            ->assertOk()
            ->assertJsonPath('unread_count', 0);

        $this->actingAs($owner)
            ->getJson('/api/v1/notifications')
            ->assertOk()
            ->assertJsonPath('meta.unread_count', 0);
    }

    public function test_a_device_push_token_can_be_registered_and_removed(): void
    {
        [$trip, , $users] = $this->makeTripWithMembers();
        [$owner] = $users;

        $device = $this->actingAs($owner)
            ->postJson('/api/v1/auth/devices', [
                'token' => 'fcm-token-abc123',
                'platform' => 'android',
                'device_name' => 'Pixel 9',
            ]);

        $device->assertCreated()
            ->assertJsonPath('device.platform', 'android')
            ->assertJsonPath('device.device_name', 'Pixel 9');

        $this->assertDatabaseHas('device_push_subscriptions', [
            'user_id' => $owner->id,
            'token' => 'fcm-token-abc123',
        ]);

        $this->actingAs($owner)
            ->deleteJson('/api/v1/auth/devices/'.$device->json('device.id'))
            ->assertOk();

        $this->assertDatabaseMissing('device_push_subscriptions', [
            'token' => 'fcm-token-abc123',
        ]);
    }
}
