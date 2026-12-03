<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Illuminate\Database\Eloquent\SoftDeletes;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable, SoftDeletes;

    protected $fillable = [
        'name', 'email', 'password', 'mobile', 'upi_id', 'preferred_currency',
        'timezone', 'theme', 'avatar_path', 'notification_preferences', 'last_login_at',
    ];

    protected $hidden = ['password', 'remember_token', 'upi_id'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'notification_preferences' => 'array',
            'last_login_at' => 'datetime',
        ];
    }

    public function memberships(): HasMany
    {
        return $this->hasMany(TripMember::class);
    }

    public function trips(): BelongsToMany
    {
        return $this->belongsToMany(Trip::class, 'trip_members')
            ->withPivot(['role', 'status', 'display_name'])
            ->withTimestamps();
    }

    public function ownedTrips(): HasMany
    {
        return $this->hasMany(Trip::class, 'created_by');
    }

    public function notificationPreference(string $key): bool
    {
        $defaults = [
            'expense_activity' => true,
            'settlements' => true,
            'budgets' => true,
            'reminders' => true,
            'invitations' => true,
            'comments' => true,
        ];

        return (bool) (($this->notification_preferences ?? [])[$key] ?? $defaults[$key] ?? true);
    }

    public function notificationPreferences(): array
    {
        return array_merge([
            'expense_activity' => true,
            'settlements' => true,
            'budgets' => true,
            'reminders' => true,
            'invitations' => true,
            'comments' => true,
        ], $this->notification_preferences ?? []);
    }

    public function avatarUrl(): ?string
    {
        return $this->avatar_path
            ? \Storage::disk((string) config('filesystems.public_disk', 'public'))->url($this->avatar_path)
            : null;
    }

    public function wantsNotification(string $key): bool
    {
        return $this->notificationPreference($key);
    }

    public function sendPasswordResetNotification($token): void
    {
        $url = rtrim((string) config('goasplit.app_reset_url', 'goasplit://reset-password'), '?');
        $separator = str_contains($url, '?') ? '&' : '?';
        $link = $url.$separator.http_build_query(['token' => $token, 'email' => $this->email]);

        $this->notify(new \App\Notifications\ResetPasswordNotification($link));
    }
}
