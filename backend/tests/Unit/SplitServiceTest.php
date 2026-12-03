<?php

namespace Tests\Unit;

use App\Services\SplitService;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

class SplitServiceTest extends TestCase
{
    private SplitService $splits;

    protected function setUp(): void
    {
        parent::setUp();
        $this->splits = app(SplitService::class);
    }

    public function test_equal_split_distributes_remainder_deterministically(): void
    {
        $result = $this->splits->compute('equal', 10000, [
            ['member_id' => 3],
            ['member_id' => 1],
            ['member_id' => 2],
        ]);

        $amounts = collect($result['splits'])->pluck('amount_minor', 'member_id')->all();

        $this->assertSame([1 => 3334, 2 => 3333, 3 => 3333], $amounts);
        $this->assertSame(10000, array_sum($amounts));
    }

    public function test_percentage_split_accepts_decimal_percentages(): void
    {
        $result = $this->splits->compute('percentage', 200000, [
            ['member_id' => 1, 'percentage' => '40'],
            ['member_id' => 2, 'percentage' => '30'],
            ['member_id' => 3, 'percentage' => '20'],
            ['member_id' => 4, 'percentage' => '10'],
        ]);

        $this->assertSame([80000, 60000, 40000, 20000], collect($result['splits'])->pluck('amount_minor')->all());
    }

    public function test_shares_split_uses_integer_weights(): void
    {
        $result = $this->splits->compute('shares', 100000, [
            ['member_id' => 1, 'shares' => 3],
            ['member_id' => 2, 'shares' => 1],
        ]);

        $this->assertSame([75000, 25000], collect($result['splits'])->pluck('amount_minor')->all());
    }

    public function test_exact_split_rejects_mismatched_total(): void
    {
        $this->expectException(ValidationException::class);

        $this->splits->compute('exact', 10000, [
            ['member_id' => 1, 'amount_minor' => 4000],
            ['member_id' => 2, 'amount_minor' => 5000],
        ]);
    }

    public function test_adjustment_split_redistributes_the_remainder(): void
    {
        $result = $this->splits->compute('adjustment', 100000, [
            ['member_id' => 1, 'adjustment_minor' => 30000],
            ['member_id' => 2],
            ['member_id' => 3],
        ]);

        $amounts = collect($result['splits'])->pluck('amount_minor', 'member_id')->all();

        $this->assertSame(53334, $amounts[1]);
        $this->assertSame(23333, $amounts[2]);
        $this->assertSame(23333, $amounts[3]);
        $this->assertSame(100000, array_sum($amounts));
    }

    public function test_proportional_allocation_preserves_total(): void
    {
        $allocated = $this->splits->allocateProportionally(10000, [1 => 2, 2 => 1, 3 => 1]);

        $this->assertSame(5000, $allocated[1]);
        $this->assertSame(2500, $allocated[2]);
        $this->assertSame(2500, $allocated[3]);
        $this->assertSame(10000, array_sum($allocated));
    }

    public function test_itemized_split_reconciles_charges_and_items(): void
    {
        $result = $this->splits->compute('itemized', 118000, [
            ['member_id' => 1],
            ['member_id' => 2],
        ], [
            'items' => [
                [
                    'name' => 'Pasta',
                    'quantity' => 1,
                    'unit_price_minor' => 60000,
                    'members' => [['member_id' => 1]],
                ],
                [
                    'name' => 'Pizza',
                    'quantity' => 1,
                    'unit_price_minor' => 50000,
                    'members' => [['member_id' => 1], ['member_id' => 2]],
                ],
            ],
            'additional_charges' => [
                ['type' => 'cgst', 'amount_minor' => 4000],
                ['type' => 'sgst', 'amount_minor' => 4000],
            ],
        ]);

        $this->assertSame(118000, array_sum(array_column($result['splits'], 'amount_minor')));
        $this->assertSame(118000, (int) collect($result['items'])->sum('line_total_minor') + 8000);
    }

    public function test_itemized_split_handles_individual_and_equal_items_with_gst(): void
    {
        $result = $this->splits->compute('itemized', 110000, [
            ['member_id' => 1],
            ['member_id' => 2],
            ['member_id' => 3],
        ], [
            'items' => [
                [
                    'name' => 'Shared Pizza',
                    'quantity' => 1,
                    'unit_price_minor' => 60000,
                    'split_method' => 'equal',
                    'members' => [['member_id' => 1], ['member_id' => 2], ['member_id' => 3]],
                ],
                [
                    'name' => 'Personal Meal',
                    'quantity' => 1,
                    'unit_price_minor' => 40000,
                    'split_method' => 'individual',
                    'members' => [['member_id' => 2]],
                ],
            ],
            'additional_charges' => [
                ['type' => 'cgst', 'amount_minor' => 5000, 'distribution' => 'proportional'],
                ['type' => 'sgst', 'amount_minor' => 5000, 'distribution' => 'proportional'],
            ],
        ]);

        $amounts = collect($result['splits'])->pluck('amount_minor', 'member_id')->all();
        $this->assertSame(22000, $amounts[1]);
        $this->assertSame(66000, $amounts[2]);
        $this->assertSame(22000, $amounts[3]);
        $this->assertSame(110000, array_sum($amounts));
    }
}
