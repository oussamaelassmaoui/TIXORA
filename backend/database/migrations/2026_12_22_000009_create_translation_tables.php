<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;

return new class extends Migration {
    public function up(): void {
        Schema::create('tixora_translations',function(Blueprint $t){
            $t->string('id',64)->primary();
            $t->string('source',16);
            $t->string('target',16);
            $t->text('translation');
            $t->timestamps();
        });
        Schema::create('tixora_translation_usage',function(Blueprint $t){
            $t->string('month',7)->primary();
            $t->unsignedBigInteger('characters')->default(0);
            $t->unsignedBigInteger('requests')->default(0);
            $t->timestamp('blocked_until')->nullable();
            $t->timestamps();
        });
    }
    public function down(): void {
        if(DB::table('tixora_translations')->exists()||DB::table('tixora_translation_usage')->exists())
            throw new RuntimeException('Translation history exists. Back up before rolling back.');
        Schema::dropIfExists('tixora_translation_usage');
        Schema::dropIfExists('tixora_translations');
    }
};
