<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
 public function up(): void {
  Schema::create('customer_notifications',function(Blueprint $t){
   $t->uuid('id')->primary();$t->string('recipient',64);$t->uuid('order_id');$t->string('kind',32);
   $t->string('dedup',64)->unique();$t->timestamp('created_at');$t->timestamp('read_at')->nullable();
   $t->index(['recipient','created_at']);$t->index(['recipient','read_at']);
  });
  Schema::create('customer_push_subscriptions',function(Blueprint $t){
   $t->string('id',64)->primary();$t->string('recipient',64)->index();$t->string('session_hash',64)->index();
   $t->text('endpoint');$t->timestamp('created_at');
  });
  Schema::create('customer_push_deliveries',function(Blueprint $t){
   $t->bigIncrements('id');$t->uuid('notification_id');$t->string('subscription_id',64);
   $t->unsignedTinyInteger('attempts')->default(0);$t->timestamp('available_at')->index();$t->timestamp('sent_at')->nullable();
   $t->foreign('notification_id')->references('id')->on('customer_notifications')->cascadeOnDelete();
   $t->foreign('subscription_id')->references('id')->on('customer_push_subscriptions')->cascadeOnDelete();
   $t->unique(['notification_id','subscription_id'],'customer_push_unique');
  });
 }
 public function down(): void {
  Schema::dropIfExists('customer_push_deliveries');Schema::dropIfExists('customer_push_subscriptions');Schema::dropIfExists('customer_notifications');
 }
};
