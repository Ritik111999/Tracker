<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class RecurringExpense extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'trip_id', 'created_by', 'title', 'payload', 'frequency', 'interval',
        'next_run_at', 'ends_on', 'last_run_at', 'is_active',
    ];

    protected $casts = [
        'payload' => 'array',
        'next_run_at' => 'datetime',
        'last_run_at' => 'datetime',
        'ends_on' => 'date:Y-m-d',
        'is_active' => 'boolean',
        'interval' => 'integer',
    ];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }
}
