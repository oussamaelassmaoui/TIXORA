<?php

namespace Tests\Feature;

use App\Services\TicketPdf;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class CustomerAccountTest extends TestCase
{
    use RefreshDatabase;

    private function order(string $email,string $status,string $code): string {
        $event=(string)Str::uuid();$id=(string)Str::uuid();
        DB::table('events')->insert([
            'id'=>$event,'title'=>json_encode(['fr'=>'Test concert','ar'=>'حفل']),'description'=>json_encode(['fr'=>'','ar'=>'']),
            'city'=>json_encode(['fr'=>'Rabat','ar'=>'الرباط']),'venue'=>json_encode(['fr'=>'Test','ar'=>'اختبار']),
            'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),'price_cents'=>10000,'capacity'=>10,
            'status'=>'published','image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now(),
        ]);
        DB::table('orders')->insert(['id'=>$id,'event_id'=>$event,'customer'=>'Test','email'=>$email,'quantity'=>1,
            'unit_price_cents'=>10000,'method'=>'cash','status'=>$status,'created_at'=>now(),'updated_at'=>now()]);
        if($status==='paid')DB::table('tickets')->insert(['order_id'=>$id,'code'=>$code,'created_at'=>now(),'updated_at'=>now()]);
        return $id;
    }
    public function test_email_proof_private_orders_pdf_and_logout(): void {
        config(['mail.default'=>'smtp','app.key'=>'base64:'.base64_encode(random_bytes(32))]);
        $email='client@example.test';$code=null;
        $own=$this->order($email,'paid',str_repeat('A',48));
        $pending=$this->order($email,'pending','');
        $other=$this->order('other@example.test','paid',str_repeat('B',48));
        $mailer=\Mockery::mock(\Illuminate\Mail\Mailer::class);
        $mailer->shouldReceive('send')->once()->andReturnUsing(function($views,$data,$callback) use(&$code,$email) {
            preg_match('/\b[0-9]{6}\b/',$data['text'],$m);$code=$m[0];
            $message=\Mockery::mock(\Illuminate\Mail\Message::class);
            $message->shouldReceive('to')->once()->with($email)->andReturnSelf();
            $message->shouldReceive('subject')->once()->andReturnSelf();
            $callback($message);
            return new \stdClass;
        });
        Mail::shouldReceive('mailer')->once()->with('smtp')->andReturn($mailer);
        $this->getJson('/api/customer/orders')->assertUnauthorized();
        $this->getJson('/api/customer/orders/'.$own.'/pdf')->assertUnauthorized();
        $request=$this->postJson('/api/customer/request-code',['email'=>$email,'locale'=>'fr'])->assertOk();
        $challenge=$request->json('challenge');$this->assertNotNull($code);
        $this->assertArrayNotHasKey('code',$request->json());
        $this->postJson('/api/customer/request-code',['email'=>$email])->assertStatus(429);
        $wrong=$code==='100000'?'100001':'100000';
        $this->postJson('/api/customer/verify-code',compact('email','challenge')+['code'=>$wrong])->assertStatus(422);
        $token=$this->postJson('/api/customer/verify-code',compact('email','challenge','code'))->assertOk()->assertJsonPath('expiresIn',28800)->json('token');
        $this->assertSame(64,strlen($token));
        $this->postJson('/api/customer/verify-code',compact('email','challenge','code'))->assertStatus(422);
        $h=['Authorization'=>'Bearer '.$token];
        $data=$this->getJson('/api/customer/orders',$h)->assertOk()->assertJsonCount(2,'orders');
        $this->assertEqualsCanonicalizing([$own,$pending],array_column($data->json('orders'),'id'));
        $this->assertSame(str_repeat('A',48),collect($data->json('orders'))->firstWhere('id',$own)['tickets'][0]['code']);
        $this->getJson('/api/admin/data',$h)->assertUnauthorized();
        $this->getJson('/api/customer/orders/'.$other.'/pdf',$h)->assertNotFound();
        $this->getJson('/api/customer/orders/'.$pending.'/pdf',$h)->assertNotFound();
        $this->getJson('/api/customer/orders/'.$own.'/tickets/'.str_repeat('B',48).'/pdf',$h)->assertNotFound();
        $renderer=\Mockery::mock(TicketPdf::class);
        $renderer->shouldReceive('render')->once()->with($own,null)->andReturn('%PDF-test');
        $renderer->shouldReceive('render')->once()->with($own,str_repeat('A',48))->andReturn('%PDF-test');
        $this->app->instance(TicketPdf::class,$renderer);
        $this->getJson('/api/customer/orders/'.$own.'/pdf',$h)->assertOk()->assertHeader('Content-Type','application/pdf');
        $this->getJson('/api/customer/orders/'.$own.'/tickets/'.str_repeat('A',48).'/pdf',$h)->assertOk();
        $this->postJson('/api/customer/logout',[],$h)->assertOk();
        $this->getJson('/api/customer/orders',$h)->assertUnauthorized();
    }

    public function test_remembered_session_survives_cache_clear_and_expires_or_revokes(): void {
        config(['app.key'=>'base64:'.base64_encode(random_bytes(32))]);
        $email='remember@example.test';
        $login=function(bool $remember) use($email):string {
            $challenge=bin2hex(random_bytes(16));$code='123456';
            $key='tixora:customer:'.hash('sha256',$email);
            Cache::put($key.':otp',[
                'challenge'=>$challenge,
                'proof'=>hash_hmac('sha256',$email.'|'.$challenge.'|'.$code,(string)config('app.key')),
                'attempts'=>0,'expires'=>time()+600,
            ],600);
            return $this->postJson('/api/customer/verify-code',compact('email','challenge','code','remember'))
                ->assertOk()->assertJsonPath('expiresIn',$remember?2592000:28800)->json('token');
        };
        $short=$login(false);$long=$login(true);$revoked=$login(true);
        $headers=fn(string $token)=>['Authorization'=>'Bearer '.$token];
        $this->assertDatabaseHas('customer_sessions',['token_hash'=>hash('sha256',$long),'email'=>$email]);
        $this->assertDatabaseMissing('customer_sessions',['token_hash'=>$long]);
        Cache::flush();
        $this->getJson('/api/customer/orders',$headers($long))->assertOk();
        $this->getJson('/api/customer/orders',$headers($short))->assertOk();
        $this->postJson('/api/customer/logout',[],$headers($revoked))->assertOk();
        $this->getJson('/api/customer/orders',$headers($revoked))->assertUnauthorized();
        $this->assertDatabaseMissing('customer_sessions',['token_hash'=>hash('sha256',$revoked)]);
        $this->travel(9)->hours();
        $this->getJson('/api/customer/orders',$headers($short))->assertUnauthorized();
        $this->getJson('/api/customer/orders',$headers($long))->assertOk();
        $this->travel(30)->days();
        $this->getJson('/api/customer/orders',$headers($long))->assertUnauthorized();
        $this->travelBack();
    }
}
