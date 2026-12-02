<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\FundTransactionResource;
use App\Models\Trip;
use App\Services\FundService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class FundController extends Controller
{
    public function __construct(
        private FundService $funds,
        private TripAccessService $access,
    ) {}

    public function show(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $summary = $this->funds->summary($trip);

        return response()->json([
            'currency' => $trip->currency,
            'fund' => [
                'id' => $summary['fund']->id,
                'name' => $summary['fund']->name,
                'status' => $summary['fund']->status,
                'custodian_member_id' => $summary['fund']->custodian_member_id,
                'created_at' => $summary['fund']->created_at?->toIso8601String(),
            ],
            'available_minor' => $summary['available_minor'],
            'contributed_minor' => $summary['contributed_minor'],
            'spent_minor' => $summary['spent_minor'],
            'withdrawn_minor' => $summary['withdrawn_minor'],
            'refunded_minor' => $summary['refunded_minor'],
            'positions' => $summary['positions'],
            'transactions' => FundTransactionResource::collection($summary['transactions']),
        ]);
    }

    public function transactions(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $data = $request->validate([
            'type' => ['nullable', 'string', 'max:20'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $fund = $trip->fund ?? $this->funds->ensureFund($trip);
        $query = $fund->transactions()
            ->with('member.user')
            ->latest('id');

        if (! empty($data['type'])) {
            $query->where('type', $data['type']);
        }

        return response()->json([
            'transactions' => FundTransactionResource::collection($query->paginate($data['per_page'] ?? 50)),
        ]);
    }

    public function contribute(Request $request, Trip $trip): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'member_id' => ['sometimes', 'integer'],
            'amount_minor' => ['required', 'integer', 'min:1'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $targetId = (int) ($data['member_id'] ?? $member->id);
        if ($targetId !== $member->id && ! $member->isAdmin()) {
            throw ValidationException::withMessages([
                'member_id' => 'Only a trip admin can record a contribution for another member.',
            ]);
        }

        $target = $trip->members()->find($targetId);
        if (! $target) {
            throw ValidationException::withMessages(['member_id' => 'Choose a trip member.']);
        }

        $transaction = $this->funds->contribute(
            $trip,
            $request->user(),
            $target,
            (int) $data['amount_minor'],
            $data['note'] ?? null
        );

        return (new FundTransactionResource($transaction->load('member.user')))
            ->response()
            ->setStatusCode(201);
    }

    public function withdraw(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'amount_minor' => ['required', 'integer', 'min:1'],
            'member_id' => ['sometimes', 'nullable', 'integer'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $transaction = $this->funds->withdraw(
            $trip,
            $request->user(),
            (int) $data['amount_minor'],
            isset($data['member_id']) ? (int) $data['member_id'] : null,
            $data['note'] ?? null
        );

        return (new FundTransactionResource($transaction->load('member.user')))
            ->response()
            ->setStatusCode(201);
    }

    public function refund(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'allocations' => ['required', 'array', 'min:1'],
            'allocations.*.member_id' => ['required', 'integer'],
            'allocations.*.amount_minor' => ['required', 'integer', 'min:1'],
            'note' => ['sometimes', 'nullable', 'string', 'max:500'],
        ]);

        $allocations = collect($data['allocations'])
            ->mapWithKeys(fn ($row) => [(int) $row['member_id'] => (int) $row['amount_minor']])
            ->all();

        $transaction = $this->funds->refundToMembers(
            $trip,
            $request->user(),
            $allocations,
            $data['note'] ?? null
        );

        return (new FundTransactionResource($transaction))->response()->setStatusCode(201);
    }
}
