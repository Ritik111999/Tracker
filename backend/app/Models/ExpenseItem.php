<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ExpenseItem extends Model
{
    protected $fillable = [
        'expense_id', 'name', 'quantity', 'unit_price_minor', 'discount_minor',
        'line_total_minor', 'split_method', 'position',
    ];

    protected $casts = [
        'quantity' => 'decimal:3',
        'unit_price_minor' => 'integer',
        'discount_minor' => 'integer',
        'line_total_minor' => 'integer',
    ];

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function members(): HasMany
    {
        return $this->hasMany(ExpenseItemMember::class);
    }
}
