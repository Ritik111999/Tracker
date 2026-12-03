<?php

namespace App\Services;

use App\Models\Trip;
use App\Models\TripGeofence;
use App\Models\TripGeofenceState;
use App\Models\TripJourney;
use App\Models\TripLocationAlert;
use App\Models\TripMember;
use App\Models\TripMemberLocation;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TripTrackingService
{
    public function __construct(
        private TripAccessService $access,
        private ActivityLogger $activity,
        private NotificationService $notifications,
    ) {}

    public function listJourneys(Trip $trip): Collection
    {
        return TripJourney::query()
            ->where('trip_id', $trip->id)
            ->with('creatorMember.user')
            ->latest('started_at')
            ->latest('id')
            ->get();
    }

    public function saveJourney(Trip $trip, User $actor, array $data): TripJourney
    {
        $member = $this->access->requireMember($trip, $actor);

        $points = array_values(array_map(function ($pt) {
            return [
                'lng' => round((float) $pt['lng'], 7),
                'lat' => round((float) $pt['lat'], 7),
                'recorded_at' => $pt['recorded_at'] ?? null,
            ];
        }, $data['points']));

        if (count($points) < 2) {
            throw ValidationException::withMessages([
                'points' => 'At least two GPS points are required to save a journey.',
            ]);
        }

        $distanceMeters = isset($data['distance_meters'])
            ? (int) $data['distance_meters']
            : $this->computePathDistanceMeters($points);

        $startedAt = isset($data['started_at']) ? Carbon::parse($data['started_at']) : now();
        $endedAt = isset($data['ended_at']) ? Carbon::parse($data['ended_at']) : now();
        $durationSeconds = isset($data['duration_seconds'])
            ? max(1, (int) $data['duration_seconds'])
            : max(1, $startedAt->diffInSeconds($endedAt));

        return DB::transaction(function () use ($trip, $actor, $member, $data, $points, $distanceMeters, $durationSeconds, $startedAt, $endedAt) {
            $journey = TripJourney::create([
                'uuid' => $data['uuid'] ?? null,
                'trip_id' => $trip->id,
                'created_by_member_id' => $member->id,
                'title' => trim($data['title']),
                'notes' => isset($data['notes']) ? trim((string) $data['notes']) : null,
                'mode' => $data['mode'] ?? 'driving',
                'distance_meters' => $distanceMeters,
                'duration_seconds' => $durationSeconds,
                'points_count' => count($points),
                'route_geojson' => [
                    'type' => 'Feature',
                    'geometry' => [
                        'type' => 'LineString',
                        'coordinates' => array_map(fn ($p) => [$p['lng'], $p['lat']], $points),
                    ],
                    'properties' => [
                        'timestamps' => array_map(fn ($p) => $p['recorded_at'], $points),
                    ],
                ],
                'started_at' => $startedAt,
                'ended_at' => $endedAt,
            ]);

            $this->activity->log($trip, $actor, 'journey.saved', $journey, [
                'title' => $journey->title,
                'distance_meters' => $journey->distance_meters,
                'duration_seconds' => $journey->duration_seconds,
            ]);

            return $journey->load('creatorMember.user');
        });
    }

    public function deleteJourney(Trip $trip, User $actor, TripJourney $journey): void
    {
        if ($journey->trip_id !== $trip->id) {
            abort(404);
        }

        $member = $this->access->requireMember($trip, $actor);
        if ($journey->created_by_member_id !== $member->id && ! $member->isAdmin()) {
            abort(403, 'You can only delete journeys you recorded unless you are an admin.');
        }

        $journey->delete();
        $this->activity->log($trip, $actor, 'journey.deleted', $journey, [
            'title' => $journey->title,
        ]);
    }

    public function snapshotLocations(Trip $trip): array
    {
        $members = $trip->activeMembers()
            ->with(['user', 'location'])
            ->orderBy('id')
            ->get();

        return $members->map(function (TripMember $member) {
            $loc = $member->location;

            return [
                'member_id' => $member->id,
                'user_id' => $member->user_id,
                'display_name' => $member->display_name,
                'mobile' => $member->contactMobile(),
                'avatar_url' => $member->avatar_url,
                'role' => $member->role,
                'is_placeholder' => (bool) $member->is_placeholder,
                'is_sharing' => (bool) ($loc?->is_sharing ?? false),
                'latitude' => ($loc && $loc->is_sharing) ? $loc->latitude : null,
                'longitude' => ($loc && $loc->is_sharing) ? $loc->longitude : null,
                'accuracy_meters' => ($loc && $loc->is_sharing) ? $loc->accuracy_meters : null,
                'heading' => ($loc && $loc->is_sharing) ? $loc->heading : null,
                'speed_mps' => ($loc && $loc->is_sharing) ? $loc->speed_mps : null,
                'recorded_at' => ($loc && $loc->is_sharing) ? $loc->recorded_at?->toIso8601String() : null,
            ];
        })->values()->all();
    }

    public function updateMyLocation(Trip $trip, User $actor, array $data): array
    {
        $member = $this->access->requireMember($trip, $actor);

        return DB::transaction(function () use ($trip, $actor, $member, $data) {
            $location = TripMemberLocation::firstOrNew([
                'trip_id' => $trip->id,
                'member_id' => $member->id,
            ]);

            $isSharing = array_key_exists('is_sharing', $data)
                ? (bool) $data['is_sharing']
                : ($location->exists ? (bool) $location->is_sharing : true);

            $location->is_sharing = $isSharing;

            $hasCoords = isset($data['latitude'], $data['longitude'])
                && $data['latitude'] !== null
                && $data['longitude'] !== null;

            if ($isSharing && $hasCoords) {
                $location->latitude = round((float) $data['latitude'], 7);
                $location->longitude = round((float) $data['longitude'], 7);
                $location->accuracy_meters = isset($data['accuracy_meters']) ? (float) $data['accuracy_meters'] : null;
                $location->heading = isset($data['heading']) ? (float) $data['heading'] : null;
                $location->speed_mps = isset($data['speed_mps']) ? (float) $data['speed_mps'] : null;
                $location->recorded_at = isset($data['recorded_at'])
                    ? Carbon::parse($data['recorded_at'])
                    : now();
            }

            $location->save();

            $transitions = [];
            if ($isSharing && $location->latitude !== null && $location->longitude !== null) {
                $transitions = $this->evaluateGeofences(
                    $trip,
                    $member,
                    $actor,
                    (float) $location->latitude,
                    (float) $location->longitude,
                );
            }

            return [
                'location' => [
                    'member_id' => $member->id,
                    'is_sharing' => (bool) $location->is_sharing,
                    'latitude' => $location->is_sharing ? $location->latitude : null,
                    'longitude' => $location->is_sharing ? $location->longitude : null,
                    'recorded_at' => $location->is_sharing ? $location->recorded_at?->toIso8601String() : null,
                ],
                'geofence_transitions' => $transitions,
            ];
        });
    }

    public function listGeofences(Trip $trip): Collection
    {
        return TripGeofence::query()
            ->where('trip_id', $trip->id)
            ->with('creatorMember.user')
            ->orderBy('id')
            ->get();
    }

    public function createGeofence(Trip $trip, User $actor, array $data): TripGeofence
    {
        $member = $this->access->requireMember($trip, $actor);

        $geofence = TripGeofence::create([
            'trip_id' => $trip->id,
            'created_by_member_id' => $member->id,
            'name' => trim($data['name']),
            'latitude' => round((float) $data['latitude'], 7),
            'longitude' => round((float) $data['longitude'], 7),
            'radius_meters' => (int) ($data['radius_meters'] ?? 500),
            'notify_on_enter' => (bool) ($data['notify_on_enter'] ?? true),
            'notify_on_exit' => (bool) ($data['notify_on_exit'] ?? true),
            'is_active' => (bool) ($data['is_active'] ?? true),
        ]);

        $this->activity->log($trip, $actor, 'geofence.created', $geofence, [
            'name' => $geofence->name,
            'radius_meters' => $geofence->radius_meters,
        ]);

        return $geofence->load('creatorMember.user');
    }

    public function updateGeofence(Trip $trip, User $actor, TripGeofence $geofence, array $data): TripGeofence
    {
        if ($geofence->trip_id !== $trip->id) {
            abort(404);
        }

        $member = $this->access->requireMember($trip, $actor);
        if ($geofence->created_by_member_id !== $member->id && ! $member->isAdmin()) {
            abort(403, 'Only the geofence creator or a trip admin can update this zone.');
        }

        $geofence->fill(array_filter([
            'name' => isset($data['name']) ? trim($data['name']) : null,
            'latitude' => isset($data['latitude']) ? round((float) $data['latitude'], 7) : null,
            'longitude' => isset($data['longitude']) ? round((float) $data['longitude'], 7) : null,
            'radius_meters' => isset($data['radius_meters']) ? (int) $data['radius_meters'] : null,
            'notify_on_enter' => array_key_exists('notify_on_enter', $data) ? (bool) $data['notify_on_enter'] : null,
            'notify_on_exit' => array_key_exists('notify_on_exit', $data) ? (bool) $data['notify_on_exit'] : null,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : null,
        ], fn ($v) => $v !== null));
        $geofence->save();

        return $geofence->load('creatorMember.user');
    }

    public function deleteGeofence(Trip $trip, User $actor, TripGeofence $geofence): void
    {
        if ($geofence->trip_id !== $trip->id) {
            abort(404);
        }

        $member = $this->access->requireMember($trip, $actor);
        if ($geofence->created_by_member_id !== $member->id && ! $member->isAdmin()) {
            abort(403, 'Only the geofence creator or a trip admin can delete this zone.');
        }

        $geofence->delete();
        $this->activity->log($trip, $actor, 'geofence.deleted', $geofence, [
            'name' => $geofence->name,
        ]);
    }

    public function listTripAlerts(Trip $trip): Collection
    {
        return TripLocationAlert::query()
            ->where('trip_id', $trip->id)
            ->with(['triggeredBy.user', 'targetMember.user'])
            ->latest('id')
            ->limit(30)
            ->get();
    }

    public function incomingAlertsForUser(User $user): Collection
    {
        return TripLocationAlert::query()
            ->where('status', TripLocationAlert::STATUS_RINGING)
            ->whereHas('targetMember', function ($q) use ($user) {
                $q->where('user_id', $user->id)->where('status', 'active');
            })
            ->with(['trip', 'triggeredBy.user', 'targetMember.user'])
            ->latest('id')
            ->get();
    }

    public function triggerMissingAlert(Trip $trip, User $actor, TripMember $targetMember, ?string $message = null): TripLocationAlert
    {
        $actorMember = $this->access->requireMember($trip, $actor);

        if ($targetMember->trip_id !== $trip->id || ! $targetMember->isActive()) {
            abort(404, 'Member not found in this trip.');
        }

        if (! $targetMember->user_id || ! $targetMember->user) {
            throw ValidationException::withMessages([
                'member' => 'Placeholder members without an app account cannot be rung.',
            ]);
        }

        return DB::transaction(function () use ($trip, $actor, $actorMember, $targetMember, $message) {
            $cleanMessage = $message !== null && trim($message) !== ''
                ? trim($message)
                : "{$actorMember->display_name} is checking if you're okay. Tap to check in & share your location.";

            $alert = TripLocationAlert::create([
                'trip_id' => $trip->id,
                'triggered_by_member_id' => $actorMember->id,
                'target_member_id' => $targetMember->id,
                'alert_type' => 'missing_check_in',
                'message' => $cleanMessage,
                'status' => TripLocationAlert::STATUS_RINGING,
            ]);

            $this->notifications->send(
                $targetMember->user,
                'location_alert',
                "Check-in alert in {$trip->name}",
                $cleanMessage,
                [
                    'trip_id' => $trip->id,
                    'alert_id' => $alert->id,
                    'triggered_by_member_id' => $actorMember->id,
                ],
                'expense_activity',
            );

            $this->activity->log($trip, $actor, 'location.alert_triggered', $alert, [
                'target_member_id' => $targetMember->id,
                'target_name' => $targetMember->display_name,
            ]);

            return $alert->load(['trip', 'triggeredBy.user', 'targetMember.user']);
        });
    }

    public function acknowledgeAlert(
        Trip $trip,
        User $actor,
        TripLocationAlert $alert,
        ?float $latitude = null,
        ?float $longitude = null,
    ): TripLocationAlert {
        if ($alert->trip_id !== $trip->id) {
            abort(404);
        }

        $actorMember = $this->access->requireMember($trip, $actor);
        if ($alert->target_member_id !== $actorMember->id && ! $actorMember->isAdmin()) {
            abort(403, 'Only the alerted member or a trip admin can acknowledge this alert.');
        }

        return DB::transaction(function () use ($trip, $actor, $actorMember, $alert, $latitude, $longitude) {
            if ($alert->status === TripLocationAlert::STATUS_RINGING) {
                $alert->status = TripLocationAlert::STATUS_ACKNOWLEDGED;
                $alert->acknowledged_at = now();
                $alert->resolved_at = now();
                $alert->save();
            }

            if ($latitude !== null && $longitude !== null && $alert->target_member_id === $actorMember->id) {
                $this->updateMyLocation($trip, $actor, [
                    'is_sharing' => true,
                    'latitude' => $latitude,
                    'longitude' => $longitude,
                ]);
            }

            $triggerUser = $alert->triggeredBy?->user;
            if ($triggerUser && $triggerUser->id !== $actor->id) {
                $this->notifications->send(
                    $triggerUser,
                    'location_alert_ack',
                    "{$actorMember->display_name} checked in",
                    "{$actorMember->display_name} acknowledged the safety alert in {$trip->name}.",
                    [
                        'trip_id' => $trip->id,
                        'alert_id' => $alert->id,
                        'member_id' => $actorMember->id,
                    ],
                    'expense_activity',
                );
            }

            $this->activity->log($trip, $actor, 'location.alert_acknowledged', $alert, [
                'target_name' => $actorMember->display_name,
            ]);

            return $alert->load(['trip', 'triggeredBy.user', 'targetMember.user']);
        });
    }

    public function cancelAlert(Trip $trip, User $actor, TripLocationAlert $alert): TripLocationAlert
    {
        if ($alert->trip_id !== $trip->id) {
            abort(404);
        }

        $actorMember = $this->access->requireMember($trip, $actor);
        $allowed = $alert->triggered_by_member_id === $actorMember->id
            || $alert->target_member_id === $actorMember->id
            || $actorMember->isAdmin();

        if (! $allowed) {
            abort(403, 'You are not allowed to cancel this alert.');
        }

        if ($alert->status === TripLocationAlert::STATUS_RINGING) {
            $alert->status = TripLocationAlert::STATUS_CANCELLED;
            $alert->resolved_at = now();
            $alert->save();
        }

        return $alert->load(['trip', 'triggeredBy.user', 'targetMember.user']);
    }

    private function evaluateGeofences(
        Trip $trip,
        TripMember $member,
        User $actor,
        float $latitude,
        float $longitude,
    ): array {
        $geofences = TripGeofence::query()
            ->where('trip_id', $trip->id)
            ->where('is_active', true)
            ->get();

        if ($geofences->isEmpty()) {
            return [];
        }

        $transitions = [];
        $tripUsers = $this->notifications->tripUsers($trip);

        foreach ($geofences as $geofence) {
            $distanceMeters = $this->haversineMeters(
                $latitude,
                $longitude,
                (float) $geofence->latitude,
                (float) $geofence->longitude,
            );
            $currentlyInside = $distanceMeters <= $geofence->radius_meters;

            $state = TripGeofenceState::query()
                ->where('geofence_id', $geofence->id)
                ->where('member_id', $member->id)
                ->first();

            $event = null;
            if (! $state) {
                $state = TripGeofenceState::create([
                    'geofence_id' => $geofence->id,
                    'member_id' => $member->id,
                    'is_inside' => $currentlyInside,
                    'last_transition_at' => $currentlyInside ? now() : null,
                ]);
                if ($currentlyInside && $geofence->notify_on_enter) {
                    $event = 'entered';
                }
            } elseif ($state->is_inside !== $currentlyInside) {
                $state->is_inside = $currentlyInside;
                $state->last_transition_at = now();
                $state->save();

                if ($currentlyInside && $geofence->notify_on_enter) {
                    $event = 'entered';
                } elseif (! $currentlyInside && $geofence->notify_on_exit) {
                    $event = 'exited';
                }
            }

            if ($event !== null) {
                $verb = $event === 'entered' ? 'entered' : 'left';
                $transitions[] = [
                    'geofence_id' => $geofence->id,
                    'geofence_name' => $geofence->name,
                    'event' => $event,
                    'distance_meters' => round($distanceMeters),
                ];

                $this->activity->log($trip, $actor, "geofence.{$event}", $geofence, [
                    'geofence_name' => $geofence->name,
                    'member_id' => $member->id,
                    'member_name' => $member->display_name,
                ]);

                $this->notifications->sendToMany(
                    $tripUsers,
                    'geofence_transition',
                    "{$member->display_name} {$verb} {$geofence->name}",
                    "{$member->display_name} {$verb} the {$geofence->name} zone ({$geofence->radius_meters}m).",
                    [
                        'trip_id' => $trip->id,
                        'geofence_id' => $geofence->id,
                        'member_id' => $member->id,
                        'event' => $event,
                    ],
                    'expense_activity',
                    $actor->id,
                );
            }
        }

        return $transitions;
    }

    public function haversineMeters(float $lat1, float $lon1, float $lat2, float $lon2): float
    {
        $earthRadius = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLon = deg2rad($lon2 - $lon1);
        $a = sin($dLat / 2) * sin($dLat / 2)
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLon / 2) * sin($dLon / 2);

        return $earthRadius * 2 * atan2(sqrt($a), sqrt(1 - $a));
    }

    private function computePathDistanceMeters(array $points): int
    {
        $total = 0.0;
        for ($i = 1; $i < count($points); $i++) {
            $total += $this->haversineMeters(
                $points[$i - 1]['lat'],
                $points[$i - 1]['lng'],
                $points[$i]['lat'],
                $points[$i]['lng'],
            );
        }

        return (int) round($total);
    }
}
