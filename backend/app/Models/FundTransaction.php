<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class FundTransaction extends Model
{
    public const TYPE_CONTRIBUTION = 'contribution';
    public const TYPE_EXPENSE = 'expense';
    public const TYPE_WITHDRAWAL = 'withdrawal';
    public const TYPE_REFUND = 'refund';
    public const TYPE_ADJUSTMENT = 'adjustment';

    protected $fillable = [
        'trip_fund_id', 'type', 'amount_minor', 'member_id', 'expense_id',
        'allocations', 'note', 'created_by',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'allocations' => 'array',
    ];

    public function fund(): BelongsTo
    {
        return $this->belongsTo(TripFund::class, 'trip_fund_id');
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }
}
