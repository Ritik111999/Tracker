<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class TripMemberResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'trip_id' => $this->trip_id,
            'user_id' => $this->user_id,
            'display_name' => $this->display_name,
            'email' => $this->email,
            'mobile' => $this->contactMobile(),
            'role' => $this->role,
            'status' => $this->status,
            'is_placeholder' => (bool) $this->is_placeholder,
            'avatar_url' => $this->avatar_url,
            'joined_at' => $this->joined_at?->toIso8601String(),
            'user' => $this->whenLoaded('user', fn () => $this->user ? [
                'id' => $this->user->id,
                'name' => $this->user->name,
                'email' => $this->user->email,
                'mobile' => $this->user->mobile,
                'avatar_url' => $this->user->avatarUrl(),
                'upi_id' => $this->user->upi_id,
            ] : null),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
