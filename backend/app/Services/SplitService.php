<?php

namespace App\Services;

use Brick\Math\BigDecimal;
use Brick\Math\BigInteger;
use Brick\Math\RoundingMode;
use Illuminate\Validation\ValidationException;

/**
 * Central split calculator. All amounts are integer minor units.
 * This service never persists data and is independently unit-tested.
 */
class SplitService
{
    public const METHODS = [
        'equal', 'exact', 'percentage', 'shares', 'itemized', 'adjustment', 'individual',
    ];

    public function compute(string $method, int $totalMinor, array $participants, array $options = []): array
    {
        $method = strtolower($method);
        $this->assertMethod($method);
        $this->assertTotal($totalMinor);

        $participants = $this->normalizeParticipants($participants);
        if ($participants === []) {
            $this->fail('participants', 'At least one participant is required.');
        }

        $items = [];
        $additionalCharges = [];

        $splits = match ($method) {
            'equal' => $this->equalSplits($totalMinor, $participants),
            'exact' => $this->exactSplits($totalMinor, $participants),
            'percentage' => $this->percentageSplits($totalMinor, $participants),
            'shares' => $this->sharesSplits($totalMinor, $participants),
            'adjustment' => $this->adjustmentSplits($totalMinor, $participants),
            'individual' => $this->individualSplits($totalMinor, $participants),
            'itemized' => $this->itemizedSplits($totalMinor, $participants, $options, $items, $additionalCharges),
        };

        if (array_sum(array_column($splits, 'amount_minor')) !== $totalMinor) {
            throw new \RuntimeException('Split calculation invariant violated.');
        }

        foreach ($splits as $split) {
            if ($split['amount_minor'] < 0) {
                $this->fail('participants', 'A participant share cannot be negative.');
            }
        }

        return [
            'splits' => $splits,
            'items' => $items,
            'additional_charges' => $additionalCharges,
            'totals' => [
                'total_minor' => $totalMinor,
                'allocated_minor' => array_sum(array_column($splits, 'amount_minor')),
            ],
        ];
    }

    /**
     * Allocate an amount proportionally using integer weights.
     * Deterministic: largest remainder first, then member id ascending.
     *
     * @param  array<int, int>  $weights keyed by member id
     * @return array<int, int>
     */
    public function allocateProportionally(int $total, array $weights): array
    {
        if ($total < 0) {
            throw new \InvalidArgumentException('Cannot allocate a negative amount.');
        }

        if ($weights === []) {
            return [];
        }

        ksort($weights);
        foreach ($weights as $id => $weight) {
            $weights[$id] = max(0, (int) $weight);
        }

        if (array_sum($weights) <= 0) {
            $weights = array_fill_keys(array_keys($weights), 1);
        }

        $totalWeight = array_sum($weights);
        $sumB = BigInteger::of($totalWeight);
        $allocations = [];
        $remainders = [];
        $allocated = 0;

        foreach ($weights as $memberId => $weight) {
            $product = BigInteger::of($total)->multipliedBy($weight);
            [$quotient, $remainder] = $product->quotientAndRemainder($sumB);
            $base = $quotient->toInt();
            $allocations[$memberId] = $base;
            $remainders[$memberId] = $remainder->toInt();
            $allocated += $base;
        }

        $leftover = $total - $allocated;
        if ($leftover > 0) {
            uksort($remainders, function ($a, $b) use ($remainders) {
                return $remainders[$b] <=> $remainders[$a] ?: $a <=> $b;
            });
            foreach (array_keys($remainders) as $memberId) {
                if ($leftover === 0) {
                    break;
                }
                $allocations[$memberId]++;
                $leftover--;
            }
        }

        ksort($allocations);

        return $allocations;
    }

    private function equalSplits(int $total, array $participants): array
    {
        $weights = array_fill_keys(array_keys($participants), 1);
        $amounts = $this->allocateProportionally($total, $weights);

        return $this->buildSplits($participants, $amounts);
    }

    private function exactSplits(int $total, array $participants): array
    {
        $amounts = [];
        foreach ($participants as $id => $participant) {
            if (! array_key_exists('amount_minor', $participant)) {
                $this->fail('participants', 'Exact split requires an amount for every participant.');
            }
            $amount = (int) $participant['amount_minor'];
            if ($amount < 0) {
                $this->fail('participants', 'Exact amounts cannot be negative.');
            }
            $amounts[$id] = $amount;
        }

        if (array_sum($amounts) !== $total) {
            $this->fail('participants', sprintf(
                'Exact split total (%d) must equal the expense total (%d). Difference: %d minor units.',
                array_sum($amounts), $total, $total - array_sum($amounts)
            ));
        }

        return $this->buildSplits($participants, $amounts);
    }

