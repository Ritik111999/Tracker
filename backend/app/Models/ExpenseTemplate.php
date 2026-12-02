<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;

class ExpenseTemplate extends Model
{
    use SoftDeletes;

    protected $fillable = ['trip_id', 'created_by', 'name', 'payload'];

    protected $casts = ['payload' => 'array'];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }
}
