<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <title>{{ $trip->name }} — GoaSplit report</title>
    <style>
        * { box-sizing: border-box; }
        body { font-family: "DejaVu Sans", sans-serif; color: #0f172a; font-size: 10.5px; margin: 28px; }
        h1 { font-size: 24px; margin: 0 0 4px; color: #0f766e; }
        h2 { font-size: 14px; margin: 22px 0 8px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
        .muted { color: #64748b; }
        .header { display: flex; justify-content: space-between; }
        .badge { display: inline-block; padding: 2px 8px; border-radius: 10px; background: #ccfbf1; color: #115e59; font-size: 9px; }
        table { width: 100%; border-collapse: collapse; margin-top: 6px; }
        th { text-align: left; background: #f1f5f9; font-size: 9px; text-transform: uppercase; letter-spacing: .03em; color: #475569; }
        th, td { padding: 6px 5px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
        td.num, th.num { text-align: right; white-space: nowrap; }
        .cards { width: 100%; margin-top: 10px; }
        .card { display: inline-block; width: 24%; padding: 8px; vertical-align: top; border: 1px solid #e2e8f0; border-radius: 8px; margin-right: 0; }
        .card .label { color: #64748b; font-size: 8.5px; text-transform: uppercase; }
        .card .value { font-size: 14px; font-weight: bold; margin-top: 3px; color: #0f172a; }
        .negative { color: #b91c1c; }
        .positive { color: #047857; }
        .footer { margin-top: 24px; font-size: 8px; color: #94a3b8; }
        tr { page-break-inside: avoid; }
    </style>
</head>
<body>
<div class="header">
    <div>
        <h1>{{ $trip->name }}</h1>
        <div class="muted">{{ $trip->destination }} · {{ $trip->start_date->format('d M Y') }} – {{ $trip->end_date->format('d M Y') }} · {{ $trip->currency }}</div>
    </div>
    <div style="text-align:right">
        <span class="badge">{{ ucfirst($trip->effective_status) }}</span>
        <div class="muted" style="margin-top:6px">Generated {{ $generatedAt }}</div>
    </div>
</div>

<div class="cards">
    <div class="card">
        <div class="label">Net group spend</div>
        <div class="value">{{ $money($summary['net_spend_minor'], $trip->currency) }}</div>
    </div>
    <div class="card">
        <div class="label">Expenses</div>
        <div class="value">{{ $summary['expense_count'] }}</div>
    </div>
    <div class="card">
        <div class="label">Avg / day</div>
        <div class="value">{{ $money($summary['average_per_day_minor'], $trip->currency) }}</div>
    </div>
    <div class="card">
        <div class="label">Avg / member</div>
        <div class="value">{{ $money($summary['average_per_member_minor'], $trip->currency) }}</div>
    </div>
</div>

<h2>Spending by category</h2>
<table>
    <thead>
        <tr><th>Category</th><th class="num">Gross</th><th class="num">Refunds</th><th class="num">Net</th><th class="num">Share</th></tr>
    </thead>
    <tbody>
    @forelse ($summary['by_category'] as $category)
        <tr>
            <td>{{ $category['name'] }}</td>
            <td class="num">{{ $money($category['gross_minor'], $trip->currency) }}</td>
            <td class="num">{{ $money($category['refunded_minor'], $trip->currency) }}</td>
            <td class="num">{{ $money($category['net_minor'], $trip->currency) }}</td>
            <td class="num">{{ $category['percent'] }}%</td>
        </tr>
    @empty
        <tr><td colspan="5" class="muted">No recorded expenses.</td></tr>
    @endforelse
    </tbody>
</table>

<h2>Member balances</h2>
<table>
    <thead>
        <tr><th>Member</th><th class="num">Paid</th><th class="num">Consumed</th><th class="num">Settled out</th><th class="num">Settled in</th><th class="num">Net</th></tr>
    </thead>
    <tbody>
    @foreach ($summary['balances']['members'] as $member)
        <tr>
            <td>{{ $member['display_name'] }}</td>
            <td class="num">{{ $money($member['paid_minor'], $trip->currency) }}</td>
            <td class="num">{{ $money($member['total_consumption_minor'], $trip->currency) }}</td>
            <td class="num">{{ $money($member['settlements_sent_minor'], $trip->currency) }}</td>
            <td class="num">{{ $money($member['settlements_received_minor'], $trip->currency) }}</td>
            <td class="num {{ $member['net_minor'] < 0 ? 'negative' : 'positive' }}">{{ $money($member['net_minor'], $trip->currency) }}</td>
        </tr>
    @endforeach
    </tbody>
</table>

<h2>Expenses</h2>
<table>
    <thead>
        <tr><th>Date</th><th>Expense</th><th>Category</th><th>Split</th><th class="num">Amount</th><th class="num">Base ({{ $trip->currency }})</th></tr>
    </thead>
    <tbody>
    @foreach ($expenses as $expense)
        <tr>
            <td>{{ $expense->transaction_date->format('d M') }}</td>
            <td>
                <strong>{{ $expense->title }}</strong>
                @if ($expense->merchant_name)<div class="muted">{{ $expense->merchant_name }}</div>@endif
            </td>
            <td>{{ $expense->category?->name ?? '—' }}</td>
            <td>{{ $expense->split_method }}</td>
            <td class="num">{{ $money($expense->amount_minor, $expense->currency) }}</td>
            <td class="num">{{ $money($expense->base_amount_minor, $trip->currency) }}</td>
        </tr>
    @endforeach
    </tbody>
</table>

<h2>Suggested transfers</h2>
<table>
    <thead><tr><th>From</th><th>To</th><th class="num">Amount</th></tr></thead>
    <tbody>
    @forelse ($summary['balances']['suggestions'] as $suggestion)
        <tr>
            <td>{{ $suggestion['from']['display_name'] ?? '—' }}</td>
            <td>{{ $suggestion['to']['display_name'] ?? '—' }}</td>
            <td class="num">{{ $money($suggestion['amount_minor'], $trip->currency) }}</td>
        </tr>
    @empty
        <tr><td colspan="3" class="muted">Everyone is settled up.</td></tr>
    @endforelse
    </tbody>
</table>

<div class="footer">
    GoaSplit report · All amounts are shown in {{ $trip->currency }} minor units converted by the report service.
    Financial records are append-only and refunds are allocated pro-rata across payer contributions.
</div>
</body>
</html>
