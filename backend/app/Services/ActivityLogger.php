<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\Trip;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;

class ActivityLogger
{
    /**
     * Append-only audit trail. Never update or delete these rows.
     */
    public function log(
        Trip $trip,
        ?User $actor,
        string $action,
        ?Model $subject = null,
        array $meta = [],
        ?int $expenseId = null,
    ): ActivityLog {
        return ActivityLog::create([
            'trip_id' => $trip->id,
            'actor_user_id' => $actor?->id,
            'action' => $action,
            'subject_type' => $subject ? $subject::class : null,
            'subject_id' => $subject?->getKey(),
            'expense_id' => $expenseId,
            'meta' => $this->sanitize($meta),
        ]);
    }

    private function sanitize(array $meta): array
    {
        $blocked = ['password', 'token', 'api_key', 'ocr_text', 'upi_pin', 'otp', 'authorization'];

        array_walk_recursive($meta, function (&$value, $key) use ($blocked) {
            if (in_array(strtolower((string) $key), $blocked, true)) {
                $value = '[redacted]';
            }
        });

        return $meta;
    }
}
