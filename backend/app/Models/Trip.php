<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class Trip extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'uuid', 'name', 'destination', 'description', 'cover_image_path', 'start_date',
        'end_date', 'currency', 'timezone', 'planned_budget_minor', 'per_person_budget_minor',
        'status', 'closed_at', 'archived_at', 'created_by', 'settings',
    ];

    protected $casts = [
        'start_date' => 'date:Y-m-d',
        'end_date' => 'date:Y-m-d',
        'planned_budget_minor' => 'integer',
        'per_person_budget_minor' => 'integer',
        'closed_at' => 'datetime',
        'archived_at' => 'datetime',
        'settings' => 'array',
    ];

    protected static function booted(): void
    {
        static::creating(function (Trip $trip) {
            $trip->uuid ??= (string) Str::uuid();
        });
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function members(): HasMany
    {
        return $this->hasMany(TripMember::class);
    }

    public function activeMembers(): HasMany
    {
        return $this->members()->where('status', 'active');
    }

    public function invitations(): HasMany
    {
        return $this->hasMany(TripInvitation::class);
    }

    public function categories(): HasMany
    {
        return $this->hasMany(Category::class);
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class);
    }

    public function settlements(): HasMany
    {
        return $this->hasMany(Settlement::class);
    }

    public function budgets(): HasMany
    {
        return $this->hasMany(Budget::class);
    }

    public function personalExpenses(): HasMany
    {
        return $this->hasMany(PersonalExpense::class);
    }

    public function fund(): HasOne
    {
        return $this->hasOne(TripFund::class);
    }

    public function deposits(): HasMany
    {
        return $this->hasMany(Deposit::class);
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(Refund::class);
    }

    public function activityLogs(): HasMany
    {
        return $this->hasMany(ActivityLog::class);
    }

    public function getEffectiveStatusAttribute(): string
    {
        if ($this->archived_at) {
            return 'archived';
        }
        if ($this->closed_at) {
            return 'completed';
        }

        $today = Carbon::now($this->timezone)->toDateString();
        if ($today < $this->start_date->toDateString()) {
            return 'upcoming';
        }
        if ($today > $this->end_date->toDateString()) {
            return 'completed';
        }

        return 'active';
    }

    public function isReadOnly(): bool
    {
        return $this->archived_at !== null || $this->closed_at !== null;
    }

    public function scopeVisibleTo($query, User $user)
    {
        return $query->whereHas('members', fn ($q) => $q->where('user_id', $user->id)->where('status', 'active'));
    }
}
