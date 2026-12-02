<?php

namespace App\Services;

use App\Support\Money;
use Illuminate\Support\Str;

/**
 * Converts raw OCR text into a structured receipt draft. Confidence values
 * emitted here are local heuristics, not OCR.space confidence scores.
 */
class ReceiptParser
{
    private const TOTAL_PATTERNS = [
        'grand total' => 100,
        'net payable' => 98,
        'net amount' => 97,
        'total payable' => 96,
        'amount payable' => 96,
        'final total' => 95,
        'bill total' => 95,
        'invoice total' => 95,
        'total amount' => 94,
        'amount paid' => 90,
        'total' => 82,
    ];

    private const EXCLUDED_PATTERNS = [
        'sub\s*total' => 12,
        'total\s*tax' => 8,
        'tax\s*total' => 8,
        'cash\s*tendered' => -100,
        'tendered' => -100,
        'change\s*(due|returned)?' => -100,
        'balance\s*due' => -80,
        'mrp' => -60,
        'outstanding' => -60,
    ];

    private const CHARGE_PATTERNS = [
        'cgst' => 6,
        'sgst' => 6,
        'igst' => 6,
        'gst' => 6,
        'service\s*charge' => 6,
        'delivery\s*charge' => 6,
        'discount' => 6,
        'round\s*off' => 6,
        'tax' => 5,
    ];

