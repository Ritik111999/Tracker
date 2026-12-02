<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('settlements', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('from_member_id')->constrained('trip_members')->restrictOnDelete();
            $table->foreignId('to_member_id')->constrained('trip_members')->restrictOnDelete();
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->string('payment_method', 20)->default('upi');
            $table->date('payment_date');
            $table->string('transaction_reference', 120)->nullable();
            $table->string('screenshot_path')->nullable();
            $table->text('notes')->nullable();
            $table->string('status', 20)->default('pending');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('confirmed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('confirmed_at')->nullable();
            $table->foreignId('rejected_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('rejected_at')->nullable();
            $table->string('rejection_reason', 300)->nullable();
            $table->foreignId('reversed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reversed_at')->nullable();
            $table->string('reversal_reason', 300)->nullable();
            $table->uuid('client_uuid')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['trip_id', 'client_uuid']);
            $table->index(['trip_id', 'status']);
            $table->index(['from_member_id', 'status']);
            $table->index(['to_member_id', 'status']);
        });

        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('scope', 20);
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->foreignId('member_id')->nullable()->constrained('trip_members')->nullOnDelete();
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->json('alert_thresholds')->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['trip_id', 'scope']);
        });

        Schema::create('budget_alerts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('budget_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('threshold');
            $table->timestamp('notified_at');
            $table->timestamps();

            $table->unique(['budget_id', 'threshold']);
        });

        Schema::create('personal_expenses', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
            $table->string('title', 160);
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->bigInteger('exchange_rate_scaled')->default(1000000000);
            $table->unsignedBigInteger('base_amount_minor');
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('merchant_name', 160)->nullable();
            $table->date('transaction_date');
            $table->string('payment_method', 20)->default('cash');
            $table->text('notes')->nullable();
            $table->foreignId('receipt_id')->nullable()->constrained('receipts')->nullOnDelete();
            $table->foreignId('converted_expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->uuid('client_uuid')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['trip_id', 'user_id', 'client_uuid']);
            $table->index(['trip_id', 'user_id', 'transaction_date']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('personal_expenses');
        Schema::dropIfExists('budget_alerts');
        Schema::dropIfExists('budgets');
        Schema::dropIfExists('settlements');
    }
};
