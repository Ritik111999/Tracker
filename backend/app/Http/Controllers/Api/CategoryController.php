<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\CategoryResource;
use App\Models\Category;
use App\Models\Trip;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CategoryController extends Controller
{
    public function __construct(private TripAccessService $access) {}

    public function index(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());

        $categories = Category::query()
            ->where(function ($query) use ($trip) {
                $query->whereNull('trip_id')->orWhere('trip_id', $trip->id);
            })
            ->whereNull('parent_id')
            ->when(! $request->boolean('include_archived'), fn ($query) => $query->where('is_archived', false))
            ->with(['children' => fn ($query) => $query->orderBy('sort_order')])
            ->orderByRaw('CASE WHEN trip_id IS NULL THEN 1 ELSE 0 END')
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get();

        return response()->json(['categories' => CategoryResource::collection($categories)]);
    }

    public function store(Request $request, Trip $trip): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:80'],
            'icon' => ['nullable', 'string', 'max:50'],
            'color' => ['nullable', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'parent_id' => ['nullable', 'integer'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:10000'],
        ]);

        $parent = null;
        if (! empty($data['parent_id'])) {
            $parent = Category::where('trip_id', $trip->id)->find($data['parent_id']);
            if (! $parent || $parent->parent_id) {
                abort(422, 'Choose a top-level trip category as the parent.');
            }
        }

        $category = Category::create([
            'trip_id' => $trip->id,
            'name' => trim($data['name']),
            'slug' => $this->uniqueSlug($trip, $data['name']),
            'icon' => $data['icon'] ?? 'receipt',
            'color' => $data['color'] ?? '#0F766E',
            'parent_id' => $parent?->id,
            'is_default' => false,
            'sort_order' => $data['sort_order'] ?? 500,
            'created_by' => $request->user()->id,
        ]);

        return (new CategoryResource($category))->response()->setStatusCode(201);
    }

    public function update(Request $request, Trip $trip, Category $category): CategoryResource
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertEditable($trip, $category);

        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:80'],
            'icon' => ['sometimes', 'string', 'max:50'],
            'color' => ['sometimes', 'string', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'sort_order' => ['sometimes', 'integer', 'min:0', 'max:10000'],
            'is_archived' => ['sometimes', 'boolean'],
        ]);

        if (isset($data['name'])) {
            $category->name = trim($data['name']);
            if ($category->name !== $category->getOriginal('name')) {
                $category->slug = $this->uniqueSlug($trip, $category->name, $category->id);
            }
        }
        foreach (['icon', 'color', 'sort_order', 'is_archived'] as $field) {
            if (array_key_exists($field, $data)) {
                $category->{$field} = $data[$field];
            }
        }
        $category->save();

        return new CategoryResource($category->load('children'));
    }

    public function destroy(Request $request, Trip $trip, Category $category): JsonResponse
    {
        $this->access->requireAdmin($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertEditable($trip, $category);

        $inUse = $category->expenses()->exists()
            || $category->children()->exists()
            || $trip->budgets()->where('category_id', $category->id)->exists();

        if ($inUse) {
            $category->update(['is_archived' => true]);
            $message = 'Category archived. Existing expenses keep their category.';
        } else {
            $category->delete();
            $message = 'Category deleted.';
        }

        return response()->json(['message' => $message]);
    }

    private function assertEditable(Trip $trip, Category $category): void
    {
        if ($category->trip_id !== $trip->id) {
            abort(404, 'Default categories cannot be edited.');
        }
    }

    private function uniqueSlug(Trip $trip, string $name, ?int $ignoreId = null): string
    {
        $base = Str::slug($name) ?: 'category';
        $slug = $base;
        $suffix = 2;

        while (Category::withTrashed()
            ->where('trip_id', $trip->id)
            ->where('slug', $slug)
            ->when($ignoreId, fn ($query) => $query->whereKeyNot($ignoreId))
            ->exists()) {
            $slug = $base.'-'.$suffix++;
        }

        return $slug;
    }
}
