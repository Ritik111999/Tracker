<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\BudgetResource;
use App\Http\Resources\CategoryResource;
use App\Http\Resources\DepositResource;
use App\Http\Resources\ExpenseResource;
use App\Http\Resources\PersonalExpenseResource;
use App\Http\Resources\RefundResource;
use App\Http\Resources\SettlementResource;
use App\Http\Resources\TripResource;
use App\Models\Budget;
use App\Models\Category;
use App\Models\Deposit;
use App\Models\Expense;
use App\Models\PersonalExpense;
use App\Models\Refund;
use App\Models\Settlement;
use App\Models\Trip;
use App\Models\TripMember;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SyncController extends Controller
{
    public function pull(Request $request): JsonResponse
    {
        $data = $request->validate([
            'since' => ['nullable', 'date'],
        ]);

        $since = ($data['since'] ?? null)
            ? Carbon::parse($data['since'])->utc()
            : now()->utc()->subDays(30);
        $tripIds = TripMember::query()
            ->where('user_id', $request->user()->id)
            ->where('status', 'active')
            ->pluck('trip_id')
            ->unique()
            ->values();

        $trips = Trip::whereIn('id', $tripIds)
            ->where('updated_at', '>=', $since)
            ->with(['members.user', 'creator'])
            ->withCount(['members', 'expenses'])
            ->limit(200)
            ->get();

        $expenses = Expense::withTrashed()
            ->whereIn('trip_id', $tripIds)
            ->where('updated_at', '>=', $since)
            ->with(['category:id,name,color,icon', 'payers.member.user', 'splits.member.user', 'receipts', 'refunds'])
            ->orderBy('id')
            ->limit(1000)
            ->get();

        $settlements = Settlement::withTrashed()
            ->whereIn('trip_id', $tripIds)
            ->where('updated_at', '>=', $since)
            ->with(['fromMember.user', 'toMember.user'])
            ->orderBy('id')
            ->limit(1000)
            ->get();

        $personalExpenses = PersonalExpense::withTrashed()
            ->whereIn('trip_id', $tripIds)
            ->where('user_id', $request->user()->id)
            ->where('updated_at', '>=', $since)
            ->with('category:id,name,color,icon')
            ->orderBy('id')
            ->limit(1000)
            ->get();

        $budgets = Budget::whereIn('trip_id', $tripIds)
            ->where('updated_at', '>=', $since)
            ->orderBy('id')
            ->limit(500)
            ->get();

        $deposits = Deposit::withTrashed()
            ->whereIn('trip_id', $tripIds)
            ->where('updated_at', '>=', $since)
            ->with(['paidBy.user', 'refunds'])
            ->orderBy('id')
            ->limit(500)
            ->get();

        $refunds = Refund::withTrashed()
            ->whereIn('trip_id', $tripIds)
            ->where('updated_at', '>=', $since)
            ->with('receivedBy:id,display_name')
            ->orderBy('id')
            ->limit(1000)
            ->get();

        $categories = Category::withTrashed()
            ->where(function ($query) use ($tripIds) {
                $query->whereNull('trip_id')->orWhereIn('trip_id', $tripIds);
            })
            ->where('updated_at', '>=', $since)
            ->with('children')
            ->orderBy('id')
            ->limit(500)
            ->get();

        return response()->json([
            'server_time' => now()->utc()->toIso8601String(),
            'since' => $since->toIso8601String(),
            'trips' => TripResource::collection($trips),
            'expenses' => ExpenseResource::collection($expenses),
            'settlements' => SettlementResource::collection($settlements),
            'personal_expenses' => PersonalExpenseResource::collection($personalExpenses),
            'budgets' => BudgetResource::collection($budgets),
            'deposits' => DepositResource::collection($deposits),
            'refunds' => RefundResource::collection($refunds),
            'categories' => CategoryResource::collection($categories),
            'notes' => [
                'Deletes are represented by deleted_at timestamps.',
                'Send client_uuid with offline-created expenses and settlements so retries are safe.',
                'Use the Idempotency-Key header for other POST requests that must not be repeated.',
            ],
        ]);
    }
}
