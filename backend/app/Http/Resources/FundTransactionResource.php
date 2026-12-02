<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class FundTransactionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'trip_fund_id' => $this->trip_fund_id,
            'type' => $this->type,
            'amount_minor' => (int) $this->amount_minor,
            'member_id' => $this->member_id,
            'member' => $this->whenLoaded('member', fn () => $this->member ? [
                'id' => $this->member->id,
                'display_name' => $this->member->display_name,
                'avatar_url' => $this->member->avatar_url,
            ] : null),
            'expense_id' => $this->expense_id,
            'allocations' => $this->allocations,
            'note' => $this->note,
            'created_by' => $this->created_by,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
