<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
 public function up(): void {
  Schema::table('customer_notifications',function(Blueprint $t){
   // NULL for all existing notices: do not replay historical e-mails.
   $t->string('email_state',16)->nullable();
   $t->text('email_context')->nullable();
   $t->timestamp('email_attempt_at')->nullable();
   $t->index(['email_state','created_at'],'customer_notice_email_queue');
  });
 }
 public function down(): void {
  Schema::table('customer_notifications',function(Blueprint $t){
   $t->dropIndex('customer_notice_email_queue');$t->dropColumn(['email_state','email_context','email_attempt_at']);
  });
 }
};
