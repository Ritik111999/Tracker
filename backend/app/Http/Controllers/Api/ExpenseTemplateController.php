<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\ExpenseTemplateResource;
use App\Models\ExpenseTemplate;
use App\Models\Trip;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class ExpenseTemplateController extends Controller
{
    public function __construct(private TripAccessService $access) {}

    public function index(Request $request, Trip $trip): AnonymousResourceCollection
    {
        $this->access->requireMember($trip, $request->user());

        return ExpenseTemplateResource::collection(
            ExpenseTemplate::where('trip_id', $trip->id)->latest('id')->get()
        );
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'payload' => ['required', 'array'],
            'payload.title' => ['required', 'string', 'max:160'],
            'payload.amount_minor' => ['sometimes', 'integer', 'min:1'],
            'payload.amount' => ['sometimes', 'numeric', 'gt:0'],
            'payload.split_method' => ['sometimes', 'string', 'max:20'],
        ]);

        $template = ExpenseTemplate::create([
            'trip_id' => $trip->id,
            'created_by' => $request->user()->id,
            'name' => trim($data['name']),
            'payload' => $data['payload'],
        ]);

        return (new ExpenseTemplateResource($template))->response()->setStatusCode(201);
    }

    public function update(Request $request, Trip $trip, ExpenseTemplate $template): ExpenseTemplateResource
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $template);
        if ($template->created_by !== $request->user()->id && ! $member->isAdmin()) {
            abort(403, 'Only the template owner or a trip admin can edit it.');
        }

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:100'],
            'payload' => ['sometimes', 'array'],
        ]);

        if (isset($data['name'])) {
            $data['name'] = trim($data['name']);
        }
        $template->update($data);

        return new ExpenseTemplateResource($template->refresh());
    }

    public function destroy(Request $request, Trip $trip, ExpenseTemplate $template): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $template);
        if ($template->created_by !== $request->user()->id && ! $member->isAdmin()) {
            abort(403, 'Only the template owner or a trip admin can delete it.');
        }

        $template->delete();

        return response()->json(['message' => 'Template deleted.']);
    }

    private function assertBelongs(Trip $trip, ExpenseTemplate $template): void
    {
        if ($template->trip_id !== $trip->id) {
            abort(404);
        }
    }
}
