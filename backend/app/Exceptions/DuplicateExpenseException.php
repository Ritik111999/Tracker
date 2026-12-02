<?php

namespace App\Exceptions;

use Exception;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DuplicateExpenseException extends Exception
{
    public function __construct(public array $duplicates)
    {
        parent::__construct('A possible duplicate expense was found.');
    }

    public function render(Request $request): JsonResponse
    {
        return response()->json([
            'message' => 'A possible duplicate expense was found. Confirm to record it anyway.',
            'code' => 'duplicate_expense',
            'duplicates' => $this->duplicates,
        ], 409);
    }
}
