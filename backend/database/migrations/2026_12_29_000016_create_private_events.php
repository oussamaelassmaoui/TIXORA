<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
 public function up(): void {
  Schema::create('private_events',function(Blueprint $t){
   $t->uuid('id')->primary();$t->string('title',180);$t->string('client',180);$t->string('client_email',254)->nullable();$t->string('client_phone',40)->nullable();
   $t->string('category',80);$t->date('date');$t->string('time',5);$t->string('venue',240);$t->unsignedInteger('capacity');$t->unsignedBigInteger('price_cents');$t->unsignedTinyInteger('release_percent')->default(100);
   $t->string('status',20)->default('draft');$t->text('design');$t->string('background',80)->nullable();$t->foreignId('created_by')->constrained('users')->restrictOnDelete();$t->timestamps();
  });
  Schema::create('private_guests',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();
   $t->string('name',180);$t->string('email',254)->nullable();$t->string('phone',40)->nullable();$t->string('category',80)->nullable();$t->string('table_name',40)->nullable();
   $t->unsignedSmallInteger('places');$t->unsignedSmallInteger('entered')->default(0);
   $t->string('code',48)->unique()->nullable();$t->string('email_status',20)->nullable();$t->timestamp('revoked_at')->nullable();$t->timestamps();
   $t->index(['event_id','revoked_at']);
  });
  Schema::create('private_payments',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->unsignedBigInteger('amount_cents');$t->string('method',20);$t->string('reference',100);$t->foreignId('created_by')->constrained('users')->restrictOnDelete();$t->timestamps();$t->unique(['event_id','reference']);
  });
  Schema::create('private_event_scanners',function(Blueprint $t){
   $t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->foreignId('user_id')->constrained('users')->restrictOnDelete();$t->primary(['event_id','user_id']);
  });
  Schema::create('private_checkins',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->foreignUuid('guest_id')->constrained('private_guests')->restrictOnDelete();$t->foreignId('user_id')->constrained('users')->restrictOnDelete();$t->unsignedSmallInteger('quantity');$t->timestamps();
  });
 }
 public function down(): void {
  foreach(['private_checkins','private_event_scanners','private_payments','private_guests','private_events'] as $table)
   if(DB::table($table)->exists())throw new \RuntimeException('Private event history exists; rollback refused.');
  foreach(['private_checkins','private_event_scanners','private_payments','private_guests','private_events'] as $table)Schema::dropIfExists($table);
 }
};
