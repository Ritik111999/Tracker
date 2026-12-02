<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseResource;
use App\Models\Expense;
use App\Models\Refund;
use App\Models\Trip;
use App\Services\BalanceService;
use App\Services\BudgetService;
use App\Services\FundService;
use App\Services\TripAccessService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends Controller
{
    public function __construct(
        private TripAccessService $access,
        private BalanceService $balances,
        private BudgetService $budgets,
        private FundService $funds,
    ) {}

    public function show(Request $request, Trip $trip): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());

        $trip->load(['members.user'])->loadCount(['members', 'expenses']);

        $gross = (int) Expense::query()->recorded()->where('trip_id', $trip->id)->sum('base_amount_minor');
        $refunded = (int) Refund::where('trip_id', $trip->id)
            ->whereNotNull('expense_id')
            ->where('status', 'recorded')
            ->sum('amount_minor');
        $net = max(0, $gross - $refunded);
        $days = max(1, (int) $trip->start_date->startOfDay()->diffInDays($trip->end_date->startOfDay()) + 1);
        $today = Carbon::now($trip->timezone)->startOfDay();
        $start = $trip->start_date->copy()->setTimezone($trip->timezone)->startOfDay();
        $dayNumber = 0;
        if ($today->gte($start)) {
            $dayNumber = min($days, (int) $start->diffInDays($today) + 1);
        }

        $balances = $this->balances->balances($trip);
        $myBalance = collect($balances['members'])->firstWhere('member_id', $member->id);
        $pendingSettlements = $trip->settlements()->where('status', 'pending')->count();

        $recent = Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->with(['category', 'payers.member.user', 'splits.member.user', 'receipts', 'creator'])
            ->latest('transaction_date')
            ->latest('id')
            ->limit(5)
            ->get();

        $activity = $trip->activityLogs()
            ->with('actor')
            ->latest('created_at')
            ->limit(8)
            ->get()
            ->map(fn ($log) => [
                'id' => $log->id,
                'action' => $log->action,
                'actor' => $log->actor?->only(['id', 'name']),
                'meta' => $log->meta ?? [],
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return response()->json([
            'trip' => [
                'id' => $trip->id,
                'name' => $trip->name,
                'destination' => $trip->destination,
                'start_date' => $trip->start_date->toDateString(),
                'end_date' => $trip->end_date->toDateString(),
                'effective_status' => $trip->effective_status,
                'is_read_only' => $trip->isReadOnly(),
                'days' => $days,
                'day_number' => $dayNumber,
                'members_count' => $trip->members_count,
                'expenses_count' => $trip->expenses_count,
            ],
            'totals' => [
                'gross_spend_minor' => $gross,
                'refunded_minor' => $refunded,
                'net_spend_minor' => $net,
                'my_paid_minor' => $myBalance['paid_minor'] ?? 0,
                'my_consumption_minor' => $myBalance['total_consumption_minor'] ?? 0,
                'my_net_minor' => $myBalance['net_minor'] ?? 0,
                'pending_settlements' => $pendingSettlements,
                'fund_available_minor' => $trip->fund ? $this->funds->available($trip->fund) : null,
            ],
            'budget' => $this->budgets->summary($trip, $request->user()),
            'suggestions' => array_slice($balances['suggestions'], 0, 5),
            'recent_expenses' => ExpenseResource::collection($recent),
            'activity' => $activity,
        ]);
    }
}
