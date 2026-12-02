<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Refund extends Model
{
    use SoftDeletes;

    public const TYPE_MERCHANT = 'merchant';
    public const TYPE_DEPOSIT = 'deposit';
    public const TYPE_CANCELLATION = 'cancellation';

    protected $fillable = [
        'uuid', 'trip_id', 'expense_id', 'deposit_id', 'type', 'amount_minor',
        'currency', 'received_by_member_id', 'refund_date', 'reason', 'status',
        'receipt_path', 'created_by',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'refund_date' => 'date:Y-m-d',
    ];

    protected static function booted(): void
    {
        static::creating(function (Refund $refund) {
            $refund->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function deposit(): BelongsTo
    {
        return $this->belongsTo(Deposit::class);
    }

    public function receivedBy(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'received_by_member_id');
    }
}
