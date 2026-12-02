<?php

namespace App\Services;

/**
 * Greedy debt simplification. It minimises transfers reasonably but does not
 * claim to always produce the mathematically minimum number of transactions.
 * Every resulting transfer preserves each member's net position.
 */
class DebtSimplifier
{
    /**
     * @param  array<int, int>  $netByMember net balance in minor units
     * @return array<int, array{from_member_id: int, to_member_id: int, amount_minor: int}>
     */
    public function simplify(array $netByMember): array
    {
        $sum = array_sum($netByMember);
        if ($sum !== 0) {
            throw new \InvalidArgumentException('Debt simplification requires balances that sum to zero.');
        }

        $creditors = [];
        $debtors = [];
        foreach ($netByMember as $memberId => $net) {
            if ($net > 0) {
                $creditors[] = ['member_id' => (int) $memberId, 'amount' => (int) $net];
            } elseif ($net < 0) {
                $debtors[] = ['member_id' => (int) $memberId, 'amount' => (int) -$net];
            }
        }

        usort($creditors, fn ($a, $b) => $b['amount'] <=> $a['amount'] ?: $a['member_id'] <=> $b['member_id']);
        usort($debtors, fn ($a, $b) => $b['amount'] <=> $a['amount'] ?: $a['member_id'] <=> $b['member_id']);

        $suggestions = [];
        $i = 0;
        $j = 0;
        $guard = 0;

        while ($i < count($debtors) && $j < count($creditors)) {
            $guard++;
            if ($guard > 10_000) {
                throw new \RuntimeException('Debt simplification did not converge.');
            }

            $amount = min($debtors[$i]['amount'], $creditors[$j]['amount']);
            if ($amount > 0) {
                $suggestions[] = [
                    'from_member_id' => $debtors[$i]['member_id'],
                    'to_member_id' => $creditors[$j]['member_id'],
                    'amount_minor' => $amount,
                ];
            }

            $debtors[$i]['amount'] -= $amount;
            $creditors[$j]['amount'] -= $amount;

            if ($debtors[$i]['amount'] === 0) {
                $i++;
            }
            if ($creditors[$j]['amount'] === 0) {
                $j++;
            }
        }

        if ($i < count($debtors) || $j < count($creditors)) {
            throw new \RuntimeException('Debt simplification left unmatched balances.');
        }

        return $suggestions;
    }
}
