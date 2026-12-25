<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
return new class extends Migration {
    public function up(): void {
        Schema::table('orders', function (Blueprint $table) {
            $table->string('ticket_email_status', 20)->nullable()->index();
            $table->timestamp('ticket_email_sent_at')->nullable();
            $table->timestamp('ticket_email_attempt_at')->nullable();
        });
    }
    public function down(): void {
        Schema::table('orders', function (Blueprint $table) {
            $table->dropIndex(['ticket_email_status']);
            $table->dropColumn(['ticket_email_status', 'ticket_email_sent_at', 'ticket_email_attempt_at']);
        });
    }
};
