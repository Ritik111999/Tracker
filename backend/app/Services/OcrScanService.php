<?php

namespace App\Services;

use App\Exceptions\OcrException;
use App\Jobs\ProcessOcrScan;
use App\Models\OcrScan;
use App\Models\Receipt;
use App\Models\Trip;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class OcrScanService
{
    public function __construct(
        private OcrSpaceService $ocr,
        private ReceiptService $receipts,
    ) {}

    public function isAvailable(): bool
    {
        return $this->ocr->isConfigured();
    }

    public function create(Trip $trip, User $actor, ?UploadedFile $file, ?int $receiptId = null): OcrScan
    {
        if (! $this->isAvailable()) {
            throw new OcrException(
                'not_configured',
                'Receipt scanning is not configured on this server. Upload the receipt and enter the amount manually.',
                503
            );
        }

        if (! $receiptId && ! $file) {
            throw ValidationException::withMessages(['file' => 'Upload a receipt to scan.']);
        }

        if ($file) {
            $this->receipts->validateFile($file);
            $maxOcrBytes = (int) config('goasplit.ocr.max_size_mb', 10) * 1024 * 1024;
            if ($file->getSize() > $maxOcrBytes) {
                throw new OcrException('file_too_large', 'The receipt is larger than the OCR limit.', 413);
            }
        }

        $this->assertRateLimit($trip, $actor);

        $member = $trip->members()->where('user_id', $actor->id)->first();
        if (! $member) {
            abort(403, 'You are not a member of this trip.');
        }

        $receipt = $receiptId
            ? $this->existingReceipt($trip, $receiptId)
            : $this->receipts->store($trip, $actor, $file);

        if ($receipt->size_bytes > (int) config('goasplit.ocr.max_size_mb', 10) * 1024 * 1024) {
            throw new OcrException('file_too_large', 'The receipt is larger than the OCR limit.', 413);
        }

        $hash = $receipt->sha256;

        return DB::transaction(function () use ($trip, $actor, $receipt, $hash) {
            $cached = OcrScan::query()
                ->where('trip_id', $trip->id)
                ->where('image_hash', $hash)
                ->where('status', OcrScan::STATUS_COMPLETED)
                ->whereNotNull('parsed')
                ->latest('id')
                ->first();

            if ($cached) {
                $scan = OcrScan::create([
                    'trip_id' => $trip->id,
                    'user_id' => $actor->id,
                    'receipt_id' => $receipt->id,
                    'status' => OcrScan::STATUS_COMPLETED,
                    'provider' => $cached->provider,
                    'engine' => $cached->engine,
                    'language' => $cached->language,
                    'image_hash' => $hash,
                    'file_path' => $receipt->path,
                    'original_name' => $receipt->original_name,
                    'mime_type' => $receipt->mime_type,
                    'size_bytes' => $receipt->size_bytes,
                    'extracted_text' => $cached->extracted_text,
                    'text_overlay' => $cached->text_overlay,
                    'parsed' => $cached->parsed,
                    'candidates' => $cached->candidates,
                    'confidence' => $cached->confidence,
                    'attempts' => 0,
                    'cached_from_scan_id' => $cached->id,
                    'started_at' => now(),
                    'completed_at' => now(),
                ]);

                return $scan;
            }

            $scan = OcrScan::create([
                'trip_id' => $trip->id,
                'user_id' => $actor->id,
                'receipt_id' => $receipt->id,
                'status' => OcrScan::STATUS_PENDING,
                'provider' => 'ocr_space',
                'engine' => (int) config('goasplit.ocr.engine', 2),
                'language' => 'eng',
                'image_hash' => $hash,
                'file_path' => $receipt->path,
                'original_name' => $receipt->original_name,
                'mime_type' => $receipt->mime_type,
                'size_bytes' => $receipt->size_bytes,
                'attempts' => 0,
            ]);

            ProcessOcrScan::dispatch($scan->id)->afterCommit();

            return $scan;
        });
    }

    public function retry(Trip $trip, OcrScan $scan, User $actor): OcrScan
    {
        if ($scan->trip_id !== $trip->id) {
            abort(404);
        }
        if (! $this->isAvailable()) {
            throw new OcrException('not_configured', 'Receipt scanning is not configured on this server.', 503);
        }
        if ($scan->status === OcrScan::STATUS_COMPLETED) {
            return $scan;
        }
        if ($scan->status === OcrScan::STATUS_PROCESSING) {
            throw ValidationException::withMessages(['scan' => 'This scan is already being processed.']);
        }

        $this->assertRateLimit($trip, $actor);

        $scan->update([
            'status' => OcrScan::STATUS_PENDING,
            'error_code' => null,
            'error_message' => null,
            'provider_http_status' => null,
            'started_at' => null,
            'completed_at' => null,
        ]);

        ProcessOcrScan::dispatch($scan->id)->afterCommit();

        return $scan->fresh();
    }

    public function markProcessing(OcrScan $scan): bool
    {
        $updated = OcrScan::query()
            ->whereKey($scan->id)
            ->whereIn('status', [OcrScan::STATUS_PENDING, OcrScan::STATUS_FAILED])
            ->update([
                'status' => OcrScan::STATUS_PROCESSING,
                'started_at' => now(),
                'attempts' => DB::raw('attempts + 1'),
                'updated_at' => now(),
            ]);

        return $updated === 1;
    }

    public function storeResult(OcrScan $scan, array $result): OcrScan
    {
        $scan->refresh();

        if (! $result['success']) {
            $scan->update([
                'status' => OcrScan::STATUS_FAILED,
                'error_code' => $result['error_code'] ?? 'provider_error',
                'error_message' => $result['error_message'] ?? 'Receipt scanning failed.',
                'provider_http_status' => $result['http_status'] ?? null,
                'completed_at' => now(),
            ]);

            return $scan;
        }

        $currency = $scan->trip()->value('currency') ?: config('goasplit.defaults.currency', 'INR');
        $parsed = app(ReceiptParser::class)->parse($result['text'], $currency);
        $confidence = (float) ($parsed['confidence']['grand_total'] ?? 0);

        $scan->update([
            'status' => OcrScan::STATUS_COMPLETED,
            'extracted_text' => $result['text'],
            'text_overlay' => $result['overlay'] ?? null,
            'parsed' => $parsed,
            'candidates' => $parsed['total_candidates'] ?? [],
            'confidence' => $confidence,
            'provider_http_status' => $result['http_status'] ?? null,
            'error_code' => $result['partial'] ? 'partial_result' : null,
            'error_message' => $result['partial']
                ? 'The provider returned a partial result. Review every field before saving.'
                : null,
            'completed_at' => now(),
        ]);

        return $scan;
    }

    public function storeFailure(OcrScan $scan, OcrException $exception): OcrScan
    {
        $scan->update([
            'status' => OcrScan::STATUS_FAILED,
            'error_code' => $exception->errorCode,
            'error_message' => $exception->getMessage(),
            'completed_at' => now(),
        ]);

        return $scan;
    }

    private function existingReceipt(Trip $trip, int $receiptId): Receipt
    {
        $receipt = Receipt::whereKey($receiptId)->where('trip_id', $trip->id)->first();
        if (! $receipt) {
            throw ValidationException::withMessages(['receipt_id' => 'Choose a receipt that belongs to this trip.']);
        }
        if ($receipt->expense_id) {
            throw ValidationException::withMessages(['receipt_id' => 'This receipt is already attached to an expense.']);
        }
        if (! in_array($receipt->mime_type, ReceiptService::ALLOWED_MIME_TYPES, true)) {
            throw ValidationException::withMessages(['receipt_id' => 'This file type cannot be scanned.']);
        }

        return $receipt;
    }

    private function assertRateLimit(Trip $trip, User $actor): void
    {
        $perMinute = max(1, (int) config('goasplit.ocr.rate_per_minute', 6));
        $perDay = max(1, (int) config('goasplit.ocr.daily_limit', 100));

        $userMinute = OcrScan::where('user_id', $actor->id)
            ->where('created_at', '>=', now()->subMinute())
            ->count();
        if ($userMinute >= $perMinute) {
            throw new OcrException('rate_limited', 'You are scanning receipts too quickly. Wait a minute and try again.', 429);
        }

        $userDay = OcrScan::where('user_id', $actor->id)
            ->where('created_at', '>=', now()->startOfDay())
            ->count();
        if ($userDay >= $perDay) {
            throw new OcrException('user_daily_limit', 'You have reached the daily receipt scan limit. Enter the amount manually.', 429);
        }

        $platformDay = OcrScan::where('created_at', '>=', now()->startOfDay())->count();
        if ($platformDay >= $perDay * max(1, (int) config('goasplit.ocr.platform_daily_multiplier', 20))) {
            throw new OcrException('quota_exceeded', 'The scanning quota has been reached. Enter the amount manually for now.', 429);
        }
    }
}
