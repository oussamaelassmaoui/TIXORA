<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('role')->default('customer');
            $t->boolean('active')->default(true);
        });
        Schema::create('personal_access_tokens', function (Blueprint $t) {
            $t->id(); $t->morphs('tokenable'); $t->text('name');
            $t->string('token', 64)->unique(); $t->text('abilities')->nullable();
            $t->timestamp('last_used_at')->nullable(); $t->timestamp('expires_at')->nullable()->index(); $t->timestamps();
        });
        Schema::create('events', function (Blueprint $t) {
            $t->uuid('id')->primary(); $t->json('title'); $t->json('description'); $t->json('city'); $t->json('venue');
            $t->string('category', 20); $t->date('date'); $t->unsignedBigInteger('price_cents'); $t->unsignedInteger('capacity');
            $t->string('status', 20)->default('draft'); $t->string('image');
            $t->timestamps(); $t->index(['status','date']);
        });
        Schema::create('orders', function (Blueprint $t) {
            $t->uuid('id')->primary(); $t->foreignUuid('event_id')->constrained('events')->restrictOnDelete();
            $t->string('customer'); $t->string('email'); $t->unsignedInteger('quantity'); $t->unsignedBigInteger('unit_price_cents');
            $t->string('method', 20); $t->string('status', 20)->default('pending'); $t->timestamp('paid_at')->nullable(); $t->timestamp('cancelled_at')->nullable();
            $t->foreignId('paid_by')->nullable()->constrained('users')->restrictOnDelete();
            $t->timestamps(); $t->index(['event_id','status']);
        });
        Schema::create('tickets', function (Blueprint $t) {
            $t->id(); $t->foreignUuid('order_id')->constrained('orders')->restrictOnDelete();
            $t->string('code', 64)->unique(); $t->timestamp('checked_at')->nullable();
            $t->foreignId('checked_by')->nullable()->constrained('users')->restrictOnDelete(); $t->timestamps();
        });
        Schema::create('event_staff', function (Blueprint $t) {
            $t->uuid('id')->primary(); $t->string('name'); $t->string('email')->unique(); $t->string('role', 20); $t->boolean('active')->default(true); $t->timestamps();
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('event_staff'); Schema::dropIfExists('tickets'); Schema::dropIfExists('orders'); Schema::dropIfExists('events');
        Schema::dropIfExists('personal_access_tokens');
        Schema::table('users', fn(Blueprint $t) => $t->dropColumn(['role','active']));
    }
};
