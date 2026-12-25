<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::create('promo_codes', function(Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('code',32)->unique();
            $t->string('type',16);
            $t->unsignedInteger('value'); // integer percentage or fixed cents per ticket
            $t->foreignUuid('event_id')->nullable()->constrained('events')->restrictOnDelete();
            $t->string('category_id',64)->nullable();
            $t->date('expires_on')->nullable();
            $t->unsignedInteger('max_uses')->nullable();
            $t->unsignedInteger('uses')->default(0);
            $t->boolean('active')->default(true);
            $t->timestamps();
        });
        Schema::table('orders', function(Blueprint $t) {
            $t->foreignUuid('promo_id')->nullable()->constrained('promo_codes')->restrictOnDelete();
            $t->string('promo_code',32)->nullable();
            $t->unsignedBigInteger('original_unit_price_cents')->nullable();
            $t->index(['promo_id','status']);
        });
    }
    public function down(): void {
        Schema::table('orders', function(Blueprint $t) {
            $t->dropIndex(['promo_id','status']);
            $t->dropForeign(['promo_id']);
            $t->dropColumn(['promo_id','promo_code','original_unit_price_cents']);
        });
        Schema::dropIfExists('promo_codes');
    }
};
