<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
 public function up(): void {
  Schema::table('customer_notifications',function(Blueprint $t){
   $t->timestamp('dismissed_at')->nullable();
   $t->index(['recipient','dismissed_at'],'customer_notice_visible');
  });
 }
 public function down(): void {
  Schema::table('customer_notifications',function(Blueprint $t){
   $t->dropIndex('customer_notice_visible');$t->dropColumn('dismissed_at');
  });
 }
};
