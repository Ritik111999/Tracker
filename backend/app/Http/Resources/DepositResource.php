<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class DepositResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'trip_id' => $this->trip_id,
            'title' => $this->title,
            'amount_minor' => (int) $this->amount_minor,
            'currency' => $this->currency,
            'paid_by_member_id' => $this->paid_by_member_id,
            'paid_by' => $this->whenLoaded('paidBy', fn () => $this->paidBy ? [
                'id' => $this->paidBy->id,
                'display_name' => $this->paidBy->display_name,
            ] : null),
            'deposit_date' => $this->deposit_date->toDateString(),
            'status' => $this->status,
            'returned_amount_minor' => (int) $this->returned_amount_minor,
            'forfeited_amount_minor' => (int) $this->forfeited_amount_minor,
            'held_amount_minor' => max(0, (int) $this->amount_minor - (int) $this->returned_amount_minor - (int) $this->forfeited_amount_minor),
            'forfeiture_expense_id' => $this->forfeiture_expense_id,
            'notes' => $this->notes,
            'refunds' => RefundResource::collection($this->whenLoaded('refunds')),
            'created_by' => $this->created_by,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
