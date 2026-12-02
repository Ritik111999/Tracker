<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class SettlementResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'trip_id' => $this->trip_id,
            'from_member_id' => $this->from_member_id,
            'to_member_id' => $this->to_member_id,
            'from_member' => $this->whenLoaded('fromMember', fn () => $this->memberPayload($this->fromMember)),
            'to_member' => $this->whenLoaded('toMember', fn () => $this->memberPayload($this->toMember)),
            'amount_minor' => (int) $this->amount_minor,
            'currency' => $this->currency,
            'payment_method' => $this->payment_method,
            'payment_date' => $this->payment_date->toDateString(),
            'transaction_reference' => $this->transaction_reference,
            'notes' => $this->notes,
            'status' => $this->status,
            'confirmed_by' => $this->confirmed_by,
            'confirmed_at' => $this->confirmed_at?->toIso8601String(),
            'rejected_by' => $this->rejected_by,
            'rejected_at' => $this->rejected_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'reversed_by' => $this->reversed_by,
            'reversed_at' => $this->reversed_at?->toIso8601String(),
            'reversal_reason' => $this->reversal_reason,
            'created_by' => $this->created_by,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    private function memberPayload($member): ?array
    {
        if (! $member) {
            return null;
        }

        return [
            'id' => $member->id,
            'display_name' => $member->display_name,
            'avatar_url' => $member->avatar_url,
            'user_id' => $member->user_id,
            'role' => $member->role,
        ];
    }
}
