<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration {
    public function up(): void {
        Schema::create('customer_sessions',function(Blueprint $table){
            $table->string('token_hash',64)->primary();
            $table->string('email',255);
            $table->unsignedBigInteger('expires_at')->index();
        });
    }

    public function down(): void {
        // Only login sessions, never event, order, ticket or payment data.
        Schema::dropIfExists('customer_sessions');
    }
};