    private function percentageSplits(int $total, array $participants): array
    {
        $weights = [];
        $display = [];
        foreach ($participants as $id => $participant) {
            $raw = $participant['percentage'] ?? null;
            if ($raw === null) {
                $this->fail('participants', 'Percentage split requires a percentage for every participant.');
            }
            $weights[$id] = $this->percentageUnits($raw);
            $display[$id] = (string) BigDecimal::of((string) $raw)->toScale(4, RoundingMode::HalfUp);
        }

        if (array_sum($weights) !== 1_000_000) {
            $this->fail('participants', 'Percentages must total exactly 100%.');
        }

        $amounts = $this->allocateProportionally($total, $weights);
        $splits = $this->buildSplits($participants, $amounts);
        foreach ($splits as &$split) {
            $split['percentage'] = $display[$split['member_id']];
        }

        return $splits;
    }

    private function sharesSplits(int $total, array $participants): array
    {
        $weights = [];
        $display = [];
        foreach ($participants as $id => $participant) {
            $shares = (int) ($participant['shares'] ?? 0);
            if ($shares < 0) {
                $this->fail('participants', 'Shares cannot be negative.');
            }
            $weights[$id] = $shares;
            $display[$id] = $shares;
        }

        if (array_sum($weights) <= 0) {
            $this->fail('participants', 'At least one share is required.');
        }

        $amounts = $this->allocateProportionally($total, $weights);
        $splits = $this->buildSplits($participants, $amounts);
        foreach ($splits as &$split) {
            $split['shares'] = $display[$split['member_id']];
        }

        return $splits;
    }

    private function adjustmentSplits(int $total, array $participants): array
    {
        $adjustments = [];
        foreach ($participants as $id => $participant) {
            $adjustments[$id] = (int) ($participant['adjustment_minor'] ?? 0);
        }

        $remaining = $total - array_sum($adjustments);
        if ($remaining < 0) {
            $this->fail('participants', 'Adjustments exceed the expense total.');
        }

        $equal = $this->allocateProportionally($remaining, array_fill_keys(array_keys($participants), 1));
        $amounts = [];
        foreach ($participants as $id => $participant) {
            $amounts[$id] = $adjustments[$id] + $equal[$id];
            if ($amounts[$id] < 0) {
                $this->fail('participants', 'An adjustment makes a participant share negative.');
            }
        }

        $splits = $this->buildSplits($participants, $amounts);
        foreach ($splits as &$split) {
            $split['adjustment_minor'] = $adjustments[$split['member_id']];
        }

        return $splits;
    }

    private function individualSplits(int $total, array $participants): array
    {
        if (count($participants) !== 1) {
            $this->fail('participants', 'Individual split requires exactly one participant.');
        }

        $id = array_key_first($participants);
        $splits = $this->buildSplits($participants, [$id => $total]);
        $splits[0]['percentage'] = '100.0000';

        return $splits;
    }

