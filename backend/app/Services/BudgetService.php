<?php

namespace App\Services;

use App\Models\Budget;
use App\Models\BudgetAlert;
use App\Models\Expense;
use App\Models\PersonalExpense;
use App\Models\Refund;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BudgetService
{
    public function __construct(
        private SplitService $splits,
        private NotificationService $notifications,
        private ActivityLogger $activity,
    ) {}

    public function summary(Trip $trip, User $user): array
    {
        $member = $trip->members()->where('user_id', $user->id)->first();
        $startDate = Carbon::parse($trip->start_date->toDateString(), $trip->timezone)->startOfDay();
        $endDate = Carbon::parse($trip->end_date->toDateString(), $trip->timezone)->startOfDay();
        $days = max(1, (int) round($startDate->diffInDays($endDate)) + 1);
        $today = Carbon::now($trip->timezone)->startOfDay();
        $elapsed = 0;
        if ($today->gte($startDate)) {
            $elapsed = min($days, (int) round($startDate->diffInDays($today)) + 1);
        }
        $remainingDays = max(0, $days - $elapsed);

        $refundTotal = (int) Refund::where('trip_id', $trip->id)
            ->where('status', 'recorded')
            ->sum('amount_minor');

        $expenses = Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->with(['splits', 'category'])
            ->get();

        $groupSpent = (int) $expenses->sum('base_amount_minor') - $refundTotal;
        $myShared = $member ? $this->effectiveShareForMember($expenses, $member->id) : 0;
        $personalSpent = (int) PersonalExpense::where('trip_id', $trip->id)
            ->where('user_id', $user->id)
            ->sum('base_amount_minor');
        $myTotalCost = $myShared + $personalSpent;

        $tripBudgetRow = $trip->budgets()->where('scope', Budget::SCOPE_TRIP)->latest('id')->first();
        $groupBudget = $tripBudgetRow?->amount_minor ?? $trip->planned_budget_minor;
        $dailyBudgetRow = $trip->budgets()->where('scope', Budget::SCOPE_DAILY)->latest('id')->first();
        $dailyBudget = $dailyBudgetRow?->amount_minor ?? ($groupBudget ? (int) round($groupBudget / $days) : null);

        $activeMembers = max(1, $trip->members()->where('status', 'active')->count());
        $perPersonBudget = $trip->per_person_budget_minor
            ?: ($groupBudget ? (int) round($groupBudget / $activeMembers) : null);
        $personalBudgetRow = $member
            ? $trip->budgets()->where('scope', Budget::SCOPE_PERSONAL)->where('member_id', $member->id)->latest('id')->first()
            : null;
        $personalBudget = $personalBudgetRow?->amount_minor ?? $perPersonBudget;

        $categoryBudgets = $trip->budgets()->where('scope', Budget::SCOPE_CATEGORY)->with('category')->get();
        $spendByCategory = $expenses->groupBy('category_id')->map->sum('base_amount_minor');
        $refundByCategory = Refund::where('trip_id', $trip->id)
            ->where('status', 'recorded')
            ->whereNotNull('expense_id')
            ->with('expense')
            ->get()
            ->groupBy(fn (Refund $refund) => $refund->expense?->category_id)
            ->map->sum('amount_minor');

        $categories = $categoryBudgets->map(function (Budget $budget) use ($spendByCategory, $refundByCategory) {
            $spent = (int) ($spendByCategory[$budget->category_id] ?? 0) - (int) ($refundByCategory[$budget->category_id] ?? 0);
            $spent = max(0, $spent);

            return [
                'budget_id' => $budget->id,
                'category_id' => $budget->category_id,
                'name' => $budget->category?->name,
                'color' => $budget->category?->color,
                'budget_minor' => $budget->amount_minor,
                'spent_minor' => $spent,
                'remaining_minor' => $budget->amount_minor - $spent,
                'percent' => $this->percent($spent, $budget->amount_minor),
            ];
        })->values();

        $daily = [];
        $byDay = $expenses->groupBy(fn (Expense $expense) => $expense->transaction_date->toDateString())
            ->map->sum('base_amount_minor')
            ->all();
        $refundsByDay = Refund::where('trip_id', $trip->id)->where('status', 'recorded')->get()
            ->groupBy(fn (Refund $refund) => $refund->refund_date->toDateString())
            ->map->sum('amount_minor');
        $cursor = $trip->start_date->copy();
        while ($cursor->lte($trip->end_date)) {
            $day = $cursor->toDateString();
            $daily[] = [
                'date' => $day,
                'spent_minor' => max(0, (int) ($byDay[$day] ?? 0) - (int) ($refundsByDay[$day] ?? 0)),
            ];
            $cursor->addDay();
        }

        $avgDaily = $elapsed > 0 ? (int) round($groupSpent / $elapsed) : 0;
        $remainingBudget = $groupBudget !== null ? $groupBudget - $groupSpent : null;
        $estimatedRemaining = $remainingDays > 0 ? (int) round($avgDaily * $remainingDays) : 0;

        return [
            'days' => $days,
            'elapsed_days' => $elapsed,
            'remaining_days' => $remainingDays,
            'group_spent_minor' => max(0, $groupSpent),
            'group_budget_minor' => $groupBudget,
            'group_remaining_minor' => $remainingBudget,
            'group_percent' => $this->percent(max(0, $groupSpent), $groupBudget ?? 0),
            'per_person_budget_minor' => $perPersonBudget,
            'personal_budget_minor' => $personalBudget,
            'personal_remaining_minor' => $personalBudget !== null ? $personalBudget - $myTotalCost : null,
            'personal_percent' => $this->percent($myTotalCost, $personalBudget ?? 0),
            'my_shared_consumption_minor' => $myShared,
            'personal_spent_minor' => $personalSpent,
            'my_total_cost_minor' => $myTotalCost,
            'daily_budget_minor' => $dailyBudget,
            'average_daily_spend_minor' => $avgDaily,
            'estimated_remaining_cost_minor' => $estimatedRemaining,
            'remaining_daily_allowance_minor' => $remainingBudget !== null && $remainingDays > 0
                ? (int) round($remainingBudget / $remainingDays)
                : null,
            'categories' => $categories,
            'daily' => $daily,
            'trip_budget_id' => $tripBudgetRow?->id,
            'daily_budget_id' => $dailyBudgetRow?->id,
        ];
    }

    public function upsert(Trip $trip, User $actor, array $data): Budget
    {
        $scope = $data['scope'];
        if (! in_array($scope, [Budget::SCOPE_TRIP, Budget::SCOPE_CATEGORY, Budget::SCOPE_PERSONAL, Budget::SCOPE_DAILY], true)) {
            throw ValidationException::withMessages(['scope' => 'Invalid budget scope.']);
        }

        if ($data['amount_minor'] <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Budget must be greater than zero.']);
        }

        $categoryId = null;
        $memberId = null;
        if ($scope === Budget::SCOPE_CATEGORY) {
            $categoryId = (int) ($data['category_id'] ?? 0);
            $category = $trip->categories()->whereKey($categoryId)->first()
                ?? \App\Models\Category::whereNull('trip_id')->whereKey($categoryId)->first();
            if (! $category) {
                throw ValidationException::withMessages(['category_id' => 'Choose a valid category for this budget.']);
            }
        }
        if ($scope === Budget::SCOPE_PERSONAL) {
            $member = $trip->members()->where('user_id', $actor->id)->first();
            $memberId = $data['member_id'] ?? $member?->id;
            if (! $memberId || ! $trip->members()->whereKey($memberId)->exists()) {
                throw ValidationException::withMessages(['member_id' => 'Choose a valid trip member for this budget.']);
            }
            if ((int) $memberId !== $member?->id && ! $this->isAdmin($trip, $actor)) {
                throw ValidationException::withMessages(['member_id' => 'You can only set your own personal budget.']);
            }
        }

        $thresholds = collect($data['alert_thresholds'] ?? config('goasplit.budget_thresholds'))
            ->map(fn ($value) => (int) $value)
            ->filter(fn ($value) => in_array($value, [50, 75, 90, 100], true))
            ->unique()->values()->all();
        if ($thresholds === []) {
            $thresholds = [50, 75, 90, 100];
        }

        return DB::transaction(function () use ($trip, $actor, $data, $scope, $categoryId, $memberId, $thresholds) {
            $query = $trip->budgets()->where('scope', $scope);
            $query = $categoryId ? $query->where('category_id', $categoryId) : $query->whereNull('category_id');
            $query = $memberId ? $query->where('member_id', $memberId) : $query->whereNull('member_id');
            $budget = $query->latest('id')->first();

            if ($budget) {
                $budget->update([
                    'amount_minor' => $data['amount_minor'],
                    'currency' => $trip->currency,
                    'alert_thresholds' => $thresholds,
                ]);
            } else {
                $budget = Budget::create([
                    'trip_id' => $trip->id,
                    'scope' => $scope,
                    'category_id' => $categoryId,
                    'member_id' => $memberId,
                    'amount_minor' => $data['amount_minor'],
                    'currency' => $trip->currency,
                    'alert_thresholds' => $thresholds,
                    'created_by' => $actor->id,
                ]);
            }

            if ($scope === Budget::SCOPE_TRIP) {
                $trip->update(['planned_budget_minor' => $budget->amount_minor]);
            }
            if ($scope === Budget::SCOPE_PERSONAL && $memberId === $trip->members()->where('user_id', $actor->id)->value('id')) {
                // A personal budget is intentionally separate from the per-person trip budget.
            }

            $this->activity->log($trip, $actor, 'budget.updated', $budget, [
                'scope' => $scope,
                'amount_minor' => $budget->amount_minor,
            ]);

            return $budget;
        });
    }

    public function evaluateAlerts(Trip $trip, ?User $actor = null): void
    {
        $budgets = $trip->budgets()->get();
        if ($budgets->isEmpty()) {
            return;
        }

        $refundTotal = (int) Refund::where('trip_id', $trip->id)->where('status', 'recorded')->sum('amount_minor');
        $expenses = Expense::query()->recorded()->where('trip_id', $trip->id)->with(['splits', 'category'])->get();
        $groupSpent = max(0, (int) $expenses->sum('base_amount_minor') - $refundTotal);

        foreach ($budgets as $budget) {
            $spent = match ($budget->scope) {
                Budget::SCOPE_CATEGORY => max(0, (int) $expenses->where('category_id', $budget->category_id)->sum('base_amount_minor')),
                Budget::SCOPE_PERSONAL => $this->personalSpentFor($trip, $budget->member_id, $expenses),
                Budget::SCOPE_DAILY => $this->maxDailySpend($expenses),
                default => $groupSpent,
            };

            $percent = $this->percent($spent, $budget->amount_minor);
            $thresholds = $budget->alert_thresholds ?: config('goasplit.budget_thresholds');

            foreach ($thresholds as $threshold) {
                $threshold = (int) $threshold;
                if ($percent < $threshold) {
                    continue;
                }
                if ($budget->alerts()->where('threshold', $threshold)->exists()) {
                    continue;
                }

                BudgetAlert::create([
                    'budget_id' => $budget->id,
                    'threshold' => $threshold,
                    'notified_at' => now(),
                ]);

                $recipients = $this->alertRecipients($trip, $budget);
                $this->notifications->sendToMany(
                    $recipients,
                    'budget_threshold',
                    'Budget alert: '.$threshold.'%',
                    ucfirst($budget->scope).' budget reached '.$percent.'% on '.$trip->name.'.',
                    ['trip_id' => $trip->id, 'budget_id' => $budget->id, 'threshold' => $threshold],
                    'budgets',
                    $actor?->id
                );
            }
        }
    }

    /** @param \Illuminate\Support\Collection<int, Expense> $expenses */
    private function effectiveShareForMember($expenses, int $memberId): int
    {
        $total = 0;
        foreach ($expenses as $expense) {
            $split = $expense->splits->firstWhere('member_id', $memberId);
            if (! $split) {
                continue;
            }
            $share = (int) $split->amount_minor;
            $refund = (int) Refund::where('expense_id', $expense->id)->where('status', 'recorded')->sum('amount_minor');
            if ($refund > 0) {
                $weights = $expense->splits->mapWithKeys(fn ($row) => [$row->member_id => $row->amount_minor])->all();
                $allocated = $this->splits->allocateProportionally($refund, $weights);
                $share -= $allocated[$memberId] ?? 0;
            }
            $total += max(0, $share);
        }

        return $total;
    }

    private function personalSpentFor(Trip $trip, ?int $memberId, $expenses): int
    {
        $member = $memberId ? $trip->members()->find($memberId) : null;
        $shared = $member ? $this->effectiveShareForMember($expenses, $member->id) : 0;
        $personal = $member?->user_id
            ? (int) PersonalExpense::where('trip_id', $trip->id)->where('user_id', $member->user_id)->sum('base_amount_minor')
            : 0;

        return $shared + $personal;
    }

    private function maxDailySpend($expenses): int
    {
        return (int) $expenses->groupBy(fn (Expense $expense) => $expense->transaction_date->toDateString())
            ->map->sum('base_amount_minor')
            ->max();
    }

    private function alertRecipients(Trip $trip, Budget $budget)
    {
        if ($budget->scope === Budget::SCOPE_PERSONAL) {
            return $trip->members()->whereKey($budget->member_id)->with('user')->get()->pluck('user')->filter();
        }

        return $trip->members()->whereIn('role', ['owner', 'admin'])->where('status', 'active')->with('user')->get()->pluck('user')->filter();
    }

    private function percent(int $spent, int $budget): float
    {
        if ($budget <= 0) {
            return 0.0;
        }

        return round(min(9999, ($spent / $budget) * 100), 2);
    }

    private function isAdmin(Trip $trip, User $user): bool
    {
        return $trip->members()->where('user_id', $user->id)->whereIn('role', ['owner', 'admin'])->exists();
    }
}
