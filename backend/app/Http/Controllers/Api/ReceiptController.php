<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ReceiptResource;
use App\Models\Expense;
use App\Models\Receipt;
use App\Models\Trip;
use App\Services\ReceiptService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReceiptController extends Controller
{
    public function __construct(
        private ReceiptService $receipts,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        $query = Receipt::where('trip_id', $trip->id)->latest('id');
        if ($request->filled('expense_id')) {
            $query->where('expense_id', (int) $request->input('expense_id'));
        } elseif ($request->boolean('unattached')) {
            $query->whereNull('expense_id');
        }

        return ReceiptResource::collection($query->paginate(50));
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'file' => ['required', 'file', 'max:10240'],
            'expense_id' => ['sometimes', 'nullable', 'integer'],
        ]);

        $expense = null;
        if (! empty($data['expense_id'])) {
            $expense = Expense::where('trip_id', $trip->id)->find($data['expense_id']);
            if (! $expense) {
                abort(404);
            }
        }

        $receipt = $this->receipts->store($trip, $request->user(), $request->file('file'), $expense);

        return (new ReceiptResource($receipt))->response()->setStatusCode(201);
    }

    public function file(Request $request, Receipt $receipt): StreamedResponse
    {
        $this->access->requireMember($receipt->trip, $request->user());

        return $this->receipts->download($receipt);
    }

    public function destroy(Request $request, Trip $trip, Receipt $receipt): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        if ($receipt->trip_id !== $trip->id) {
            abort(404);
        }

        $this->receipts->delete($trip, $receipt, $request->user());

        return response()->json(['message' => 'Receipt deleted.']);
    }
}
