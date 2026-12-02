<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('deposits', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('title', 160);
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->foreignId('paid_by_member_id')->constrained('trip_members')->restrictOnDelete();
            $table->date('deposit_date');
            $table->string('status', 24)->default('held');
            $table->unsignedBigInteger('returned_amount_minor')->default(0);
            $table->unsignedBigInteger('forfeited_amount_minor')->default(0);
            $table->foreignId('forfeiture_expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->unsignedBigInteger('original_expense_id')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['trip_id', 'status']);
        });

        Schema::create('refunds', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('expense_id')->nullable()->constrained('expenses')->restrictOnDelete();
            $table->foreignId('deposit_id')->nullable()->constrained('deposits')->nullOnDelete();
            $table->string('type', 20)->default('merchant');
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->foreignId('received_by_member_id')->nullable()->constrained('trip_members')->nullOnDelete();
            $table->date('refund_date');
            $table->string('reason', 300)->nullable();
            $table->string('status', 20)->default('recorded');
            $table->string('receipt_path')->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['trip_id', 'type']);
            $table->index(['expense_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('refunds');
        Schema::dropIfExists('deposits');
    }
};
