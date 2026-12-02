<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('expenses', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->foreignId('subcategory_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('title', 160);
            $table->text('description')->nullable();
            $table->string('merchant_name', 160)->nullable();
            $table->string('location_name', 160)->nullable();
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->unsignedBigInteger('amount_minor');
            $table->char('currency', 3);
            $table->bigInteger('exchange_rate_scaled')->default(1000000000);
            $table->string('exchange_rate_source', 60)->nullable();
            $table->timestamp('exchange_rate_at')->nullable();
            $table->unsignedBigInteger('base_amount_minor');
            $table->char('base_currency', 3);
            $table->unsignedBigInteger('subtotal_minor')->nullable();
            $table->unsignedBigInteger('cgst_minor')->default(0);
            $table->unsignedBigInteger('sgst_minor')->default(0);
            $table->unsignedBigInteger('igst_minor')->default(0);
            $table->unsignedBigInteger('service_charge_minor')->default(0);
            $table->unsignedBigInteger('delivery_charge_minor')->default(0);
            $table->unsignedBigInteger('tip_minor')->default(0);
            $table->unsignedBigInteger('discount_minor')->default(0);
            $table->bigInteger('round_off_minor')->default(0);
            $table->json('additional_charges')->nullable();
            $table->date('transaction_date');
            $table->time('transaction_time')->nullable();
            $table->string('payment_method', 20)->default('cash');
            $table->string('split_method', 20)->default('equal');
            $table->text('notes')->nullable();
            $table->json('tags')->nullable();
            $table->string('status', 20)->default('recorded');
            $table->string('source', 20)->default('manual');
            $table->string('invoice_number', 80)->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->unsignedInteger('version')->default(1);
            $table->foreignId('duplicate_of_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->boolean('duplicate_override')->default(false);
            $table->unsignedBigInteger('recurring_expense_id')->nullable();
            $table->uuid('client_uuid')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->unique(['trip_id', 'client_uuid']);
            $table->index(['trip_id', 'transaction_date']);
            $table->index(['trip_id', 'status']);
            $table->index(['trip_id', 'category_id']);
            $table->index(['trip_id', 'merchant_name']);
            $table->index(['created_by', 'status']);
            $table->index('recurring_expense_id');
        });

        Schema::create('expense_payers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_id')->constrained()->cascadeOnDelete();
            $table->string('payer_type', 10)->default('member');
            $table->foreignId('member_id')->nullable()->constrained('trip_members')->restrictOnDelete();
            $table->unsignedBigInteger('amount_minor');
            $table->timestamps();

            $table->unique(['expense_id', 'member_id']);
            $table->index('expense_id');
        });

        Schema::create('expense_splits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->constrained('trip_members')->restrictOnDelete();
            $table->unsignedBigInteger('amount_minor');
            $table->unsignedBigInteger('ledger_share_minor')->default(0);
            $table->unsignedBigInteger('fund_share_minor')->default(0);
            $table->unsignedBigInteger('original_amount_minor')->nullable();
            $table->decimal('percentage', 8, 4)->nullable();
            $table->unsignedInteger('shares')->nullable();
            $table->bigInteger('adjustment_minor')->default(0);
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->unique(['expense_id', 'member_id']);
            $table->index('member_id');
        });

        Schema::create('expense_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_id')->constrained()->cascadeOnDelete();
            $table->string('name', 160);
            $table->decimal('quantity', 12, 3)->default(1);
            $table->unsignedBigInteger('unit_price_minor')->default(0);
            $table->unsignedBigInteger('discount_minor')->default(0);
            $table->unsignedBigInteger('line_total_minor');
            $table->string('split_method', 20)->default('equal');
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();

            $table->index('expense_id');
        });

        Schema::create('expense_item_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('expense_item_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->constrained('trip_members')->restrictOnDelete();
            $table->unsignedBigInteger('amount_minor')->default(0);
            $table->decimal('weight', 10, 4)->nullable();
            $table->timestamps();

            $table->unique(['expense_item_id', 'member_id']);
        });

        Schema::create('fund_transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_fund_id')->constrained()->cascadeOnDelete();
            $table->string('type', 20);
            $table->bigInteger('amount_minor');
            $table->foreignId('member_id')->nullable()->constrained('trip_members')->nullOnDelete();
            $table->foreignId('expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->json('allocations')->nullable();
            $table->string('note', 500)->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['trip_fund_id', 'type']);
            $table->index(['expense_id', 'type']);
        });

        Schema::create('receipts', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('expense_id')->nullable()->constrained('expenses')->nullOnDelete();
            $table->foreignId('uploaded_by')->constrained('users')->restrictOnDelete();
            $table->string('disk', 20)->default('local');
            $table->string('path');
            $table->string('original_name');
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('size_bytes');
            $table->string('sha256', 64);
            $table->unsignedInteger('width')->nullable();
            $table->unsignedInteger('height')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['trip_id', 'expense_id']);
            $table->index(['trip_id', 'sha256']);
        });

        Schema::create('ocr_scans', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained('users')->restrictOnDelete();
            $table->foreignId('receipt_id')->nullable()->constrained('receipts')->nullOnDelete();
            $table->string('status', 20)->default('pending');
            $table->string('provider', 20)->default('ocr_space');
            $table->unsignedTinyInteger('engine')->default(2);
            $table->string('language', 10)->default('eng');
            $table->string('image_hash', 64);
            $table->string('file_path');
            $table->string('original_name');
            $table->string('mime_type', 100);
            $table->unsignedBigInteger('size_bytes');
            $table->longText('extracted_text')->nullable();
            $table->json('text_overlay')->nullable();
            $table->json('parsed')->nullable();
            $table->json('candidates')->nullable();
            $table->decimal('confidence', 5, 2)->nullable();
            $table->string('error_code', 60)->nullable();
            $table->text('error_message')->nullable();
            $table->unsignedSmallInteger('provider_http_status')->nullable();
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->foreignId('cached_from_scan_id')->nullable()->constrained('ocr_scans')->nullOnDelete();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->index(['trip_id', 'image_hash', 'status']);
            $table->index(['trip_id', 'status']);
        });

        Schema::create('comments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('expense_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->text('body');
            $table->timestamps();

            $table->index(['expense_id', 'created_at']);
        });

        Schema::create('exchange_rates', function (Blueprint $table) {
            $table->id();
            $table->char('base_currency', 3);
            $table->char('quote_currency', 3);
            $table->bigInteger('rate_scaled');
            $table->string('source', 60)->default('manual');
            $table->timestamp('fetched_at');
            $table->timestamps();

            $table->index(['base_currency', 'quote_currency', 'fetched_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exchange_rates');
        Schema::dropIfExists('comments');
        Schema::dropIfExists('ocr_scans');
        Schema::dropIfExists('receipts');
        Schema::dropIfExists('fund_transactions');
        Schema::dropIfExists('expense_item_members');
        Schema::dropIfExists('expense_items');
        Schema::dropIfExists('expense_splits');
        Schema::dropIfExists('expense_payers');
        Schema::dropIfExists('expenses');
    }
};
