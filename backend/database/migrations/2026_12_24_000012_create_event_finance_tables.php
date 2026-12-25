<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
 public function up(): void {
  Schema::create('event_commission_rates',function(Blueprint $t){
   $t->id();$t->foreignUuid('event_id')->constrained('events')->restrictOnDelete();
   $t->unsignedSmallInteger('rate_bps');$t->foreignId('created_by')->constrained('users')->restrictOnDelete();
   $t->timestamps();$t->index(['event_id','id']);
  });
  Schema::create('event_finance_settlements',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('events')->restrictOnDelete();
   $t->string('direction',20);$t->unsignedBigInteger('amount_cents');$t->string('reference',100);
   $t->date('transfer_date');$t->foreignId('created_by')->constrained('users')->restrictOnDelete();
   $t->timestamp('voided_at')->nullable();$t->foreignId('voided_by')->nullable()->constrained('users')->restrictOnDelete();
   $t->string('void_reason',300)->nullable();$t->timestamps();$t->unique(['event_id','reference']);
  });
 }
 public function down(): void {
  // Do not erase financial history with an accidental rollback.
  if(DB::table('event_finance_settlements')->exists()||DB::table('event_commission_rates')->exists())
   throw new \RuntimeException('Financial history exists. Export and migrate it before rollback.');
  Schema::dropIfExists('event_finance_settlements');Schema::dropIfExists('event_commission_rates');
 }
};