    private function itemizedSplits(
        int $total,
        array $participants,
        array $options,
        array &$items,
        array &$additionalCharges,
    ): array {
        $participantIds = array_keys($participants);
        $rawItems = $options['items'] ?? [];
        if (! is_array($rawItems) || $rawItems === []) {
            $this->fail('items', 'Itemized split requires at least one item.');
        }

        $itemsTotal = 0;
        $consumption = array_fill_keys($participantIds, 0);

        foreach (array_values($rawItems) as $position => $rawItem) {
            if (! isset($rawItem['name']) || trim((string) $rawItem['name']) === '') {
                $this->fail('items', 'Every item requires a name.');
            }

            $quantity = BigDecimal::of((string) ($rawItem['quantity'] ?? 1));
            if ($quantity->isNegative() || $quantity->isZero()) {
                $this->fail('items', 'Item quantity must be greater than zero.');
            }

            $unitPrice = (int) ($rawItem['unit_price_minor'] ?? 0);
            $discount = (int) ($rawItem['discount_minor'] ?? 0);
            if ($unitPrice < 0 || $discount < 0) {
                $this->fail('items', 'Item prices and discounts cannot be negative.');
            }

            $gross = $quantity->multipliedBy($unitPrice)->toScale(0, RoundingMode::HalfUp)->toBigInteger()->toInt();
            $lineTotal = $gross - $discount;
            if ($lineTotal < 0) {
                $this->fail('items', 'An item discount exceeds its line total.');
            }
            if (isset($rawItem['line_total_minor']) && (int) $rawItem['line_total_minor'] !== $lineTotal) {
                $this->fail('items', 'An item line total does not match quantity x unit price - discount.');
            }

            $members = $rawItem['members'] ?? [];
            if (! is_array($members) || $members === []) {
                $this->fail('items', 'Every item must be assigned to at least one member.');
            }

            $itemMethod = strtolower((string) ($rawItem['split_method'] ?? 'equal'));
            $this->assertMethod($itemMethod, true);

            $memberWeights = [];
            $memberAmounts = null;
            $memberPercentUnits = [];
            $displayPercentage = [];
            $memberIds = [];

            foreach ($members as $member) {
                $memberId = (int) ($member['member_id'] ?? 0);
                if (! isset($participants[$memberId])) {
                    $this->fail('items', 'An item references a member that is not participating in the expense.');
                }
                if (in_array($memberId, $memberIds, true)) {
                    $this->fail('items', 'A member is assigned to the same item more than once.');
                }
                $memberIds[] = $memberId;

                if ($itemMethod === 'exact' || $itemMethod === 'individual') {
                    $memberAmounts ??= [];
                    $memberAmounts[$memberId] = (int) ($member['amount_minor'] ?? 0);
                } elseif ($itemMethod === 'percentage') {
                    $memberPercentUnits[$memberId] = $this->percentageUnits($member['percentage'] ?? 0);
                    $displayPercentage[$memberId] = (string) BigDecimal::of((string) ($member['percentage'] ?? 0))
                        ->toScale(4, RoundingMode::HalfUp);
                } elseif ($itemMethod === 'shares') {
                    $memberWeights[$memberId] = (int) ($member['shares'] ?? 0);
                } else {
                    $memberWeights[$memberId] = 1;
                }
            }

            if ($itemMethod === 'individual') {
                if (count($memberIds) !== 1) {
                    $this->fail('items', 'An individual item must be assigned to exactly one member.');
                }
                $memberAmounts = [$memberIds[0] => $lineTotal];
            }

            if ($itemMethod === 'individual') {
                $itemAllocation = $memberAmounts;
            } elseif ($itemMethod === 'exact') {
                if (array_sum($memberAmounts) !== $lineTotal) {
                    $this->fail('items', 'Item exact amounts must equal the item line total.');
                }
                $itemAllocation = $memberAmounts;
            } elseif ($itemMethod === 'percentage') {
                if (array_sum($memberPercentUnits) !== 1_000_000) {
                    $this->fail('items', 'Item percentages must total exactly 100%.');
                }
                $itemAllocation = $this->allocateProportionally($lineTotal, $memberPercentUnits);
            } elseif ($itemMethod === 'shares') {
                if (array_sum($memberWeights) <= 0) {
                    $this->fail('items', 'An item requires at least one share.');
                }
                $itemAllocation = $this->allocateProportionally($lineTotal, $memberWeights);
            } else {
                $itemAllocation = $this->allocateProportionally($lineTotal, $memberWeights);
            }

            foreach ($itemAllocation as $memberId => $amount) {
                $consumption[$memberId] += $amount;
            }

            $itemsTotal += $lineTotal;
            $items[] = [
                'name' => trim((string) $rawItem['name']),
                'quantity' => (string) $quantity,
                'unit_price_minor' => $unitPrice,
                'discount_minor' => $discount,
                'line_total_minor' => $lineTotal,
                'split_method' => $itemMethod,
                'position' => $position,
                'members' => array_map(function ($memberId) use ($itemAllocation, $displayPercentage, $itemMethod) {
                    return [
                        'member_id' => $memberId,
                        'amount_minor' => $itemAllocation[$memberId],
                        'weight' => $itemMethod === 'percentage' ? (float) ($displayPercentage[$memberId] ?? 0) : null,
                    ];
                }, array_keys($itemAllocation)),
            ];
        }

        $discount = (int) ($options['discount_minor'] ?? 0);
        $roundOff = (int) ($options['round_off_minor'] ?? 0);
        if ($discount < 0) {
            $this->fail('discount_minor', 'Discount cannot be negative.');
        }

        $extras = $options['additional_charges'] ?? [];
        if (! is_array($extras)) {
            $this->fail('additional_charges', 'Additional charges must be an array.');
        }

        $extraTotal = 0;
        foreach (array_values($extras) as $position => $extra) {
            $amount = (int) ($extra['amount_minor'] ?? 0);
            $type = (string) ($extra['type'] ?? 'other');
            if ($amount < 0) {
                $this->fail('additional_charges', 'Charge amounts cannot be negative.');
            }
            $allowed = ['cgst', 'sgst', 'igst', 'service_charge', 'delivery_charge', 'tip', 'other'];
            if (! in_array($type, $allowed, true)) {
                $this->fail('additional_charges', 'Unknown additional charge type.');
            }
            $extraTotal += $amount;
            $additionalCharges[] = [
                'type' => $type,
                'amount_minor' => $amount,
                'distribution' => $this->distribution($extra),
                'allocations' => $this->distribution($extra) === 'custom'
                    ? $this->customAllocations($extra, $participants, $amount)
                    : null,
                'position' => $position,
            ];
        }

        $expected = $itemsTotal + $extraTotal - $discount + $roundOff;
        if ($expected !== $total) {
            $this->fail('amount_minor', sprintf(
                'Itemized receipt does not reconcile: items %d + charges %d - discount %d + round-off %d = %d, but the expense total is %d.',
                $itemsTotal, $extraTotal, $discount, $roundOff, $expected, $total
            ));
        }

        $totals = $consumption;

        foreach ($additionalCharges as $extra) {
            $distribution = $extra['distribution'];
            if ($distribution === 'custom') {
                $allocation = $extra['allocations'];
            } elseif ($distribution === 'proportional') {
                $allocation = $this->allocateProportionally($extra['amount_minor'], $consumption);
            } else {
                $allocation = $this->allocateProportionally(
                    $extra['amount_minor'],
                    array_fill_keys($participantIds, 1)
                );
            }
            foreach ($allocation as $memberId => $amount) {
                $totals[$memberId] += $amount;
            }
        }

        if ($discount > 0) {
            $discountAllocation = $this->allocateProportionally($discount, $consumption);
            foreach ($discountAllocation as $memberId => $amount) {
                $totals[$memberId] -= $amount;
            }
        }

        if ($roundOff !== 0) {
            $allocation = $this->allocateProportionally(
                abs($roundOff),
                array_fill_keys($participantIds, 1)
            );
            foreach ($allocation as $memberId => $amount) {
                $totals[$memberId] += $roundOff > 0 ? $amount : -$amount;
            }
        }

        $splits = [];
        $position = 0;
        foreach ($participants as $memberId => $participant) {
            if ($totals[$memberId] < 0) {
                $this->fail('items', 'Charges or discounts make a member share negative.');
            }
            $splits[] = [
                'member_id' => $memberId,
                'amount_minor' => $totals[$memberId],
                'position' => $position++,
            ];
        }

        return $splits;
    }

