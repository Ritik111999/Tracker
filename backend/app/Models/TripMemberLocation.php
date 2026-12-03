<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TripMemberLocation extends Model
{
    protected $fillable = [
        'trip_id', 'member_id', 'is_sharing', 'latitude', 'longitude',
        'accuracy_meters', 'heading', 'speed_mps', 'recorded_at',
    ];

    protected $casts = [
        'is_sharing' => 'boolean',
        'latitude' => 'float',
        'longitude' => 'float',
        'accuracy_meters' => 'float',
        'heading' => 'float',
        'speed_mps' => 'float',
        'recorded_at' => 'datetime',
    ];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }
}
