<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Settlement extends Model
{
    use SoftDeletes;

    public const STATUS_PENDING = 'pending';
    public const STATUS_CONFIRMED = 'confirmed';
    public const STATUS_REJECTED = 'rejected';
    public const STATUS_CANCELLED = 'cancelled';
    public const STATUS_REVERSED = 'reversed';

    protected $fillable = [
        'uuid', 'trip_id', 'from_member_id', 'to_member_id', 'amount_minor', 'currency',
        'payment_method', 'payment_date', 'transaction_reference', 'screenshot_path',
        'notes', 'status', 'created_by', 'confirmed_by', 'confirmed_at', 'rejected_by',
        'rejected_at', 'rejection_reason', 'reversed_by', 'reversed_at', 'reversal_reason',
        'client_uuid',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'payment_date' => 'date:Y-m-d',
        'confirmed_at' => 'datetime',
        'rejected_at' => 'datetime',
        'reversed_at' => 'datetime',
    ];

    protected $hidden = ['screenshot_path'];

    protected static function booted(): void
    {
        static::creating(function (Settlement $settlement) {
            $settlement->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function fromMember(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'from_member_id');
    }

    public function toMember(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'to_member_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
