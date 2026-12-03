<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class TripLocationAlert extends Model
{
    public const STATUS_RINGING = 'ringing';
    public const STATUS_ACKNOWLEDGED = 'acknowledged';
    public const STATUS_CANCELLED = 'cancelled';

    protected $fillable = [
        'uuid', 'trip_id', 'triggered_by_member_id', 'target_member_id',
        'alert_type', 'message', 'status', 'acknowledged_at', 'resolved_at',
    ];

    protected $casts = [
        'acknowledged_at' => 'datetime',
        'resolved_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (TripLocationAlert $alert) {
            $alert->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function triggeredBy(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'triggered_by_member_id');
    }

    public function targetMember(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'target_member_id');
    }
}
