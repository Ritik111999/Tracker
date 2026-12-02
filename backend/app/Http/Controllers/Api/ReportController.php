<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Trip;
use App\Services\ReportService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReportController extends Controller
{
    public function __construct(
        private ReportService $reports,
        private TripAccessService $access,
    ) {}

    public function summary(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json($this->reports->summary($trip, $request->user()));
    }

    public function categories(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'currency' => $trip->currency,
            'categories' => $this->reports->categories($trip),
        ]);
    }

    public function daily(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'currency' => $trip->currency,
            'days' => $this->reports->daily($trip),
        ]);
    }

    public function monthly(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'currency' => $trip->currency,
            'months' => $this->reports->monthly($trip),
        ]);
    }

    public function members(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        return response()->json([
            'currency' => $trip->currency,
            'members' => $this->reports->members($trip),
        ]);
    }

    public function exportCsv(Request $request, Trip $trip): StreamedResponse
    {
        $this->access->requireMember($trip, $request->user());

        return $this->reports->exportCsv($trip);
    }

    public function exportPdf(Request $request, Trip $trip)
    {
        $this->access->requireMember($trip, $request->user());

        return $this->reports->exportPdf($trip, $request->user());
    }
}
