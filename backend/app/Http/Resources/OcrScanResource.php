<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class OcrScanResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'uuid' => $this->uuid,
            'trip_id' => $this->trip_id,
            'receipt_id' => $this->receipt_id,
            'status' => $this->status,
            'provider' => $this->provider,
            'engine' => (int) $this->engine,
            'language' => $this->language,
            'confidence' => $this->confidence !== null ? (float) $this->confidence : null,
            'parsed' => $this->parsed,
            'candidates' => $this->candidates ?? [],
            'text_overlay' => $this->when($request->boolean('include_overlay'), fn () => $this->text_overlay),
            'extracted_text' => $this->when($request->boolean('include_text'), fn () => $this->extracted_text),
            'error_code' => $this->error_code,
            'error_message' => $this->error_message,
            'cached_from_scan_id' => $this->cached_from_scan_id,
            'cached' => $this->cached_from_scan_id !== null,
            'attempts' => (int) $this->attempts,
            'started_at' => $this->started_at?->toIso8601String(),
            'completed_at' => $this->completed_at?->toIso8601String(),
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
