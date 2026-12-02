<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Support\Str;

class Expense extends Model
{
    use SoftDeletes;

    public const STATUS_DRAFT = 'draft';
    public const STATUS_RECORDED = 'recorded';
    public const STATUS_VOIDED = 'voided';

    public const SPLIT_EQUAL = 'equal';
    public const SPLIT_EXACT = 'exact';
    public const SPLIT_PERCENTAGE = 'percentage';
    public const SPLIT_SHARES = 'shares';
    public const SPLIT_ITEMIZED = 'itemized';
    public const SPLIT_ADJUSTMENT = 'adjustment';
    public const SPLIT_INDIVIDUAL = 'individual';

    public const METHODS = [
        self::SPLIT_EQUAL, self::SPLIT_EXACT, self::SPLIT_PERCENTAGE,
        self::SPLIT_SHARES, self::SPLIT_ITEMIZED, self::SPLIT_ADJUSTMENT,
        self::SPLIT_INDIVIDUAL,
    ];

    protected $fillable = [
        'uuid', 'trip_id', 'category_id', 'subcategory_id', 'title', 'description',
        'merchant_name', 'location_name', 'latitude', 'longitude', 'amount_minor',
        'currency', 'exchange_rate_scaled', 'exchange_rate_source', 'exchange_rate_at',
        'base_amount_minor', 'base_currency', 'subtotal_minor', 'cgst_minor', 'sgst_minor',
        'igst_minor', 'service_charge_minor', 'delivery_charge_minor', 'tip_minor',
        'discount_minor', 'round_off_minor', 'additional_charges', 'transaction_date',
        'transaction_time', 'payment_method', 'split_method', 'notes', 'tags', 'status',
        'source', 'invoice_number', 'created_by', 'updated_by', 'version', 'duplicate_of_id',
        'duplicate_override', 'recurring_expense_id', 'client_uuid',
    ];

    protected $casts = [
        'transaction_date' => 'date:Y-m-d',
        'amount_minor' => 'integer',
        'base_amount_minor' => 'integer',
        'exchange_rate_scaled' => 'integer',
        'subtotal_minor' => 'integer',
        'cgst_minor' => 'integer',
        'sgst_minor' => 'integer',
        'igst_minor' => 'integer',
        'service_charge_minor' => 'integer',
        'delivery_charge_minor' => 'integer',
        'tip_minor' => 'integer',
        'discount_minor' => 'integer',
        'round_off_minor' => 'integer',
        'additional_charges' => 'array',
        'tags' => 'array',
        'exchange_rate_at' => 'datetime',
        'duplicate_override' => 'boolean',
        'version' => 'integer',
    ];

    protected static function booted(): void
    {
        static::creating(function (Expense $expense) {
            $expense->uuid ??= (string) Str::uuid();
        });
    }

    public function trip(): BelongsTo
    {
        return $this->belongsTo(Trip::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function subcategory(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'subcategory_id');
    }

    public function payers(): HasMany
    {
        return $this->hasMany(ExpensePayer::class);
    }

    public function splits(): HasMany
    {
        return $this->hasMany(ExpenseSplit::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(ExpenseItem::class);
    }

    public function receipts(): HasMany
    {
        return $this->hasMany(Receipt::class);
    }

    public function comments(): HasMany
    {
        return $this->hasMany(Comment::class);
    }

    public function refunds(): HasMany
    {
        return $this->hasMany(Refund::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function duplicateOf(): BelongsTo
    {
        return $this->belongsTo(Expense::class, 'duplicate_of_id');
    }

    public function ocrScan(): HasOne
    {
        return $this->hasOne(OcrScan::class)->latestOfMany();
    }

    public function getIsRecordedAttribute(): bool
    {
        return $this->status === self::STATUS_RECORDED && ! $this->trashed();
    }

    public function scopeRecorded($query)
    {
        return $query->where('status', self::STATUS_RECORDED)->whereNull('deleted_at');
    }

    public function memberPaidMinor(): int
    {
        return (int) $this->payers->where('payer_type', 'member')->sum('amount_minor');
    }

    public function fundPaidMinor(): int
    {
        return (int) $this->payers->where('payer_type', 'fund')->sum('amount_minor');
    }
}
