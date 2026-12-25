<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
 public function up(): void {
  Schema::create('organizer_profiles',function(Blueprint $t){
   $t->foreignId('user_id')->primary()->constrained('users')->restrictOnDelete();
   $t->string('slug',64)->unique(); $t->string('name',100);
   $t->text('description')->nullable(); $t->string('city',100)->nullable(); $t->string('country',100)->nullable();
   foreach(['website','instagram','facebook','tiktok','contact_email','logo','cover'] as $field)$t->string($field,255)->nullable();
   $t->string('phone',40)->nullable();
   $t->boolean('published')->default(false);$t->boolean('verified')->default(false);$t->boolean('admin_hidden')->default(false);
   $t->timestamps();
  });
 }
 public function down(): void {
  if(\Illuminate\Support\Facades\DB::table('organizer_profiles')->exists())throw new \RuntimeException('Export organizer profiles before rollback.');
  Schema::dropIfExists('organizer_profiles');
 }
};
