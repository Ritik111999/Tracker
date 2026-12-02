<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class PersonalExpense extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'trip_id', 'user_id', 'title', 'amount_minor', 'currency',
        'exchange_rate_scaled', 'base_amount_minor', 'category_id', 'merchant_name',
        'transaction_date', 'payment_method', 'notes', 'receipt_id',
        'converted_expense_id', 'client_uuid',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'base_amount_minor' => 'integer',
        'exchange_rate_scaled' => 'integer',
        'transaction_date' => 'date:Y-m-d',
    ];

    protected static function booted(): void
    {
        static::creating(function (PersonalExpense $expense) {
            $expense->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(Receipt::class);
    }
}
