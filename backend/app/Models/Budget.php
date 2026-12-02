<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Budget extends Model
{
    public const SCOPE_TRIP = 'trip';
    public const SCOPE_CATEGORY = 'category';
    public const SCOPE_PERSONAL = 'personal';
    public const SCOPE_DAILY = 'daily';

    protected $fillable = [
        'trip_id', 'scope', 'category_id', 'member_id', 'amount_minor',
        'currency', 'alert_thresholds', 'created_by',
    ];

    protected $casts = [
        'amount_minor' => 'integer',
        'alert_thresholds' => 'array',
    ];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function member(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'member_id');
    }

    public function alerts(): \Illuminate\Database\Eloquent\Relations\HasMany
    {
        return $this->hasMany(BudgetAlert::class);
    }
}
