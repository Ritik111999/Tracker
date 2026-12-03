<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('trip_journeys', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by_member_id')->constrained('trip_members')->cascadeOnDelete();
            $table->string('title', 140);
            $table->text('notes')->nullable();
            $table->string('mode', 20)->default('driving');
            $table->unsignedBigInteger('distance_meters')->default(0);
            $table->unsignedInteger('duration_seconds')->default(0);
            $table->unsignedInteger('points_count')->default(0);
            $table->json('route_geojson');
            $table->timestamp('started_at')->nullable();
            $table->timestamp('ended_at')->nullable();
            $table->timestamps();
            $table->softDeletes();

            $table->index(['trip_id', 'started_at']);
        });

        Schema::create('trip_member_locations', function (Blueprint $table) {
            $table->id();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('member_id')->constrained('trip_members')->cascadeOnDelete();
            $table->boolean('is_sharing')->default(false);
            $table->decimal('latitude', 10, 7)->nullable();
            $table->decimal('longitude', 10, 7)->nullable();
            $table->float('accuracy_meters')->nullable();
            $table->float('heading')->nullable();
            $table->float('speed_mps')->nullable();
            $table->timestamp('recorded_at')->nullable();
            $table->timestamps();

            $table->unique(['trip_id', 'member_id']);
            $table->index(['trip_id', 'is_sharing']);
        });

        Schema::create('trip_geofences', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('created_by_member_id')->constrained('trip_members')->cascadeOnDelete();
            $table->string('name', 120);
            $table->decimal('latitude', 10, 7);
            $table->decimal('longitude', 10, 7);
            $table->unsignedInteger('radius_meters')->default(500);
            $table->boolean('notify_on_enter')->default(true);
            $table->boolean('notify_on_exit')->default(true);
            $table->boolean('is_active')->default(true);
            $table->timestamps();

            $table->index(['trip_id', 'is_active']);
        });

        Schema::create('trip_geofence_states', function (Blueprint $table) {
            $table->id();
            $table->foreignId('geofence_id')->constrained('trip_geofences')->cascadeOnDelete();
            $table->foreignId('member_id')->constrained('trip_members')->cascadeOnDelete();
            $table->boolean('is_inside')->default(false);
            $table->timestamp('last_transition_at')->nullable();
            $table->timestamps();

            $table->unique(['geofence_id', 'member_id']);
        });

        Schema::create('trip_location_alerts', function (Blueprint $table) {
            $table->id();
            $table->uuid('uuid')->unique();
            $table->foreignId('trip_id')->constrained()->cascadeOnDelete();
            $table->foreignId('triggered_by_member_id')->constrained('trip_members')->cascadeOnDelete();
            $table->foreignId('target_member_id')->constrained('trip_members')->cascadeOnDelete();
            $table->string('alert_type', 30)->default('missing_check_in');
            $table->string('message', 280)->nullable();
            $table->string('status', 20)->default('ringing');
            $table->timestamp('acknowledged_at')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->timestamps();

            $table->index(['trip_id', 'status']);
            $table->index(['target_member_id', 'status']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('trip_location_alerts');
        Schema::dropIfExists('trip_geofence_states');
        Schema::dropIfExists('trip_geofences');
        Schema::dropIfExists('trip_member_locations');
        Schema::dropIfExists('trip_journeys');
    }
};
