<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseResource;
use App\Models\ActivityLog;
use App\Models\Expense;
use App\Models\Trip;
use App\Services\ExpenseService;
use App\Services\TripAccessService;
use App\Services\TripService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Validation\Rule;

class ExpenseController extends Controller
{
    public function __construct(
        private ExpenseService $expenses,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'status' => ['nullable', Rule::in([Expense::STATUS_RECORDED, Expense::STATUS_DRAFT, 'all'])],
            'category_id' => ['nullable', 'integer'],
            'member_id' => ['nullable', 'integer'],
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'q' => ['nullable', 'string', 'max:100'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = Expense::query()
            ->where('trip_id', $trip->id)
            ->with(['category:id,name,color,icon', 'payers.member.user', 'splits.member.user', 'receipts', 'refunds'])
            ->withCount('comments');

        if (($data['status'] ?? Expense::STATUS_RECORDED) !== 'all') {
            $query->where('status', $data['status'] ?? Expense::STATUS_RECORDED);
        }
        if (! empty($data['category_id'])) {
            $query->where('category_id', (int) $data['category_id']);
        }
        if (! empty($data['member_id'])) {
            $memberId = (int) $data['member_id'];
            $query->where(function ($inner) use ($memberId) {
                $inner->whereHas('payers', fn ($q) => $q->where('member_id', $memberId))
                    ->orWhereHas('splits', fn ($q) => $q->where('member_id', $memberId));
            });
        }
        if (! empty($data['from'])) {
            $query->where('transaction_date', '>=', $data['from']);
        }
        if (! empty($data['to'])) {
            $query->where('transaction_date', '<=', $data['to']);
        }
        if (! empty($data['q'])) {
            $term = '%'.$data['q'].'%';
            $query->where(function ($inner) use ($term) {
                $inner->where('title', 'like', $term)
                    ->orWhere('merchant_name', 'like', $term)
                    ->orWhere('notes', 'like', $term);
            });
        }

        return ExpenseResource::collection(
            $query->orderByDesc('transaction_date')->orderByDesc('id')->paginate($data['per_page'] ?? 30)
        );
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $this->validatedPayload($request, creating: true);
        $expense = $this->expenses->create($trip, $request->user(), $data);

        return (new ExpenseResource($expense))
            ->response()
            ->setStatusCode($expense->wasRecentlyCreated ? 201 : 200);
    }

    public function preview(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $data = $this->validatedPayload($request, creating: true);
        $preview = $this->expenses->preview($trip, $request->user(), $data);

        return response()->json($preview);
    }

    public function show(Request $request, Trip $trip, Expense $expense): ExpenseResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $expense);

