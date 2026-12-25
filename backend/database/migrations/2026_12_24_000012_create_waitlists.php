<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('events',function(Blueprint $t){
   $t->boolean('waitlist_enabled')->default(false);
   $t->unsignedSmallInteger('waitlist_minutes')->default(30);
  });
  Schema::create('event_waitlist',function(Blueprint $t){
   $t->id();$t->foreignUuid('event_id')->constrained('events')->restrictOnDelete();
   $t->string('category_id',64)->default('');$t->string('email');$t->string('customer',100);
   $t->string('locale',2)->default('fr');$t->string('status',20)->default('waiting');
   $t->timestamp('expires_at')->nullable();$t->string('mail_status',20)->nullable();
   $t->unsignedBigInteger('offer_price_cents')->nullable();
   $t->foreignUuid('order_id')->nullable()->constrained('orders')->restrictOnDelete();
   $t->timestamps();$t->index(['event_id','status','id']);$t->index(['email','status']);$t->index(['status','expires_at']);
  });
 }
 public function down(): void {
  Schema::dropIfExists('event_waitlist');
  Schema::table('events',fn(Blueprint $t)=>$t->dropColumn(['waitlist_enabled','waitlist_minutes']));
 }
};
