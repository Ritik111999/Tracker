<?php

namespace Tests\Feature;

use App\Models\Expense;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class ExpenseApiTest extends TestCase
{
    use RefreshDatabase;

    private User $owner;

    private User $friend;

    private Trip $trip;

    private TripMember $ownerMember;

    private TripMember $friendMember;

    protected function setUp(): void
    {
        parent::setUp();

        $this->owner = User::factory()->create(['name' => 'Aarav']);
        $this->friend = User::factory()->create(['name' => 'Meera']);

        $response = $this->actingAs($this->owner)->postJson('/api/v1/trips', [
            'name' => 'Goa New Year',
            'destination' => 'Anjuna, Goa',
            'start_date' => '2026-12-29',
            'end_date' => '2027-01-02',
            'currency' => 'INR',
        ]);
        $response->assertCreated();
        $this->trip = Trip::findOrFail($response->json('data.id'));

        $this->ownerMember = $this->trip->members()->where('user_id', $this->owner->id)->firstOrFail();
        $this->friendMember = TripMember::create([
            'trip_id' => $this->trip->id,
            'user_id' => $this->friend->id,
            'display_name' => 'Meera',
            'email' => $this->friend->email,
            'role' => 'member',
            'status' => 'active',
            'is_placeholder' => false,
            'joined_at' => now(),
        ]);
    }

    private function expensePayload(array $overrides = []): array
    {
        return array_merge([
            'title' => 'Beach shack dinner',
            'amount_minor' => 100000,
            'transaction_date' => '2026-12-30',
            'payment_method' => 'upi',
            'split_method' => 'equal',
            'participants' => [
                ['member_id' => $this->ownerMember->id],
                ['member_id' => $this->friendMember->id],
            ],
            'payers' => [
                ['member_id' => $this->ownerMember->id, 'amount_minor' => 100000],
            ],
        ], $overrides);
    }

    public function test_an_equal_expense_is_created_with_server_computed_splits(): void
    {
        $response = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload());

        $response->assertCreated()
            ->assertJsonPath('data.amount_minor', 100000)
            ->assertJsonPath('data.base_amount_minor', 100000)
            ->assertJsonPath('data.split_method', 'equal')
            ->assertJsonPath('data.version', 1)
            ->assertJsonCount(2, 'data.splits')
            ->assertJsonCount(1, 'data.payers');

        $splits = collect($response->json('data.splits'))->pluck('amount_minor', 'member_id');
        $this->assertSame(50000, $splits[$this->ownerMember->id]);
        $this->assertSame(50000, $splits[$this->friendMember->id]);
        $this->assertSame(100000, $splits->sum());

        $this->assertDatabaseHas('expenses', [
            'trip_id' => $this->trip->id,
            'title' => 'Beach shack dinner',
            'base_amount_minor' => 100000,
            'status' => Expense::STATUS_RECORDED,
        ]);
        $this->assertDatabaseHas('expense_payers', [
            'member_id' => $this->ownerMember->id,
            'amount_minor' => 100000,
            'payer_type' => 'member',
        ]);
        $this->assertDatabaseHas('activity_logs', [
            'trip_id' => $this->trip->id,
            'action' => 'expense.created',
        ]);
    }

    public function test_balances_and_debt_suggestions_reflect_the_expense(): void
    {
        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload())
            ->assertCreated();

        $response = $this->actingAs($this->friend)
            ->getJson('/api/v1/trips/'.$this->trip->id.'/balances');

        $response->assertOk()
            ->assertJsonPath('currency', 'INR')
            ->assertJsonCount(2, 'balances.members')
            ->assertJsonCount(1, 'balances.suggestions');

        $balances = collect($response->json('balances.members'))->keyBy('member_id');
        $this->assertSame(50000, $balances[$this->ownerMember->id]['net_minor']);
        $this->assertSame(-50000, $balances[$this->friendMember->id]['net_minor']);

        $suggestion = $response->json('balances.suggestions.0');
        $this->assertSame($this->friendMember->id, $suggestion['from_member_id']);
        $this->assertSame($this->ownerMember->id, $suggestion['to_member_id']);
        $this->assertSame(50000, $suggestion['amount_minor']);

        $dashboard = $this->actingAs($this->friend)
            ->getJson('/api/v1/trips/'.$this->trip->id.'/dashboard');
        $dashboard->assertOk()
            ->assertJsonPath('totals.gross_spend_minor', 100000)
            ->assertJsonPath('totals.my_net_minor', -50000);
    }

    public function test_only_trip_members_can_read_or_write_expenses(): void
    {
        $stranger = User::factory()->create();

        $this->actingAs($stranger)
            ->getJson('/api/v1/trips/'.$this->trip->id.'/expenses')
            ->assertForbidden();

        $this->actingAs($stranger)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload())
            ->assertForbidden();
    }

    public function test_invalid_split_and_payer_payloads_are_rejected(): void
    {
        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload([
                'split_method' => 'percentage',
                'participants' => [
                    ['member_id' => $this->ownerMember->id, 'percentage' => 40],
                    ['member_id' => $this->friendMember->id, 'percentage' => 40],
                ],
            ]))
            ->assertUnprocessable();

        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload([
                'split_method' => 'exact',
                'participants' => [
                    ['member_id' => $this->ownerMember->id, 'amount_minor' => 40000],
                    ['member_id' => $this->friendMember->id, 'amount_minor' => 50000],
                ],
            ]))
            ->assertUnprocessable();

        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload([
                'payers' => [
                    ['member_id' => $this->ownerMember->id, 'amount_minor' => 60000],
                ],
            ]))
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['payers']);
    }

    public function test_preview_returns_computed_splits_without_persisting(): void
    {
        $response = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses/preview', $this->expensePayload());

        $response->assertOk();
        $this->assertSame(100000, $response->json('amount_minor'));
        $this->assertCount(2, $response->json('splits'));
        $this->assertDatabaseCount('expenses', 0);
    }

    public function test_client_uuid_retries_return_the_original_expense(): void
    {
        $uuid = (string) \Illuminate\Support\Str::uuid();
        $payload = $this->expensePayload(['client_uuid' => $uuid]);

        $first = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $payload)
            ->assertCreated();

        $second = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', array_merge($payload, [
                'amount_minor' => 999999,
                'payers' => [
                    ['member_id' => $this->ownerMember->id, 'amount_minor' => 999999],
                ],
            ]));

        $second->assertOk()->assertJsonPath('data.id', $first->json('data.id'));
        $this->assertDatabaseCount('expenses', 1);
    }

    public function test_idempotency_key_replays_the_first_response_and_rejects_reuse(): void
    {
        $payload = $this->expensePayload();

        $first = $this->actingAs($this->owner)
            ->withHeader('Idempotency-Key', 'expense-create-1')
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $payload)
            ->assertCreated();

        $second = $this->actingAs($this->owner)
            ->withHeader('Idempotency-Key', 'expense-create-1')
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $payload);

        $second->assertCreated()
            ->assertHeader('Idempotency-Replayed', 'true')
            ->assertJsonPath('data.id', $first->json('data.id'));
        $this->assertDatabaseCount('expenses', 1);

        $this->actingAs($this->owner)
            ->withHeader('Idempotency-Key', 'expense-create-1')
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', array_merge($payload, [
                'title' => 'A different request',
            ]))
            ->assertStatus(409)
            ->assertJsonPath('code', 'idempotency_key_reused');
    }

    public function test_optimistic_locking_blocks_stale_updates(): void
    {
        $id = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload())
            ->json('data.id');

        $this->actingAs($this->owner)
            ->patchJson('/api/v1/trips/'.$this->trip->id.'/expenses/'.$id, [
                'title' => 'Updated dinner',
                'version' => 99,
            ])
            ->assertStatus(409);

        $this->actingAs($this->owner)
            ->patchJson('/api/v1/trips/'.$this->trip->id.'/expenses/'.$id, [
                'title' => 'Updated dinner',
                'version' => 1,
            ])
            ->assertOk()
            ->assertJsonPath('data.title', 'Updated dinner')
            ->assertJsonPath('data.version', 2);
    }

    public function test_duplicate_expense_triggers_409_warning_unless_allowed(): void
    {
        $payload = $this->expensePayload();
        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $payload)
            ->assertCreated();

        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $payload)
            ->assertStatus(409);

        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', array_merge($payload, ['allow_duplicate' => true]))
            ->assertCreated()
            ->assertJsonPath('data.duplicate_override', true);
    }

    public function test_deleting_and_restoring_an_expense_keeps_an_audit_trail(): void
    {
        $id = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload())
            ->json('data.id');

        $this->actingAs($this->owner)
            ->deleteJson('/api/v1/trips/'.$this->trip->id.'/expenses/'.$id)
            ->assertOk();

        $this->assertSoftDeleted('expenses', ['id' => $id]);
        $this->actingAs($this->owner)
            ->getJson('/api/v1/trips/'.$this->trip->id.'/expenses')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses/'.$id.'/restore')
            ->assertOk()
            ->assertJsonPath('data.id', $id);

        $this->assertDatabaseHas('activity_logs', [
            'trip_id' => $this->trip->id,
            'action' => 'expense.deleted',
        ]);
        $this->assertDatabaseHas('activity_logs', [
            'trip_id' => $this->trip->id,
            'action' => 'expense.restored',
        ]);
    }

    public function test_only_the_creator_or_an_admin_can_modify_an_expense(): void
    {
        $id = $this->actingAs($this->owner)
            ->postJson('/api/v1/trips/'.$this->trip->id.'/expenses', $this->expensePayload())
            ->json('data.id');

        $this->actingAs($this->friend)
            ->patchJson('/api/v1/trips/'.$this->trip->id.'/expenses/'.$id, ['title' => 'Hijacked'])
            ->assertForbidden();

        $this->actingAs($this->friend)
            ->getJson('/api/v1/trips/'.$this->trip->id.'/expenses/'.$id)
            ->assertOk()
            ->assertJsonPath('data.title', 'Beach shack dinner');
    }
}
