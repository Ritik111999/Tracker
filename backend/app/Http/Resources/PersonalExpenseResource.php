<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class PersonalExpenseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'trip_id' => $this->trip_id,
            'user_id' => $this->user_id,
            'title' => $this->title,
            'amount_minor' => (int) $this->amount_minor,
            'currency' => $this->currency,
            'exchange_rate_scaled' => (int) $this->exchange_rate_scaled,
            'exchange_rate' => \App\Support\Money::rateFromScaled((int) $this->exchange_rate_scaled),
            'base_amount_minor' => (int) $this->base_amount_minor,
            'category_id' => $this->category_id,
            'category' => $this->whenLoaded('category', fn () => $this->category?->only(['id', 'name', 'color', 'icon'])),
            'merchant_name' => $this->merchant_name,
            'transaction_date' => $this->transaction_date->toDateString(),
            'payment_method' => $this->payment_method,
            'notes' => $this->notes,
            'receipt_id' => $this->receipt_id,
            'converted_expense_id' => $this->converted_expense_id,
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
