<?php
namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class PublicEventOrderTest extends TestCase
{
    use RefreshDatabase;

    public function test_public_events_are_ordered_by_creation_not_schedule_or_edit_time(): void
    {
        $today=now('Africa/Casablanca')->toDateString();
        $future=now('Africa/Casablanca')->addDays(20)->toDateString();
        $past=now('Africa/Casablanca')->subDay()->toDateString();
        $make=function(string $date,string $status,int $age) {
            $id=(string)Str::uuid();
            $text=json_encode(['fr'=>'Test','ar'=>'اختبار']);
            DB::table('events')->insert([
                'id'=>$id,'title'=>$text,'description'=>$text,'city'=>$text,'venue'=>$text,
                'date'=>$date,'category'=>'music','price_cents'=>10000,'capacity'=>20,
                'status'=>$status,'image'=>'/images/music.jpg',
                'created_at'=>now()->subDays($age),'updated_at'=>now(),
            ]);
            return $id;
        };
        $old=$make($today,'published',5);
        $middle=$make($today,'published',3);
        $new=$make($future,'published',1);
        $make($past,'published',0);
        $make($future,'draft',0);
        $make($future,'archived',0);
        $response=$this->getJson('/api/events')->assertOk()->assertJsonCount(3);
        $this->assertSame([$new,$middle,$old],collect($response->json())->pluck('id')->all());
        $response->assertJsonMissingPath('0.created_at')->assertJsonMissingPath('0.createdAt');
    }
}
