<?php

namespace App\Support;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;

final class Money
{
    public static function minorUnits(string $currency): int
    {
        return (int) (config("goasplit.minor_units.{$currency}", 2));
    }

    /**
     * Parse a human decimal amount into integer minor units without floats.
     */
    public static function toMinor(string|int $amount, string $currency = 'INR'): int
    {
        $scale = self::minorUnits($currency);
        $clean = trim((string) $amount);
        $clean = str_replace([',', ' '], '', $clean);

        if (! preg_match('/^-?\d+(\.\d+)?$/', $clean)) {
            throw new \InvalidArgumentException('Invalid monetary amount.');
        }

        $decimal = BigDecimal::of($clean);

        return $decimal
            ->multipliedBy(BigDecimal::ten()->power($scale))
            ->toScale(0, RoundingMode::HalfUp)
            ->toBigInteger()
            ->toInt();
    }

    public static function fromMinor(int $minor, string $currency = 'INR'): string
    {
        $scale = self::minorUnits($currency);

        return (string) BigDecimal::ofUnscaledValue($minor, $scale);
    }

    public static function rateToScaled(string|int $rate): int
    {
        $clean = trim((string) $rate);
        if (! preg_match('/^\d+(\.\d+)?$/', $clean)) {
            throw new \InvalidArgumentException('Invalid exchange rate.');
        }
        $value = BigDecimal::of($clean)->multipliedBy(1_000_000_000);

        return $value->toScale(0, RoundingMode::HalfUp)->toBigInteger()->toInt();
    }

    public static function rateFromScaled(int $scaled): string
    {
        $decimal = (string) BigDecimal::ofUnscaledValue($scaled, 9);
        if (! str_contains($decimal, '.')) {
            return $decimal;
        }

        return rtrim(rtrim($decimal, '0'), '.');
    }

    public static function convertToBase(
        int $minor,
        string $fromCurrency,
        string $baseCurrency,
        int $rateScaled,
    ): int {
        if ($minor < 0) {
            throw new \InvalidArgumentException('Amount cannot be negative.');
        }

        if ($rateScaled <= 0) {
            throw new \InvalidArgumentException('Exchange rate must be positive.');
        }

        $fromScale = self::minorUnits($fromCurrency);
        $baseScale = self::minorUnits($baseCurrency);

        $base = BigDecimal::of($minor)
            ->multipliedBy($rateScaled)
            ->multipliedBy(BigDecimal::ten()->power($baseScale))
            ->dividedBy(
                BigDecimal::of(1_000_000_000)->multipliedBy(BigDecimal::ten()->power($fromScale)),
                0,
                RoundingMode::HalfUp
            );

        return $base->toBigInteger()->toInt();
    }

    public static function symbol(string $currency): string
    {
        return match (strtoupper($currency)) {
            'INR' => '₹',
            'USD' => '$',
            'EUR' => '€',
            'GBP' => '£',
            'JPY' => '¥',
            'AED' => 'AED ',
            'SGD' => 'S$',
            'AUD' => 'A$',
            'CAD' => 'C$',
            default => strtoupper($currency).' ',
        };
    }

    /** Indian grouping: ₹1,25,000.50; other currencies use 3-digit groups. */
    public static function format(int $minor, string $currency = 'INR'): string
    {
        $scale = self::minorUnits($currency);
        $negative = $minor < 0;
        $abs = abs($minor);

        $digits = (string) $abs;
        if ($scale > 0) {
            $digits = str_pad($digits, $scale + 1, '0', STR_PAD_LEFT);
            $integer = substr($digits, 0, -$scale);
            $fraction = substr($digits, -$scale);
        } else {
            $integer = $digits;
            $fraction = '';
        }

        if (strtoupper($currency) === 'INR') {
            $lastThree = substr($integer, -3);
            $rest = substr($integer, 0, -3);
            $rest = $rest !== '' ? preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest).',' : '';
            $formatted = $rest.$lastThree;
        } else {
            $formatted = number_format((int) $integer, 0, '.', ',');
        }

        return ($negative ? '-' : '').self::symbol($currency).$formatted
            .($fraction !== '' ? '.'.$fraction : '');
    }
}
