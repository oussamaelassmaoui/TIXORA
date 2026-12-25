<?php
namespace Tests\Feature;
use App\Models\User;
use App\Services\Waitlist;
use App\Jobs\SendWaitlistEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class WaitlistTest extends TestCase {
 use RefreshDatabase;
 private function session(string $email): array {
  $token=bin2hex(random_bytes(32));
  Cache::put('tixora:customer:session:'.hash('sha256',$token),$email,3600);
  return ['Authorization'=>'Bearer '.$token];
 }
 private function event(array $categories=[],int $capacity=1): string {
  $id=(string)Str::uuid();$text=json_encode(['fr'=>'Test','ar'=>'اختبار']);
  DB::table('events')->insert(['id'=>$id,'title'=>$text,'description'=>$text,'city'=>$text,'venue'=>$text,'category'=>'music',
   'date'=>now('Africa/Casablanca')->addDays(3)->toDateString(),'price_cents'=>10000,'capacity'=>$capacity,'status'=>'published',
   'image'=>'/images/music.jpg','ticket_categories'=>json_encode($categories),'waitlist_enabled'=>true,'waitlist_minutes'=>15,'created_at'=>now(),'updated_at'=>now()]);
  return $id;
 }
 private function reserve(string $event,?string $category=null){
  return $this->postJson('/api/orders',['eventId'=>$event,'customer'=>'Buyer','email'=>'buyer@example.test','quantity'=>1,'categoryId'=>$category]);
 }
 private function join(string $event,array $auth,?string $category=null){
  return $this->postJson('/api/customer/waitlist',['eventId'=>$event,'customer'=>'Waiting','categoryId'=>$category],$auth);
 }
 private function staff(string $role): array {
  $u=User::create(['name'=>$role,'email'=>Str::uuid().'@example.test','password'=>'test-password-123']);
  $u->role=$role;$u->save();
  return [$u,['Authorization'=>'Bearer '.$u->createToken('test',[$role],now()->addHour())->plainTextToken]];
 }
 private function free(string $id): void {
  DB::transaction(function()use($id){
   $order=DB::table('orders')->where('id',$id)->first();
   $e=DB::table('events')->where('id',$order->event_id)->lockForUpdate()->first();
   DB::table('orders')->where('id',$id)->update(['status'=>'cancelled']);
   Waitlist::reconcile($e);
  });
 }
 public function test_fifo_claim_expiration_inventory_and_identity(): void {
  config(['mail.default'=>'smtp','eventora.ticket_auto_email'=>false]);Queue::fake();
  $e=$this->event();$a=$this->session('a@example.test');$b=$this->session('b@example.test');
  $this->join($e,$a)->assertStatus(409);
  $order=$this->reserve($e)->assertCreated()->json('reference');
  $this->join($e,[])->assertUnauthorized();
  $first=$this->join($e,$a)->assertCreated()->assertJsonPath('position',1)->json('id');
  $this->join($e,$a)->assertOk()->assertJsonPath('id',$first);
  $second=$this->join($e,$b)->assertCreated()->assertJsonPath('position',2)->json('id');
  $this->free($order);
  $this->assertDatabaseHas('event_waitlist',['id'=>$first,'status'=>'offered']);
  $this->assertDatabaseHas('event_waitlist',['id'=>$second,'status'=>'waiting']);
  $this->reserve($e)->assertStatus(409);
  $this->getJson('/api/events')->assertOk()->assertJsonPath('0.remaining',0);
  $this->postJson('/api/customer/waitlist/'.$first.'/claim',[],$b)->assertNotFound();
  $this->getJson('/api/customer/waitlist',$a)->assertOk()->assertJsonCount(1)->assertJsonPath('0.id',$first)->assertJsonMissingPath('0.email');
  Waitlist::run();Queue::assertPushed(SendWaitlistEmail::class,fn($job)=>$job->id===$first);
  $this->travel(16)->minutes();Waitlist::run();
  $this->assertDatabaseHas('event_waitlist',['id'=>$first,'status'=>'expired']);
  $this->assertDatabaseHas('event_waitlist',['id'=>$second,'status'=>'offered']);
  $this->postJson('/api/customer/waitlist/'.$first.'/claim',[],$a)->assertStatus(409);
  $claim=$this->postJson('/api/customer/waitlist/'.$second.'/claim',[],$b)->assertCreated()->json('reference');
  $this->postJson('/api/customer/waitlist/'.$second.'/claim',[],$b)->assertOk()->assertJsonPath('reference',$claim);
  $this->assertDatabaseHas('orders',['id'=>$claim,'email'=>'b@example.test','quantity'=>1,'status'=>'pending','unit_price_cents'=>10000]);
  $this->assertDatabaseMissing('tickets',['order_id'=>$claim]);$this->reserve($e)->assertStatus(409);
 }
 public function test_independent_tariff_and_organizer_scope(): void {
  config(['mail.default'=>'smtp']);Queue::fake();
  $std=['id'=>'standard','fr'=>'Standard','ar'=>'عادي','price'=>50,'capacity'=>1];
  $vip=['id'=>'vip','fr'=>'VIP','ar'=>'VIP','price'=>100,'capacity'=>1];
  $e=$this->event([$std,$vip],2);$other=$this->event();
  [$owner,$auth]=$this->staff('organizer');[$otherOwner,$otherAuth]=$this->staff('organizer');
  DB::table('events')->where('id',$e)->update(['organizer_id'=>$owner->id]);
  DB::table('events')->where('id',$other)->update(['organizer_id'=>$otherOwner->id]);
  $a=$this->session('a@example.test');
  $order=$this->reserve($e,'vip')->assertCreated()->json('reference');
  $this->join($e,$a,'standard')->assertStatus(409);$entry=$this->join($e,$a,'vip')->assertCreated()->json('id');
  $this->free($order);$this->reserve($e,'vip')->assertStatus(409);$this->reserve($e,'standard')->assertCreated();
  $this->app['auth']->forgetGuards();$this->getJson('/api/admin/waitlist',$otherAuth)->assertOk()->assertJsonCount(0);
  $this->app['auth']->forgetGuards();$this->postJson('/api/admin/waitlist/'.$entry,['action'=>'cancel'],$otherAuth)->assertNotFound();
  $this->app['auth']->forgetGuards();$this->getJson('/api/admin/waitlist',$auth)->assertOk()->assertJsonCount(1);
  $this->app['auth']->forgetGuards();$this->postJson('/api/admin/waitlist/'.$entry,['action'=>'cancel'],$auth)->assertOk();
  $this->assertDatabaseHas('event_waitlist',['id'=>$entry,'status'=>'cancelled']);
  $this->reserve($e,'vip')->assertCreated();
 }
}