        return new ExpenseResource($this->loadExpense($expense));
    }

    public function update(Request $request, Trip $trip, Expense $expense): ExpenseResource
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $expense);
        $this->assertCanModify($member, $expense);

        $data = $this->validatedPayload($request, creating: false);
        if ($request->filled('version')) {
            $data['version'] = (int) $request->input('version');
        }

        return new ExpenseResource(
            $this->expenses->update($trip, $expense, $request->user(), $data)
        );
    }

    public function destroy(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $expense);
        $this->assertCanModify($member, $expense);

        $this->expenses->delete($trip, $expense, $request->user());

        return response()->json(['message' => 'Expense deleted. The change is kept in the trip activity log.']);
    }

    public function restore(Request $request, Trip $trip, int $expenseId): ExpenseResource
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $expense = Expense::withTrashed()->where('trip_id', $trip->id)->findOrFail($expenseId);
        $this->assertCanModify($member, $expense);

        return new ExpenseResource($this->expenses->restore($trip, $expense, $request->user()));
    }

    public function duplicate(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $expense);

        $data = $request->validate([
            'transaction_date' => ['nullable', 'date_format:Y-m-d'],
        ]);

        $copy = $this->expenses->duplicate($trip, $expense, $request->user(), $data['transaction_date'] ?? null);

        return (new ExpenseResource($copy))->response()->setStatusCode(201);
    }

    public function activity(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $expense);

        $logs = ActivityLog::query()
            ->where('trip_id', $trip->id)
            ->where(function ($query) use ($expense) {
                $query->where('expense_id', $expense->id)
                    ->orWhere(fn ($inner) => $inner->where('subject_type', Expense::class)->where('subject_id', $expense->id));
            })
            ->with('actor:id,name')
            ->latest('created_at')
            ->limit(100)
            ->get()
            ->map(fn (ActivityLog $log) => [
                'id' => $log->id,
                'action' => $log->action,
                'actor' => $log->actor?->only(['id', 'name']),
                'meta' => $log->meta ?? [],
                'created_at' => $log->created_at?->toIso8601String(),
            ]);

        return response()->json(['activity' => $logs]);
    }

    private function validatedPayload(Request $request, bool $creating): array
    {
        $presence = $creating ? 'required' : 'sometimes';

        $rules = [
            'title' => [$presence, 'string', 'max:160'],
            'description' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'category_id' => ['sometimes', 'nullable', 'integer'],
            'subcategory_id' => ['sometimes', 'nullable', 'integer'],
            'merchant_name' => ['sometimes', 'nullable', 'string', 'max:160'],
            'location_name' => ['sometimes', 'nullable', 'string', 'max:160'],
            'latitude' => ['sometimes', 'nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['sometimes', 'nullable', 'numeric', 'between:-180,180'],
            'amount_minor' => [$creating ? 'required_without:amount' : 'sometimes', 'integer', 'min:1'],
            'amount' => [$creating ? 'required_without:amount_minor' : 'sometimes', 'numeric', 'min:0.01'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'exchange_rate' => ['sometimes', 'numeric', 'gt:0'],
            'exchange_rate_scaled' => ['sometimes', 'integer', 'min:1'],
            'exchange_rate_source' => ['sometimes', 'nullable', 'string', 'max:60'],
            'exchange_rate_at' => ['sometimes', 'nullable', 'date'],
            'transaction_date' => [$presence, 'date_format:Y-m-d'],
            'transaction_time' => ['sometimes', 'nullable', 'date_format:H:i'],
            'payment_method' => ['sometimes', Rule::in(config('goasplit.payment_methods'))],
            'split_method' => [$presence, Rule::in(Expense::METHODS)],
            'participants' => ['sometimes', 'array', 'min:1'],
            'participants.*.member_id' => ['required', 'integer'],
            'participants.*.amount_minor' => ['sometimes', 'integer', 'min:0'],
            'participants.*.percentage' => ['sometimes', 'numeric', 'min:0'],
            'participants.*.shares' => ['sometimes', 'integer', 'min:0'],
            'participants.*.adjustment_minor' => ['sometimes', 'integer'],
            'payers' => ['sometimes', 'array', 'min:1'],
            'payers.*.payer_type' => ['sometimes', Rule::in(['member', 'fund'])],
            'payers.*.member_id' => ['sometimes', 'nullable', 'integer'],
            'payers.*.amount_minor' => ['required', 'integer', 'min:1'],
            'payers.*.fund' => ['sometimes', 'boolean'],
            'items' => ['sometimes', 'array'],
            'items.*.name' => ['required', 'string', 'max:160'],
            'items.*.quantity' => ['sometimes', 'numeric', 'gt:0'],
            'items.*.unit_price_minor' => ['required_without:items.*.line_total_minor', 'integer', 'min:0'],
            'items.*.line_total_minor' => ['sometimes', 'integer', 'min:0'],
            'items.*.discount_minor' => ['sometimes', 'integer', 'min:0'],
            'items.*.split_method' => ['sometimes', Rule::in(Expense::METHODS)],
            'items.*.members' => ['sometimes', 'array'],
            'items.*.members.*.member_id' => ['required', 'integer'],
            'items.*.members.*.amount_minor' => ['sometimes', 'integer', 'min:0'],
            'items.*.members.*.weight' => ['sometimes', 'numeric', 'min:0'],
            'additional_charges' => ['sometimes', 'array'],
            'subtotal_minor' => ['sometimes', 'nullable', 'integer', 'min:0'],
            'cgst_minor' => ['sometimes', 'integer', 'min:0'],
            'sgst_minor' => ['sometimes', 'integer', 'min:0'],
            'igst_minor' => ['sometimes', 'integer', 'min:0'],
            'service_charge_minor' => ['sometimes', 'integer', 'min:0'],
            'delivery_charge_minor' => ['sometimes', 'integer', 'min:0'],
            'tip_minor' => ['sometimes', 'integer', 'min:0'],
            'discount_minor' => ['sometimes', 'integer', 'min:0'],
            'round_off_minor' => ['sometimes', 'integer'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'tags' => ['sometimes', 'nullable', 'array', 'max:20'],
            'tags.*' => ['string', 'max:40'],
            'status' => ['sometimes', Rule::in([Expense::STATUS_DRAFT, Expense::STATUS_RECORDED])],
            'source' => ['sometimes', 'string', 'max:20'],
            'invoice_number' => ['sometimes', 'nullable', 'string', 'max:80'],
            'client_uuid' => ['sometimes', 'nullable', 'uuid'],
            'duplicate_of_id' => ['sometimes', 'nullable', 'integer'],
            'receipt_ids' => ['sometimes', 'array', 'max:10'],
            'receipt_ids.*' => ['integer'],
            'allow_duplicate' => ['sometimes', 'boolean'],
            'version' => ['sometimes', 'integer', 'min:1'],
            'recurring_expense_id' => ['sometimes', 'nullable', 'integer'],
        ];

        return $request->validate($rules);
    }

    private function loadExpense(Expense $expense): Expense
    {
        return $expense->load([
            'category:id,name,color,icon',
            'payers.member.user',
            'splits.member.user',
            'items.members',
            'receipts',
            'refunds',
            'comments.user',
            'creator:id,name',
            'updater:id,name',
        ]);
    }

    private function assertBelongs(Trip $trip, Expense $expense): void
    {
        if ($expense->trip_id !== $trip->id) {
            abort(404);
        }
    }

    private function assertCanModify($member, Expense $expense): void
    {
        if ($expense->created_by !== $member->user_id && ! $member->isAdmin()) {
            abort(403, 'Only the member who recorded this expense or a trip admin can change it.');
        }
    }
}
