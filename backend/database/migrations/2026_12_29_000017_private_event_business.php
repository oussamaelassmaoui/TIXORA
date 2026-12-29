<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  Schema::table('private_payments',function(Blueprint $t){
   $t->timestamp('voided_at')->nullable();$t->foreignId('voided_by')->nullable()->constrained('users')->restrictOnDelete();$t->string('void_reason',240)->nullable();
  });
  Schema::table('private_events',function(Blueprint $t){
   $t->boolean('reminders_enabled')->default(false);$t->string('logo_path',80)->nullable();$t->text('business_identity')->nullable();
  });
  Schema::table('private_guests',function(Blueprint $t){
   $t->string('rsvp_hash',64)->nullable()->unique();$t->string('rsvp_status',20)->default('pending');$t->timestamp('rsvp_at')->nullable();$t->string('reminder_status',20)->nullable();
  });
  Schema::create('private_tables',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->string('name',40);$t->unsignedSmallInteger('capacity');$t->unsignedTinyInteger('x')->default(50);$t->unsignedTinyInteger('y')->default(50);$t->timestamps();$t->unique(['event_id','name']);
  });
  Schema::create('private_expenses',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->string('label',180);$t->string('provider',180)->nullable();$t->string('contact',180)->nullable();$t->unsignedBigInteger('amount_cents');$t->boolean('paid')->default(false);$t->timestamp('voided_at')->nullable();$t->foreignId('created_by')->constrained('users')->restrictOnDelete();$t->timestamps();
  });
  Schema::create('private_tasks',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->string('label',180);$t->string('owner',180)->nullable();$t->date('due_date')->nullable();$t->boolean('done')->default(false);$t->timestamps();
  });
  Schema::create('private_design_templates',function(Blueprint $t){
   $t->uuid('id')->primary();$t->string('name',100);$t->text('design');$t->string('background',80)->nullable();$t->string('logo_path',80)->nullable();$t->foreignId('created_by')->constrained('users')->restrictOnDelete();$t->timestamps();
  });
  Schema::create('private_documents',function(Blueprint $t){
   $t->uuid('id')->primary();$t->foreignUuid('event_id')->constrained('private_events')->restrictOnDelete();$t->string('kind',20);$t->string('number',48)->unique();$t->longText('snapshot');$t->foreignId('created_by')->constrained('users')->restrictOnDelete();$t->timestamps();
  });
 }
 public function down(): void {throw new \RuntimeException('Migration V35 additive: rollback automatique interdit pour conserver les données.');}
};