    public function parse(string $rawText, string $defaultCurrency = 'INR'): array
    {
        $text = $this->normaliseText($rawText);
        $lines = collect(preg_split('/\r\n|\r|\n/', $text))
            ->map(fn ($line) => trim(preg_replace('/\s+/', ' ', $line)))
            ->filter()
            ->values()
            ->all();

        $currency = $this->detectCurrency($text, $defaultCurrency);
        $candidates = [];
        $lineCount = max(1, count($lines));

        foreach ($lines as $index => $line) {
            $label = $this->findLabel($line);
            if ($label === null) {
                continue;
            }

            $amounts = $this->extractAmounts($line);
            if ($amounts === []) {
                $amounts = $this->lookAheadAmounts($lines, $index);
            }
            if ($amounts === []) {
                continue;
            }

            $amount = end($amounts);
            if ($amount <= 0) {
                continue;
            }

            $candidates[] = [
                'label' => $label['label'],
                'label_priority' => $label['priority'],
                'amount_minor' => $amount,
                'line' => $index + 1,
                'line_text' => Str::limit($line, 120),
                'position_score' => round(($index / $lineCount) * 15, 2),
            ];
        }

        $subtotal = $this->firstAmountFor($lines, ['sub\s*total', 'net subtotal', 'goods total', 'item total']);
        $cgst = $this->firstAmountFor($lines, ['cgst']);
        $sgst = $this->firstAmountFor($lines, ['sgst']);
        $igst = $this->firstAmountFor($lines, ['igst']);
        $service = $this->firstAmountFor($lines, ['service\s*charge', 'service\s*tax']);
        $delivery = $this->firstAmountFor($lines, ['delivery\s*charge', 'delivery\s*fee']);
        $tip = $this->firstAmountFor($lines, ['tip', 'gratuity']);
        $discount = $this->firstAmountFor($lines, ['discount', 'offer', 'coupon']);
        $roundOff = $this->firstSignedAmountFor($lines, ['round\s*off', 'rounding']);
        $amountPaid = $this->firstAmountFor($lines, ['amount\s*paid', 'paid amount', 'payment received']);

        $discount = $discount ? abs($discount) : 0;
        $roundOff ??= 0;

        $computed = null;
        if ($subtotal !== null && ($cgst !== null || $sgst !== null || $igst !== null || $service !== null || $delivery !== null || $tip !== null || $discount > 0 || $roundOff !== 0)) {
            $computed = $subtotal + ($cgst ?? 0) + ($sgst ?? 0) + ($igst ?? 0)
                + ($service ?? 0) + ($delivery ?? 0) + ($tip ?? 0) - $discount + $roundOff;
        }

        foreach ($candidates as &$candidate) {
            $candidate['arithmetic_match'] = $computed !== null && abs($candidate['amount_minor'] - $computed) <= 2;
            $candidate['score'] = $candidate['label_priority']
                + $candidate['position_score']
                + ($candidate['arithmetic_match'] ? 30 : 0);
        }
        unset($candidate);

        $included = array_values(array_filter($candidates, fn ($c) => $c['label_priority'] >= 80));
        usort($included, fn ($a, $b) => $b['score'] <=> $a['score'] ?: $b['amount_minor'] <=> $a['amount_minor']);

        $best = $included[0] ?? null;
        $grandTotal = $best['amount_minor'] ?? null;

        if ($grandTotal === null && $computed !== null) {
            $matching = collect($candidates)->first(fn ($c) => abs($c['amount_minor'] - $computed) <= 2);
            if ($matching) {
                $grandTotal = $matching['amount_minor'];
            }
        }

        $totalCandidates = collect($included)
            ->unique(fn ($c) => $c['label'].'|'.$c['amount_minor'])
            ->take(5)
            ->map(function ($candidate) use ($grandTotal, $computed) {
                return [
                    'label' => $candidate['label'],
                    'amount_minor' => $candidate['amount_minor'],
                    'line' => $candidate['line'],
                    'line_text' => $candidate['line_text'],
                    'confidence' => $this->totalConfidence($candidate, $computed, $grandTotal),
                    'arithmetic_match' => $candidate['arithmetic_match'],
                ];
            })->values()->all();

        $merchant = $this->extractMerchant($lines);
        $invoice = $this->extractInvoiceNumber($lines);
        [$dateValue, $dateLabelled] = $this->extractDate($lines);
        $timeValue = $this->extractTime($lines);
        $paymentMethod = $this->extractPaymentMethod($lines);
        $items = $this->extractLineItems($lines, $currency);

        $warnings = [];
        if ($grandTotal === null) {
            $warnings[] = 'no_total_found';
        }
        if ($grandTotal !== null && $computed !== null && abs($grandTotal - $computed) > 2) {
            $warnings[] = 'arithmetic_mismatch';
        }
        if (count($totalCandidates) > 1) {
            $warnings[] = 'multiple_total_candidates';
        }
        if ($dateValue === null) {
            $warnings[] = 'no_date_found';
        }
        if ($merchant === null) {
            $warnings[] = 'no_merchant_found';
        }

        $totalConfidence = $grandTotal === null ? 0 : $this->totalConfidence($best, $computed, $grandTotal);

        return [
            'currency' => $currency,
            'merchant_name' => $merchant,
            'invoice_number' => $invoice,
            'receipt_date' => $dateValue,
            'receipt_time' => $timeValue,
            'subtotal_minor' => $subtotal,
            'cgst_minor' => $cgst,
            'sgst_minor' => $sgst,
            'igst_minor' => $igst,
            'service_charge_minor' => $service,
            'delivery_charge_minor' => $delivery,
            'tip_minor' => $tip,
            'discount_minor' => $discount,
            'round_off_minor' => $roundOff,
            'grand_total_minor' => $grandTotal,
            'amount_paid_minor' => $amountPaid ?? $grandTotal,
            'payment_method' => $paymentMethod,
            'line_items' => $items,
            'total_candidates' => $totalCandidates,
            'confidence' => [
                'grand_total' => $totalConfidence,
                'merchant_name' => $merchant ? 60 : 0,
                'receipt_date' => $dateValue ? ($dateLabelled ? 85 : 55) : 0,
                'invoice_number' => $invoice ? 80 : 0,
                'basis' => 'Local receipt-parser heuristic, not an OCR.space confidence value.',
            ],
            'warnings' => $warnings,
            'computed_total_minor' => $computed,
            'parsed_at' => now()->toIso8601String(),
        ];
    }

    private function normaliseText(string $text): string
    {
        $text = str_replace(["\xC2\xA0", "\u{00A0}"], ' ', $text);
        $text = preg_replace('/[ \t]+/', ' ', $text);

        return trim((string) $text);
    }

