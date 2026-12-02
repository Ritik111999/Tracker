<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Comment;
use App\Models\Expense;
use App\Models\Trip;
use App\Services\ActivityLogger;
use App\Services\NotificationService;
use App\Services\TripAccessService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CommentController extends Controller
{
    public function __construct(
        private TripAccessService $access,
        private NotificationService $notifications,
        private ActivityLogger $activity,
    ) {}

    public function index(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $expense);

        $comments = $expense->comments()
            ->with('user:id,name')
            ->oldest()
            ->get()
            ->map(fn (Comment $comment) => $this->payload($comment));

        return response()->json(['comments' => $comments]);
    }

    public function store(Request $request, Trip $trip, Expense $expense): JsonResponse
    {
        $this->access->requireMember($trip, $request->user());
        $this->access->requireWritable($trip);
        $this->assertBelongs($trip, $expense);

        $data = $request->validate([
            'body' => ['required', 'string', 'max:2000'],
        ]);

        $comment = Comment::create([
            'trip_id' => $trip->id,
            'expense_id' => $expense->id,
            'user_id' => $request->user()->id,
            'body' => trim($data['body']),
        ]);

        $comment->load('user:id,name');

        $this->activity->log($trip, $request->user(), 'comment.added', $comment, [
            'expense_id' => $expense->id,
        ], $expense->id);

        try {
            $expense->loadMissing(['splits.member.user', 'payers.member.user']);
            $memberIds = $expense->splits->pluck('member_id')
                ->merge($expense->payers->pluck('member_id'))
                ->filter()->unique();
            $users = $trip->members()->whereIn('id', $memberIds)->with('user')->get()->pluck('user')->filter();
            $this->notifications->sendToMany(
                $users,
                'expense_comment',
                'New comment',
                $request->user()->name.' commented on "'.$expense->title.'".',
                ['trip_id' => $trip->id, 'expense_id' => $expense->id],
                'comments',
                $request->user()->id
            );
        } catch (\Throwable $exception) {
            report($exception);
        }

        return response()->json(['comment' => $this->payload($comment)], 201);
    }

    public function destroy(Request $request, Trip $trip, Expense $expense, Comment $comment): JsonResponse
    {
        $member = $this->access->requireMember($trip, $request->user());
        $this->assertBelongs($trip, $expense);

        if ($comment->trip_id !== $trip->id || $comment->expense_id !== $expense->id) {
            abort(404);
        }
        if ($comment->user_id !== $request->user()->id && ! $member->isAdmin()) {
            abort(403, 'Only the author or a trip admin can delete this comment.');
        }

        $comment->delete();

        return response()->json(['message' => 'Comment deleted.']);
    }

    private function payload(Comment $comment): array
    {
        return [
            'id' => $comment->id,
            'body' => $comment->body,
            'user' => $comment->user ? ['id' => $comment->user->id, 'name' => $comment->user->name] : null,
            'created_at' => $comment->created_at?->toIso8601String(),
        ];
    }

    private function assertBelongs(Trip $trip, Expense $expense): void
    {
        if ($expense->trip_id !== $trip->id) {
            abort(404);
        }
    }
}
