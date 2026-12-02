<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\DevicePushSubscription;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;

class NotificationController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $data = $request->validate([
            'unread' => ['nullable', 'boolean'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $request->user()->notifications()->latest();
        if ($request->boolean('unread')) {
            $query->whereNull('read_at');
        }

        $notifications = $query->paginate($data['per_page'] ?? 30);

        return response()->json([
            'notifications' => collect($notifications->items())->map(fn (DatabaseNotification $notification) => $this->payload($notification)),
            'meta' => [
                'current_page' => $notifications->currentPage(),
                'last_page' => $notifications->lastPage(),
                'per_page' => $notifications->perPage(),
                'total' => $notifications->total(),
                'unread_count' => $request->user()->unreadNotifications()->count(),
            ],
        ]);
    }

    public function unreadCount(Request $request): JsonResponse
    {
        return response()->json([
            'unread_count' => $request->user()->unreadNotifications()->count(),
        ]);
    }

    public function markRead(Request $request, string $notification): JsonResponse
    {
        $row = $request->user()->notifications()->whereKey($notification)->first();
        if (! $row) {
            abort(404);
        }
        if (! $row->read_at) {
            $row->markAsRead();
        }

        return response()->json(['notification' => $this->payload($row->refresh())]);
    }

    public function markAllRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return response()->json(['message' => 'All notifications marked as read.']);
    }

    public function destroy(Request $request, string $notification): JsonResponse
    {
        $row = $request->user()->notifications()->whereKey($notification)->first();
        if (! $row) {
            abort(404);
        }
        $row->delete();

        return response()->json(['message' => 'Notification deleted.']);
    }

    public function storeDevice(Request $request): JsonResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string', 'max:512'],
            'platform' => ['required', 'in:ios,android,web'],
            'device_name' => ['sometimes', 'nullable', 'string', 'max:120'],
        ]);

        $subscription = DevicePushSubscription::updateOrCreate(
            ['token' => $data['token']],
            [
                'user_id' => $request->user()->id,
                'platform' => $data['platform'],
                'device_name' => $data['device_name'] ?? null,
                'last_used_at' => now(),
            ]
        );

        return response()->json([
            'device' => [
                'id' => $subscription->id,
                'platform' => $subscription->platform,
                'device_name' => $subscription->device_name,
            ],
        ], $subscription->wasRecentlyCreated ? 201 : 200);
    }

    public function destroyDevice(Request $request, DevicePushSubscription $device): JsonResponse
    {
        if ($device->user_id !== $request->user()->id) {
            abort(404);
        }
        $device->delete();

        return response()->json(['message' => 'Device unregistered.']);
    }

    private function payload(DatabaseNotification $notification): array
    {
        $data = $notification->data ?? [];

        return [
            'id' => $notification->id,
            'type' => $data['type'] ?? $notification->type,
            'title' => $data['title'] ?? null,
            'body' => $data['body'] ?? null,
            'data' => collect($data)->except(['title', 'body', 'created_at'])->all(),
            'read_at' => $notification->read_at?->toIso8601String(),
            'created_at' => $notification->created_at?->toIso8601String(),
        ];
    }
}
