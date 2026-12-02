<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class IdempotencyKey extends Model
{
    protected $fillable = [
        'user_id', 'key', 'route', 'request_hash', 'status_code', 'response', 'locked_at',
    ];

    protected $casts = [
        'response' => 'array',
        'locked_at' => 'datetime',
        'status_code' => 'integer',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
