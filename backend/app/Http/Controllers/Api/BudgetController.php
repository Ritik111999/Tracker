<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\BudgetResource;
use App\Models\Budget;
use App\Models\Trip;
use App\Services\BudgetService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class BudgetController extends Controller
{
    public function __construct(
        private BudgetService $budgets,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $budgets = $trip->budgets()
            ->with(['category:id,name,color', 'member:id,display_name'])
            ->orderBy('scope')
            ->orderBy('id')
            ->get();

        return response()->json([
            'budgets' => BudgetResource::collection($budgets),
            'summary' => $this->budgets->summary($trip, $request->user()),
        ]);
    }

    public function upsert(Request $request, Trip $trip): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'scope' => ['required', Rule::in([
                Budget::SCOPE_TRIP, Budget::SCOPE_CATEGORY,
                Budget::SCOPE_PERSONAL, Budget::SCOPE_DAILY,
            ])],
            'category_id' => ['required_if:scope,category', 'nullable', 'integer'],
            'member_id' => ['required_if:scope,personal', 'nullable', 'integer'],
            'amount_minor' => ['required', 'integer', 'min:1'],
            'alert_thresholds' => ['sometimes', 'array'],
            'alert_thresholds.*' => ['integer', Rule::in([50, 75, 90, 100])],
        ]);

        if ($data['scope'] !== Budget::SCOPE_PERSONAL && ! $member->isAdmin()) {
            abort(403, 'Only trip admins can set group, category or daily budgets.');
        }
        if ($data['scope'] === Budget::SCOPE_PERSONAL
            && isset($data['member_id'])
            && (int) $data['member_id'] !== $member->id
            && ! $member->isAdmin()) {
            abort(403, 'You can only set your own personal budget.');
        }

        $budget = $this->budgets->upsert($trip, $request->user(), $data);

        return (new BudgetResource($budget->load(['category:id,name,color', 'member:id,display_name'])))
            ->response()
            ->setStatusCode($budget->wasRecentlyCreated ? 201 : 200);
    }

    public function destroy(Request $request, Trip $trip, Budget $budget): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        if ($budget->trip_id !== $trip->id) {
            abort(404);
        }
        if (! $member->isAdmin() && $budget->member_id !== $member->id) {
            abort(403, 'Only a trip admin can delete this budget.');
        }

        $budget->delete();

        return response()->json(['message' => 'Budget removed.']);
    }
}
