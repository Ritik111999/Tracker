<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\Storage;

class TripResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $userId = $request->user()?->id;
        $myMember = $this->relationLoaded('members')
            ? $this->members->firstWhere('user_id', $userId)
            : null;

        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'name' => $this->name,
            'destination' => $this->destination,
            'description' => $this->description,
            'cover_image_url' => $this->cover_image_path
                ? Storage::disk((string) config('filesystems.public_disk', 'public'))->url($this->cover_image_path)
                : null,
            'start_date' => $this->start_date->toDateString(),
            'end_date' => $this->end_date->toDateString(),
            'currency' => $this->currency,
            'timezone' => $this->timezone,
            'planned_budget_minor' => $this->planned_budget_minor,
            'per_person_budget_minor' => $this->per_person_budget_minor,
            'status' => $this->status,
            'effective_status' => $this->effective_status,
            'is_read_only' => $this->isReadOnly(),
            'closed_at' => $this->closed_at?->toIso8601String(),
            'archived_at' => $this->archived_at?->toIso8601String(),
            'created_by' => $this->created_by,
            'my_member_id' => $myMember?->id,
            'my_role' => $myMember?->role,
            'members_count' => $this->whenCounted('members', fn () => $this->members_count),
            'expenses_count' => $this->whenCounted('expenses', fn () => $this->expenses_count),
            'settings' => $this->settings,
            'members' => TripMemberResource::collection($this->whenLoaded('members')),
            'creator' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'avatar_url' => $this->creator->avatarUrl(),
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
