<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::table('events', function(Blueprint $t) {
            $t->json('ticket_details')->nullable();
            $t->json('ticket_categories')->nullable();
        });
        Schema::table('orders', function(Blueprint $t) {
            $t->json('ticket_category')->nullable();
            $t->string('ticket_locale',2)->default('fr');
            $t->string('download_token_hash',64)->nullable();
        });
    }
    public function down(): void {
        Schema::table('orders',fn(Blueprint $t)=>$t->dropColumn(['ticket_category','ticket_locale','download_token_hash']));
        Schema::table('events',fn(Blueprint $t)=>$t->dropColumn(['ticket_details','ticket_categories']));
    }
};
