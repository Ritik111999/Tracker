<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('mobile', 30)->nullable()->after('email');
            $table->string('upi_id', 120)->nullable()->after('mobile');
            $table->string('preferred_currency', 3)->default('INR')->after('upi_id');
            $table->string('timezone', 64)->default('Asia/Kolkata')->after('preferred_currency');
            $table->string('theme', 10)->default('system')->after('timezone');
            $table->string('avatar_path')->nullable()->after('theme');
            $table->json('notification_preferences')->nullable()->after('avatar_path');
            $table->timestamp('last_login_at')->nullable()->after('notification_preferences');
            $table->softDeletes();
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropSoftDeletes();
            $table->dropColumn([
                'mobile', 'upi_id', 'preferred_currency', 'timezone', 'theme',
                'avatar_path', 'notification_preferences', 'last_login_at',
            ]);
        });
    }
};
