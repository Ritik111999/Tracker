<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class BudgetResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'trip_id' => $this->trip_id,
            'scope' => $this->scope,
            'category_id' => $this->category_id,
            'member_id' => $this->member_id,
            'category' => $this->whenLoaded('category', fn () => $this->category?->only(['id', 'name', 'color'])),
            'member' => $this->whenLoaded('member', fn () => $this->member ? [
                'id' => $this->member->id,
                'display_name' => $this->member->display_name,
            ] : null),
            'amount_minor' => (int) $this->amount_minor,
            'currency' => $this->currency,
            'alert_thresholds' => $this->alert_thresholds ?? [],
            'created_by' => $this->created_by,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