    private function detectCurrency(string $text, string $default): string
    {
        if (preg_match('/₹|\bINR\b|\bRs\.?\b/i', $text)) {
            return 'INR';
        }
        if (preg_match('/\$|\bUSD\b/i', $text)) {
            return 'USD';
        }
        if (preg_match('/€|\bEUR\b/i', $text)) {
            return 'EUR';
        }
        if (preg_match('/£|\bGBP\b/i', $text)) {
            return 'GBP';
        }

        return $default;
    }

    private function findLabel(string $line): ?array
    {
        foreach (self::EXCLUDED_PATTERNS as $pattern => $priority) {
            if (preg_match('/\b'.$pattern.'\b/i', $line)) {
                return [
                    'label' => preg_replace('/\\\\s\*/', ' ', $pattern),
                    'priority' => $priority,
                ];
            }
        }

        foreach (self::TOTAL_PATTERNS as $pattern => $priority) {
            if (preg_match('/\b'.$pattern.'\b/i', $line)) {
                return ['label' => $pattern, 'priority' => $priority];
            }
        }

        foreach (self::CHARGE_PATTERNS as $pattern => $priority) {
            if (preg_match('/\b'.$pattern.'\b/i', $line)) {
                return ['label' => $pattern, 'priority' => $priority];
            }
        }

        return null;
    }

    /** @return array<int, int> positive amounts in minor units */
    private function extractAmounts(string $line): array
    {
        $clean = preg_replace('/\d+(?:\.\d+)?\s*%/', ' ', $line);
        $clean = preg_replace('/\b\d{2}[-\/.]\d{1,2}[-\/.]\d{2,4}\b/', ' ', (string) $clean);
        $clean = preg_replace('/\b\d{1,2}:\d{2}(?::\d{2})?\b/', ' ', (string) $clean);
        preg_match_all(
            '/(?<![A-Za-z0-9])(?:₹|rs\.?|inr|\$|€|£)?\s*((?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d{1,2})?)(?![0-9])/i',
            $clean,
            $matches
        );

        $amounts = [];
        foreach ($matches[1] as $raw) {
            $digits = preg_replace('/\D/', '', $raw);
            if (strlen($digits) > 12 && ! str_contains($raw, '.')) {
                continue;
            }
            try {
                $value = Money::toMinor(str_replace(',', '', $raw), 'INR');
                if ($value > 0) {
                    $amounts[] = $value;
                }
            } catch (\Throwable) {
                continue;
            }
        }

        return array_values(array_unique($amounts));
    }

    private function lookAheadAmounts(array $lines, int $index): array
    {
        for ($offset = 1; $offset <= 2; $offset++) {
            $next = $lines[$index + $offset] ?? null;
            if ($next === null) {
                break;
            }
            if ($this->findLabel($next) !== null) {
                break;
            }
            if (preg_match('/^(?:₹|rs\.?|inr)?\s*[-\d,]+(?:\.\d{1,2})?$/i', $next)) {
                $amounts = $this->extractAmounts($next);
                if ($amounts !== []) {
                    return [$amounts[0]];
                }
            }
        }

        return [];
    }

    private function firstAmountFor(array $lines, array $patterns): ?int
    {
        foreach ($lines as $index => $line) {
            foreach ($patterns as $pattern) {
                if (preg_match('/\b'.$pattern.'\b/i', $line)) {
                    $amounts = $this->extractAmounts($line);
                    if ($amounts === []) {
                        $amounts = $this->lookAheadAmounts($lines, $index);
                    }
                    if ($amounts !== []) {
                        return end($amounts);
                    }
                }
            }
        }

        return null;
    }

    private function firstSignedAmountFor(array $lines, array $patterns): ?int
    {
        foreach ($lines as $line) {
            foreach ($patterns as $pattern) {
                if (preg_match('/\b'.$pattern.'\b/i', $line)) {
                    $amounts = $this->extractAmounts($line);
                    if ($amounts === []) {
                        continue;
                    }
                    $amount = end($amounts);

                    return preg_match('/-\s*(?:₹|rs\.?|inr)?\s*\d/i', $line) ? -$amount : $amount;
                }
            }
        }

        return null;
    }

