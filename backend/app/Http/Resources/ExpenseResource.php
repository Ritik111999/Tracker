<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class ExpenseResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $refunds = $this->relationLoaded('refunds') ? $this->refunds : collect();

        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'trip_id' => $this->trip_id,
            'title' => $this->title,
            'description' => $this->description,
            'category_id' => $this->category_id,
            'subcategory_id' => $this->subcategory_id,
            'category' => $this->whenLoaded('category', fn () => $this->category ? [
                'id' => $this->category->id,
                'name' => $this->category->name,
                'icon' => $this->category->icon,
                'color' => $this->category->color,
            ] : null),
            'merchant_name' => $this->merchant_name,
            'location_name' => $this->location_name,
            'latitude' => $this->latitude,
            'longitude' => $this->longitude,
            'amount_minor' => (int) $this->amount_minor,
            'currency' => $this->currency,
            'exchange_rate_scaled' => (int) $this->exchange_rate_scaled,
            'exchange_rate' => \App\Support\Money::rateFromScaled((int) $this->exchange_rate_scaled),
            'exchange_rate_source' => $this->exchange_rate_source,
            'exchange_rate_at' => $this->exchange_rate_at?->toIso8601String(),
            'base_amount_minor' => (int) $this->base_amount_minor,
            'base_currency' => $this->base_currency,
            'subtotal_minor' => $this->subtotal_minor,
            'cgst_minor' => (int) $this->cgst_minor,
            'sgst_minor' => (int) $this->sgst_minor,
            'igst_minor' => (int) $this->igst_minor,
            'service_charge_minor' => (int) $this->service_charge_minor,
            'delivery_charge_minor' => (int) $this->delivery_charge_minor,
            'tip_minor' => (int) $this->tip_minor,
            'discount_minor' => (int) $this->discount_minor,
            'round_off_minor' => (int) $this->round_off_minor,
            'additional_charges' => $this->additional_charges ?? [],
            'transaction_date' => $this->transaction_date->toDateString(),
            'transaction_time' => $this->transaction_time,
            'payment_method' => $this->payment_method,
            'split_method' => $this->split_method,
            'notes' => $this->notes,
            'tags' => $this->tags ?? [],
            'status' => $this->status,
            'source' => $this->source,
            'invoice_number' => $this->invoice_number,
            'version' => (int) $this->version,
            'duplicate_of_id' => $this->duplicate_of_id,
            'duplicate_override' => (bool) $this->duplicate_override,
            'recurring_expense_id' => $this->recurring_expense_id,
            'refunded_minor' => (int) $refunds->where('status', 'recorded')->sum('amount_minor'),
            'refunds' => RefundResource::collection($this->whenLoaded('refunds')),
            'payers' => $this->whenLoaded('payers', fn () => $this->payers->map(function ($payer) {
                $member = $payer->relationLoaded('member') ? $payer->member : null;

                return [
                    'id' => $payer->id,
                    'payer_type' => $payer->payer_type,
                    'member_id' => $payer->member_id,
                    'display_name' => $payer->payer_type === 'fund' ? 'Trip fund' : ($member?->display_name ?? 'Member'),
                    'avatar_url' => $member?->avatar_url,
                    'amount_minor' => (int) $payer->amount_minor,
                ];
            })->values()),
            'splits' => $this->whenLoaded('splits', fn () => $this->splits->map(function ($split) {
                $member = $split->relationLoaded('member') ? $split->member : null;

                return [
                    'id' => $split->id,
                    'member_id' => $split->member_id,
                    'display_name' => $member?->display_name,
                    'avatar_url' => $member?->avatar_url,
                    'amount_minor' => (int) $split->amount_minor,
                    'ledger_share_minor' => (int) $split->ledger_share_minor,
                    'fund_share_minor' => (int) $split->fund_share_minor,
                    'percentage' => $split->percentage,
                    'shares' => $split->shares,
                    'adjustment_minor' => (int) $split->adjustment_minor,
                ];
            })->values()),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'name' => $item->name,
                'quantity' => $item->quantity,
                'unit_price_minor' => (int) $item->unit_price_minor,
                'discount_minor' => (int) $item->discount_minor,
                'line_total_minor' => (int) $item->line_total_minor,
                'split_method' => $item->split_method,
                'members' => $item->members->map(fn ($member) => [
                    'member_id' => $member->member_id,
                    'amount_minor' => (int) $member->amount_minor,
                    'weight' => $member->weight,
                ])->values(),
            ])->values()),
            'receipts' => ReceiptResource::collection($this->whenLoaded('receipts')),
            'comments' => $this->whenLoaded('comments', fn () => $this->comments->map(fn ($comment) => [
                'id' => $comment->id,
                'body' => $comment->body,
                'user' => $comment->user ? ['id' => $comment->user->id, 'name' => $comment->user->name] : null,
                'created_at' => $comment->created_at?->toIso8601String(),
            ])->values()),
            'created_by' => $this->whenLoaded('creator', fn () => $this->creator?->only(['id', 'name'])),
            'updated_by' => $this->whenLoaded('updater', fn () => $this->updater?->only(['id', 'name'])),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
            'deleted_at' => $this->deleted_at?->toIso8601String(),
        ];
    }
}
