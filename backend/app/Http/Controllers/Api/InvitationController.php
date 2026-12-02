<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use App\Models\TripInvitation;
use App\Services\TripAccessService;
use App\Services\TripService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InvitationController extends Controller
{
    public function __construct(
        private TripAccessService $access,
        private TripService $trips,
    ) {}

    public function index(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());

        $invitations = $trip->invitations()
            ->with(['creator:id,name', 'member:id,display_name'])
            ->latest()
            ->get()
            ->map(fn (TripInvitation $invitation) => $this->payload($invitation));

        return response()->json(['invitations' => $invitations]);
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'role' => ['nullable', 'in:member,admin'],
            'invited_email' => ['nullable', 'email:rfc', 'max:191'],
            'member_id' => ['nullable', 'integer', 'exists:trip_members,id'],
            'expires_in_days' => ['nullable', 'integer', 'between:1,30'],
            'max_uses' => ['nullable', 'integer', 'between:1,50'],
        ]);

        [$invitation, $token] = $this->trips->createInvitation($trip, $request->user(), $data);
        $inviteUrl = config('goasplit.app_invite_url', 'goasplit://join').'?token='.urlencode($token);

        return response()->json([
            'invitation' => array_merge($this->payload($invitation->load(['creator:id,name', 'member:id,display_name'])), [
                'token' => $token,
                'invite_url' => $inviteUrl,
            ]),
            'message' => 'Invitation created. The token is shown only once.',
        ], 201);
    }

    public function revoke(Request $request, Trip $trip, TripInvitation $invitation): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());

        return response()->json([
            'invitation' => $this->payload($this->trips->revokeInvitation($trip, $request->user(), $invitation)),
            'message' => 'Invitation revoked.',
        ]);
    }

    public function preview(string $token): JsonResponse
    {
        $invitation = $this->trips->findInvitation($token);
        if (! $invitation) {
            abort(404, 'This invitation link is invalid.');
        }

        return response()->json($this->trips->previewInvitation($invitation));
    }

    public function accept(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required_without:code', 'string', 'max:100'],
            'code' => ['required_without:token', 'string', 'max:20'],
        ]);

        $member = $this->trips->acceptInvitation(
            $request->user(),
            $data['token'] ?? $data['code']
        );

        $member->load('trip');

        return response()->json([
            'message' => 'Joined the trip.',
            'trip_id' => $member->trip_id,
            'member' => [
                'id' => $member->id,
                'trip_id' => $member->trip_id,
                'display_name' => $member->display_name,
                'role' => $member->role,
            ],
        ]);
    }

    private function payload(TripInvitation $invitation): array
    {
        return [
            'id' => $invitation->id,
            'trip_id' => $invitation->trip_id,
            'code' => $invitation->code,
            'role' => $invitation->role,
            'invited_email' => $invitation->invited_email,
            'member_id' => $invitation->member_id,
            'member' => $invitation->relationLoaded('member') && $invitation->member
                ? ['id' => $invitation->member->id, 'display_name' => $invitation->member->display_name]
                : null,
            'created_by' => $invitation->created_by,
            'creator' => $invitation->relationLoaded('creator') && $invitation->creator
                ? ['id' => $invitation->creator->id, 'name' => $invitation->creator->name]
                : null,
            'expires_at' => $invitation->expires_at->toIso8601String(),
            'max_uses' => (int) $invitation->max_uses,
            'uses' => (int) $invitation->uses,
            'uses_left' => max(0, (int) $invitation->max_uses - (int) $invitation->uses),
            'is_usable' => $invitation->isUsable(),
            'revoked_at' => $invitation->revoked_at?->toIso8601String(),
            'created_at' => $invitation->created_at?->toIso8601String(),
        ];
    }
}
