<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Deposit extends Model
{
    use SoftDeletes;

    public const STATUS_HELD = 'held';
    public const STATUS_PARTIALLY_RETURNED = 'partially_returned';
    public const STATUS_RETURNED = 'returned';
    public const STATUS_FORFEITED = 'forfeited';
    public const STATUS_PARTIALLY_FORFEITED = 'partially_forfeited';

    protected $fillable = [
        'uuid', 'trip_id', 'title', 'amount_minor', 'currency', 'paid_by_member_id',
        'deposit_date', 'status', 'returned_amount_minor', 'forfeited_amount_minor',
        'forfeiture_expense_id', 'original_expense_id', 'notes', 'created_by',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'returned_amount_minor' => 'integer',
        'forfeited_amount_minor' => 'integer',
        'deposit_date' => 'date:Y-m-d',
    ];

    protected static function booted(): void
    {
        static::creating(function (Deposit $deposit) {
            $deposit->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function paidBy(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'paid_by_member_id');
    }

    public function refunds(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(Refund::class);
    }
}
