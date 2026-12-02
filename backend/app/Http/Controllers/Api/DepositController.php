<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DepositResource;
use App\Models\Deposit;
use App\Models\Trip;
use App\Services\DepositService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class DepositController extends Controller
{
    public function __construct(
        private DepositService $deposits,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'status' => ['nullable', Rule::in([
                Deposit::STATUS_HELD, Deposit::STATUS_PARTIALLY_RETURNED, Deposit::STATUS_RETURNED,
                Deposit::STATUS_FORFEITED, Deposit::STATUS_PARTIALLY_FORFEITED, 'all',
            ])],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Deposit::where('trip_id', $trip->id)
            ->with(['paidBy.user', 'refunds'])
            ->latest('deposit_date')
            ->latest('id');

        if (($data['status'] ?? 'all') !== 'all') {
            $query->where('status', $data['status'] ?? Deposit::STATUS_HELD);
        }

        return DepositResource::collection($query->paginate($data['per_page'] ?? 30));
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'amount_minor' => ['required', 'integer', 'min:1'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'paid_by_member_id' => ['required', 'integer'],
            'deposit_date' => ['required', 'date_format:Y-m-d'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        $deposit = $this->deposits->create($trip, $request->user(), $data);

        return (new DepositResource($deposit->load(['paidBy.user', 'refunds'])))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Trip $trip, Deposit $deposit): DepositResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $deposit);

        return new DepositResource($deposit->load(['paidBy.user', 'refunds']));
    }

    public function recordReturn(Request $request, Trip $trip, Deposit $deposit): DepositResource
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $deposit);

        $data = $request->validate([
            'amount_minor' => ['required', 'integer', 'min:1'],
            'refund_date' => ['sometimes', 'date_format:Y-m-d'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:300'],
        ]);

        return new DepositResource(
            $this->deposits->recordReturn($trip, $deposit, $request->user(), $data)
                ->load(['paidBy.user', 'refunds'])
        );
    }

    public function forfeit(Request $request, Trip $trip, Deposit $deposit): DepositResource
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $deposit);

        $data = $request->validate([
            'amount_minor' => ['required', 'integer', 'min:1'],
            'category_id' => ['sometimes', 'nullable', 'integer'],
            'participants' => ['sometimes', 'array', 'min:1'],
            'participants.*.member_id' => ['required', 'integer'],
            'transaction_date' => ['sometimes', 'date_format:Y-m-d'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
        ]);

        return new DepositResource(
            $this->deposits->forfeit($trip, $deposit, $request->user(), $data)
                ->load(['paidBy.user', 'refunds'])
        );
    }

    private function assertBelongs(Trip $trip, Deposit $deposit): void
    {
        if ($deposit->trip_id !== $trip->id) {
            abort(404);
        }
    }
}
