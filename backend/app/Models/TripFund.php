<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class TripFund extends Model
{
    protected $fillable = ['trip_id', 'name', 'custodian_member_id', 'status', 'created_by'];

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function custodian(): BelongsTo
    {
        return $this->belongsTo(TripMember::class, 'custodian_member_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(FundTransaction::class);
    }
}
