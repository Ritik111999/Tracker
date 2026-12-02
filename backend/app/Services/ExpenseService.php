<?php

namespace App\Services;

use App\Exceptions\DuplicateExpenseException;
use App\Models\Expense;
use App\Models\ExpenseItem;
use App\Models\ExpensePayer;
use App\Models\ExpenseSplit;
use App\Models\FundTransaction;
use App\Models\Receipt;
use App\Models\Refund;
use App\Models\Trip;
use App\Models\User;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ExpenseService
{
    public function __construct(
        private ExpensePayloadService $payloads,
        private SplitService $splits,
        private FundService $fund,
        private ActivityLogger $activity,
        private NotificationService $notifications,
        private DuplicateDetector $duplicates,
        private BudgetService $budgets,
    ) {}

    public function preview(Trip $trip, User $actor, array $data): array
    {
        $prepared = $this->payloads->prepare($trip, $data, $actor);
        $members = $trip->members()->with('user')->get()->keyBy('id');

        return [
            'amount_minor' => $prepared['attributes']['amount_minor'],
            'base_amount_minor' => $prepared['attributes']['base_amount_minor'],
            'currency' => $prepared['attributes']['currency'],
            'base_currency' => $trip->currency,
            'exchange_rate_scaled' => $prepared['attributes']['exchange_rate_scaled'],
            'split_method' => $prepared['attributes']['split_method'],
            'splits' => collect($prepared['splits'])->map(function ($row) use ($members) {
                $member = $members->get($row['member_id']);

                return array_merge($row, [
                    'display_name' => $member?->display_name,
                    'avatar_url' => $member?->avatar_url,
                ]);
            })->values(),
            'payers' => collect($prepared['payers'])->map(function ($row) use ($members) {
                if ($row['payer_type'] === 'fund') {
                    return array_merge($row, ['display_name' => 'Trip fund']);
                }

                return array_merge($row, [
                    'display_name' => $members->get($row['member_id'])?->display_name,
                    'avatar_url' => $members->get($row['member_id'])?->avatar_url,
                ]);
            })->values(),
            'items' => $prepared['items'],
            'additional_charges' => $prepared['additional_charges'] ?? [],
            'total_allocated_minor' => array_sum(array_column($prepared['splits'], 'amount_minor')),
            'warnings' => [],
        ];
    }

    public function create(Trip $trip, User $actor, array $data): Expense
    {
        if (! empty($data['client_uuid'])) {
            $existing = Expense::withTrashed()
                ->where('trip_id', $trip->id)
                ->where('client_uuid', $data['client_uuid'])
                ->first();
            if ($existing && ! $existing->trashed()) {
                return $existing->load(['payers.member.user', 'splits.member.user', 'items.members', 'receipts']);
            }
            if ($existing && $existing->trashed()) {
                throw ValidationException::withMessages([
                    'client_uuid' => 'This client UUID belongs to a deleted expense. Use a new UUID to recreate it.',
                ]);
            }
        }

        $prepared = $this->payloads->prepare($trip, $data, $actor);
        $isRecorded = $prepared['attributes']['status'] === Expense::STATUS_RECORDED;
        $duplicates = $isRecorded ? $this->duplicates->find($trip, $prepared) : [];
        if ($duplicates && ! $prepared['allow_duplicate']) {
            throw new DuplicateExpenseException($duplicates);
        }

        $expense = DB::transaction(function () use ($trip, $actor, $prepared, $duplicates) {
            $attributes = $prepared['attributes'];
            $attributes['created_by'] = $actor->id;
            $attributes['updated_by'] = $actor->id;
            $attributes['version'] = 1;
            $attributes['duplicate_override'] = ! empty($duplicates);
            if (! empty($duplicates) && ! empty($attributes['duplicate_of_id'])) {
                $attributes['duplicate_of_id'] = $duplicates[0]['expense_id'];
            }

            $expense = Expense::create($attributes);
            $this->syncRelations($expense, $prepared);
            $this->attachReceipts($expense, $prepared['receipt_ids']);
            $this->fund->syncExpensePayment($expense);
            $this->activity->log($trip, $actor, 'expense.created', $expense, [
                'title' => $expense->title,
                'amount_minor' => $expense->amount_minor,
                'sync' => $expense->status,
            ], $expense->id);

            return $expense;
        });

        $this->afterRecordedWrite($trip, $expense, $actor, 'created');

        return $expense->load(['payers.member.user', 'splits.member.user', 'items.members', 'receipts', 'category']);
    }

    public function update(Trip $trip, Expense $expense, User $actor, array $data): Expense
    {
        $expense = DB::transaction(function () use ($trip, $expense, $actor, $data) {
            /** @var Expense $locked */
            $locked = Expense::whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if (isset($data['version']) && (int) $data['version'] !== $locked->version) {
                abort(409, 'This expense was changed by someone else. Refresh and try again.');
            }

            $merged = $this->mergeExistingPayload($locked, $data);
            $prepared = $this->payloads->prepare($trip, $merged, $actor, $locked);
            $isRecorded = $prepared['attributes']['status'] === Expense::STATUS_RECORDED;
            $duplicates = $isRecorded
                ? $this->duplicates->find($trip, $prepared, $locked->id)
                : [];
            if ($duplicates && ! $prepared['allow_duplicate'] && ! $locked->duplicate_override) {
                throw new DuplicateExpenseException($duplicates);
            }

            $before = $this->auditSnapshot($locked);
            $attributes = $prepared['attributes'];
            unset($attributes['trip_id']);
            $attributes['updated_by'] = $actor->id;
            $attributes['version'] = $locked->version + 1;
            $attributes['duplicate_override'] = $locked->duplicate_override || ! empty($duplicates);
            $locked->update($attributes);

            $this->syncRelations($locked, $prepared);
            $this->attachReceipts($locked, $prepared['receipt_ids']);
            $this->fund->syncExpensePayment($locked);
            $this->activity->log($trip, $actor, 'expense.updated', $locked, [
                'before' => $before,
                'after' => $this->auditSnapshot($locked->fresh()),
            ], $locked->id);

            return $locked;
        });

        $this->afterRecordedWrite($trip, $expense, $actor, 'updated');

        return $expense->fresh(['payers.member.user', 'splits.member.user', 'items.members', 'receipts', 'category']);
    }

    public function duplicate(Trip $trip, Expense $original, User $actor, ?string $date = null): Expense
    {
        if ($original->trip_id !== $trip->id) {
            abort(404);
        }
        $original->load(['payers', 'splits']);

        $data = [
            'title' => \Illuminate\Support\Str::limit('Copy of '.$original->title, 160, ''),
            'description' => $original->description,
            'category_id' => $original->category_id,
            'subcategory_id' => $original->subcategory_id,
            'merchant_name' => $original->merchant_name,
            'location_name' => $original->location_name,
            'latitude' => $original->latitude,
            'longitude' => $original->longitude,
            'amount_minor' => $original->amount_minor,
            'currency' => $original->currency,
            'exchange_rate_scaled' => $original->exchange_rate_scaled,
            'exchange_rate_source' => $original->exchange_rate_source,
            'transaction_date' => $date ?: Carbon::now($trip->timezone)->toDateString(),
            'transaction_time' => $original->transaction_time ? substr($original->transaction_time, 0, 5) : null,
            'payment_method' => $original->payment_method,
            'notes' => $original->notes,
            'tags' => $original->tags,
            'invoice_number' => $original->invoice_number,
            'split_method' => Expense::SPLIT_EXACT,
            'participants' => $original->splits->map(fn (ExpenseSplit $split) => [
                'member_id' => $split->member_id,
                'amount_minor' => $split->amount_minor,
            ])->all(),
            'payers' => $original->payers->map(fn (ExpensePayer $payer) => [
                'payer_type' => $payer->payer_type,
                'member_id' => $payer->member_id,
                'amount_minor' => $payer->amount_minor,
            ])->all(),
            'status' => Expense::STATUS_DRAFT,
            'source' => 'duplicate',
            'duplicate_of_id' => $original->id,
            'allow_duplicate' => true,
        ];

        return $this->create($trip, $actor, $data);
    }

    public function delete(Trip $trip, Expense $expense, User $actor): void
    {
        $expense->load(['payers.member.user', 'splits.member.user', 'receipts']);
        $wasRecorded = $expense->status === Expense::STATUS_RECORDED;

        DB::transaction(function () use ($trip, $expense, $actor) {
            /** @var Expense $locked */
            $locked = Expense::whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if (Refund::where('expense_id', $locked->id)->where('status', 'recorded')->exists()) {
                throw ValidationException::withMessages([
                    'expense' => 'Void the refunds linked to this expense before deleting it.',
                ]);
            }

            FundTransaction::where('expense_id', $locked->id)
                ->where('type', FundTransaction::TYPE_EXPENSE)
                ->delete();

            $this->activity->log($trip, $actor, 'expense.deleted', $locked, [
                'title' => $locked->title,
                'amount_minor' => $locked->amount_minor,
            ], $locked->id);

            $locked->delete();
        });

        if ($wasRecorded) {
            $this->notifyExpenseUsers($trip, $expense, $actor, 'deleted');
            $this->safeAfterWrite(fn () => $this->budgets->evaluateAlerts($trip, $actor));
        }
    }

    public function restore(Trip $trip, Expense $expense, User $actor): Expense
    {
        $restored = DB::transaction(function () use ($trip, $expense, $actor) {
            /** @var Expense $locked */
            $locked = Expense::withTrashed()->whereKey($expense->id)->lockForUpdate()->firstOrFail();
            if ($locked->trip_id !== $trip->id) {
                abort(404);
            }
            if (! $locked->trashed()) {
                return $locked;
            }

            $locked->restore();
            $locked->updated_by = $actor->id;
            $locked->version++;
            $locked->save();
            $this->fund->syncExpensePayment($locked);
            $this->activity->log($trip, $actor, 'expense.restored', $locked, [], $locked->id);

            return $locked;
        });

        $this->afterRecordedWrite($trip, $restored, $actor, 'restored');

        return $restored->fresh(['payers.member.user', 'splits.member.user', 'items.members', 'receipts', 'category']);
    }

    private function syncRelations(Expense $expense, array $prepared): void
    {
        $expense->payers()->delete();
        $expense->splits()->delete();
        $expense->items()->delete();

        foreach ($prepared['payers'] as $payer) {
            $expense->payers()->create($payer);
        }
        foreach ($prepared['splits'] as $split) {
            $expense->splits()->create($split);
        }
        foreach ($prepared['items'] as $item) {
            $created = $expense->items()->create([
                'name' => $item['name'],
                'quantity' => $item['quantity'],
                'unit_price_minor' => $item['unit_price_minor'],
                'discount_minor' => $item['discount_minor'],
                'line_total_minor' => $item['line_total_minor'],
                'split_method' => $item['split_method'],
                'position' => $item['position'],
            ]);
            foreach ($item['members'] as $member) {
                $created->members()->create([
                    'member_id' => $member['member_id'],
                    'amount_minor' => $member['amount_minor'],
                    'weight' => $member['weight'] ?? null,
                ]);
            }
        }
    }

    private function attachReceipts(Expense $expense, array $receiptIds): void
    {
        if ($receiptIds === []) {
            return;
        }

        Receipt::whereIn('id', $receiptIds)
            ->where('trip_id', $expense->trip_id)
            ->where(function ($query) use ($expense) {
                $query->whereNull('expense_id')->orWhere('expense_id', $expense->id);
            })
            ->update(['expense_id' => $expense->id]);
    }

    private function mergeExistingPayload(Expense $expense, array $data): array
    {
        $expense->loadMissing(['payers', 'splits', 'items.members']);
        $existing = [
            'title' => $expense->title,
            'description' => $expense->description,
            'category_id' => $expense->category_id,
            'subcategory_id' => $expense->subcategory_id,
            'merchant_name' => $expense->merchant_name,
            'location_name' => $expense->location_name,
            'latitude' => $expense->latitude,
            'longitude' => $expense->longitude,
            'amount_minor' => $expense->amount_minor,
            'currency' => $expense->currency,
            'exchange_rate_scaled' => $expense->exchange_rate_scaled,
            'exchange_rate_source' => $expense->exchange_rate_source,
            'transaction_date' => $expense->transaction_date->toDateString(),
            'transaction_time' => $expense->transaction_time ? substr($expense->transaction_time, 0, 5) : null,
            'payment_method' => $expense->payment_method,
            'split_method' => $expense->split_method,
            'notes' => $expense->notes,
            'tags' => $expense->tags,
            'status' => $expense->status,
            'source' => $expense->source,
            'invoice_number' => $expense->invoice_number,
            'discount_minor' => $expense->discount_minor,
            'round_off_minor' => $expense->round_off_minor,
            'subtotal_minor' => $expense->subtotal_minor,
            'cgst_minor' => $expense->cgst_minor,
            'sgst_minor' => $expense->sgst_minor,
            'igst_minor' => $expense->igst_minor,
            'service_charge_minor' => $expense->service_charge_minor,
            'delivery_charge_minor' => $expense->delivery_charge_minor,
            'tip_minor' => $expense->tip_minor,
            'additional_charges' => $expense->additional_charges ?? [],
        ];

        $splitMethod = $data['split_method'] ?? $expense->split_method;
        if (! array_key_exists('participants', $data) && $splitMethod === $expense->split_method) {
            $existing['participants'] = $expense->splits->map(function (ExpenseSplit $split) {
                return [
                    'member_id' => $split->member_id,
                    'amount_minor' => $split->amount_minor,
                    'percentage' => $split->percentage,
                    'shares' => $split->shares,
                    'adjustment_minor' => $split->adjustment_minor,
                ];
            })->all();
        }
        if (! array_key_exists('payers', $data)) {
            $existing['payers'] = $expense->payers->map(fn (ExpensePayer $payer) => [
                'payer_type' => $payer->payer_type,
                'member_id' => $payer->member_id,
                'amount_minor' => $payer->amount_minor,
            ])->all();
        }
        if ($splitMethod === Expense::SPLIT_ITEMIZED && ! array_key_exists('items', $data)) {
            $existing['items'] = $expense->items->map(function (ExpenseItem $item) {
                return [
                    'name' => $item->name,
                    'quantity' => $item->quantity,
                    'unit_price_minor' => $item->unit_price_minor,
                    'discount_minor' => $item->discount_minor,
                    'line_total_minor' => $item->line_total_minor,
                    'split_method' => 'exact',
                    'members' => $item->members->map(fn ($member) => [
                        'member_id' => $member->member_id,
                        'amount_minor' => $member->amount_minor,
                    ])->all(),
                ];
            })->all();
        }

        return array_merge($existing, $data);
    }

    private function auditSnapshot(Expense $expense): array
    {
        $expense->loadMissing(['payers', 'splits']);

        return [
            'title' => $expense->title,
            'amount_minor' => $expense->amount_minor,
            'currency' => $expense->currency,
            'base_amount_minor' => $expense->base_amount_minor,
            'split_method' => $expense->split_method,
            'transaction_date' => $expense->transaction_date->toDateString(),
            'status' => $expense->status,
            'payers' => $expense->payers->map(fn ($payer) => [
                'payer_type' => $payer->payer_type,
                'member_id' => $payer->member_id,
                'amount_minor' => $payer->amount_minor,
            ])->all(),
            'splits' => $expense->splits->map(fn ($split) => [
                'member_id' => $split->member_id,
                'amount_minor' => $split->amount_minor,
            ])->all(),
        ];
    }

    private function afterRecordedWrite(Trip $trip, Expense $expense, User $actor, string $action): void
    {
        if ($expense->status !== Expense::STATUS_RECORDED || $expense->trashed()) {
            return;
        }
        $this->notifyExpenseUsers($trip, $expense, $actor, $action);
        $this->safeAfterWrite(fn () => $this->budgets->evaluateAlerts($trip, $actor));
    }

    private function notifyExpenseUsers(Trip $trip, Expense $expense, User $actor, string $action): void
    {
        try {
            $expense->loadMissing(['payers.member.user', 'splits.member.user']);
            $memberIds = $expense->splits->pluck('member_id')
                ->merge($expense->payers->pluck('member_id'))
                ->filter()->unique();
            $users = $trip->members()->whereIn('id', $memberIds)->with('user')->get()
                ->pluck('user')->filter();

            $this->notifications->sendToMany(
                $users,
                'expense_'.$action,
                'Expense '.$action,
                sprintf('%s %s "%s" (%s).', $actor->name, $action, $expense->title, Money::format($expense->amount_minor, $expense->currency)),
                ['trip_id' => $trip->id, 'expense_id' => $expense->id],
                'expense_activity',
                $actor->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }
    }

    private function safeAfterWrite(callable $callback): void
    {
        try {
            $callback();
        } catch (\Throwable $exception) {
            report($exception);
        }
    }
}