    private function distribution(array $extra): string
    {
        $distribution = (string) ($extra['distribution'] ?? 'equal');
        if (! in_array($distribution, ['equal', 'proportional', 'custom'], true)) {
            $this->fail('additional_charges', 'Charge distribution must be equal, proportional or custom.');
        }

        return $distribution;
    }

    private function customAllocations(array $extra, array $participants, int $amount): array
    {
        $allocations = [];
        foreach (($extra['allocations'] ?? []) as $allocation) {
            $memberId = (int) ($allocation['member_id'] ?? 0);
            if (! isset($participants[$memberId])) {
                $this->fail('additional_charges', 'A custom charge allocation references an unknown participant.');
            }
            $allocations[$memberId] = (int) ($allocation['amount_minor'] ?? 0);
        }

        if (array_sum($allocations) !== $amount) {
            $this->fail('additional_charges', 'Custom charge allocations must equal the charge amount.');
        }

        foreach ($participants as $memberId => $participant) {
            $allocations[$memberId] ??= 0;
        }
        ksort($allocations);

        return $allocations;
    }

    private function normalizeParticipants(array $participants): array
    {
        $normalized = [];
        foreach ($participants as $participant) {
            $memberId = (int) ($participant['member_id'] ?? 0);
            if ($memberId <= 0) {
                $this->fail('participants', 'Every participant requires a valid member_id.');
            }
            if (isset($normalized[$memberId])) {
                $this->fail('participants', 'A member cannot participate twice in the same expense.');
            }
            $normalized[$memberId] = $participant;
        }

        ksort($normalized);

        return $normalized;
    }

    private function buildSplits(array $participants, array $amounts): array
    {
        $splits = [];
        $position = 0;
        foreach ($participants as $memberId => $participant) {
            $splits[] = [
                'member_id' => $memberId,
                'amount_minor' => $amounts[$memberId],
                'position' => $position++,
            ];
        }

        return $splits;
    }

    private function percentageUnits(string|int|float $percentage): int
    {
        $value = BigDecimal::of((string) $percentage);
        if ($value->isNegative() || $value->isGreaterThan(100)) {
            $this->fail('participants', 'Percentages must be between 0 and 100.');
        }

        return $value->multipliedBy(10_000)
            ->toScale(0, RoundingMode::HalfUp)
            ->toBigInteger()
            ->toInt();
    }

    private function assertMethod(string $method, bool $itemLevel = false): void
    {
        $allowed = $itemLevel
            ? ['equal', 'exact', 'percentage', 'shares', 'individual']
            : self::METHODS;
        if (! in_array($method, $allowed, true)) {
            $this->fail('split_method', 'Unsupported split method.');
        }
    }

    private function assertTotal(int $total): void
    {
        if ($total <= 0) {
            $this->fail('amount_minor', 'Expense amount must be greater than zero.');
        }
        if ($total > config('goasplit.max_expense_minor')) {
            $this->fail('amount_minor', 'Expense amount exceeds the supported maximum.');
        }
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
