<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ExpensePayer extends Model
{
    protected $fillable = ['expense_id', 'payer_type', 'member_id', 'amount_minor'];

    protected $casts = ['amount_minor' => 'integer'];

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }
}
