<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SettlementResource;
use App\Models\Settlement;
use App\Models\Trip;
use App\Services\SettlementService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SettlementController extends Controller
{
    public function __construct(
        private SettlementService $settlements,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $member = $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'status' => ['nullable', Rule::in([
                Settlement::STATUS_PENDING, Settlement::STATUS_CONFIRMED,
                Settlement::STATUS_REJECTED, Settlement::STATUS_CANCELLED,
                Settlement::STATUS_REVERSED, 'all',
            ])],
            'mine' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Settlement::query()
            ->where('trip_id', $trip->id)
            ->with(['fromMember.user', 'toMember.user'])
            ->latest('payment_date')
            ->latest('id');

        if (($data['status'] ?? 'all') !== 'all') {
            $query->where('status', $data['status'] ?? Settlement::STATUS_PENDING);
        }
        if ($request->boolean('mine')) {
            $query->where(function ($inner) use ($member) {
                $inner->where('from_member_id', $member->id)->orWhere('to_member_id', $member->id);
            });
        }

        return SettlementResource::collection($query->paginate($data['per_page'] ?? 30));
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'from_member_id' => ['required', 'integer'],
            'to_member_id' => ['required', 'integer'],
            'amount_minor' => ['required', 'integer', 'min:1'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'payment_method' => ['sometimes', Rule::in(config('goasplit.payment_methods'))],
            'payment_date' => ['required', 'date_format:Y-m-d'],
            'transaction_reference' => ['sometimes', 'nullable', 'string', 'max:120'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
            'client_uuid' => ['sometimes', 'nullable', 'uuid'],
            'screenshot' => ['sometimes', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120'],
        ]);

        $privateDisk = (string) config('filesystems.private_disk', 'local');
        $path = $request->hasFile('screenshot')
            ? $request->file('screenshot')->store('settlements/'.$trip->uuid, $privateDisk)
            : null;

        $settlement = $this->settlements->create($trip, $request->user(), $data, $path);

        return (new SettlementResource($settlement))
            ->response()
            ->setStatusCode($settlement->wasRecentlyCreated ? 201 : 200);
    }

    public function show(Request $request, Trip $trip, Settlement $settlement): SettlementResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $settlement);

        return new SettlementResource($settlement->load(['fromMember.user', 'toMember.user']));
    }

    public function screenshot(Request $request, Trip $trip, Settlement $settlement): StreamedResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $settlement);

        $disk = $this->resolveScreenshotDisk($settlement->screenshot_path);
        if (! $disk || ! $settlement->screenshot_path) {
            abort(404, 'No payment screenshot is available.');
        }

        return Storage::disk($disk)->response($settlement->screenshot_path, null, [
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function resolveScreenshotDisk(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        $configured = (string) config('filesystems.private_disk', 'local');
        if (Storage::disk($configured)->exists($path)) {
            return $configured;
        }

        if ($configured !== 'local' && Storage::disk('local')->exists($path)) {
            return 'local';
        }

        return null;
    }

    public function confirm(Request $request, Trip $trip, Settlement $settlement): SettlementResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $settlement);

        return new SettlementResource($this->settlements->confirm($trip, $settlement, $request->user()));
    }

    public function reject(Request $request, Trip $trip, Settlement $settlement): SettlementResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $settlement);

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:300'],
        ]);

        return new SettlementResource(
            $this->settlements->reject($trip, $settlement, $request->user(), $data['reason'])
        );
    }

    public function cancel(Request $request, Trip $trip, Settlement $settlement): SettlementResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $settlement);

        return new SettlementResource($this->settlements->cancel($trip, $settlement, $request->user()));
    }

    public function reverse(Request $request, Trip $trip, Settlement $settlement): SettlementResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $settlement);

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:300'],
        ]);

        return new SettlementResource(
            $this->settlements->reverse($trip, $settlement, $request->user(), $data['reason'])
        );
    }

    private function assertBelongs(Trip $trip, Settlement $settlement): void
    {
        if ($settlement->trip_id !== $trip->id) {
            abort(404);
        }
    }
}
