<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\TripMemberResource;
use App\Models\Trip;
use App\Models\TripMember;
use App\Services\TripAccessService;
use App\Services\TripService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class MemberController extends Controller
{
    public function __construct(
        private TripAccessService $access,
        private TripService $trips,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        return TripMemberResource::collection(
            $trip->members()->with('user')->orderByRaw("CASE role WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END")->orderBy('id')->get()
        );
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'display_name' => ['required', 'string', 'max:100'],
            'email' => ['nullable', 'email:rfc', 'max:191'],
            'mobile' => ['nullable', 'string', 'max:30'],
            'role' => ['nullable', 'in:member,admin'],
        ]);

        $member = $this->trips->addPlaceholderMember($trip, $request->user(), $data);

        return (new TripMemberResource($member->load('user')))->response()->setStatusCode(201);
    }

    public function update(Request $request, Trip $trip, TripMember $member): TripMemberResource
    {
        $actorMember = $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        if ($member->trip_id !== $trip->id) {
            abort(404);
        }
        if ($member->isOwner() && ! $actorMember->isOwner()) {
            abort(403, 'Only the owner can edit the owner.');
        }
        if ($member->role === 'admin' && ! $actorMember->isOwner() && $member->id !== $actorMember->id) {
            abort(403, 'Only the owner can edit another admin.');
        }

        $data = $request->validate([
            'display_name' => ['sometimes', 'string', 'max:100'],
            'mobile' => ['sometimes', 'nullable', 'string', 'max:30'],
            'role' => ['sometimes', 'in:member,admin'],
            'status' => ['sometimes', 'in:active,inactive'],
        ]);

        return new TripMemberResource($this->trips->updateMember($trip, $request->user(), $member, $data)->load('user'));
    }

    public function destroy(Request $request, Trip $trip, TripMember $member): JsonResponse
    {
        $actorMember = $this->access->requireAdmin($trip, $request->user());
        if ($member->trip_id !== $trip->id) {
            abort(404);
        }
        if ($member->id === $actorMember->id) {
            abort(422, 'You cannot remove yourself from the trip.');
        }
        if ($member->role === 'admin' && ! $actorMember->isOwner()) {
            abort(403, 'Only the owner can remove an admin.');
        }

        $this->trips->removeMember($trip, $request->user(), $member);

        return response()->json(['message' => 'Member removed. Existing financial records were preserved.']);
    }
}
