<?php
namespace Tests\Feature;
use App\Models\User;
use App\Jobs\SendTicketEmail;
use App\Services\TicketPdf;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Mail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class EventoraApiTest extends TestCase
{
    use RefreshDatabase;
    private function adminToken(): string
    {
        $u=User::create(['name'=>'Test','email'=>'admin@example.test','password'=>Hash::make('LocalTestPass123!')]);
        $u->role='admin'; $u->save();
        return $this->postJson('/api/login',['email'=>$u->email,'password'=>'LocalTestPass123!'])->assertOk()->json('token');
    }
    private function event(array $headers,int $capacity=2): string
    {
        return $this->postJson('/api/admin/events',[
            'title'=>['fr'=>'Test concert','ar'=>'اختبار'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],
            'venue'=>['fr'=>'Test','ar'=>'اختبار'],'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),
            'price'=>150.25,'capacity'=>$capacity,'status'=>'published'
        ],$headers)->assertCreated()->json('id');
    }
    public function test_public_availability_matches_reservations_and_cancellations(): void
    {
        Queue::fake();
        $h=['Authorization'=>'Bearer '.$this->adminToken()];
        $id=$this->event($h,5);
        $other=$this->event($h,10);
        $remaining=function(string $eventId): int {
            $events=$this->getJson('/api/events')->assertOk()->json();
            $event=collect($events)->firstWhere('id',$eventId);
            $this->assertNotNull($event);
            $this->assertIsInt($event['remaining']);
            $this->assertArrayNotHasKey('allocated',$event);
            $this->assertArrayNotHasKey('orders',$event);
            return $event['remaining'];
        };
        $this->assertSame(5,$remaining($id));
        $payload=['eventId'=>$id,'customer'=>'Test','email'=>'test@example.test','quantity'=>3];
        $ref=$this->postJson('/api/orders',$payload)->assertCreated()->json('reference');
        $this->assertSame(2,$remaining($id));
        $this->assertSame(10,$remaining($other));
        $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$h)->assertOk();
        $this->assertSame(2,$remaining($id)); // payment does not consume twice
        $this->postJson('/api/orders',$payload)->assertStatus(409);
        $ref2=$this->postJson('/api/orders',array_replace($payload,['quantity'=>2]))->assertCreated()->json('reference');
        $this->assertSame(0,$remaining($id));
        $this->postJson('/api/orders',array_replace($payload,['quantity'=>1]))->assertStatus(409);
        $this->postJson('/api/admin/orders/'.$ref2.'/cancel',[],$h)->assertOk();
        $this->assertSame(2,$remaining($id));
        $this->patchJson('/api/admin/events/'.$id.'/status',['status'=>'archived'],$h)->assertOk();
        $this->assertNull(collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$id));
    }
    public function test_independent_category_stock_stable_ids_and_legacy_safety(): void
    {
        Queue::fake();
        $h=['Authorization'=>'Bearer '.$this->adminToken()];
        $event=[
            'title'=>['fr'=>'Concert V10','ar'=>'حفل'],'description'=>['fr'=>'','ar'=>''],
            'city'=>['fr'=>'Rabat','ar'=>'الرباط'],'venue'=>['fr'=>'Test','ar'=>'اختبار'],
            'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),'price'=>100,'capacity'=>5,'status'=>'published',
            'ticket_categories'=>[
                ['id'=>'standard','fr'=>'Standard','ar'=>'عادي','price'=>100,'capacity'=>3],
                ['id'=>'vip','fr'=>'VIP','ar'=>'مميز','price'=>200,'capacity'=>2],
            ],
        ];
        $invalid=$event;$invalid['ticket_categories'][1]['capacity']=1;
        $this->postJson('/api/admin/events',$invalid,$h)->assertStatus(422);
        $mixed=$event;unset($mixed['ticket_categories'][1]['capacity']);
        $this->postJson('/api/admin/events',$mixed,$h)->assertStatus(422);
        $id=$this->postJson('/api/admin/events',$event,$h)->assertCreated()->json('id');
        $get=function() use($id) {return collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$id);};
        $initial=$get();
        $this->assertSame('independent',$initial['category_mode']);
        $standard=$initial['ticket_categories'][0]['id'];$vip=$initial['ticket_categories'][1]['id'];
        $event['ticket_categories'][0]['id']=$standard;$event['ticket_categories'][1]['id']=$vip;
        $payload=['eventId'=>$id,'customer'=>'Test','email'=>'vip@example.test','quantity'=>2,'categoryId'=>$vip];
        $ref=$this->postJson('/api/orders',$payload)->assertCreated()->assertJsonPath('amount',400)->json('reference');
        $this->assertSame(0,$get()['ticket_categories'][1]['remaining']);
        $this->assertSame(3,$get()['ticket_categories'][0]['remaining']);
        $this->postJson('/api/orders',array_replace($payload,['quantity'=>1]))->assertStatus(409);
        $this->assertSame(3,$get()['remaining']);
        $changed=$event;$changed['ticket_categories'][1]['capacity']=1;$changed['ticket_categories'][0]['capacity']=4;
        $this->putJson('/api/admin/events/'.$id,$changed,$h)->assertStatus(409);
        $renamed=$event;$renamed['ticket_categories'][1]['fr']='Premium';$renamed['ticket_categories'][1]['price']=250;
        $this->putJson('/api/admin/events/'.$id,$renamed,$h)->assertOk();
        $this->assertSame($vip,$get()['ticket_categories'][1]['id']);
        $this->assertSame(0,$get()['ticket_categories'][1]['remaining']);
        $this->assertDatabaseHas('orders',['id'=>$ref,'unit_price_cents'=>20000]);
        $this->postJson('/api/admin/orders/'.$ref.'/cancel',[],$h)->assertOk();
        $this->assertSame(2,$get()['ticket_categories'][1]['remaining']);
        $paid=$this->postJson('/api/orders',$payload)->assertCreated()->assertJsonPath('amount',500)->json('reference');
        $this->postJson('/api/admin/orders/'.$paid.'/cash',[],$h)->assertOk();
        $this->assertSame(0,$get()['ticket_categories'][1]['remaining']);
        $this->postJson('/api/orders',array_replace($payload,['categoryId'=>$standard,'quantity'=>3]))->assertCreated();
        $this->assertSame(0,$get()['remaining']);
        $legacy=$this->event($h,5);
        $this->postJson('/api/orders',array_replace($payload,['eventId'=>$legacy,'categoryId'=>null,'quantity'=>1]))->assertCreated();
        $this->putJson('/api/admin/events/'.$legacy,$event,$h)->assertStatus(409);
        $legacyPublic=collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$legacy);
        $this->assertSame('shared',$legacyPublic['category_mode']);
        $this->assertSame(4,$legacyPublic['remaining']);
    }
    public function test_full_cash_flow_and_access_control(): void
    {
        Queue::fake();
        $this->getJson('/api/admin/data')->assertUnauthorized();
        $this->postJson('/api/login',['email'=>'unknown@example.test','password'=>'notThePassword'])->assertUnauthorized();
        $token=$this->adminToken(); $h=['Authorization'=>'Bearer '.$token];
        $id=$this->event($h);
        $this->getJson('/api/events')->assertOk()->assertJsonPath('0.id',$id);
        $payload=['eventId'=>$id,'customer'=>'Client Test','email'=>'customer@example.test','quantity'=>2];
        $ref=$this->postJson('/api/orders',$payload)->assertCreated()->assertJsonPath('amount',300.5)->json('reference');
        $this->postJson('/api/orders',$payload)->assertStatus(409);
        $this->getJson('/api/admin/data',$h)->assertJsonCount(0,'ticketRecords')->assertJsonPath('orders.0.status','pending');
        Queue::assertNothingPushed();
        $this->postJson('/api/admin/orders/'.$ref.'/ticket-email',[],$h)->assertStatus(409);
        $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$h)->assertOk()->assertJsonPath('ticketEmailStatus','queued');
        Queue::assertPushed(SendTicketEmail::class,fn($job)=>$job->orderId===$ref);
        $this->assertDatabaseHas('orders',['id'=>$ref,'ticket_email_status'=>'queued']);
        $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$h)->assertStatus(409);
        $data=$this->getJson('/api/admin/data',$h)->assertJsonCount(2,'ticketRecords')->assertJsonPath('orders.0.status','paid');
        $this->assertGreaterThan($data->json('ticketRecords.1.id'),$data->json('ticketRecords.0.id'));
        $this->assertNotNull($data->json('ticketRecords.0.createdAt'));
        $code=$data->json('ticketRecords.0.code');
        $this->assertSame(48,strlen($code));
        $this->postJson('/api/admin/check-in',['code'=>$code],$h)->assertJsonPath('result','valid')->assertJsonPath('customer','Client Test')->assertJsonStructure(['checkedAt']);
        $records=$this->getJson('/api/admin/data',$h)->assertOk()->json('ticketRecords');
        $used=collect($records)->firstWhere('code',$code);
        $this->assertTrue($used['used']);
        $this->assertNotNull($used['checkedAt']);
        $this->postJson('/api/admin/check-in',['code'=>$code],$h)->assertJsonPath('result','used');
        $this->postJson('/api/admin/check-in',['code'=>'wrong'],$h)->assertJsonPath('result','invalid');
        $this->assertDatabaseCount('tickets',2);
        // Simulate SMTP acknowledgement without sending a real e-mail.
        config(['mail.default'=>'smtp']);
        $renderer=\Mockery::mock(TicketPdf::class);
        $renderer->shouldReceive('render')->once()->with($ref)->andReturn('%PDF-test');
        $mailer=\Mockery::mock(\Illuminate\Mail\Mailer::class);
        $mailer->shouldReceive('send')->once()->andReturnUsing(function($views,$data,$callback) use($ref) {
            $message=\Mockery::mock(\Illuminate\Mail\Message::class);
            $message->shouldReceive('to')->once()->with('customer@example.test')->andReturnSelf();
            $message->shouldReceive('subject')->once()->andReturnSelf();
            $message->shouldReceive('attachData')->once()->with('%PDF-test','TIXORA-billets-'.$ref.'.pdf',['mime'=>'application/pdf'])->andReturnSelf();
            $callback($message);
            return new \stdClass;
        });
        Mail::shouldReceive('mailer')->once()->with('smtp')->andReturn($mailer);
        (new SendTicketEmail($ref))->handle($renderer);
        (new SendTicketEmail($ref))->handle($renderer); // duplicate claim must not render/send
        $this->assertDatabaseHas('orders',['id'=>$ref,'ticket_email_status'=>'sent']);
        $this->postJson('/api/admin/orders/'.$ref.'/ticket-email',[],$h)->assertOk()->assertJsonPath('ticketEmailStatus','queued');
        $this->assertSame(1,DB::table('tickets')->whereNotNull('checked_at')->count());
        $this->patchJson('/api/admin/events/'.$id.'/status',['status'=>'archived'],$h)->assertOk();
        $this->getJson('/api/events')->assertExactJson([]);
        $this->postJson('/api/logout',[],$h)->assertOk();
        // Laravel auth guard caches a user during a single PHPUnit process; forget guards for the next request.
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/data',$h)->assertUnauthorized();
    }
    public function test_premium_pdf_download_and_category_price(): void
    {
        Queue::fake();
        $h=['Authorization'=>'Bearer '.$this->adminToken()];
        $id=$this->event($h,5);
        DB::table('events')->where('id',$id)->update(['ticket_categories'=>json_encode([['id'=>'vip','fr'=>'VIP','ar'=>'مميز','price'=>450]])]);
        $payload=['eventId'=>$id,'customer'=>'Client Test','email'=>'customer@example.test','quantity'=>2,'categoryId'=>'vip','locale'=>'ar'];
        $booking=$this->postJson('/api/orders',$payload)->assertCreated()->assertJsonPath('amount',900)->json();
        $ref=$booking['reference']; $token=$booking['downloadToken'];
        $this->assertDatabaseHas('orders',['id'=>$ref,'unit_price_cents'=>45000,'ticket_locale'=>'ar','download_token_hash'=>hash('sha256',$token)]);
        $this->postJson('/api/orders/'.$ref.'/pdf',['token'=>str_repeat('0',64)])->assertNotFound();
        $this->postJson('/api/orders/'.$ref.'/pdf',['token'=>$token])->assertStatus(409);
        $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$h)->assertOk();
        $renderer=\Mockery::mock(TicketPdf::class);
        $renderer->shouldReceive('render')->twice()->with($ref)->andReturn('%PDF-test');
        $this->app->instance(TicketPdf::class,$renderer);
        $this->postJson('/api/orders/'.$ref.'/pdf',['token'=>$token])->assertOk()->assertHeader('Content-Type','application/pdf');
        $this->getJson('/api/admin/orders/'.$ref.'/pdf',$h)->assertOk()->assertHeader('Content-Type','application/pdf');
        $this->assertDatabaseCount('tickets',2);
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/orders/'.$ref.'/pdf')->assertUnauthorized();
    }
    public function test_cancel_unpaid_releases_capacity_and_staff_directory(): void
    {
        $h=['Authorization'=>'Bearer '.$this->adminToken()]; $id=$this->event($h,1);
        $payload=['eventId'=>$id,'customer'=>'Test','email'=>'t@example.test','quantity'=>1];
        $ref=$this->postJson('/api/orders',$payload)->assertCreated()->json('reference');
        $this->postJson('/api/admin/orders/'.$ref.'/cancel',[],$h)->assertOk();
        $this->postJson('/api/orders',$payload)->assertCreated();
        $this->postJson('/api/admin/staff',['name'=>'Example','email'=>'staff@example.test','role'=>'scanner','password'=>'TestScanner123!'],$h)->assertCreated();
        $staff=$this->getJson('/api/admin/data',$h)->assertOk()->json('staff.0.id');
        $this->patchJson('/api/admin/staff/'.$staff,['active'=>false],$h)->assertOk();
        $this->assertDatabaseHas('event_staff',['id'=>$staff,'active'=>false]);
        $this->assertSame(2,DB::table('orders')->count());
    }
}