    /** @return array{0: ?string, 1: bool} */
    private function extractDate(array $lines): array
    {
        $months = '(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*';
        $fallback = null;

        foreach ($lines as $line) {
            $candidate = null;
            if (preg_match('/(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/', $line, $m)) {
                $candidate = $this->safeDate((int) $m[1], (int) $m[2], (int) $m[3]);
            } elseif (preg_match('/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/', $line, $m)) {
                $year = $this->fullYear((int) $m[3]);
                $first = (int) $m[1];
                $second = (int) $m[2];
                $candidate = $first > 12
                    ? $this->safeDate($year, $second, $first)
                    : $this->safeDate($year, $second >= 1 && $second <= 12 ? $second : $first, $first);
                if ($candidate === null && $second <= 12) {
                    $candidate = $this->safeDate($year, $second, $first);
                }
            } elseif (preg_match('/(\d{1,2})\s+'.$months.'[\s,]+(\d{2,4})/i', $line, $m)) {
                $month = $this->monthNumber($m[2]);
                $candidate = $this->safeDate($this->fullYear((int) $m[3]), $month, (int) $m[1]);
            } elseif (preg_match('/'.$months.'\s+(\d{1,2}),?\s+(\d{2,4})/i', $line, $m)) {
                $month = $this->monthNumber($m[1]);
                $candidate = $this->safeDate($this->fullYear((int) $m[2]), $month, (int) $m[3]);
            }

            if ($candidate === null) {
                continue;
            }

            if (preg_match('/\b(date|dated|bill\s*date|invoice\s*date)\b/i', $line)) {
                return [$candidate, true];
            }

            $fallback ??= $candidate;
        }

        return [$fallback, false];
    }

    private function extractTime(array $lines): ?string
    {
        $fallback = null;
        foreach ($lines as $line) {
            if (preg_match('/\b(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?\b/i', $line, $m)) {
                $hour = (int) $m[1];
                $minute = (int) $m[2];
                $suffix = strtolower($m[3] ?? '');
                if ($suffix === 'pm' && $hour < 12) {
                    $hour += 12;
                } elseif ($suffix === 'am' && $hour === 12) {
                    $hour = 0;
                }
                if ($hour > 23 || $minute > 59) {
                    continue;
                }
                $value = sprintf('%02d:%02d', $hour, $minute);
                if (preg_match('/time|bill\s*time|invoice\s*time/i', $line)) {
                    return $value;
                }
                $fallback ??= $value;
            }
        }

        return $fallback;
    }

    private function extractInvoiceNumber(array $lines): ?string
    {
        foreach ($lines as $line) {
            if (preg_match('/(?:invoice|bill|receipt)\s*(?:no|number|#|:)?\s*[:\-]?\s*([A-Z0-9][A-Z0-9\/\-]{2,30})/i', $line, $m)) {
                $candidate = trim($m[1]);
                if (preg_match('/^\d{1,2}[-\/.]\d{1,2}[-\/.]\d{2,4}$/', $candidate)) {
                    continue;
                }
                if (strlen(preg_replace('/\D/', '', $candidate)) < 1) {
                    continue;
                }

                return $candidate;
            }
        }

        return null;
    }

    private function extractMerchant(array $lines): ?string
    {
        $skip = '/tax\s*invoice|invoice|gstin|gst\s*no|date|time|phone|mobile|tel\b|bill\s*(no|number)|receipt\s*(no|number)|thank\s*you|welcome|customer\s*copy|address|pin\s*code|e-?mail|https?:/i';

        foreach (array_slice($lines, 0, 8) as $line) {
            $clean = trim($line);
            if ($clean === '' || preg_match($skip, $clean)) {
                continue;
            }
            if (preg_match('/^[\d\s\W]+$/u', $clean)) {
                continue;
            }
            if (preg_match('/\b(total|amount|subtotal|tax|cgst|sgst|change|cash)\b/i', $clean)) {
                continue;
            }
            $alphaCount = preg_match_all('/[A-Za-z]/', $clean);
            if ($alphaCount < 3) {
                continue;
            }
            $clean = trim($clean, " \t\n\r\0\x0B:-|*#");

            return Str::limit($clean, 120);
        }

        return null;
    }

