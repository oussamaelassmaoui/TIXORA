<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
 public function up(): void {
  Schema::table('events',function(Blueprint $t){
   $t->foreignId('organizer_id')->nullable()->constrained('users')->restrictOnDelete();
   $t->index('organizer_id');
  });
  Schema::table('users',function(Blueprint $t){
   $t->foreignUuid('scanner_event_id')->nullable()->constrained('events')->restrictOnDelete();
   $t->index('scanner_event_id');
  });
 }
 public function down(): void {
  // Never silently turn restricted accounts into global scanners on rollback.
  if(\Illuminate\Support\Facades\DB::table('users')->whereNotNull('scanner_event_id')->orWhere('role','organizer')->exists()
     ||\Illuminate\Support\Facades\DB::table('events')->whereNotNull('organizer_id')->exists())
   throw new \RuntimeException('Remove or migrate organizer/scanner assignments before rollback.');
  Schema::table('users',function(Blueprint $t){$t->dropForeign(['scanner_event_id']);$t->dropIndex(['scanner_event_id']);$t->dropColumn('scanner_event_id');});
  Schema::table('events',function(Blueprint $t){$t->dropForeign(['organizer_id']);$t->dropIndex(['organizer_id']);$t->dropColumn('organizer_id');});
 }
};
