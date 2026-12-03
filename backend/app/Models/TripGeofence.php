<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Str;

class TripGeofence extends Model
{
    protected $fillable = [
        'uuid', 'trip_id', 'created_by_member_id', 'name', 'latitude', 'longitude',
        'radius_meters', 'notify_on_enter', 'notify_on_exit', 'is_active',
    ];

    protected $casts = [
        'latitude' => 'float',
        'longitude' => 'float',
        'radius_meters' => 'integer',
        'notify_on_enter' => 'boolean',
        'notify_on_exit' => 'boolean',
        'is_active' => 'boolean',
    ];

    protected static function booted(): void
    {
        static::creating(function (TripGeofence $geofence) {
            $geofence->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function creatorMember(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'created_by_member_id');
    }

    public function states(): HasMany
    {
        return $this->hasMany(TripGeofenceState::class, 'geofence_id');
    }
}
