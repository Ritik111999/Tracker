<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TripMember extends Model
{
    protected $fillable = [
        'trip_id', 'user_id', 'display_name', 'email', 'mobile', 'role', 'status',
        'is_placeholder', 'joined_at', 'invited_by',
    ];

    protected $casts = [
        'is_placeholder' => 'boolean',
        'joined_at' => 'datetime',
    ];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function payerRows(): HasMany
    {
        return $this->hasMany(ExpensePayer::class, 'member_id');
    }

    public function splits(): HasMany
    {
        return $this->hasMany(ExpenseSplit::class, 'member_id');
    }

    public function outgoingSettlements(): HasMany
    {
        return $this->hasMany(Settlement::class, 'from_member_id');
    }

    public function incomingSettlements(): HasMany
    {
        return $this->hasMany(Settlement::class, 'to_member_id');
    }

    public function location(): \Illuminate\Database\Eloquent\Relations\HasOne
    {
        return $this->hasOne(TripMemberLocation::class, 'member_id');
    }

    public function getDisplayNameAttribute($value): string
    {
        return $this->user?->name ?: $value;
    }

    public function contactMobile(): ?string
    {
        return $this->mobile ?: $this->user?->mobile;
    }

    public function getAvatarUrlAttribute(): ?string
    {
        return $this->user?->avatarUrl();
    }

    public function isOwner(): bool
    {
        return $this->role === 'owner';
    }

    public function isAdmin(): bool
    {
        return in_array($this->role, ['owner', 'admin'], true);
    }

    public function isActive(): bool
    {
        return $this->status === 'active';
    }
}
