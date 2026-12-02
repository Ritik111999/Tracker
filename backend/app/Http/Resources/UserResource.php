<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'mobile' => $this->mobile,
            'upi_id' => $this->upi_id,
            'preferred_currency' => $this->preferred_currency,
            'timezone' => $this->timezone,
            'theme' => $this->theme,
            'avatar_url' => $this->avatarUrl(),
            'notification_preferences' => $this->notificationPreferences(),
            'last_login_at' => $this->last_login_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
