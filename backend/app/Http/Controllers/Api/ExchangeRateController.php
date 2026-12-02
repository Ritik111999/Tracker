<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ExchangeRate;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ExchangeRateController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'base' => ['sometimes', 'string', 'size:3'],
            'quote' => ['sometimes', 'string', 'size:3'],
        ]);

        $base = strtoupper($data['base'] ?? 'INR');
        $query = ExchangeRate::where('base_currency', $base);
        if (! empty($data['quote'])) {
            $query->where('quote_currency', strtoupper($data['quote']));
        }

        $quotes = $query->distinct()->pluck('quote_currency');
        $rates = [];

        foreach ($quotes as $quote) {
            $latest = ExchangeRate::where('base_currency', $base)
                ->where('quote_currency', $quote)
                ->latest('fetched_at')
                ->latest('id')
                ->first();
            if (! $latest) {
                continue;
            }
            $rates[] = [
                'base_currency' => $latest->base_currency,
                'quote_currency' => $latest->quote_currency,
                'rate_scaled' => (int) $latest->rate_scaled,
                'rate' => Money::rateFromScaled((int) $latest->rate_scaled),
                'source' => $latest->source,
                'fetched_at' => $latest->fetched_at?->toIso8601String(),
            ];
        }

        return response()->json([
            'base_currency' => $base,
            'supported_currencies' => config('goasplit.supported_currencies'),
            'rates' => $rates,
            'note' => 'Expenses can use a manual exchange rate when no stored rate is available.',
        ]);
    }
}