    private function extractPaymentMethod(array $lines): ?string
    {
        foreach ($lines as $line) {
            if (preg_match('/\bupi\b|gpay|google\s*pay|phonepe|paytm/i', $line)) {
                return 'upi';
            }
            if (preg_match('/credit\s*card|debit\s*card|visa|mastercard|rupay|card\b/i', $line)) {
                return 'debit_card';
            }
            if (preg_match('/\bcash\b/i', $line)) {
                return 'cash';
            }
            if (preg_match('/bank\s*transfer|neft|imps|rtgs/i', $line)) {
                return 'bank_transfer';
            }
        }

        return null;
    }

    private function fullYear(int $year): int
    {
        if ($year < 100) {
            return $year < 50 ? 2000 + $year : 1900 + $year;
        }

        return $year;
    }

    private function safeDate(int $year, int $month, int $day): ?string
    {
        if ($year < 2000 || $year > 2035 || $month < 1 || $month > 12 || $day < 1 || $day > 31) {
            return null;
        }
        if (! checkdate($month, $day, $year)) {
            return null;
        }

        return sprintf('%04d-%02d-%02d', $year, $month, $day);
    }

    private function monthNumber(string $month): int
    {
        $map = ['jan' => 1, 'feb' => 2, 'mar' => 3, 'apr' => 4, 'may' => 5, 'jun' => 6, 'jul' => 7, 'aug' => 8, 'sep' => 9, 'oct' => 10, 'nov' => 11, 'dec' => 12];

        return $map[strtolower(substr($month, 0, 3))] ?? 0;
    }

    private function extractLineItems(array $lines, string $currency): array
    {
        $items = [];
        $skip = '/total|subtotal|tax|cgst|sgst|igst|service|discount|round|change|cash|tender|upi|card|invoice|gstin|date|time|phone|thank|balance|mrp/i';

        foreach ($lines as $line) {
            if (preg_match($skip, $line)) {
                continue;
            }
            if (preg_match('/^(.{2,80}?)\s+(\d{1,3}(?:\.\d{1,3})?)\s*[x×]\s*(?:₹|rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)\s+(?:₹|rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)$/i', $line, $m)) {
                $name = trim($m[1], " \t-|");
                if (preg_match('/[A-Za-z]{2,}/', $name)) {
                    $items[] = [
                        'name' => Str::limit($name, 120),
                        'quantity' => $m[2],
                        'unit_price_minor' => $this->minor($m[3]),
                        'line_total_minor' => $this->minor($m[4]),
                    ];
                }
            } elseif (preg_match('/^(.{3,80}?)\s{2,}(?:₹|rs\.?)?\s*([\d,]+(?:\.\d{1,2})?)$/i', $line, $m)) {
                $name = trim($m[1], " \t-|");
                if (preg_match('/[A-Za-z]{2,}/', $name) && ! preg_match('/\b(no|number|id|code)\b/i', $name)) {
                    $amount = $this->minor($m[2]);
                    $items[] = [
                        'name' => Str::limit($name, 120),
                        'quantity' => '1',
                        'unit_price_minor' => $amount,
                        'line_total_minor' => $amount,
                    ];
                }
            }
        }

        return collect($items)->filter(fn ($item) => $item['line_total_minor'] > 0)->unique(fn ($item) => $item['name'].'|'.$item['line_total_minor'])->take(80)->values()->all();
    }

    private function minor(string $value): int
    {
        try {
            return max(0, Money::toMinor(str_replace(',', '', $value), 'INR'));
        } catch (\Throwable) {
            return 0;
        }
    }

    private function totalConfidence(?array $candidate, ?int $computed, ?int $grandTotal): int
    {
        if (! $candidate || $grandTotal === null) {
            return 0;
        }
        $score = match (true) {
            $candidate['label_priority'] >= 95 => 82,
            $candidate['label_priority'] >= 90 => 76,
            default => 58,
        };
        $score += min(7, (int) round($candidate['position_score']));
        if ($computed !== null && abs($candidate['amount_minor'] - $computed) <= 2) {
            $score += 10;
        }
        if ($candidate['amount_minor'] === $grandTotal) {
            $score += 2;
        }

        return max(5, min(98, $score));
    }

    // __RECEIPT_PARSER_PART_THREE__
}
