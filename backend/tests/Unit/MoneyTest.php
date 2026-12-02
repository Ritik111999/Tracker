<?php

namespace Tests\Unit;

use App\Support\Money;
use Tests\TestCase;

class MoneyTest extends TestCase
{
    public function test_it_parses_and_formats_inr_minor_units(): void
    {
        $this->assertSame(125050, Money::toMinor('1,250.50', 'INR'));
        $this->assertSame('1250.50', Money::fromMinor(125050, 'INR'));
        $this->assertSame('₹1,250.50', Money::format(125050, 'INR'));
        $this->assertSame(0, Money::minorUnits('JPY'));
        $this->assertSame(3, Money::minorUnits('KWD'));
    }

    public function test_it_scales_exchange_rates_without_floats(): void
    {
        $this->assertSame(1_250_000_000, Money::rateToScaled('1.25'));
        $this->assertSame('1.25', Money::rateFromScaled(1_250_000_000));
    }

    public function test_it_converts_between_currencies_in_integer_minor_units(): void
    {
        $this->assertSame(
            8_330_000,
            Money::convertToBase(100_000, 'USD', 'INR', 83_300_000_000)
        );
    }

    public function test_it_rejects_invalid_amounts(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        Money::toMinor('twelve rupees');
    }
}
