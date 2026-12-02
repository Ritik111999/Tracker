<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trips', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->string('name', 120);
            $table->string('destination', 160);
            $table->text('description')->nullable();
            $table->string('cover_image_path')->nullable();
            $table->date('start_date');
            $table->date('end_date');
            $table->char('currency', 3)->default('INR');
            $table->string('timezone', 64)->default('Asia/Kolkata');
            $table->unsignedBigInteger('planned_budget_minor')->nullable();
            $table->unsignedBigInteger('per_person_budget_minor')->nullable();
            $table->string('status', 20)->default('upcoming');
            $table->timestamp('closed_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->json('settings')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['created_by', 'status']);
            $table->index('start_date');
        });

        Schema::create('trip_members', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->string('display_name', 100);
            $table->string('email', 191)->nullable();
            $table->string('role', 20)->default('member');
            $table->string('status', 20)->default('active');
            $table->boolean('is_placeholder')->default(false);
            $table->timestamp('joined_at')->nullable();
            $table->foreignId('invited_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['trip_id', 'user_id']);
            $table->index(['trip_id', 'status']);
            $table->index(['user_id', 'status']);
        });

        Schema::create('trip_invitations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('token_hash', 64)->unique();
            $table->string('code', 12)->unique();
            $table->string('role', 20)->default('member');
            $table->string('invited_email', 191)->nullable();
            $table->foreignId('member_id')->nullable()->constrained('trip_members')->nullOnDelete();
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamp('expires_at');
            $table->unsignedInteger('max_uses')->default(1);
            $table->unsignedInteger('uses')->default(0);
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();

            $table->index(['trip_id', 'expires_at']);
        });

        Schema::create('saved_split_groups', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->string('name', 80);
            $table->string('split_method', 20)->default('equal');
            $table->json('participant_ids');
            $table->foreignId('created_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['trip_id', 'created_by']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('saved_split_groups');
        Schema::dropIfExists('trip_invitations');
        Schema::dropIfExists('trip_members');
        Schema::dropIfExists('trips');
    }
};
