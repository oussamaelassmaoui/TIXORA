<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
 public function up(): void {
  Schema::table('events',function(Blueprint $t){$t->string('seating_mode',12)->default('free');$t->unsignedInteger('seat_hold_minutes')->default(1440);$t->unsignedSmallInteger('seat_row_size')->default(12);});
  Schema::table('orders',function(Blueprint $t){$t->timestamp('seat_hold_expires_at')->nullable();$t->json('seat_labels')->nullable();$t->index(['status','seat_hold_expires_at']);});
  Schema::create('event_seats',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('events')->restrictOnDelete();
   $t->string('category_id',64)->nullable();$t->unsignedSmallInteger('zone_no');$t->unsignedInteger('row_no');$t->unsignedSmallInteger('seat_no');$t->string('label',32);
   $t->boolean('blocked')->default(false);$t->foreignUuid('order_id')->nullable()->constrained('orders')->restrictOnDelete();
   $t->unique(['event_id','zone_no','row_no','seat_no']);$t->index(['event_id','category_id','blocked','order_id']);
  });
  Schema::table('tickets',function(Blueprint $t){$t->foreignUuid('seat_id')->nullable()->constrained('event_seats')->restrictOnDelete();$t->string('seat_label',32)->nullable();});
 }
 public function down(): void {
  if(DB::table('events')->where('seating_mode','!=','free')->exists()||DB::table('orders')->whereNotNull('seat_labels')->exists()||DB::table('event_seats')->exists())
   throw new \RuntimeException('Seating history exists; do not erase assigned seats.');
  Schema::table('tickets',function(Blueprint $t){$t->dropForeign(['seat_id']);$t->dropColumn(['seat_id','seat_label']);});
  Schema::dropIfExists('event_seats');
  Schema::table('orders',function(Blueprint $t){$t->dropIndex(['status','seat_hold_expires_at']);$t->dropColumn(['seat_hold_expires_at','seat_labels']);});
  Schema::table('events',fn(Blueprint $t)=>$t->dropColumn(['seating_mode','seat_hold_minutes','seat_row_size']));
 }
};
