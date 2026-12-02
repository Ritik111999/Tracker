<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExpenseSplit extends Model
{
    protected $fillable = [
        'expense_id', 'member_id', 'amount_minor', 'ledger_share_minor',
        'fund_share_minor', 'original_amount_minor', 'percentage', 'shares',
        'adjustment_minor', 'position',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'ledger_share_minor' => 'integer',
        'fund_share_minor' => 'integer',
        'original_amount_minor' => 'integer',
        'percentage' => 'decimal:4',
        'shares' => 'integer',
        'adjustment_minor' => 'integer',
    ];

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }
}
