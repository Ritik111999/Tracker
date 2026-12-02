<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\PersonalExpenseResource;
use App\Models\Category;
use App\Models\PersonalExpense;
use App\Models\Receipt;
use App\Models\Trip;
use App\Services\ExpenseService;
use App\Services\TripAccessService;
use App\Support\Money;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class PersonalExpenseController extends Controller
{
    public function __construct(
        private TripAccessService $access,
        private ExpenseService $sharedExpenses,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        $data = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'category_id' => ['nullable', 'integer'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:100'],
        ]);

        $query = PersonalExpense::query()
            ->where('trip_id', $trip->id)
            ->where('user_id', $request->user()->id)
            ->with('category:id,name,color,icon')
            ->latest('transaction_date')
            ->latest('id');

        if (! empty($data['from'])) {
            $query->where('transaction_date', '>=', $data['from']);
        }
        if (! empty($data['to'])) {
            $query->where('transaction_date', '<=', $data['to']);
        }
        if (! empty($data['category_id'])) {
            $query->where('category_id', (int) $data['category_id']);
        }

        return PersonalExpenseResource::collection($query->paginate($data['per_page'] ?? 30));
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $this->validated($request);
        $existing = ! empty($data['client_uuid'])
            ? PersonalExpense::where('trip_id', $trip->id)
                ->where('user_id', $request->user()->id)
                ->where('client_uuid', $data['client_uuid'])
                ->first()
            : null;
        if ($existing) {
            return (new PersonalExpenseResource($existing->load('category')))->response();
        }

        [$amount, $currency, $rateScaled, $base] = $this->amounts($trip, $data);
        $this->assertCategory($trip, $data['category_id'] ?? null);
        $receipt = $this->receipt($trip, $data['receipt_id'] ?? null);

        $expense = PersonalExpense::create([
            'trip_id' => $trip->id,
            'user_id' => $request->user()->id,
            'title' => trim($data['title']),
            'amount_minor' => $amount,
            'currency' => $currency,
            'exchange_rate_scaled' => $rateScaled,
            'base_amount_minor' => $base,
            'category_id' => $data['category_id'] ?? null,
            'merchant_name' => $data['merchant_name'] ?? null,
            'transaction_date' => $data['transaction_date'],
            'payment_method' => $data['payment_method'] ?? 'cash',
            'notes' => $data['notes'] ?? null,
            'receipt_id' => $receipt?->id,
            'client_uuid' => $data['client_uuid'] ?? null,
        ]);

        return (new PersonalExpenseResource($expense->load('category')))
            ->response()
            ->setStatusCode(201);
    }

    public function show(Request $request, Trip $trip, PersonalExpense $personalExpense): PersonalExpenseResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertOwned($trip, $personalExpense, $request->user()->id);

        return new PersonalExpenseResource($personalExpense->load('category'));
    }

    public function update(Request $request, Trip $trip, PersonalExpense $personalExpense): PersonalExpenseResource
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertOwned($trip, $personalExpense, $request->user()->id);

        $data = $this->validated($request, updating: true);
        $merged = array_merge($personalExpense->only([
            'title', 'amount_minor', 'currency', 'exchange_rate_scaled', 'category_id',
            'merchant_name', 'transaction_date', 'payment_method', 'notes', 'receipt_id',
        ]), $data);
        $merged['transaction_date'] = $data['transaction_date']
            ?? $personalExpense->transaction_date->toDateString();

        [$amount, $currency, $rateScaled, $base] = $this->amounts($trip, $merged);
        $this->assertCategory($trip, $merged['category_id'] ?? null);
        $receipt = $this->receipt($trip, $merged['receipt_id'] ?? null);

        $personalExpense->update([
            'title' => trim($merged['title']),
            'amount_minor' => $amount,
            'currency' => $currency,
            'exchange_rate_scaled' => $rateScaled,
            'base_amount_minor' => $base,
            'category_id' => $merged['category_id'] ?? null,
            'merchant_name' => $merged['merchant_name'] ?? null,
            'transaction_date' => $merged['transaction_date'],
            'payment_method' => $merged['payment_method'] ?? 'cash',
            'notes' => $merged['notes'] ?? null,
            'receipt_id' => $receipt?->id,
        ]);

        return new PersonalExpenseResource($personalExpense->refresh()->load('category'));
    }

    public function destroy(Request $request, Trip $trip, PersonalExpense $personalExpense): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertOwned($trip, $personalExpense, $request->user()->id);

        if ($personalExpense->converted_expense_id) {
            throw ValidationException::withMessages([
                'personal_expense' => 'This personal expense was shared with the group and cannot be deleted.',
            ]);
        }

        $personalExpense->delete();

        return response()->json(['message' => 'Personal expense deleted.']);
    }

    public function convertToShared(Request $request, Trip $trip, PersonalExpense $personalExpense): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertOwned($trip, $personalExpense, $request->user()->id);

        if ($personalExpense->converted_expense_id) {
            throw ValidationException::withMessages(['personal_expense' => 'This expense has already been shared.']);
        }

        $data = $request->validate([
            'split_method' => ['sometimes', Rule::in(['equal', 'exact', 'percentage', 'shares'])],
            'participants' => ['sometimes', 'array', 'min:1'],
            'participants.*.member_id' => ['required', 'integer'],
            'participants.*.amount_minor' => ['sometimes', 'integer', 'min:0'],
            'participants.*.percentage' => ['sometimes', 'numeric', 'min:0'],
            'participants.*.shares' => ['sometimes', 'integer', 'min:0'],
        ]);

        $expense = DB::transaction(function () use ($trip, $request, $personalExpense, $member, $data) {
            $expense = $this->sharedExpenses->create($trip, $request->user(), [
                'title' => $personalExpense->title,
                'description' => 'Shared from a personal expense.',
                'category_id' => $personalExpense->category_id,
                'merchant_name' => $personalExpense->merchant_name,
                'amount_minor' => $personalExpense->amount_minor,
                'currency' => $personalExpense->currency,
                'exchange_rate_scaled' => $personalExpense->exchange_rate_scaled,
                'transaction_date' => $personalExpense->transaction_date->toDateString(),
                'payment_method' => $personalExpense->payment_method,
                'notes' => $personalExpense->notes,
                'split_method' => $data['split_method'] ?? 'equal',
                'participants' => $data['participants'] ?? [],
                'payers' => [['member_id' => $member->id, 'amount_minor' => $personalExpense->base_amount_minor]],
                'status' => 'recorded',
                'source' => 'personal',
                'receipt_ids' => $personalExpense->receipt_id ? [$personalExpense->receipt_id] : [],
                'allow_duplicate' => true,
            ]);

            $personalExpense->update(['converted_expense_id' => $expense->id]);

            return $expense;
        });

        return (new \App\Http\Resources\ExpenseResource($expense))->response()->setStatusCode(201);
    }

    private function validated(Request $request, bool $updating = false): array
    {
        $presence = $updating ? 'sometimes' : 'required';

        return $request->validate([
            'title' => [$presence, 'string', 'max:160'],
            'amount_minor' => [$updating ? 'sometimes' : 'required_without:amount', 'integer', 'min:1'],
            'amount' => [$updating ? 'sometimes' : 'required_without:amount_minor', 'numeric', 'gt:0'],
            'currency' => ['sometimes', 'string', 'size:3'],
            'exchange_rate' => ['sometimes', 'numeric', 'gt:0'],
            'exchange_rate_scaled' => ['sometimes', 'integer', 'min:1'],
            'category_id' => ['sometimes', 'nullable', 'integer'],
            'merchant_name' => ['sometimes', 'nullable', 'string', 'max:160'],
            'transaction_date' => [$presence, 'date_format:Y-m-d'],
            'payment_method' => ['sometimes', Rule::in(config('goasplit.payment_methods'))],
            'notes' => ['sometimes', 'nullable', 'string', 'max:2000'],
            'receipt_id' => ['sometimes', 'nullable', 'integer'],
            'client_uuid' => ['sometimes', 'nullable', 'uuid'],
        ]);
    }

    /** @return array{0: int, 1: string, 2: int, 3: int} */
    private function amounts(Trip $trip, array $data): array
    {
        $currency = strtoupper($data['currency'] ?? $trip->currency);
        if (! in_array($currency, config('goasplit.supported_currencies'), true)) {
            throw ValidationException::withMessages(['currency' => 'This currency is not supported.']);
        }

        $amount = array_key_exists('amount_minor', $data) && $data['amount_minor'] !== null
            ? (int) $data['amount_minor']
            : Money::toMinor((string) ($data['amount'] ?? '0'), $currency);

        if ($amount <= 0 || $amount > config('goasplit.max_expense_minor')) {
            throw ValidationException::withMessages(['amount_minor' => 'Enter a valid amount.']);
        }

        if ($currency === $trip->currency) {
            return [$amount, $currency, 1_000_000_000, $amount];
        }

        $rateScaled = isset($data['exchange_rate_scaled'])
            ? (int) $data['exchange_rate_scaled']
            : (isset($data['exchange_rate']) ? Money::rateToScaled((string) $data['exchange_rate']) : 0);
        if ($rateScaled <= 0) {
            throw ValidationException::withMessages([
                'exchange_rate' => 'An exchange rate is required for foreign currency expenses.',
            ]);
        }

        return [
            $amount,
            $currency,
            $rateScaled,
            Money::convertToBase($amount, $currency, $trip->currency, $rateScaled),
        ];
    }

    private function assertCategory(Trip $trip, ?int $categoryId): void
    {
        if (! $categoryId) {
            return;
        }
        $exists = Category::where('is_archived', false)
            ->where(fn ($query) => $query->whereNull('trip_id')->orWhere('trip_id', $trip->id))
            ->whereKey($categoryId)
            ->exists();
        if (! $exists) {
            throw ValidationException::withMessages(['category_id' => 'Choose a valid category.']);
        }
    }

    private function receipt(Trip $trip, ?int $receiptId): ?Receipt
    {
        if (! $receiptId) {
            return null;
        }
        $receipt = Receipt::where('trip_id', $trip->id)->find($receiptId);
        if (! $receipt || ($receipt->expense_id && $receipt->expense_id !== null)) {
            throw ValidationException::withMessages(['receipt_id' => 'Choose an unattached receipt from this trip.']);
        }

        return $receipt;
    }

    private function assertOwned(Trip $trip, PersonalExpense $expense, int $userId): void
    {
        if ($expense->trip_id !== $trip->id || $expense->user_id !== $userId) {
            abort(404);
        }
    }
}
