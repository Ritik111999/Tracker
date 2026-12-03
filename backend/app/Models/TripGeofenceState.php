<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TripGeofenceState extends Model
{
    protected $fillable = [
        'geofence_id', 'member_id', 'is_inside', 'last_transition_at',
    ];

    protected $casts = [
        'is_inside' => 'boolean',
        'last_transition_at' => 'datetime',
    ];

    public function geofence(): BelongsTo
    {
        return $this->belongsTo(TripGeofence::class, 'geofence_id');
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }
}
