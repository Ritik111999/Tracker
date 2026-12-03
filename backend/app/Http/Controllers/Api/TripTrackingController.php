<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use App\Models\TripGeofence;
use App\Models\TripJourney;
use App\Models\TripLocationAlert;
use App\Models\TripMember;
use App\Services\TripAccessService;
use App\Services\TripTrackingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TripTrackingController extends Controller
{
    public function __construct(
        private TripAccessService $access,
        private TripTrackingService $tracking,
    ) {}

    public function journeys(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $journeys = $this->tracking->listJourneys($trip)->map(fn (TripJourney $j) => $this->serializeJourney($j));

        return response()->json(['data' => $journeys]);
    }

    public function storeJourney(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'uuid' => ['nullable', 'uuid'],
            'title' => ['required', 'string', 'max:140'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'mode' => ['nullable', 'in:driving,bike,walking'],
            'distance_meters' => ['nullable', 'integer', 'min:0'],
            'duration_seconds' => ['nullable', 'integer', 'min:0'],
            'started_at' => ['nullable', 'date'],
            'ended_at' => ['nullable', 'date'],
            'points' => ['required', 'array', 'min:2', 'max:10000'],
            'points.*.lat' => ['required', 'numeric', 'between:-90,90'],
            'points.*.lng' => ['required', 'numeric', 'between:-180,180'],
            'points.*.recorded_at' => ['nullable', 'string', 'max:64'],
        ]);

        $journey = $this->tracking->saveJourney($trip, $request->user(), $data);

        return response()->json(['data' => $this->serializeJourney($journey)], 201);
    }

    public function destroyJourney(Request $request, Trip $trip, TripJourney $journey): JsonResponse
    {
        $this->tracking->deleteJourney($trip, $request->user(), $journey);

        return response()->json(['message' => 'Journey deleted.']);
    }

    public function locations(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'members' => $this->tracking->snapshotLocations($trip),
            'geofences' => $this->tracking->listGeofences($trip)->map(fn (TripGeofence $g) => $this->serializeGeofence($g)),
            'alerts' => $this->tracking->listTripAlerts($trip)->map(fn (TripLocationAlert $a) => $this->serializeAlert($a)),
        ]);
    }

    public function updateMyLocation(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'is_sharing' => ['nullable', 'boolean'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'accuracy_meters' => ['nullable', 'numeric', 'min:0'],
            'heading' => ['nullable', 'numeric', 'between:0,360'],
            'speed_mps' => ['nullable', 'numeric', 'min:0'],
            'recorded_at' => ['nullable', 'date'],
        ]);

        return response()->json($this->tracking->updateMyLocation($trip, $request->user(), $data));
    }

    public function geofences(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'data' => $this->tracking->listGeofences($trip)->map(fn (TripGeofence $g) => $this->serializeGeofence($g)),
        ]);
    }

    public function storeGeofence(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'latitude' => ['required', 'numeric', 'between:-90,90'],
            'longitude' => ['required', 'numeric', 'between:-180,180'],
            'radius_meters' => ['nullable', 'integer', 'min:50', 'max:50000'],
            'notify_on_enter' => ['nullable', 'boolean'],
            'notify_on_exit' => ['nullable', 'boolean'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $geofence = $this->tracking->createGeofence($trip, $request->user(), $data);

        return response()->json(['data' => $this->serializeGeofence($geofence)], 201);
    }

    public function updateGeofence(Request $request, Trip $trip, TripGeofence $geofence): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'latitude' => ['sometimes', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'numeric', 'between:-180,180'],
            'radius_meters' => ['sometimes', 'integer', 'min:50', 'max:50000'],
            'notify_on_enter' => ['sometimes', 'boolean'],
            'notify_on_exit' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $updated = $this->tracking->updateGeofence($trip, $request->user(), $geofence, $data);

        return response()->json(['data' => $this->serializeGeofence($updated)]);
    }

    public function destroyGeofence(Request $request, Trip $trip, TripGeofence $geofence): JsonResponse
    {
        $this->tracking->deleteGeofence($trip, $request->user(), $geofence);

        return response()->json(['message' => 'Geofence deleted.']);
    }

    public function alerts(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'data' => $this->tracking->listTripAlerts($trip)->map(fn (TripLocationAlert $a) => $this->serializeAlert($a)),
        ]);
    }

    public function incomingAlerts(Request $request): JsonResponse
    {
        $alerts = $this->tracking->incomingAlertsForUser($request->user())
            ->map(fn (TripLocationAlert $a) => $this->serializeAlert($a));

        return response()->json(['data' => $alerts]);
    }

    public function triggerAlert(Request $request, Trip $trip, TripMember $member): JsonResponse
    {
        $data = $request->validate([
            'message' => ['nullable', 'string', 'max:280'],
        ]);

        $alert = $this->tracking->triggerMissingAlert($trip, $request->user(), $member, $data['message'] ?? null);

        return response()->json(['data' => $this->serializeAlert($alert)], 201);
    }

    public function acknowledgeAlert(Request $request, Trip $trip, TripLocationAlert $alert): JsonResponse
    {
        $data = $request->validate([
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ]);

        $updated = $this->tracking->acknowledgeAlert(
            $trip,
            $request->user(),
            $alert,
            isset($data['latitude']) ? (float) $data['latitude'] : null,
            isset($data['longitude']) ? (float) $data['longitude'] : null,
        );

        return response()->json(['data' => $this->serializeAlert($updated)]);
    }

    public function cancelAlert(Request $request, Trip $trip, TripLocationAlert $alert): JsonResponse
    {
        $updated = $this->tracking->cancelAlert($trip, $request->user(), $alert);

        return response()->json(['data' => $this->serializeAlert($updated)]);
    }

    private function serializeJourney(TripJourney $journey): array
    {
        return [
            'id' => $journey->id,
            'uuid' => $journey->uuid,
            'trip_id' => $journey->trip_id,
            'created_by_member_id' => $journey->created_by_member_id,
            'creator' => $journey->creatorMember ? [
                'id' => $journey->creatorMember->id,
                'display_name' => $journey->creatorMember->display_name,
                'avatar_url' => $journey->creatorMember->avatar_url,
            ] : null,
            'title' => $journey->title,
            'notes' => $journey->notes,
            'mode' => $journey->mode,
            'distance_meters' => $journey->distance_meters,
            'duration_seconds' => $journey->duration_seconds,
            'points_count' => $journey->points_count,
            'route_geojson' => $journey->route_geojson,
            'started_at' => $journey->started_at?->toIso8601String(),
            'ended_at' => $journey->ended_at?->toIso8601String(),
            'created_at' => $journey->created_at?->toIso8601String(),
        ];
    }

    private function serializeGeofence(TripGeofence $geofence): array
    {
        return [
            'id' => $geofence->id,
            'uuid' => $geofence->uuid,
            'trip_id' => $geofence->trip_id,
            'created_by_member_id' => $geofence->created_by_member_id,
            'name' => $geofence->name,
            'latitude' => $geofence->latitude,
            'longitude' => $geofence->longitude,
            'radius_meters' => $geofence->radius_meters,
            'notify_on_enter' => (bool) $geofence->notify_on_enter,
            'notify_on_exit' => (bool) $geofence->notify_on_exit,
            'is_active' => (bool) $geofence->is_active,
            'created_at' => $geofence->created_at?->toIso8601String(),
        ];
    }

    private function serializeAlert(TripLocationAlert $alert): array
    {
        return [
            'id' => $alert->id,
            'uuid' => $alert->uuid,
            'trip_id' => $alert->trip_id,
            'trip_name' => $alert->relationLoaded('trip') ? $alert->trip?->name : null,
            'triggered_by_member_id' => $alert->triggered_by_member_id,
            'triggered_by' => $alert->triggeredBy ? [
                'id' => $alert->triggeredBy->id,
                'display_name' => $alert->triggeredBy->display_name,
                'avatar_url' => $alert->triggeredBy->avatar_url,
            ] : null,
            'target_member_id' => $alert->target_member_id,
            'target_member' => $alert->targetMember ? [
                'id' => $alert->targetMember->id,
                'display_name' => $alert->targetMember->display_name,
                'avatar_url' => $alert->targetMember->avatar_url,
            ] : null,
            'alert_type' => $alert->alert_type,
            'message' => $alert->message,
            'status' => $alert->status,
            'acknowledged_at' => $alert->acknowledged_at?->toIso8601String(),
            'resolved_at' => $alert->resolved_at?->toIso8601String(),
            'created_at' => $alert->created_at?->toIso8601String(),
        ];
    }
}
