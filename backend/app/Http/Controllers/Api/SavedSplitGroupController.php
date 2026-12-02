<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\SavedSplitGroupResource;
use App\Models\SavedSplitGroup;
use App\Models\Trip;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class SavedSplitGroupController extends Controller
{
    public function __construct(private TripAccessService $access) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        return SavedSplitGroupResource::collection(
            SavedSplitGroup::where('trip_id', $trip->id)->orderBy('name')->get()
        );
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'split_method' => ['sometimes', Rule::in(['equal', 'exact', 'percentage', 'shares', 'adjustment'])],
            'participant_ids' => ['required', 'array', 'min:1'],
            'participant_ids.*' => ['integer'],
        ]);

        $ids = collect($data['participant_ids'])->map(fn ($id) => (int) $id)->unique()->values();
        $valid = $trip->members()->whereIn('id', $ids)->count();
        if ($valid !== $ids->count()) {
            abort(422, 'Every participant must belong to this trip.');
        }

        $group = SavedSplitGroup::create([
            'trip_id' => $trip->id,
            'name' => trim($data['name']),
            'split_method' => $data['split_method'] ?? 'equal',
            'participant_ids' => $ids->all(),
            'created_by' => $request->user()->id,
        ]);

        return (new SavedSplitGroupResource($group))->response()->setStatusCode(201);
    }

    public function update(Request $request, Trip $trip, SavedSplitGroup $group): SavedSplitGroupResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $group);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'split_method' => ['sometimes', Rule::in(['equal', 'exact', 'percentage', 'shares', 'adjustment'])],
            'participant_ids' => ['sometimes', 'array', 'min:1'],
            'participant_ids.*' => ['integer'],
        ]);

        if (isset($data['participant_ids'])) {
            $ids = collect($data['participant_ids'])->map(fn ($id) => (int) $id)->unique()->values();
            $valid = $trip->members()->whereIn('id', $ids)->count();
            if ($valid !== $ids->count()) {
                abort(422, 'Every participant must belong to this trip.');
            }
            $data['participant_ids'] = $ids->all();
        }
        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }

        $group->update($data);

        return new SavedSplitGroupResource($group->refresh());
    }

    public function destroy(Request $request, Trip $trip, SavedSplitGroup $group): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $group);

        $group->delete();

        return response()->json(['message' => 'Split group deleted.']);
    }

    private function assertBelongs(Trip $trip, SavedSplitGroup $group): void
    {
        if ($group->trip_id !== $trip->id) {
            abort(404);
        }
    }
}
