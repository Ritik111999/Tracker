<?php

namespace App\Http\Middleware;

use App\Models\IdempotencyKey;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * Replays the stored response for repeated unsafe requests that carry the same
 * Idempotency-Key header. The key is scoped per user and request fingerprint.
 */
class EnsureIdempotency
{
    public function handle(Request $request, Closure $next): Response
    {
        if (! in_array($request->method(), ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
            return $next($request);
        }

        $key = trim((string) $request->header('Idempotency-Key', ''));
        if ($key === '') {
            return $next($request);
        }
        if (strlen($key) > 191) {
            return new JsonResponse(['message' => 'The Idempotency-Key header is too long.'], 422);
        }

        $user = $request->user('sanctum') ?? $request->user();
        if (! $user) {
            return $next($request);
        }

        $route = $request->route()?->getName() ?: $request->path();
        $hash = hash('sha256', implode('|', [
            strtoupper($request->method()),
            $request->path(),
            (string) $request->getContent(),
        ]));

        $record = IdempotencyKey::where('user_id', $user->id)->where('key', $key)->first();

        if ($record) {
            if (! hash_equals($record->request_hash, $hash)) {
                return new JsonResponse([
                    'message' => 'This Idempotency-Key was already used for a different request.',
                    'code' => 'idempotency_key_reused',
                ], 409);
            }

            if ($record->status_code !== null && $record->response !== null) {
                return new JsonResponse($record->response, $record->status_code, [
                    'Idempotency-Replayed' => 'true',
                ]);
            }

            if ($record->locked_at && $record->locked_at->gt(now()->subSeconds(60))) {
                return new JsonResponse([
                    'message' => 'The original request is still being processed. Retry shortly.',
                    'code' => 'idempotency_in_progress',
                ], 409);
            }

            $record->update([
                'route' => mb_substr((string) $route, 0, 191),
                'request_hash' => $hash,
                'status_code' => null,
                'response' => null,
                'locked_at' => now(),
            ]);
        } else {
            try {
                $record = IdempotencyKey::create([
                    'user_id' => $user->id,
                    'key' => $key,
                    'route' => mb_substr((string) $route, 0, 191),
                    'request_hash' => $hash,
                    'locked_at' => now(),
                ]);
            } catch (QueryException) {
                return new JsonResponse([
                    'message' => 'The original request is still being processed. Retry shortly.',
                    'code' => 'idempotency_in_progress',
                ], 409);
            }
        }

        try {
            $response = $next($request);
        } catch (Throwable $exception) {
            $record->delete();
            throw $exception;
        }

        $contentType = (string) $response->headers->get('Content-Type', '');
        if ($response->getStatusCode() < 500 && str_contains($contentType, 'json')) {
            $payload = json_decode((string) $response->getContent(), true);
            if (is_array($payload)) {
                $record->update([
                    'status_code' => $response->getStatusCode(),
                    'response' => $payload,
                    'locked_at' => null,
                ]);

                return $response;
            }
        }

        $record->delete();

        return $response;
    }
}
