<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Expense;
use App\Models\PersonalExpense;
use App\Models\Refund;
use App\Models\Trip;
use App\Models\User;
use App\Support\Money;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportService
{
    public function __construct(
        private BalanceService $balances,
        private BudgetService $budgets,
    ) {}

    /** @return array<string, mixed> */
    public function summary(Trip $trip, ?User $user = null): array
    {
        $expenses = $this->expenses($trip);
        $refunds = $this->expenseRefunds($trip);
        $gross = (int) $expenses->sum('base_amount_minor');
        $refunded = (int) $refunds->sum('amount_minor');
        $net = max(0, $gross - $refunded);
        $days = max(1, (int) round($trip->start_date->diffInDays($trip->end_date)) + 1);
        $memberCount = max(1, $trip->members()->where('status', 'active')->count());
        $balances = $this->balances->balances($trip);
        $personal = (int) PersonalExpense::where('trip_id', $trip->id)->sum('base_amount_minor');

        $largest = $expenses->sortByDesc('base_amount_minor')->first();

        return [
            'currency' => $trip->currency,
            'expense_count' => $expenses->count(),
            'gross_spend_minor' => $gross,
            'refunded_minor' => $refunded,
            'net_spend_minor' => $net,
            'personal_spend_minor' => $personal,
            'combined_spend_minor' => $net + $personal,
            'average_per_day_minor' => (int) round($net / $days),
            'average_per_member_minor' => (int) round($net / $memberCount),
            'days' => $days,
            'active_members' => $memberCount,
            'settled_minor' => (int) $trip->settlements()->where('status', 'confirmed')->sum('amount_minor'),
            'largest_expense' => $largest ? [
                'id' => $largest->id,
                'title' => $largest->title,
                'base_amount_minor' => $largest->base_amount_minor,
                'transaction_date' => $largest->transaction_date->toDateString(),
            ] : null,
            'budget' => $user ? $this->budgets->summary($trip, $user) : null,
            'balances' => $balances,
            'by_category' => $this->categories($trip),
            'by_payment_method' => $this->paymentMethods($trip),
            'by_month' => $this->monthly($trip),
            'generated_at' => now()->toIso8601String(),
        ];
    }

    /** @return array<int, array<string, mixed>> */
    public function categories(Trip $trip): array
    {
        $expenses = $this->expenses($trip);
        $rows = [];

        foreach ($expenses as $expense) {
            $key = $expense->category_id ? (string) $expense->category_id : 'uncategorised';
            $rows[$key] ??= [
                'category_id' => $expense->category_id,
                'name' => $expense->category?->name ?? 'Uncategorised',
                'color' => $expense->category?->color ?? '#94A3B8',
                'icon' => $expense->category?->icon,
                'gross_minor' => 0,
                'refunded_minor' => 0,
                'net_minor' => 0,
                'count' => 0,
            ];
            $refund = (int) $expense->refunds->where('status', 'recorded')->sum('amount_minor');
            $rows[$key]['gross_minor'] += (int) $expense->base_amount_minor;
            $rows[$key]['refunded_minor'] += $refund;
            $rows[$key]['net_minor'] += max(0, (int) $expense->base_amount_minor - $refund);
            $rows[$key]['count']++;
        }

        $total = max(1, array_sum(array_column($rows, 'net_minor')));
        $result = array_map(function (array $row) use ($total) {
            $row['percent'] = round(($row['net_minor'] / $total) * 100, 2);

            return $row;
        }, array_values($rows));

        usort($result, fn ($a, $b) => $b['net_minor'] <=> $a['net_minor']);

        return $result;
    }

    /** @return array<int, array<string, mixed>> */
    public function daily(Trip $trip): array
    {
        $expenses = $this->expenses($trip);
        $grouped = $expenses->groupBy(fn (Expense $expense) => $expense->transaction_date->toDateString());
        $dailyBudget = $trip->budgets()->where('scope', 'daily')->latest('id')->value('amount_minor');
        $rows = [];
        $cumulative = 0;
        $cursor = $trip->start_date->copy();

        while ($cursor->lte($trip->end_date)) {
            $date = $cursor->toDateString();
            $dayExpenses = $grouped->get($date, collect());
            $gross = (int) $dayExpenses->sum('base_amount_minor');
            $refunded = (int) $dayExpenses->sum(fn (Expense $expense) => $expense->refunds->where('status', 'recorded')->sum('amount_minor'));
            $net = max(0, $gross - $refunded);
            $cumulative += $net;
            $rows[] = [
                'date' => $date,
                'spend_minor' => $net,
                'gross_minor' => $gross,
                'refunded_minor' => $refunded,
                'expense_count' => $dayExpenses->count(),
                'cumulative_minor' => $cumulative,
                'budget_minor' => $dailyBudget,
                'over_budget' => $dailyBudget !== null && $net > (int) $dailyBudget,
            ];
            $cursor->addDay();
        }

        return $rows;
    }

    /** @return array<int, array<string, mixed>> */
    public function monthly(Trip $trip): array
    {
        $rows = [];
        foreach ($this->expenses($trip) as $expense) {
            $key = $expense->transaction_date->format('Y-m');
            $rows[$key] ??= ['month' => $key, 'net_minor' => 0, 'gross_minor' => 0, 'refunded_minor' => 0, 'count' => 0];
            $refund = (int) $expense->refunds->where('status', 'recorded')->sum('amount_minor');
            $rows[$key]['gross_minor'] += (int) $expense->base_amount_minor;
            $rows[$key]['refunded_minor'] += $refund;
            $rows[$key]['net_minor'] += max(0, (int) $expense->base_amount_minor - $refund);
            $rows[$key]['count']++;
        }
        ksort($rows);

        return array_values($rows);
    }

    /** @return array<int, array<string, mixed>> */
    public function members(Trip $trip): array
    {
        $balances = $this->balances->balances($trip);
        $personal = PersonalExpense::where('trip_id', $trip->id)
            ->selectRaw('user_id, SUM(base_amount_minor) as total')
            ->groupBy('user_id')
            ->pluck('total', 'user_id');

        $members = $trip->members()->with('user')->get()->keyBy('id');

        return array_map(function (array $row) use ($members, $personal) {
            $member = $members->get($row['member_id']);
            $personalMinor = $member?->user_id ? (int) ($personal[$member->user_id] ?? 0) : 0;

            return array_merge($row, [
                'personal_spend_minor' => $personalMinor,
                'total_cost_minor' => $row['total_consumption_minor'] + $personalMinor,
            ]);
        }, $balances['members']);
    }

    /** @return array<int, array<string, mixed>> */
    private function paymentMethods(Trip $trip): array
    {
        $rows = [];
        foreach ($this->expenses($trip) as $expense) {
            $method = $expense->payment_method ?: 'other';
            $rows[$method] ??= ['method' => $method, 'amount_minor' => 0, 'count' => 0];
            $rows[$method]['amount_minor'] += (int) $expense->base_amount_minor;
            $rows[$method]['count']++;
        }
        usort($rows, fn ($a, $b) => $b['amount_minor'] <=> $a['amount_minor']);

        return array_values($rows);
    }

    public function exportCsv(Trip $trip): StreamedResponse
    {
        $trip->load(['members.user']);
        $members = $trip->members->keyBy('id');
        $expenses = $this->expenses($trip);
        $filename = 'goasplit-'.str($trip->name)->slug().'-expenses.csv';

        return response()->streamDownload(function () use ($trip, $expenses, $members) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");
            fputcsv($handle, [
                'Date', 'Time', 'Title', 'Category', 'Merchant', 'Amount', 'Currency',
                'Exchange rate', 'Base amount', 'Currency', 'Split method', 'Paid by',
                'Participants', 'Payment method', 'Status', 'Invoice', 'Notes',
            ]);

            foreach ($expenses as $expense) {
                $payers = $expense->payers->map(function ($payer) use ($members, $expense) {
                    $name = $payer->payer_type === 'fund' ? 'Trip fund' : ($members->get($payer->member_id)?->display_name ?? 'Member');
                    return $name.' '.Money::fromMinor($payer->amount_minor, $expense->base_currency);
                })->implode(' + ');

                $participants = $expense->splits->map(function ($split) use ($members, $expense) {
                    $name = $members->get($split->member_id)?->display_name ?? 'Member';
                    return $name.' '.Money::fromMinor($split->amount_minor, $expense->base_currency);
                })->implode('; ');

                fputcsv($handle, array_map(fn ($cell) => $this->csvSafe($cell), [
                    $expense->transaction_date->toDateString(),
                    $expense->transaction_time,
                    $expense->title,
                    $expense->category?->name,
                    $expense->merchant_name,
                    Money::fromMinor($expense->amount_minor, $expense->currency),
                    $expense->currency,
                    Money::rateFromScaled($expense->exchange_rate_scaled),
                    Money::fromMinor($expense->base_amount_minor, $expense->base_currency),
                    $expense->base_currency,
                    $expense->split_method,
                    $payers,
                    $participants,
                    $expense->payment_method,
                    $expense->status,
                    $expense->invoice_number,
                    $expense->notes,
                ]));
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function exportPdf(Trip $trip, User $user)
    {
        $summary = $this->summary($trip, $user);
        $expenses = $this->expenses($trip);
        $members = $trip->members()->with('user')->get()->keyBy('id');

        $html = view('reports.trip', [
            'trip' => $trip,
            'summary' => $summary,
            'expenses' => $expenses,
            'members' => $members,
            'generatedAt' => Carbon::now($trip->timezone)->format('d M Y, H:i'),
            'money' => fn (int $minor, string $currency) => $currency.' '.Money::fromMinor($minor, $currency),
        ])->render();

        return Pdf::loadHTML($html)
            ->setPaper('a4')
            ->setOption(['defaultFont' => 'DejaVu Sans'])
            ->download('goasplit-'.str($trip->name)->slug().'-report.pdf');
    }

    /** @return Collection<int, Expense> */
    private function expenses(Trip $trip): Collection
    {
        return Expense::query()
            ->recorded()
            ->where('trip_id', $trip->id)
            ->with([
                'category:id,name,color,icon',
                'payers.member.user',
                'splits.member.user',
                'refunds' => fn ($query) => $query->where('status', 'recorded'),
            ])
            ->orderBy('transaction_date')
            ->orderBy('id')
            ->get();
    }

    private function csvSafe(mixed $value): string
    {
        if ($value === null) {
            return '';
        }

        $str = (string) $value;
        if ($str !== '' && preg_match('/^[=+\-@\t\r]/', $str) === 1 && ! is_numeric($str)) {
            return "'".$str;
        }

        return $str;
    }

    /** @return Collection<int, Refund> */
    private function expenseRefunds(Trip $trip): Collection
    {
        return Refund::where('trip_id', $trip->id)
            ->whereNotNull('expense_id')
            ->where('status', 'recorded')
            ->get();
    }
}
