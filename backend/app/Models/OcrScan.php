<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

class OcrScan extends Model
{
    public const STATUS_PENDING = 'pending';
    public const STATUS_PROCESSING = 'processing';
    public const STATUS_COMPLETED = 'completed';
    public const STATUS_FAILED = 'failed';

    protected $fillable = [
        'uuid', 'trip_id', 'user_id', 'receipt_id', 'status', 'provider', 'engine',
        'language', 'image_hash', 'file_path', 'original_name', 'mime_type', 'size_bytes',
        'extracted_text', 'text_overlay', 'parsed', 'candidates', 'confidence',
        'error_code', 'error_message', 'provider_http_status', 'attempts',
        'cached_from_scan_id', 'started_at', 'completed_at',
    ];

    protected $casts = [
        'text_overlay' => 'array',
        'parsed' => 'array',
        'candidates' => 'array',
        'confidence' => 'decimal:2',
        'provider_http_status' => 'integer',
        'attempts' => 'integer',
        'started_at' => 'datetime',
        'completed_at' => 'datetime',
    ];

    protected $hidden = ['file_path'];

    protected static function booted(): void
    {
        static::creating(function (OcrScan $scan) {
            $scan->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function receipt(): BelongsTo
    {
        return $this->belongsTo(Receipt::class);
    }
}
