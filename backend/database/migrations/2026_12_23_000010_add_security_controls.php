<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::table('users',function(Blueprint $t){
            $t->text('admin_totp_secret')->nullable();
            $t->unsignedBigInteger('admin_totp_last_step')->nullable();
        });
        Schema::table('orders',function(Blueprint $t){
            $t->string('reservation_key',64)->nullable();
            $t->string('reservation_fingerprint',64)->nullable();
            $t->unique(['event_id','reservation_key'],'orders_reservation_key_unique');
        });
        Schema::create('tixora_security_audit',function(Blueprint $t){
            $t->id();$t->unsignedBigInteger('actor_id')->nullable();
            $t->string('action',100);$t->string('target_id',64)->nullable();
            $t->unsignedSmallInteger('status');$t->timestamp('created_at')->index();
        });
    }
    public function down(): void {
        throw new RuntimeException('V19 security history and enrollment must not be removed automatically. Restore a verified backup if required.');
    }
};
