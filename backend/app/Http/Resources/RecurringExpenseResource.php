<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class RecurringExpenseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'trip_id' => $this->trip_id,
            'title' => $this->title,
            'payload' => $this->payload,
            'frequency' => $this->frequency,
            'interval' => (int) $this->interval,
            'next_run_at' => $this->next_run_at?->toIso8601String(),
            'ends_on' => $this->ends_on?->toDateString(),
            'last_run_at' => $this->last_run_at?->toIso8601String(),
            'is_active' => (bool) $this->is_active,
            'created_by' => $this->created_by,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
