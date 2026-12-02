<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TripResource;
use App\Models\Trip;
use App\Services\TripAccessService;
use App\Services\TripService;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class TripController extends Controller
{
    public function __construct(
        private TripService $trips,
        private TripAccessService $access,
    ) {}

    public function index(Request $request): AnonymousResourceCollection
    {
        $data = $request->validate([
            'status' => ['nullable', Rule::in(['upcoming', 'active', 'completed', 'archived', 'all'])],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
        ]);

        $today = now()->toDateString();
        $query = Trip::query()
            ->visibleTo($request->user())
            ->with(['members.user', 'creator'])
            ->withCount(['members', 'expenses'])
            ->orderByDesc('start_date');

        $status = $data['status'] ?? null;
        if ($status === 'archived') {
            $query->whereNotNull('archived_at');
        } elseif ($status !== 'all') {
            $query->whereNull('archived_at');
            if ($status === 'upcoming') {
                $query->whereNull('closed_at')->where('start_date', '>', $today);
            } elseif ($status === 'active') {
                $query->whereNull('closed_at')->where('start_date', '<=', $today)->where('end_date', '>=', $today);
            } elseif ($status === 'completed') {
                $query->where(function ($inner) use ($today) {
                    $inner->whereNotNull('closed_at')->orWhere('end_date', '<', $today);
                });
            }
        }

        if (! empty($data['q'])) {
            $term = '%'.$data['q'].'%';
            $query->where(function ($inner) use ($term) {
                $inner->where('name', 'like', $term)->orWhere('destination', 'like', $term);
            });
        }

        return TripResource::collection($query->paginate($data['per_page'] ?? 20));
    }

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'destination' => ['required', 'string', 'max:160'],
            'description' => ['nullable', 'string', 'max:2000'],
            'start_date' => ['required', 'date_format:Y-m-d'],
            'end_date' => ['required', 'date_format:Y-m-d'],
            'currency' => ['nullable', 'string', 'size:3'],
            'timezone' => ['nullable', 'string', 'timezone:all'],
            'planned_budget_minor' => ['nullable', 'integer', 'min:0'],
            'per_person_budget_minor' => ['nullable', 'integer', 'min:0'],
            'settings' => ['nullable', 'array'],
        ]);

        $trip = $this->trips->create($request->user(), $data);

        return (new TripResource($trip))->response()->setStatusCode(201);
    }

    public function show(Request $request, Trip $trip): TripResource
    {
        $this->access->requireMember($trip, $request->user());

        $trip->load([
            'members.user',
            'creator',
            'fund',
        ])->loadCount(['members', 'expenses']);

        return new TripResource($trip);
    }

    public function update(Request $request, Trip $trip): TripResource
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'destination' => ['sometimes', 'string', 'max:160'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'start_date' => ['sometimes', 'date_format:Y-m-d'],
            'end_date' => ['sometimes', 'date_format:Y-m-d'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'timezone' => ['sometimes', 'string', 'timezone:all'],
            'planned_budget_minor' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'per_person_budget_minor' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'settings' => ['sometimes', 'nullable', 'array'],
        ]);

        return new TripResource($this->trips->update($trip, $request->user(), $data));
    }

    public function close(Request $request, Trip $trip): TripResource
    {
        $this->access->requireAdmin($trip, $request->user());

        return new TripResource($this->trips->close($trip, $request->user()));
    }

    public function reopen(Request $request, Trip $trip): TripResource
    {
        $this->access->requireOwner($trip, $request->user());

        return new TripResource($this->trips->reopen($trip, $request->user()));
    }

    public function archive(Request $request, Trip $trip): TripResource
    {
        $this->access->requireOwner($trip, $request->user());

        return new TripResource($this->trips->archive($trip, $request->user()));
    }

    public function destroy(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireOwner($trip, $request->user());
        $this->trips->delete($trip, $request->user());

        return response()->json(['message' => 'Trip deleted.']);
    }
}
