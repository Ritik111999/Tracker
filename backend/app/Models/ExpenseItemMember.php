<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExpenseItemMember extends Model
{
    protected $fillable = ['expense_item_id', 'member_id', 'amount_minor', 'weight'];

    protected $casts = [
        'amount_minor' => 'integer',
        'weight' => 'decimal:4',
    ];

    public function item(): BelongsTo
    {
        return $this->belongsTo(ExpenseItem::class, 'expense_item_id');
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }
}
