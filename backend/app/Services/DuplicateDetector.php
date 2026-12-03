<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Receipt;
use App\Models\Trip;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class DuplicateDetector
{
    public function find(Trip $trip, array $data, ?int $excludeExpenseId = null): array
    {
        $attrs = is_array($data['attributes'] ?? null) ? $data['attributes'] : $data;
        $amount = (int) ($attrs['base_amount_minor'] ?? 0);
        $date = Carbon::parse($attrs['transaction_date'] ?? now());
        $merchant = $this->normalize($attrs['merchant_name'] ?? '');
        $invoice = $this->normalize($attrs['invoice_number'] ?? '');

        $hashes = collect($data['receipt_hashes'] ?? []);
        if (! empty($data['receipt_ids'])) {
            $hashes = $hashes->merge(
                Receipt::whereIn('id', $data['receipt_ids'])->pluck('sha256')
            );
        }
        $hashes = $hashes->filter()->unique()->values();

        $candidates = Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->where('base_amount_minor', $amount)
            ->whereBetween('transaction_date', [$date->copy()->subDay()->toDateString(), $date->copy()->addDay()->toDateString()])
            ->when($excludeExpenseId, fn ($query) => $query->whereKeyNot($excludeExpenseId))
            ->with(['category:id,name,color', 'creator:id,name'])
            ->limit(10)
            ->get();

        if ($candidates->isEmpty()) {
            return [];
        }

        $candidateIds = $candidates->pluck('id');
        $receiptHashes = Receipt::whereIn('expense_id', $candidateIds)
            ->get()
            ->groupBy('expense_id')
            ->map(fn ($rows) => $rows->pluck('sha256')->all());

        return $candidates->map(function (Expense $candidate) use ($merchant, $invoice, $hashes, $receiptHashes) {
            $reasons = [];

            if ($merchant !== '' && $candidate->merchant_name) {
                $other = $this->normalize($candidate->merchant_name);
                if ($other !== '' && (str_contains($other, $merchant) || str_contains($merchant, $other))) {
                    $reasons[] = 'same_merchant';
                }
            }

            if ($invoice !== '' && $candidate->invoice_number) {
                if ($this->normalize($candidate->invoice_number) === $invoice) {
                    $reasons[] = 'same_invoice';
                }
            }

            $candidateHashes = $receiptHashes->get($candidate->id, []);
            if ($hashes->isNotEmpty() && array_intersect($hashes->all(), $candidateHashes)) {
                $reasons[] = 'same_receipt_image';
            }

            $reasons[] = 'same_amount';
            $reasons[] = 'nearby_date';

            return [
                'expense_id' => $candidate->id,
                'title' => $candidate->title,
                'amount_minor' => $candidate->amount_minor,
                'currency' => $candidate->currency,
                'base_amount_minor' => $candidate->base_amount_minor,
                'transaction_date' => $candidate->transaction_date->toDateString(),
                'merchant_name' => $candidate->merchant_name,
                'invoice_number' => $candidate->invoice_number,
                'category' => $candidate->category?->only(['id', 'name', 'color']),
                'created_by' => $candidate->creator?->only(['id', 'name']),
                'reasons' => $reasons,
                'confidence' => count($reasons) >= 4 ? 'high' : 'possible',
            ];
        })->values()->all();
    }

    private function normalize(?string $value): string
    {
        return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower((string) $value)));
    }
}
