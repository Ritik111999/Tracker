<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RefundResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'trip_id' => $this->trip_id,
            'expense_id' => $this->expense_id,
            'deposit_id' => $this->deposit_id,
            'type' => $this->type,
            'amount_minor' => (int) $this->amount_minor,
            'currency' => $this->currency,
            'received_by_member_id' => $this->received_by_member_id,
            'received_by' => $this->whenLoaded('receivedBy', fn () => $this->receivedBy?->display_name),
            'refund_date' => $this->refund_date->toDateString(),
            'reason' => $this->reason,
            'status' => $this->status,
            'created_by' => $this->created_by,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
