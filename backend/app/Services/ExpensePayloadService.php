<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Expense;
use App\Models\Receipt;
use App\Models\Trip;
use App\Models\User;
use App\Support\Money;
use Carbon\Carbon;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\ValidationException;

/**
 * Normalises and validates an expense payload. It computes all financial
 * shares server-side; client supplied totals are never trusted unchecked.
 */
class ExpensePayloadService
{
    public function __construct(private SplitService $splits) {}

    /**
     * @return array{attributes: array, payers: array, splits: array, items: array, receipt_ids: array, receipt_hashes: array, allow_duplicate: bool}
     */
    public function prepare(Trip $trip, array $data, User $actor, ?Expense $existing = null): array
    {
        $this->validateBasics($data);

        $status = $data['status'] ?? $existing?->status ?? Expense::STATUS_RECORDED;
        if (! in_array($status, [Expense::STATUS_DRAFT, Expense::STATUS_RECORDED], true)) {
            throw ValidationException::withMessages(['status' => 'Expenses can only be saved as draft or recorded.']);
        }
        if ($existing && $existing->status === Expense::STATUS_RECORDED && $status === Expense::STATUS_DRAFT) {
            throw ValidationException::withMessages(['status' => 'A recorded expense cannot be moved back to draft.']);
        }

        $currency = strtoupper((string) ($data['currency'] ?? $trip->currency));
        if (! in_array($currency, config('goasplit.supported_currencies'), true)) {
            throw ValidationException::withMessages(['currency' => 'This currency is not supported.']);
        }

        $amountMinor = $this->amountMinor($data, $currency);
        $baseTotal = $this->baseTotal($trip, $currency, $amountMinor, $data);
        if ($baseTotal > config('goasplit.max_expense_minor')) {
            throw ValidationException::withMessages(['amount_minor' => 'Expense amount is too large.']);
        }

        [$members, $eligibleIds] = $this->memberContext($trip, $existing);
        $participants = $this->participants($data, $eligibleIds, $members);
        $splitMethod = (string) ($data['split_method'] ?? Expense::SPLIT_EQUAL);
        if (! in_array($splitMethod, Expense::METHODS, true)) {
            throw ValidationException::withMessages(['split_method' => 'Unsupported split method.']);
        }

        $splitResult = $this->splits->compute($splitMethod, $baseTotal, $participants, [
            'items' => $data['items'] ?? [],
            'additional_charges' => $data['additional_charges'] ?? [],
            'discount_minor' => (int) ($data['discount_minor'] ?? 0),
            'round_off_minor' => (int) ($data['round_off_minor'] ?? 0),
        ]);

        $payers = $this->payers($trip, $data, $actor, $members, $eligibleIds, $baseTotal);
        $fundPaid = collect($payers)->where('payer_type', 'fund')->sum('amount_minor');
        $memberPaid = $baseTotal - $fundPaid;

        $weights = collect($splitResult['splits'])->mapWithKeys(fn ($row) => [$row['member_id'] => $row['amount_minor']])->all();
        $ledger = $this->splits->allocateProportionally($memberPaid, $weights);

        $splits = [];
        foreach ($splitResult['splits'] as $row) {
            $splits[] = [
                'member_id' => $row['member_id'],
                'amount_minor' => $row['amount_minor'],
                'ledger_share_minor' => $ledger[$row['member_id']] ?? 0,
                'fund_share_minor' => $row['amount_minor'] - ($ledger[$row['member_id']] ?? 0),
                'percentage' => $row['percentage'] ?? null,
                'shares' => $row['shares'] ?? null,
                'adjustment_minor' => $row['adjustment_minor'] ?? 0,
                'position' => $row['position'] ?? 0,
            ];
        }

        $this->assertLedgerInvariants($splits, $payers, $baseTotal);
        [$categoryId, $subcategoryId] = $this->categoryContext($trip, $data);

        $receiptIds = collect($data['receipt_ids'] ?? [])->map(fn ($id) => (int) $id)->unique()->values()->all();
        $receipts = Receipt::whereIn('id', $receiptIds)->where('trip_id', $trip->id)->get();
        if ($receipts->count() !== count($receiptIds)) {
            throw ValidationException::withMessages(['receipt_ids' => 'One or more receipts do not belong to this trip.']);
        }
        if ($receipts->contains(fn (Receipt $receipt) => $receipt->expense_id && $receipt->expense_id !== $existing?->id)) {
            throw ValidationException::withMessages(['receipt_ids' => 'A receipt is already attached to another expense.']);
        }

        $isItemized = $splitMethod === Expense::SPLIT_ITEMIZED;
        $extras = $isItemized ? $splitResult['additional_charges'] : ($data['additional_charges'] ?? []);
        $summary = $this->chargeSummary($data, $splitResult, $isItemized);

        $attributes = [
            'trip_id' => $trip->id,
            'category_id' => $categoryId,
            'subcategory_id' => $subcategoryId,
            'title' => trim((string) $data['title']),
            'description' => isset($data['description']) ? trim((string) $data['description']) : null,
            'merchant_name' => isset($data['merchant_name']) ? trim((string) $data['merchant_name']) : null,
            'location_name' => isset($data['location_name']) ? trim((string) $data['location_name']) : null,
            'latitude' => $this->coordinate($data['latitude'] ?? null, -90, 90),
            'longitude' => $this->coordinate($data['longitude'] ?? null, -180, 180),
            'amount_minor' => $amountMinor,
            'currency' => $currency,
            'exchange_rate_scaled' => $this->rateScaled($trip, $currency, $data),
            'exchange_rate_source' => $data['exchange_rate_source'] ?? ($currency === $trip->currency ? null : 'manual'),
            'exchange_rate_at' => $currency === $trip->currency ? null : ($data['exchange_rate_at'] ?? now()),
            'base_amount_minor' => $baseTotal,
            'base_currency' => $trip->currency,
            'subtotal_minor' => $summary['subtotal_minor'],
            'cgst_minor' => $summary['cgst_minor'],
            'sgst_minor' => $summary['sgst_minor'],
            'igst_minor' => $summary['igst_minor'],
            'service_charge_minor' => $summary['service_charge_minor'],
            'delivery_charge_minor' => $summary['delivery_charge_minor'],
            'tip_minor' => $summary['tip_minor'],
            'discount_minor' => $summary['discount_minor'],
            'round_off_minor' => $summary['round_off_minor'],
            'additional_charges' => $extras,
            'transaction_date' => Carbon::parse($data['transaction_date'])->toDateString(),
            'transaction_time' => $data['transaction_time'] ?? null,
            'payment_method' => $data['payment_method'] ?? 'cash',
            'split_method' => $splitMethod,
            'notes' => isset($data['notes']) ? trim((string) $data['notes']) : null,
            'tags' => $this->tags(is_array($data['tags'] ?? null) ? $data['tags'] : []),
            'status' => $status,
            'source' => $data['source'] ?? 'manual',
            'invoice_number' => isset($data['invoice_number']) ? trim((string) $data['invoice_number']) : null,
            'client_uuid' => $data['client_uuid'] ?? null,
            'duplicate_of_id' => $data['duplicate_of_id'] ?? null,
            'recurring_expense_id' => $data['recurring_expense_id'] ?? null,
        ];

        if ($attributes['client_uuid'] && ! \Illuminate\Support\Str::isUuid($attributes['client_uuid'])) {
            throw ValidationException::withMessages(['client_uuid' => 'client_uuid must be a valid UUID.']);
        }
        if (! in_array($attributes['payment_method'], config('goasplit.payment_methods'), true)) {
            throw ValidationException::withMessages(['payment_method' => 'Unsupported payment method.']);
        }

        return [
            'attributes' => $attributes,
            'payers' => $payers,
            'splits' => $splits,
            'items' => $splitResult['items'],
            'additional_charges' => $extras,
            'receipt_ids' => $receiptIds,
            'receipt_hashes' => $receipts->pluck('sha256')->all(),
            'allow_duplicate' => (bool) ($data['allow_duplicate'] ?? false),
        ];
    }

