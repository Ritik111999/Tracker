<?php

use App\Http\Controllers\Api\ActivityController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BalanceController;
use App\Http\Controllers\Api\BudgetController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\CommentController;
use App\Http\Controllers\Api\DashboardController;
use App\Http\Controllers\Api\DepositController;
use App\Http\Controllers\Api\ExchangeRateController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\ExpenseTemplateController;
use App\Http\Controllers\Api\FundController;
use App\Http\Controllers\Api\InvitationController;
use App\Http\Controllers\Api\MemberController;
use App\Http\Controllers\Api\NotificationController;
use App\Http\Controllers\Api\OcrController;
use App\Http\Controllers\Api\PersonalExpenseController;
use App\Http\Controllers\Api\ReceiptController;
use App\Http\Controllers\Api\RecurringExpenseController;
use App\Http\Controllers\Api\RefundController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\SavedSplitGroupController;
use App\Http\Controllers\Api\SettlementController;
use App\Http\Controllers\Api\SyncController;
use App\Http\Controllers\Api\TripController;
use App\Http\Controllers\Api\TripTrackingController;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->middleware('throttle:api')->group(function () {
    Route::get('/', fn () => response()->json([
        'name' => 'Tracker API',
        'version' => '1.0.0',
        'currency' => config('goasplit.defaults.currency'),
        'timezone' => config('goasplit.defaults.timezone'),
        'docs' => url('/docs/api'),
    ]));

    Route::get('/health', function () {
        try {
            DB::select('select 1');

            return response()->json([
                'ok' => true,
                'service' => 'Tracker API',
                'db' => 'ok',
                'timestamp' => now()->toIso8601String(),
            ]);
        } catch (\Throwable $e) {
            report($e);

            return response()->json([
                'ok' => false,
                'service' => 'Tracker API',
                'db' => 'error',
            ], 503);
        }
    });

    Route::prefix('auth')->group(function () {
        Route::post('register', [AuthController::class, 'register'])->middleware('throttle:6,1');
        Route::post('login', [AuthController::class, 'login'])->middleware('throttle:auth');
        Route::post('forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:3,1');
        Route::post('reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:5,1');
    });

    Route::get('invitations/{token}', [InvitationController::class, 'preview'])->middleware('throttle:30,1');

    Route::middleware(['auth:sanctum', 'idempotent'])->group(function () {
        Route::prefix('auth')->group(function () {
            Route::get('me', [AuthController::class, 'me']);
            Route::patch('profile', [AuthController::class, 'updateProfile']);
            Route::post('change-password', [AuthController::class, 'changePassword']);
            Route::post('logout', [AuthController::class, 'logout']);
            Route::post('logout-all', [AuthController::class, 'logoutAll']);
            Route::post('devices', [NotificationController::class, 'storeDevice']);
            Route::delete('devices/{device}', [NotificationController::class, 'destroyDevice']);
        });

        Route::post('invitations/accept', [InvitationController::class, 'accept']);

        Route::apiResource('trips', TripController::class)->only(['index', 'store', 'show', 'update', 'destroy']);
        Route::post('trips/{trip}/close', [TripController::class, 'close']);
        Route::post('trips/{trip}/reopen', [TripController::class, 'reopen']);
        Route::post('trips/{trip}/archive', [TripController::class, 'archive']);
        Route::get('trips/{trip}/dashboard', [DashboardController::class, 'show']);

        Route::get('trips/{trip}/members', [MemberController::class, 'index']);
        Route::post('trips/{trip}/members', [MemberController::class, 'store']);
        Route::patch('trips/{trip}/members/{member}', [MemberController::class, 'update']);
        Route::delete('trips/{trip}/members/{member}', [MemberController::class, 'destroy']);

        Route::get('trips/{trip}/invitations', [InvitationController::class, 'index']);
        Route::post('trips/{trip}/invitations', [InvitationController::class, 'store']);
        Route::delete('trips/{trip}/invitations/{invitation}', [InvitationController::class, 'revoke']);

        Route::get('trips/{trip}/categories', [CategoryController::class, 'index']);
        Route::post('trips/{trip}/categories', [CategoryController::class, 'store']);
        Route::patch('trips/{trip}/categories/{category}', [CategoryController::class, 'update']);
        Route::delete('trips/{trip}/categories/{category}', [CategoryController::class, 'destroy']);

        Route::get('trips/{trip}/expenses', [ExpenseController::class, 'index']);
        Route::post('trips/{trip}/expenses', [ExpenseController::class, 'store']);
        Route::post('trips/{trip}/expenses/preview', [ExpenseController::class, 'preview']);
        Route::get('trips/{trip}/expenses/{expense}', [ExpenseController::class, 'show']);
        Route::patch('trips/{trip}/expenses/{expense}', [ExpenseController::class, 'update']);
        Route::delete('trips/{trip}/expenses/{expense}', [ExpenseController::class, 'destroy']);
        Route::post('trips/{trip}/expenses/{expenseId}/restore', [ExpenseController::class, 'restore']);
        Route::post('trips/{trip}/expenses/{expense}/duplicate', [ExpenseController::class, 'duplicate']);
        Route::get('trips/{trip}/expenses/{expense}/activity', [ExpenseController::class, 'activity']);

        Route::get('trips/{trip}/expenses/{expense}/comments', [CommentController::class, 'index']);
        Route::post('trips/{trip}/expenses/{expense}/comments', [CommentController::class, 'store']);
        Route::delete('trips/{trip}/expenses/{expense}/comments/{comment}', [CommentController::class, 'destroy']);

        Route::get('trips/{trip}/expenses/{expense}/refunds', [RefundController::class, 'index']);
        Route::post('trips/{trip}/expenses/{expense}/refunds', [RefundController::class, 'store']);
        Route::post('trips/{trip}/refunds/{refund}/void', [RefundController::class, 'void']);
        Route::get('trips/{trip}/refunds/{refund}/receipt', [RefundController::class, 'receipt'])->name('refunds.receipt');

        Route::get('trips/{trip}/balances', [BalanceController::class, 'index']);
        Route::post('trips/{trip}/balances/split-equally', [BalanceController::class, 'splitEqually']);
        Route::get('trips/{trip}/balances/members/{member}', [BalanceController::class, 'member']);

        Route::get('trips/{trip}/settlements', [SettlementController::class, 'index']);
        Route::post('trips/{trip}/settlements', [SettlementController::class, 'store']);
        Route::get('trips/{trip}/settlements/{settlement}', [SettlementController::class, 'show']);
        Route::post('trips/{trip}/settlements/{settlement}/confirm', [SettlementController::class, 'confirm']);
        Route::post('trips/{trip}/settlements/{settlement}/reject', [SettlementController::class, 'reject']);
        Route::post('trips/{trip}/settlements/{settlement}/cancel', [SettlementController::class, 'cancel']);
        Route::post('trips/{trip}/settlements/{settlement}/reverse', [SettlementController::class, 'reverse']);
        Route::get('trips/{trip}/settlements/{settlement}/screenshot', [SettlementController::class, 'screenshot'])->name('settlements.screenshot');

        Route::get('trips/{trip}/budgets', [BudgetController::class, 'index']);
        Route::post('trips/{trip}/budgets', [BudgetController::class, 'upsert']);
        Route::delete('trips/{trip}/budgets/{budget}', [BudgetController::class, 'destroy']);

        Route::get('trips/{trip}/personal-expenses', [PersonalExpenseController::class, 'index']);
        Route::post('trips/{trip}/personal-expenses', [PersonalExpenseController::class, 'store']);
        Route::get('trips/{trip}/personal-expenses/{personal_expense}', [PersonalExpenseController::class, 'show']);
        Route::patch('trips/{trip}/personal-expenses/{personal_expense}', [PersonalExpenseController::class, 'update']);
        Route::delete('trips/{trip}/personal-expenses/{personal_expense}', [PersonalExpenseController::class, 'destroy']);
        Route::post('trips/{trip}/personal-expenses/{personal_expense}/share', [PersonalExpenseController::class, 'convertToShared']);

        Route::get('trips/{trip}/fund', [FundController::class, 'show']);
        Route::get('trips/{trip}/fund/transactions', [FundController::class, 'transactions']);
        Route::post('trips/{trip}/fund/contributions', [FundController::class, 'contribute']);
        Route::post('trips/{trip}/fund/withdrawals', [FundController::class, 'withdraw']);
        Route::post('trips/{trip}/fund/refund', [FundController::class, 'refund']);

        Route::get('trips/{trip}/deposits', [DepositController::class, 'index']);
        Route::post('trips/{trip}/deposits', [DepositController::class, 'store']);
        Route::get('trips/{trip}/deposits/{deposit}', [DepositController::class, 'show']);
        Route::post('trips/{trip}/deposits/{deposit}/return', [DepositController::class, 'recordReturn']);
        Route::post('trips/{trip}/deposits/{deposit}/forfeit', [DepositController::class, 'forfeit']);

        Route::get('trips/{trip}/reports/summary', [ReportController::class, 'summary']);
        Route::get('trips/{trip}/reports/categories', [ReportController::class, 'categories']);
        Route::get('trips/{trip}/reports/daily', [ReportController::class, 'daily']);
        Route::get('trips/{trip}/reports/monthly', [ReportController::class, 'monthly']);
        Route::get('trips/{trip}/reports/members', [ReportController::class, 'members']);
        Route::get('trips/{trip}/reports/export.csv', [ReportController::class, 'exportCsv']);
        Route::get('trips/{trip}/reports/export.pdf', [ReportController::class, 'exportPdf']);

        Route::get('trips/{trip}/receipts', [ReceiptController::class, 'index']);
        Route::post('trips/{trip}/receipts', [ReceiptController::class, 'store']);
        Route::delete('trips/{trip}/receipts/{receipt}', [ReceiptController::class, 'destroy']);
        Route::get('receipts/{receipt}/file', [ReceiptController::class, 'file'])->name('receipts.file');

        Route::get('ocr/status', [OcrController::class, 'status']);
        Route::get('trips/{trip}/ocr-scans', [OcrController::class, 'index']);
        Route::post('trips/{trip}/ocr-scans', [OcrController::class, 'store']);
        Route::get('trips/{trip}/ocr-scans/{scan}', [OcrController::class, 'show']);
        Route::post('trips/{trip}/ocr-scans/{scan}/retry', [OcrController::class, 'retry']);

        Route::get('trips/{trip}/activity', [ActivityController::class, 'index']);

        Route::get('trips/{trip}/templates', [ExpenseTemplateController::class, 'index']);
        Route::post('trips/{trip}/templates', [ExpenseTemplateController::class, 'store']);
        Route::patch('trips/{trip}/templates/{template}', [ExpenseTemplateController::class, 'update']);
        Route::delete('trips/{trip}/templates/{template}', [ExpenseTemplateController::class, 'destroy']);

        Route::get('trips/{trip}/recurring-expenses', [RecurringExpenseController::class, 'index']);
        Route::post('trips/{trip}/recurring-expenses', [RecurringExpenseController::class, 'store']);
        Route::patch('trips/{trip}/recurring-expenses/{recurring}', [RecurringExpenseController::class, 'update']);
        Route::delete('trips/{trip}/recurring-expenses/{recurring}', [RecurringExpenseController::class, 'destroy']);
        Route::post('trips/{trip}/recurring-expenses/{recurring}/run', [RecurringExpenseController::class, 'run']);

        Route::get('trips/{trip}/saved-split-groups', [SavedSplitGroupController::class, 'index']);
        Route::post('trips/{trip}/saved-split-groups', [SavedSplitGroupController::class, 'store']);
        Route::patch('trips/{trip}/saved-split-groups/{group}', [SavedSplitGroupController::class, 'update']);
        Route::delete('trips/{trip}/saved-split-groups/{group}', [SavedSplitGroupController::class, 'destroy']);

        Route::get('notifications', [NotificationController::class, 'index']);
        Route::get('notifications/unread-count', [NotificationController::class, 'unreadCount']);
        Route::post('notifications/read-all', [NotificationController::class, 'markAllRead']);
        Route::post('notifications/{notification}/read', [NotificationController::class, 'markRead']);
        Route::delete('notifications/{notification}', [NotificationController::class, 'destroy']);

        Route::get('exchange-rates', [ExchangeRateController::class, 'index']);
        Route::get('sync/pull', [SyncController::class, 'pull']);

        Route::get('location-alerts/incoming', [TripTrackingController::class, 'incomingAlerts']);
        Route::get('trips/{trip}/journeys', [TripTrackingController::class, 'journeys']);
        Route::post('trips/{trip}/journeys', [TripTrackingController::class, 'storeJourney']);
        Route::delete('trips/{trip}/journeys/{journey}', [TripTrackingController::class, 'destroyJourney']);
        Route::get('trips/{trip}/locations', [TripTrackingController::class, 'locations']);
        Route::post('trips/{trip}/locations/me', [TripTrackingController::class, 'updateMyLocation']);
        Route::get('trips/{trip}/geofences', [TripTrackingController::class, 'geofences']);
        Route::post('trips/{trip}/geofences', [TripTrackingController::class, 'storeGeofence']);
        Route::patch('trips/{trip}/geofences/{geofence}', [TripTrackingController::class, 'updateGeofence']);
        Route::delete('trips/{trip}/geofences/{geofence}', [TripTrackingController::class, 'destroyGeofence']);
        Route::get('trips/{trip}/location-alerts', [TripTrackingController::class, 'alerts']);
        Route::post('trips/{trip}/members/{member}/alert', [TripTrackingController::class, 'triggerAlert']);
        Route::post('trips/{trip}/location-alerts/{alert}/acknowledge', [TripTrackingController::class, 'acknowledgeAlert']);
        Route::post('trips/{trip}/location-alerts/{alert}/cancel', [TripTrackingController::class, 'cancelAlert']);
    });
});
