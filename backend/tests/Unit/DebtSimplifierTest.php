<?php

namespace Tests\Unit;

use App\Services\DebtSimplifier;
use Tests\TestCase;

class DebtSimplifierTest extends TestCase
{
    public function test_it_settles_every_position_with_fewer_transfers(): void
    {
        $simplifier = app(DebtSimplifier::class);

        $transfers = $simplifier->simplify([1 => 5000, 2 => -2000, 3 => -3000]);

        $this->assertCount(2, $transfers);
        $this->assertSame(3000, $transfers[0]['amount_minor']);
        $this->assertSame(2000, $transfers[1]['amount_minor']);
        $this->assertSame(1, $transfers[0]['to_member_id']);
        $this->assertSame(1, $transfers[1]['to_member_id']);
    }

    public function test_it_rejects_an_unbalanced_ledger(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        app(DebtSimplifier::class)->simplify([1 => 100, 2 => -99]);
    }
}
