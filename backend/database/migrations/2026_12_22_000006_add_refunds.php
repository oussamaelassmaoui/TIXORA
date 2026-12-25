<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('events',function(Blueprint $t){$t->integer('cancel_hours')->default(48);$t->boolean('allow_partial_refunds')->default(true);});
  Schema::table('orders',function(Blueprint $t){
   $t->integer('cancel_hours')->nullable();$t->boolean('allow_partial_refunds')->nullable();
   $t->unsignedInteger('cancelled_quantity')->default(0);$t->unsignedBigInteger('refunded_cents')->default(0);
   $t->unsignedBigInteger('refund_pending_cents')->default(0);$t->unsignedInteger('refund_pending_count')->default(0);
  });
  Schema::create('ticket_refunds',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('order_id')->constrained('orders')->restrictOnDelete();
   $t->unsignedInteger('quantity');$t->unsignedBigInteger('amount_cents');$t->string('status',20);
   $t->string('reason',500);$t->foreignId('requested_by')->nullable()->constrained('users')->restrictOnDelete();
   $t->foreignId('confirmed_by')->nullable()->constrained('users')->restrictOnDelete();$t->timestamp('confirmed_at')->nullable();
   $t->timestamps();$t->index(['order_id','status']);
  });
  Schema::table('tickets',function(Blueprint $t){$t->foreignUuid('refund_id')->nullable()->constrained('ticket_refunds')->restrictOnDelete();});
 }
 public function down(): void {
  Schema::table('tickets',function(Blueprint $t){$t->dropForeign(['refund_id']);$t->dropColumn('refund_id');});
  Schema::dropIfExists('ticket_refunds');
  Schema::table('orders',fn(Blueprint $t)=>$t->dropColumn(['cancel_hours','allow_partial_refunds','cancelled_quantity','refunded_cents','refund_pending_cents','refund_pending_count']));
  Schema::table('events',fn(Blueprint $t)=>$t->dropColumn(['cancel_hours','allow_partial_refunds']));
 }
};
