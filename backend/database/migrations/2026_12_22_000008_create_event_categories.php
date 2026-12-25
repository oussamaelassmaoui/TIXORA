<?php
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\DB;
return new class extends Migration {
    public function up(): void {
        Schema::create('event_categories', function(Blueprint $t){
            $t->string('id',20)->primary();
            $t->string('name_fr',80)->unique();
            $t->string('name_ar',80)->unique();
            $t->string('icon',20);
            $t->string('color',20);
            $t->boolean('active')->default(true);
            $t->unsignedInteger('position')->default(0);
            $t->timestamps();
        });
        $rows=[
            ['music','Concerts','حفلات موسيقية','music','purple'],
            ['festival','Festivals','مهرجانات','festival','orange'],
            ['business','Conférences','مؤتمرات','business','blue'],
            ['art','Arts & culture','فن وثقافة','art','pink'],
            ['sport','Sport','رياضة','sport','blue'],
            ['workshop','Ateliers','ورشات','workshop','orange'],
            ['exhibition','Expositions','معارض','exhibition','pink'],
            ['other','Autres','أخرى','other','purple'],
        ];
        foreach($rows as $i=>$c) DB::table('event_categories')->insert([
            'id'=>$c[0],'name_fr'=>$c[1],'name_ar'=>$c[2],'icon'=>$c[3],'color'=>$c[4],
            'active'=>true,'position'=>$i+1,'created_at'=>now(),'updated_at'=>now(),
        ]);
    }
    public function down(): void {
        // Never silently remove a catalog that contains real custom categories.
        if(DB::table('event_categories')->whereNotIn('id',['music','festival','business','art','sport','workshop','exhibition','other'])->exists())
            throw new RuntimeException('Custom categories exist. Back up and migrate them before rollback.');
        Schema::dropIfExists('event_categories');
    }
};
