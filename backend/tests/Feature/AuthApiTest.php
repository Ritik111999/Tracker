<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AuthApiTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_user_can_register_and_receive_a_token(): void
    {
        $response = $this->postJson('/api/v1/auth/register', [
            'name' => 'Riya Sharma',
            'email' => 'RIYA@example.com',
            'password' => 'Password123!',
            'password_confirmation' => 'Password123!',
            'device_name' => 'Pixel 9',
        ]);

        $response->assertCreated()
            ->assertJsonPath('user.email', 'riya@example.com')
            ->assertJsonPath('user.preferred_currency', 'INR')
            ->assertJsonStructure(['token', 'user' => ['id', 'name', 'email']]);

        $this->assertNotEmpty($response->json('token'));
        $this->assertDatabaseHas('users', [
            'email' => 'riya@example.com',
            'preferred_currency' => 'INR',
        ]);
    }

    public function test_registration_rejects_duplicate_email_and_weak_password(): void
    {
        User::factory()->create(['email' => 'existing@example.com']);

        $this->postJson('/api/v1/auth/register', [
            'name' => 'Existing',
            'email' => 'existing@example.com',
            'password' => 'short',
            'password_confirmation' => 'short',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email', 'password']);
    }

    public function test_login_me_and_logout_flow_uses_sanctum_tokens(): void
    {
        $user = User::factory()->create([
            'email' => 'owner@example.com',
            'password' => 'Password123!',
        ]);

        $login = $this->postJson('/api/v1/auth/login', [
            'email' => 'OWNER@example.com',
            'password' => 'Password123!',
        ]);

        $login->assertOk()->assertJsonPath('user.id', $user->id);
        $token = $login->json('token');
        $this->assertNotEmpty($token);

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->getJson('/api/v1/auth/me')
            ->assertOk()
            ->assertJsonPath('data.email', 'owner@example.com');

        $this->withHeader('Authorization', 'Bearer '.$token)
            ->postJson('/api/v1/auth/logout')
            ->assertOk();

        $this->assertDatabaseCount('personal_access_tokens', 0);
    }

    public function test_login_rejects_invalid_credentials(): void
    {
        User::factory()->create([
            'email' => 'owner@example.com',
            'password' => 'Password123!',
        ]);

        $this->postJson('/api/v1/auth/login', [
            'email' => 'owner@example.com',
            'password' => 'not-the-password',
        ])->assertUnprocessable()
            ->assertJsonValidationErrors(['email']);
    }

    public function test_protected_routes_require_authentication(): void
    {
        $this->getJson('/api/v1/trips')->assertUnauthorized();
    }

    public function test_profile_update_merges_notification_preferences(): void
    {
        $user = User::factory()->create([
            'notification_preferences' => ['budgets' => false, 'comments' => true],
        ]);

        $this->actingAs($user)
            ->patchJson('/api/v1/auth/profile', [
                'name' => 'Updated Name',
                'upi_id' => 'updated@okhdfcbank',
                'notification_preferences' => ['budgets' => true],
            ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Updated Name');

        $user->refresh();
        $this->assertSame('updated@okhdfcbank', $user->upi_id);
        $this->assertTrue($user->notificationPreference('budgets'));
        $this->assertTrue($user->notificationPreference('comments'));
    }
}
