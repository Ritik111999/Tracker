<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use App\Models\TripMember;
use App\Services\BalanceService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BalanceController extends Controller
{
    public function __construct(
        private BalanceService $balances,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'currency' => $trip->currency,
            'balances' => $this->balances->balances($trip),
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    public function splitEqually(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'include_all' => ['sometimes', 'boolean'],
        ]);

        $result = $this->balances->splitEquallyWithActiveMembers(
            $trip,
            $request->user(),
            (bool) ($data['include_all'] ?? false),
        );

        return response()->json([
            'currency' => $trip->currency,
            'updated_count' => $result['updated_count'],
            'balances' => $result['balances'],
            'generated_at' => now()->toIso8601String(),
        ]);
    }

    public function member(Request $request, Trip $trip, TripMember $member): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        if ($member->trip_id !== $trip->id) {
            abort(404);
        }

        $member->loadMissing('user');
        $detail = $this->balances->memberDetail($trip, $member);

        return response()->json([
            'currency' => $trip->currency,
            'member' => [
                'id' => $detail['member']->id,
                'display_name' => $detail['member']->display_name,
                'user_id' => $detail['member']->user_id,
                'mobile' => $detail['member']->contactMobile(),
                'avatar_url' => $detail['member']->avatar_url,
                'role' => $detail['member']->role,
                'status' => $detail['member']->status,
                'is_placeholder' => $detail['member']->is_placeholder,
            ],
            'stats' => $detail['stats'],
            'participation' => $detail['participation'],
            'settlements' => $detail['settlements']->map(fn ($settlement) => [
                'id' => $settlement->id,
                'from_member_id' => $settlement->from_member_id,
                'to_member_id' => $settlement->to_member_id,
                'amount_minor' => $settlement->amount_minor,
                'currency' => $settlement->currency,
                'status' => $settlement->status,
                'payment_date' => $settlement->payment_date->toDateString(),
            ]),
        ]);
    }
}
