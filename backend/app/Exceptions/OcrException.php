<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OcrException extends Exception
{
    public function __construct(
        public string $errorCode,
        string $message,
        public int $httpStatus = 422,
    ) {
        parent::__construct($message);
    }

    public function render(Request $request): JsonResponse
    {
        return response()->json([
            'message' => $this->getMessage(),
            'code' => $this->errorCode,
            'ocr_available' => $this->errorCode !== 'not_configured',
        ], $this->httpStatus);
    }
}
