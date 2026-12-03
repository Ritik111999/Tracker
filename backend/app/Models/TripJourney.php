<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class TripJourney extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'trip_id', 'created_by_member_id', 'title', 'notes', 'mode',
        'distance_meters', 'duration_seconds', 'points_count', 'route_geojson',
        'started_at', 'ended_at',
    ];

    protected $casts = [
        'distance_meters' => 'integer',
        'duration_seconds' => 'integer',
        'points_count' => 'integer',
        'route_geojson' => 'array',
        'started_at' => 'datetime',
        'ended_at' => 'datetime',
    ];

    protected static function booted(): void
    {
        static::creating(function (TripJourney $journey) {
            $journey->uuid ??= (string) Str::uuid();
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
}
