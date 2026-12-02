<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseResource;
use App\Http\Resources\RecurringExpenseResource;
use App\Models\RecurringExpense;
use App\Models\Trip;
use App\Services\ExpenseService;
use App\Services\RecurringExpenseService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class RecurringExpenseController extends Controller
{
    public function __construct(
        private RecurringExpenseService $recurring,
        private ExpenseService $expenses,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        return RecurringExpenseResource::collection(
            RecurringExpense::where('trip_id', $trip->id)->latest('id')->get()
        );
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $this->validated($request);
        $this->validatePayload($trip, $request, $data);
        $recurring = $this->recurring->create($trip, $request->user(), $data);

        return (new RecurringExpenseResource($recurring))->response()->setStatusCode(201);
    }

    public function update(Request $request, Trip $trip, RecurringExpense $recurring): RecurringExpenseResource
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $recurring);

        $data = $this->validated($request, updating: true);
        if (isset($data['payload'])) {
            $this->validatePayload($trip, $request, $data);
        }

        return new RecurringExpenseResource(
            $this->recurring->update($trip, $request->user(), $recurring, $data)
        );
    }

    public function destroy(Request $request, Trip $trip, RecurringExpense $recurring): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $recurring);

        $this->recurring->delete($trip, $request->user(), $recurring);

        return response()->json(['message' => 'Recurring expense stopped.']);
    }

    public function run(Request $request, Trip $trip, RecurringExpense $recurring): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $recurring);

        $data = $request->validate([
            'transaction_date' => ['sometimes', 'date_format:Y-m-d'],
        ]);

        $expense = $this->recurring->run($trip, $request->user(), $recurring, $data['transaction_date'] ?? null);

        return (new ExpenseResource($expense))->response()->setStatusCode(201);
    }

    private function validated(Request $request, bool $updating = false): array
    {
        $presence = $updating ? 'sometimes' : 'required';

        return $request->validate([
            'title' => [$presence, 'string', 'max:160'],
            'payload' => [$presence, 'array'],
            'frequency' => ['sometimes', Rule::in(['daily', 'weekly', 'monthly', 'yearly'])],
            'interval' => ['sometimes', 'integer', 'min:1', 'max:60'],
            'next_run_at' => [$updating ? 'sometimes' : 'required', 'date'],
            'ends_on' => ['sometimes', 'nullable', 'date_format:Y-m-d'],
            'is_active' => ['sometimes', 'boolean'],
        ]);
    }

    private function validatePayload(Trip $trip, Request $request, array $data): void
    {
        $payload = $data['payload'];
        $payload['transaction_date'] ??= now($trip->timezone)->toDateString();
        if (empty($payload['split_method'])) {
            $payload['split_method'] = 'equal';
        }
        if (empty($payload['participants'])) {
            unset($payload['participants']);
        }
        if (empty($payload['payers'])) {
            unset($payload['payers']);
        }

        $this->expenses->preview($trip, $request->user(), $payload);
    }

    private function assertBelongs(Trip $trip, RecurringExpense $recurring): void
    {
        if ($recurring->trip_id !== $trip->id) {
            abort(404);
        }
    }
}
