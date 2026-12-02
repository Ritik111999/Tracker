<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ExchangeRate extends Model
{
    protected $fillable = [
        'base_currency', 'quote_currency', 'rate_scaled', 'source', 'fetched_at',
    ];

    protected $casts = ['rate_scaled' => 'integer', 'fetched_at' => 'datetime'];
}
