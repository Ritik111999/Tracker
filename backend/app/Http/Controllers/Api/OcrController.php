<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\OcrScanResource;
use App\Models\OcrScan;
use App\Models\Trip;
use App\Services\OcrScanService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class OcrController extends Controller
{
    public function __construct(
        private OcrScanService $scans,
        private TripAccessService $access,
    ) {}

    public function status(): JsonResponse
    {
        return response()->json([
            'enabled' => $this->scans->isAvailable(),
            'provider' => 'ocr_space',
            'manual_entry_available' => true,
            'message' => $this->scans->isAvailable()
                ? 'Receipt scanning is available.'
                : 'Receipt scanning is not configured. You can still upload a receipt and enter amounts manually.',
        ]);
    }

    public function index(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $scans = OcrScan::where('trip_id', $trip->id)
            ->latest('id')
            ->limit(30)
            ->get();

        return response()->json(['scans' => OcrScanResource::collection($scans)]);
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'file' => ['required_without:receipt_id', 'file', 'max:10240'],
            'receipt_id' => ['required_without:file', 'nullable', 'integer'],
        ]);

        $scan = $this->scans->create(
            $trip,
            $request->user(),
            $request->file('file'),
            isset($data['receipt_id']) ? (int) $data['receipt_id'] : null
        );

        return (new OcrScanResource($scan))
            ->response()
            ->setStatusCode($scan->status === OcrScan::STATUS_COMPLETED ? 200 : 202);
    }

    public function show(Request $request, Trip $trip, OcrScan $scan): OcrScanResource
    {
        $this->access->requireMember($trip, $request->user());
        if ($scan->trip_id !== $trip->id) {
            abort(404);
        }

        return new OcrScanResource($scan);
    }

    public function retry(Request $request, Trip $trip, OcrScan $scan): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        if ($scan->trip_id !== $trip->id) {
            abort(404);
        }
        if ($scan->user_id !== $request->user()->id && ! $member->isAdmin()) {
            abort(403, 'Only the member who started this scan or a trip admin can retry it.');
        }

        $scan = $this->scans->retry($trip, $scan, $request->user());

        return (new OcrScanResource($scan))->response()->setStatusCode(202);
    }
}
