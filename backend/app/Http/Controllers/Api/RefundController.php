<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\RefundResource;
use App\Models\Expense;
use App\Models\Refund;
use App\Models\Trip;
use App\Services\RefundService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\StreamedResponse;

class RefundController extends Controller
{
    public function __construct(
        private RefundService $refunds,
        private TripAccessService $access,
    ) {}

    public function index(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertExpense($trip, $expense);

        $refunds = $expense->refunds()
            ->with('receivedBy:id,display_name')
            ->latest('refund_date')
            ->latest('id')
            ->get();

        return response()->json(['refunds' => RefundResource::collection($refunds)]);
    }

    public function store(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertExpense($trip, $expense);
        $this->assertCanManage($member, $expense);

        $data = $request->validate([
            'amount_minor' => ['required', 'integer', 'min:1'],
            'type' => ['sometimes', Rule::in([Refund::TYPE_MERCHANT, Refund::TYPE_CANCELLATION])],
            'received_by_member_id' => ['sometimes', 'nullable', 'integer'],
            'refund_date' => ['required', 'date_format:Y-m-d'],
            'reason' => ['sometimes', 'nullable', 'string', 'max:300'],
            'receipt' => ['sometimes', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:10240'],
        ]);

        $privateDisk = (string) config('filesystems.private_disk', 'local');
        $path = $request->hasFile('receipt')
            ? $request->file('receipt')->store('refunds/'.$trip->uuid, $privateDisk)
            : null;

        $refund = $this->refunds->record($trip, $expense, $request->user(), $data, $path);

        return (new RefundResource($refund->load('receivedBy')))->response()->setStatusCode(201);
    }

    public function void(Request $request, Trip $trip, Refund $refund): RefundResource
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        if ($refund->trip_id !== $trip->id) {
            abort(404);
        }
        if ($refund->expense_id) {
            $expense = Expense::find($refund->expense_id);
            if ($expense) {
                $this->assertCanManage($member, $expense);
            }
        } elseif (! $member->isAdmin()) {
            abort(403, 'Only a trip admin can void this refund.');
        }

        $data = $request->validate([
            'reason' => ['required', 'string', 'max:300'],
        ]);

        return new RefundResource(
            $this->refunds->void($trip, $refund, $request->user(), $data['reason'])->load('receivedBy')
        );
    }

    public function receipt(Request $request, Trip $trip, Refund $refund): StreamedResponse
    {
        $this->access->requireMember($trip, $request->user());
        if ($refund->trip_id !== $trip->id) {
            abort(404);
        }
        $disk = $this->resolveReceiptDisk($refund->receipt_path);
        if (! $disk || ! $refund->receipt_path) {
            abort(404, 'No refund receipt is available.');
        }

        return Storage::disk($disk)->download($refund->receipt_path, 'refund-receipt-'.$refund->id, [
            'Cache-Control' => 'private, max-age=300',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function resolveReceiptDisk(?string $path): ?string
    {
        if (! $path) {
            return null;
        }

        $configured = (string) config('filesystems.private_disk', 'local');
        if (Storage::disk($configured)->exists($path)) {
            return $configured;
        }

        if ($configured !== 'local' && Storage::disk('local')->exists($path)) {
            return 'local';
        }

        return null;
    }

    private function assertExpense(Trip $trip, Expense $expense): void
    {
        if ($expense->trip_id !== $trip->id) {
            abort(404);
        }
    }

    private function assertCanManage($member, Expense $expense): void
    {
        if (! $member->isAdmin() && $expense->created_by !== $member->user_id) {
            abort(403, 'Only a trip admin or the member who recorded the expense can manage refunds.');
        }
    }
}
