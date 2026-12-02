<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\RecurringExpense;
use App\Models\Trip;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;

class RecurringExpenseService
{
    public function __construct(
        private ExpenseService $expenses,
        private ActivityLogger $activity,
    ) {}

    public function create(Trip $trip, User $actor, array $data): RecurringExpense
    {
        $this->validate($data);

        $recurring = RecurringExpense::create([
            'trip_id' => $trip->id,
            'created_by' => $actor->id,
            'title' => $data['title'],
            'payload' => $data['payload'],
            'frequency' => $data['frequency'] ?? 'monthly',
            'interval' => max(1, (int) ($data['interval'] ?? 1)),
            'next_run_at' => $data['next_run_at'] ?? now()->addDay(),
            'ends_on' => $data['ends_on'] ?? null,
            'is_active' => true,
        ]);

        $this->activity->log($trip, $actor, 'recurring.created', $recurring, [
            'frequency' => $recurring->frequency,
            'next_run_at' => $recurring->next_run_at->toIso8601String(),
        ]);

        return $recurring;
    }

    public function update(Trip $trip, User $actor, RecurringExpense $recurring, array $data): RecurringExpense
    {
        if ($recurring->trip_id !== $trip->id) {
            abort(404);
        }
        if (isset($data['frequency']) || isset($data['interval'])) {
            $this->validate(array_merge([
                'frequency' => $recurring->frequency,
                'interval' => $recurring->interval,
            ], $data));
        }

        $recurring->update(collect($data)->only([
            'title', 'payload', 'frequency', 'interval', 'next_run_at', 'ends_on', 'is_active',
        ])->all());

        $this->activity->log($trip, $actor, 'recurring.updated', $recurring, [
            'is_active' => $recurring->is_active,
            'next_run_at' => $recurring->next_run_at?->toIso8601String(),
        ]);

        return $recurring;
    }

    public function delete(Trip $trip, User $actor, RecurringExpense $recurring): void
    {
        if ($recurring->trip_id !== $trip->id) {
            abort(404);
        }
        $this->activity->log($trip, $actor, 'recurring.deleted', $recurring, ['title' => $recurring->title]);
        $recurring->delete();
    }

    public function run(Trip $trip, User $actor, RecurringExpense $recurring, ?string $date = null): Expense
    {
        if ($recurring->trip_id !== $trip->id) {
            abort(404);
        }

        return $this->createExpense($recurring, $actor, $date);
    }

    /** @return array{created: int, skipped: int, failed: int} */
    public function runDue(?Carbon $until = null): array
    {
        $until ??= now();
        $stats = ['created' => 0, 'skipped' => 0, 'failed' => 0];

        RecurringExpense::query()
            ->where('is_active', true)
            ->where('next_run_at', '<=', $until)
            ->where(function ($query) {
                $query->whereNull('ends_on')->orWhere('ends_on', '>=', now()->toDateString());
            })
            ->with('trip')
            ->orderBy('next_run_at')
            ->limit(200)
            ->get()
            ->each(function (RecurringExpense $recurring) use (&$stats) {
                $trip = $recurring->trip;
                if (! $trip || $trip->isReadOnly()) {
                    $stats['skipped']++;

                    return;
                }

                $actor = \App\Models\User::find($recurring->created_by);
                if (! $actor) {
                    $stats['failed']++;
                    $recurring->update(['is_active' => false]);

                    return;
                }

                try {
                    $scheduledDate = $recurring->next_run_at->copy()->setTimezone($trip->timezone)->toDateString();
                    $this->createExpense($recurring, $actor, $scheduledDate);
                    $stats['created']++;
                } catch (\Throwable $exception) {
                    $stats['failed']++;
                    Log::warning('Recurring expense failed', [
                        'recurring_id' => $recurring->id,
                        'error' => $exception->getMessage(),
                    ]);
                    report($exception);
                    if ($recurring->next_run_at->lt(now()->subDays(30))) {
                        $recurring->update(['is_active' => false]);
                    }
                }
            });

        return $stats;
    }

    private function createExpense(RecurringExpense $recurring, User $actor, ?string $date): Expense
    {
        $trip = $recurring->trip;
        $date ??= now($trip->timezone)->toDateString();

        $already = Expense::where('trip_id', $trip->id)
            ->where('recurring_expense_id', $recurring->id)
            ->where('transaction_date', $date)
            ->first();
        if ($already) {
            return $already;
        }

        $payload = array_merge($recurring->payload, [
            'title' => $recurring->payload['title'] ?? $recurring->title,
            'transaction_date' => $date,
            'source' => 'recurring',
            'recurring_expense_id' => $recurring->id,
            'allow_duplicate' => true,
        ]);
        if (! isset($payload['client_uuid']) || ! $payload['client_uuid']) {
            $payload['client_uuid'] = (string) \Illuminate\Support\Str::uuid();
        }

        $expense = $this->expenses->create($trip, $actor, $payload);

        DB::transaction(function () use ($recurring, $trip, $actor) {
            $next = $this->nextRun($recurring->next_run_at->copy(), $recurring->frequency, $recurring->interval);
            $active = ! $recurring->ends_on || $next->toDateString() <= $recurring->ends_on->toDateString();
            $recurring->update([
                'last_run_at' => now(),
                'next_run_at' => $next,
                'is_active' => $active && $recurring->is_active,
            ]);

            $this->activity->log($trip, $actor, 'recurring.ran', $recurring, [
                'expense_id' => $expense->id,
                'next_run_at' => $next->toIso8601String(),
            ], $expense->id);
        });

        return $expense;
    }

    private function nextRun(Carbon $current, string $frequency, int $interval): Carbon
    {
        return match ($frequency) {
            'daily' => $current->addDays($interval),
            'weekly' => $current->addWeeks($interval),
            'yearly' => $current->addYearsNoOverflow($interval),
            default => $current->addMonthsNoOverflow($interval),
        };
    }

    private function validate(array $data): void
    {
        $frequency = $data['frequency'] ?? 'monthly';
        if (! in_array($frequency, ['daily', 'weekly', 'monthly', 'yearly'], true)) {
            throw ValidationException::withMessages(['frequency' => 'Choose daily, weekly, monthly or yearly.']);
        }
        if (! isset($data['payload']) || ! is_array($data['payload'])) {
            throw ValidationException::withMessages(['payload' => 'Provide the expense details to repeat.']);
        }
        if (empty($data['payload']['title']) || empty($data['payload']['amount_minor'])) {
            throw ValidationException::withMessages(['payload' => 'The recurring expense needs a title and amount.']);
        }
    }
}
