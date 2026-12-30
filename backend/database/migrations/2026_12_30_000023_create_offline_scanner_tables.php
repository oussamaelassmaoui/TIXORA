<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
 public function up(): void {
  Schema::create('offline_scan_sessions',function(Blueprint $t){
   $t->uuid('id')->primary();
   $t->foreignUuid('event_id')->constrained('events')->restrictOnDelete();
   $t->foreignId('operator_id')->constrained('users')->restrictOnDelete();
   $t->date('event_day');
   $t->timestamp('expires_at');
   $t->timestamp('closed_at')->nullable();
   $t->timestamps();
   $t->index(['event_id','closed_at','expires_at'],'offline_scan_active_event');
  });
  Schema::create('offline_scan_receipts',function(Blueprint $t){
   $t->foreignUuid('session_id')->constrained('offline_scan_sessions')->restrictOnDelete();
   $t->uuid('client_id');
   $t->unsignedBigInteger('ticket_id');
   $t->string('result',16);
   $t->timestamp('created_at');
   $t->primary(['session_id','client_id']);
  });
 }
 public function down(): void {
  Schema::dropIfExists('offline_scan_receipts');
  Schema::dropIfExists('offline_scan_sessions');
 }
};
