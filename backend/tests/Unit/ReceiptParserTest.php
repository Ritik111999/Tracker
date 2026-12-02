<?php

namespace Tests\Unit;

use App\Services\ReceiptParser;
use Tests\TestCase;

class ReceiptParserTest extends TestCase
{
    private const FIXTURE = <<<'TEXT'
SUNSET BEACH SHACK
GSTIN: 27AABCS1429B1Z1
Bill No: SBS/2026/0421
Date: 18/12/2026  8:42 PM
--------------------------------
Beach Shack Burger 2 x 350.00 700.00
Kingfisher Pint 4 x 250.00 1000.00
Masala Fries 1 x 180.00 180.00
--------------------------------
Sub Total 1880.00
CGST 5% 94.00
SGST 5% 94.00
Service Charge 10% 188.00
Round Off -0.40
Grand Total 2255.60
Amount Paid 2255.60
Cash Tendered 2500.00
Change Due 244.40
Thank you! Visit again
TEXT;

    public function test_it_extracts_the_verified_restaurant_receipt_fixture(): void
    {
        $parsed = app(ReceiptParser::class)->parse(self::FIXTURE, 'INR');

        $this->assertSame('SUNSET BEACH SHACK', $parsed['merchant_name']);
        $this->assertSame('SBS/2026/0421', $parsed['invoice_number']);
        $this->assertSame('2026-12-18', $parsed['receipt_date']);
        $this->assertSame('20:42', $parsed['receipt_time']);
        $this->assertSame(188000, $parsed['subtotal_minor']);
        $this->assertSame(9400, $parsed['cgst_minor']);
        $this->assertSame(9400, $parsed['sgst_minor']);
        $this->assertSame(18800, $parsed['service_charge_minor']);
        $this->assertSame(-40, $parsed['round_off_minor']);
        $this->assertSame(225560, $parsed['grand_total_minor']);
        $this->assertSame(225560, $parsed['amount_paid_minor']);
        $this->assertSame(225560, $parsed['computed_total_minor']);
        $this->assertGreaterThanOrEqual(90, $parsed['confidence']['grand_total']);
        $this->assertCount(3, $parsed['line_items']);
        $this->assertSame('cash', $parsed['payment_method']);
    }

    public function test_it_warns_when_a_total_is_missing(): void
    {
        $parsed = app(ReceiptParser::class)->parse('Coffee shop visit', 'INR');

        $this->assertNull($parsed['grand_total_minor']);
        $this->assertContains('no_total_found', $parsed['warnings']);
        $this->assertSame(0, $parsed['confidence']['grand_total']);
    }
}