    private function validateBasics(array $data): void
    {
        Validator::make($data, [
            'title' => ['required', 'string', 'max:160'],
            'transaction_date' => ['required', 'date_format:Y-m-d'],
            'transaction_time' => ['nullable', 'date_format:H:i'],
            'tags' => ['nullable', 'array', 'max:20'],
            'tags.*' => ['string', 'max:40'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
        ])->validate();
    }

    private function amountMinor(array $data, string $currency): int
    {
        try {
            $minor = array_key_exists('amount_minor', $data)
                ? (int) $data['amount_minor']
                : Money::toMinor((string) ($data['amount'] ?? '0'), $currency);
        } catch (\InvalidArgumentException) {
            throw ValidationException::withMessages(['amount_minor' => 'Enter a valid amount.']);
        }

        if ($minor <= 0) {
            throw ValidationException::withMessages(['amount_minor' => 'Amount must be greater than zero.']);
        }
        if ($minor > config('goasplit.max_expense_minor')) {
            throw ValidationException::withMessages(['amount_minor' => 'Amount is too large.']);
        }

        return $minor;
    }

    private function baseTotal(Trip $trip, string $currency, int $amountMinor, array $data): int
    {
        if ($currency === $trip->currency) {
            return $amountMinor;
        }

        $rateScaled = $data['exchange_rate_scaled'] ?? null;
        if ($rateScaled === null && isset($data['exchange_rate'])) {
            try {
                $rateScaled = Money::rateToScaled((string) $data['exchange_rate']);
            } catch (\InvalidArgumentException) {
                throw ValidationException::withMessages(['exchange_rate' => 'Enter a valid exchange rate.']);
            }
        }
        if (! $rateScaled || (int) $rateScaled <= 0) {
            throw ValidationException::withMessages(['exchange_rate' => 'An exchange rate is required for foreign currency expenses.']);
        }

        try {
            return Money::convertToBase($amountMinor, $currency, $trip->currency, (int) $rateScaled);
        } catch (\InvalidArgumentException) {
            throw ValidationException::withMessages(['exchange_rate' => 'Currency conversion failed.']);
        }
    }

    private function rateScaled(Trip $trip, string $currency, array $data): int
    {
        if ($currency === $trip->currency) {
            return 1_000_000_000;
        }

        return (int) ($data['exchange_rate_scaled'] ?? Money::rateToScaled((string) $data['exchange_rate']));
    }

    /**
     * @return array{0: \Illuminate\Support\Collection, 1: array<int, bool>}
     */
    private function memberContext(Trip $trip, ?Expense $existing): array
    {
        $members = $trip->members()->with('user')->get()->keyBy('id');
        $eligible = [];
        foreach ($members as $id => $member) {
            if ($member->status === 'active') {
                $eligible[$id] = true;
            }
        }

        if ($existing) {
            foreach ($existing->payers()->pluck('member_id') as $id) {
                if ($id) {
                    $eligible[(int) $id] = true;
                }
            }
            foreach ($existing->splits()->pluck('member_id') as $id) {
                $eligible[(int) $id] = true;
            }
        }

        return [$members, $eligible];
    }

    private function participants(array $data, array $eligible, $members): array
    {
        $raw = $data['participants'] ?? [];
        if ($raw === []) {
            $raw = collect($eligible)->keys()->map(fn ($id) => ['member_id' => (int) $id])->all();
        }

        if (! is_array($raw) || $raw === []) {
            throw ValidationException::withMessages(['participants' => 'Select at least one participant.']);
        }

        $participants = [];
        foreach ($raw as $participant) {
            $id = (int) ($participant['member_id'] ?? 0);
            if (! $id || ! isset($eligible[$id]) || ! $members->has($id)) {
                throw ValidationException::withMessages(['participants' => 'A participant is not an active member of this trip.']);
            }
            $participants[] = $participant;
        }

        return $participants;
    }

    private function payers(Trip $trip, array $data, User $actor, $members, array $eligible, int $total): array
    {
        $raw = $data['payers'] ?? [];
        if ($raw === []) {
            $actorMember = $trip->members()->where('user_id', $actor->id)->first()
                ?? $trip->members()->where('status', 'active')->first();
            if (! $actorMember) {
                throw ValidationException::withMessages(['payers' => 'No trip member is available as a payer.']);
            }
            $raw = [['member_id' => $actorMember->id, 'amount_minor' => $total]];
        }

        $payers = [];
        $seenMembers = [];
        $fundCount = 0;
        foreach ($raw as $payer) {
            $type = (($payer['payer_type'] ?? null) === 'fund' || ($payer['fund'] ?? false)) ? 'fund' : 'member';
            $amount = (int) ($payer['amount_minor'] ?? 0);
            if ($amount <= 0) {
                throw ValidationException::withMessages(['payers' => 'Each payer contribution must be greater than zero.']);
            }

            if ($type === 'fund') {
                $fundCount++;
                if ($fundCount > 1) {
                    throw ValidationException::withMessages(['payers' => 'Only one trip fund contribution is allowed per expense.']);
                }
                if (! $trip->fund) {
                    throw ValidationException::withMessages(['payers' => 'Create a trip fund before using fund money.']);
                }
                $payers[] = ['payer_type' => 'fund', 'member_id' => null, 'amount_minor' => $amount];
                continue;
            }

            $id = (int) ($payer['member_id'] ?? 0);
            if (! $id || ! isset($eligible[$id]) || ! $members->has($id)) {
                throw ValidationException::withMessages(['payers' => 'A payer is not an active member of this trip.']);
            }
            if (isset($seenMembers[$id])) {
                throw ValidationException::withMessages(['payers' => 'A member can only appear once as a payer.']);
            }
            $seenMembers[$id] = true;
            $payers[] = ['payer_type' => 'member', 'member_id' => $id, 'amount_minor' => $amount];
        }

        if (array_sum(array_column($payers, 'amount_minor')) !== $total) {
            throw ValidationException::withMessages([
                'payers' => 'Payer contributions must add up exactly to the expense total.',
            ]);
        }

        return $payers;
    }

    private function categoryContext(Trip $trip, array $data): array
    {
        $categoryId = isset($data['category_id']) ? (int) $data['category_id'] : null;
        $subcategoryId = isset($data['subcategory_id']) ? (int) $data['subcategory_id'] : null;

        $category = $categoryId ? $this->findCategory($trip, $categoryId) : null;
        if ($categoryId && ! $category) {
            throw ValidationException::withMessages(['category_id' => 'Choose a valid category.']);
        }
        if ($subcategoryId) {
            $subcategory = $this->findCategory($trip, $subcategoryId);
            if (! $subcategory || ! $category || (int) $subcategory->parent_id !== (int) $category->id) {
                throw ValidationException::withMessages(['subcategory_id' => 'The subcategory must belong to the selected category.']);
            }
        }

        return [$category?->id, $subcategoryId];
    }

    private function findCategory(Trip $trip, int $id): ?Category
    {
        return Category::where('is_archived', false)
            ->where(function ($query) use ($trip) {
                $query->whereNull('trip_id')->orWhere('trip_id', $trip->id);
            })
            ->whereKey($id)
            ->first();
    }

    private function chargeSummary(array $data, array $splitResult, bool $isItemized): array
    {
        if ($isItemized) {
            $extras = collect($splitResult['additional_charges']);
            $items = collect($splitResult['items']);

            return [
                'subtotal_minor' => (int) $items->sum('line_total_minor'),
                'cgst_minor' => (int) $extras->where('type', 'cgst')->sum('amount_minor'),
                'sgst_minor' => (int) $extras->where('type', 'sgst')->sum('amount_minor'),
                'igst_minor' => (int) $extras->where('type', 'igst')->sum('amount_minor'),
                'service_charge_minor' => (int) $extras->where('type', 'service_charge')->sum('amount_minor'),
                'delivery_charge_minor' => (int) $extras->where('type', 'delivery_charge')->sum('amount_minor'),
                'tip_minor' => (int) $extras->where('type', 'tip')->sum('amount_minor'),
                'discount_minor' => (int) ($data['discount_minor'] ?? 0),
                'round_off_minor' => (int) ($data['round_off_minor'] ?? 0),
            ];
        }

        $summary = [
            'subtotal_minor' => isset($data['subtotal_minor']) ? (int) $data['subtotal_minor'] : null,
            'cgst_minor' => (int) ($data['cgst_minor'] ?? 0),
            'sgst_minor' => (int) ($data['sgst_minor'] ?? 0),
            'igst_minor' => (int) ($data['igst_minor'] ?? 0),
            'service_charge_minor' => (int) ($data['service_charge_minor'] ?? 0),
            'delivery_charge_minor' => (int) ($data['delivery_charge_minor'] ?? 0),
            'tip_minor' => (int) ($data['tip_minor'] ?? 0),
            'discount_minor' => (int) ($data['discount_minor'] ?? 0),
            'round_off_minor' => (int) ($data['round_off_minor'] ?? 0),
        ];

        if (($summary['round_off_minor'] ?? 0) > config('goasplit.max_expense_minor')) {
            throw ValidationException::withMessages(['round_off_minor' => 'Invalid round-off amount.']);
        }

        return $summary;
    }

    private function assertLedgerInvariants(array $splits, array $payers, int $total): void
    {
        if (array_sum(array_column($splits, 'amount_minor')) !== $total) {
            throw new \RuntimeException('Participant shares do not equal the expense total.');
        }
        if (array_sum(array_column($splits, 'ledger_share_minor')) !== array_sum(array_column($payers, 'amount_minor')) - collect($payers)->where('payer_type', 'fund')->sum('amount_minor')) {
            throw new \RuntimeException('Member ledger shares do not equal member-paid amounts.');
        }
        if (array_sum(array_column($splits, 'fund_share_minor')) !== collect($payers)->where('payer_type', 'fund')->sum('amount_minor')) {
            throw new \RuntimeException('Fund shares do not equal fund-paid amounts.');
        }
    }

    private function coordinate($value, float $min, float $max): ?float
    {
        if ($value === null || $value === '') {
            return null;
        }
        $number = (float) $value;
        if ($number < $min || $number > $max) {
            throw ValidationException::withMessages(['location' => 'Invalid coordinates.']);
        }

        return $number;
    }

    private function tags(array $tags): array
    {
        return collect($tags)
            ->filter(fn ($tag) => is_string($tag) && trim($tag) !== '')
            ->map(fn ($tag) => trim($tag))
            ->unique()
            ->values()
            ->take(20)
            ->all();
    }
}
