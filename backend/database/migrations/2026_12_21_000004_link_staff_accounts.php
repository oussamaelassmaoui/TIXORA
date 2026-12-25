<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::table('event_staff', function(Blueprint $t) {
            $t->foreignId('user_id')->nullable()->unique()->constrained('users')->restrictOnDelete();
        });
    }
    public function down(): void {
        Schema::table('event_staff', function(Blueprint $t) {
            $t->dropForeign(['user_id']);
            $t->dropUnique(['user_id']);
            $t->dropColumn('user_id');
        });
    }
};
