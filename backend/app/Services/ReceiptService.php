<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\Receipt;
use App\Models\Trip;
use App\Models\TripMember;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReceiptService
{
    public const ALLOWED_MIME_TYPES = [
        'image/jpeg',
        'image/png',
        'image/webp',
        'application/pdf',
    ];

    public function __construct(private ActivityLogger $activity) {}

    public function store(Trip $trip, User $actor, UploadedFile $file, ?Expense $expense = null): Receipt
    {
        $this->validateFile($file);

        if ($expense && $expense->trip_id !== $trip->id) {
            abort(404);
        }

        $mime = (string) $file->getMimeType();
        $extension = match ($mime) {
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
            'application/pdf' => 'pdf',
            default => throw ValidationException::withMessages(['file' => 'Unsupported receipt format.']),
        };

        $hash = hash_file('sha256', $file->getRealPath());
        $path = sprintf('receipts/%s/%s.%s', $trip->uuid, (string) \Illuminate\Support\Str::uuid(), $extension);

        $disk = (string) config('filesystems.private_disk', 'local');
        Storage::disk($disk)->put($path, file_get_contents($file->getRealPath()), 'private');
        [$width, $height] = $this->dimensions($file->getRealPath(), $mime);

        $receipt = Receipt::create([
            'trip_id' => $trip->id,
            'expense_id' => $expense?->id,
            'uploaded_by' => $actor->id,
            'disk' => $disk,
            'path' => $path,
            'original_name' => mb_substr($file->getClientOriginalName(), 0, 255),
            'mime_type' => $mime,
            'size_bytes' => $file->getSize(),
            'sha256' => $hash,
            'width' => $width,
            'height' => $height,
        ]);

        $this->activity->log(
            $trip,
            $actor,
            'receipt.uploaded',
            $receipt,
            ['expense_id' => $expense?->id, 'size_bytes' => $receipt->size_bytes],
            $expense?->id
        );

        return $receipt;
    }

    public function assertViewable(Receipt $receipt, TripMember $member): void
    {
        if ($receipt->trip_id !== $member->trip_id) {
            abort(404);
        }
    }

    public function download(Receipt $receipt): StreamedResponse
    {
        $disk = Storage::disk($receipt->disk);
        if (! $disk->exists($receipt->path)) {
            abort(410, 'The receipt file is no longer available.');
        }

        return $disk->download($receipt->path, $receipt->original_name, [
            'Content-Type' => $receipt->mime_type,
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function delete(Trip $trip, Receipt $receipt, User $actor): void
    {
        if ($receipt->trip_id !== $trip->id) {
            abort(404);
        }

        $member = $trip->members()->where('user_id', $actor->id)->first();
        $isAdmin = $member?->isAdmin() ?? false;
        if ($receipt->uploaded_by !== $actor->id && ! $isAdmin) {
            abort(403, 'Only the uploader or a trip admin can delete this receipt.');
        }
        if ($receipt->expense_id && ! $isAdmin) {
            abort(403, 'A receipt attached to an expense can only be removed by a trip admin.');
        }

        Storage::disk($receipt->disk)->delete($receipt->path);
        $this->activity->log($trip, $actor, 'receipt.deleted', $receipt, [
            'expense_id' => $receipt->expense_id,
        ], $receipt->expense_id);
        $receipt->delete();
    }

    public function validateFile(UploadedFile $file): void
    {
        if (! $file->isValid()) {
            throw ValidationException::withMessages(['file' => 'The upload failed. Please try again.']);
        }

        $maxBytes = (int) config('goasplit.uploads.max_receipt_mb', 10) * 1024 * 1024;
        if ($file->getSize() > $maxBytes) {
            throw ValidationException::withMessages([
                'file' => 'The receipt must be smaller than '.config('goasplit.uploads.max_receipt_mb').' MB.',
            ]);
        }

        $mime = (string) $file->getMimeType();
        if (! in_array($mime, self::ALLOWED_MIME_TYPES, true)) {
            throw ValidationException::withMessages([
                'file' => 'Upload a JPG, PNG, WebP image or a PDF receipt.',
            ]);
        }

        if (str_starts_with($mime, 'image/')) {
            $info = @getimagesize($file->getRealPath());
            if ($info === false || ($info[0] ?? 0) < 50 || ($info[1] ?? 0) < 50) {
                throw ValidationException::withMessages(['file' => 'The image is not readable or is too small.']);
            }
        }
    }

    /** @return array{0: ?int, 1: ?int} */
    private function dimensions(string $path, string $mime): array
    {
        if (! str_starts_with($mime, 'image/')) {
            return [null, null];
        }

        $info = @getimagesize($path);

        return $info ? [(int) $info[0], (int) $info[1]] : [null, null];
    }
}
