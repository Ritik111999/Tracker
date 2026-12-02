<?php

namespace App\Services;

use App\Exceptions\OcrException;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;

class OcrSpaceService
{
    public function isConfigured(): bool
    {
        $key = (string) config('goasplit.ocr.api_key');

        return (bool) config('goasplit.ocr.enabled') && $key !== '' && ! str_starts_with($key, 'your_');
    }

    /**
     * Send a receipt to OCR.space. The API key is sent in the header and never
     * returned to the client or written to logs.
     *
     * @return array{success: bool, partial: bool, text: string, overlay: ?array, http_status: int, exit_code: ?int, file_exit_code: ?int, error_code: ?string, error_message: ?string}
     */
    public function scan(string $absolutePath, string $mimeType, string $originalName): array
    {
        if (! $this->isConfigured()) {
            throw new OcrException('not_configured', 'Receipt scanning is not configured. Enter the amount manually or ask an administrator to configure OCR.space.', 503);
        }
        if (! is_readable($absolutePath)) {
            throw new OcrException('file_unreadable', 'The receipt file could not be read.', 422);
        }

        $allowed = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
        if (! in_array($mimeType, $allowed, true)) {
            throw new OcrException('unsupported_file', 'Unsupported receipt format. Use JPG, PNG, WebP or PDF.', 415);
        }
        $maxBytes = config('goasplit.ocr.max_size_mb', 10) * 1024 * 1024;
        if (filesize($absolutePath) > $maxBytes) {
            throw new OcrException('file_too_large', 'The receipt is larger than the configured OCR limit.', 413);
        }

        try {
            $response = Http::withHeaders(['apikey' => (string) config('goasplit.ocr.api_key')])
                ->timeout((int) config('goasplit.ocr.timeout', 30))
                ->retry(2, 700, throw: false)
                ->attach('file', fopen($absolutePath, 'r'), $originalName, ['Content-Type' => $mimeType])
                ->post((string) config('goasplit.ocr.api_url'), [
                    'language' => 'eng',
                    'OCREngine' => (int) config('goasplit.ocr.engine', 2),
                    'isTable' => 'true',
                    'scale' => 'true',
                    'detectOrientation' => 'true',
                    'isOverlayRequired' => 'true',
                ]);
        } catch (ConnectionException $exception) {
            report($exception);

            throw new OcrException('network_error', 'Could not reach the receipt scanning service. Try again or enter the amount manually.', 504);
        } catch (\Throwable $exception) {
            report($exception);

            throw new OcrException('provider_error', 'Receipt scanning failed. You can enter the amount manually.', 502);
        }

        return $this->normaliseResponse($response);
    }

    private function normaliseResponse(Response $response): array
    {
        $status = $response->status();

        if (in_array($status, [401, 403], true)) {
            return $this->failure('invalid_api_key', 'The receipt scanning service rejected its credentials.', $status);
        }
        if ($status === 429) {
            return $this->failure('quota_exceeded', 'Receipt scanning quota has been reached. Enter the amount manually for now.', $status);
        }
        if ($status === 413) {
            return $this->failure('file_too_large', 'The receipt is too large for the scanning service.', $status);
        }
        if ($status === 415) {
            return $this->failure('unsupported_file', 'The scanning service does not support this file.', $status);
        }
        if ($status >= 500) {
            return $this->failure('provider_error', 'The receipt scanning service is temporarily unavailable.', $status);
        }
        if (! $response->successful()) {
            return $this->failure('provider_error', 'Receipt scanning failed.', $status);
        }

        $json = $response->json();
        if (! is_array($json)) {
            return $this->failure('invalid_response', 'The scanning service returned an unreadable response.', $status);
        }

        $exitCode = isset($json['OCRExitCode']) ? (int) $json['OCRExitCode'] : null;
        $errored = filter_var($json['IsErroredOnProcessing'] ?? false, FILTER_VALIDATE_BOOL);
        $errorMessage = $this->flattenMessages($json['ErrorMessage'] ?? $json['ErrorDetails'] ?? null);

        if ($errored && $this->isQuotaMessage($errorMessage)) {
            return $this->failure('quota_exceeded', 'Receipt scanning quota has been reached.', $status, $exitCode);
        }
        if ($errored && str_contains(strtolower($errorMessage), 'api key')) {
            return $this->failure('invalid_api_key', 'The receipt scanning service rejected its credentials.', $status, $exitCode);
        }

        $parsed = $json['ParsedResults'] ?? [];
        $texts = [];
        $overlay = null;
        if (is_array($parsed)) {
            foreach ($parsed as $index => $result) {
                if (! is_array($result)) {
                    continue;
                }
                $fileExit = isset($result['FileParseExitCode']) ? (int) $result['FileParseExitCode'] : null;
                $parsedText = trim((string) ($result['ParsedText'] ?? ''));
                if ($parsedText !== '') {
                    $texts[] = $parsedText;
                }
                if ($index === 0 && ! empty($result['TextOverlay'])) {
                    $overlay = $result['TextOverlay'];
                }
            }
        }

        $text = trim(implode("\n", $texts));
        $fileExit = isset($parsed[0]['FileParseExitCode']) ? (int) $parsed[0]['FileParseExitCode'] : null;

        if ($errored && $text === '') {
            return $this->failure('provider_error', $errorMessage ?: 'The scanning service could not process this receipt.', $status, $exitCode, $fileExit);
        }
        if ($text === '') {
            return $this->failure('no_text', 'No readable text was found. Try a clearer photo or enter the amount manually.', $status, $exitCode, $fileExit);
        }

        $partial = $exitCode === 2 || $fileExit === 3 || $errored || $errorMessage !== '';

        return [
            'success' => true,
            'partial' => $partial,
            'text' => $text,
            'overlay' => $overlay,
            'http_status' => $status,
            'exit_code' => $exitCode,
            'file_exit_code' => $fileExit,
            'error_code' => null,
            'error_message' => $errorMessage !== '' ? $errorMessage : null,
        ];
    }

    private function failure(string $code, string $message, int $status, ?int $exitCode = null, ?int $fileExit = null): array
    {
        return [
            'success' => false,
            'partial' => false,
            'text' => '',
            'overlay' => null,
            'http_status' => $status,
            'exit_code' => $exitCode,
            'file_exit_code' => $fileExit,
            'error_code' => $code,
            'error_message' => $message,
        ];
    }

    private function flattenMessages(mixed $messages): string
    {
        if (is_string($messages)) {
            return trim($messages);
        }
        if (is_array($messages)) {
            return trim(implode(' ', array_map(function ($message) {
                return is_string($message) ? $message : (is_array($message) ? implode(' ', array_map('strval', $message)) : '');
            }, $messages)));
        }

        return '';
    }

    private function isQuotaMessage(string $message): bool
    {
        $lower = strtolower($message);

        return str_contains($lower, 'quota')
            || str_contains($lower, 'limit reached')
            || str_contains($lower, 'too many requests')
            || str_contains($lower, 'rate limit');
    }
}
