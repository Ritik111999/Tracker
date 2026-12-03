<?php

namespace App\Jobs;

use App\Exceptions\OcrException;
use App\Models\OcrScan;
use App\Services\OcrScanService;
use App\Services\OcrSpaceService;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Storage;
use Throwable;

class ProcessOcrScan implements ShouldQueue
{
    use Queueable;

    public int $tries = 3;

    public int $timeout = 90;

    public function __construct(public int $scanId) {}

    public function handle(OcrScanService $scans, OcrSpaceService $ocr): void
    {
        $scan = OcrScan::with(['trip', 'receipt'])->find($this->scanId);

        if (! $scan || $scan->status === OcrScan::STATUS_COMPLETED) {
            return;
        }

        if (! $scans->markProcessing($scan)) {
            return;
        }

        $scan->refresh();
        $tempPath = null;

        try {
            $diskName = $scan->receipt?->disk ?: (string) config('filesystems.private_disk', 'local');
            $disk = Storage::disk($diskName);
            $driver = (string) config("filesystems.disks.{$diskName}.driver", 'local');

            if ($driver === 'local') {
                $path = $disk->path($scan->file_path);
            } else {
                if (! $disk->exists($scan->file_path)) {
                    throw new OcrException('file_unreadable', 'The stored receipt file could not be read.', 422);
                }

                $contents = $disk->get($scan->file_path);
                if ($contents === null) {
                    throw new OcrException('file_unreadable', 'The stored receipt file could not be read.', 422);
                }

                $extension = pathinfo($scan->original_name ?: $scan->file_path, PATHINFO_EXTENSION);
                $tempPath = sys_get_temp_dir().'/tracker_ocr_'.uniqid('', true).($extension ? '.'.$extension : '');
                if (file_put_contents($tempPath, $contents) === false) {
                    throw new OcrException('file_unreadable', 'The stored receipt file could not be read.', 422);
                }
                $path = $tempPath;
            }

            if (! is_readable($path)) {
                throw new OcrException('file_unreadable', 'The stored receipt file could not be read.', 422);
            }

            $result = $ocr->scan($path, $scan->mime_type, $scan->original_name);
            $scans->storeResult($scan, $result);
        } catch (OcrException $exception) {
            $scans->storeFailure($scan, $exception);

            if (in_array($exception->errorCode, ['network_error', 'provider_error'], true)) {
                throw $exception;
            }
        } catch (Throwable $exception) {
            report($exception);
            $scans->storeFailure($scan, new OcrException(
                'processing_error',
                'Receipt scanning failed unexpectedly. Enter the amount manually.',
                500
            ));

            throw $exception;
        } finally {
            if ($tempPath && is_file($tempPath)) {
                @unlink($tempPath);
            }
        }
    }

    /** @return array<int, int> */
    public function backoff(): array
    {
        return [5, 25];
    }

    public function failed(?Throwable $exception): void
    {
        $scan = OcrScan::find($this->scanId);
        if (! $scan || $scan->status === OcrScan::STATUS_COMPLETED) {
            return;
        }

        Log::warning('OCR scan permanently failed', [
            'scan_id' => $this->scanId,
            'error' => $exception?->getMessage(),
        ]);

        $scan->update([
            'status' => OcrScan::STATUS_FAILED,
            'error_code' => $scan->error_code ?: 'processing_error',
            'error_message' => $scan->error_message
                ?: 'Receipt scanning failed. You can retry or enter the amount manually.',
            'completed_at' => now(),
        ]);
    }
}
