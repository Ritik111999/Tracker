<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class TripInvitation extends Model
{
    protected $fillable = [
        'trip_id', 'token_hash', 'code', 'role', 'invited_email', 'member_id',
        'created_by', 'expires_at', 'max_uses', 'uses', 'revoked_at',
    ];

    protected $casts = [
        'expires_at' => 'datetime',
        'revoked_at' => 'datetime',
        'max_uses' => 'integer',
        'uses' => 'integer',
    ];

    protected $hidden = ['token_hash'];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function isUsable(): bool
    {
        return ! $this->revoked_at
            && $this->expires_at->isFuture()
            && $this->uses < $this->max_uses;
    }
}
