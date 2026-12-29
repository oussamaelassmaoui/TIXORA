<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
 public function up(): void {
  foreach(['events','orders'] as $table) Schema::table($table,function(Blueprint $t){
   $t->string('cancel_fee_type',12)->default('percent');
   $t->unsignedInteger('cancel_fee_value')->default(0); // basis points or MAD centimes
  });
  Schema::table('ticket_refunds',fn(Blueprint $t)=>$t->unsignedBigInteger('fee_cents')->default(0));
 }
 public function down(): void {
  Schema::table('ticket_refunds',fn(Blueprint $t)=>$t->dropColumn('fee_cents'));
  foreach(['events','orders'] as $table) Schema::table($table,fn(Blueprint $t)=>$t->dropColumn(['cancel_fee_type','cancel_fee_value']));
 }
};
