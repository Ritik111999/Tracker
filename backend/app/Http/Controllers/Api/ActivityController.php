<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ActivityResource;
use App\Models\Trip;
use App\Services\TripAccessService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ActivityController extends Controller
{
    public function __construct(private TripAccessService $access) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'action' => ['nullable', 'string', 'max:60'],
            'expense_id' => ['nullable', 'integer'],
            'actor_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = $trip->activityLogs()
            ->with('actor:id,name')
            ->latest('created_at')
            ->latest('id');

        if (! empty($data['action'])) {
            $query->where('action', 'like', $data['action'].'%');
        }
        if (! empty($data['expense_id'])) {
            $query->where('expense_id', (int) $data['expense_id']);
        }
        if (! empty($data['actor_id'])) {
            $query->where('actor_user_id', (int) $data['actor_id']);
        }

        return ActivityResource::collection($query->paginate($data['per_page'] ?? 50));
    }
}
