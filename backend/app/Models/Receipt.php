<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Receipt extends Model
{
    use SoftDeletes;

    protected $fillable = [
        'uuid', 'trip_id', 'expense_id', 'uploaded_by', 'disk', 'path',
        'original_name', 'mime_type', 'size_bytes', 'sha256', 'width', 'height',
    ];

    protected $casts = [
        'size_bytes' => 'integer',
        'width' => 'integer',
        'height' => 'integer',
    ];

    protected $hidden = ['path', 'disk'];

    protected static function booted(): void
    {
        static::creating(function (Receipt $receipt) {
            $receipt->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function expense(): BelongsTo
    {
        return $this->belongsTo(Expense::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
