<?php
namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class SeatingV28Test extends TestCase {
 use RefreshDatabase;
 private function user(string $role): User {
  $u=User::create(['name'=>$role,'email'=>Str::uuid().'@example.test','password'=>'TestPassword123!']);$u->role=$role;$u->active=true;$u->save();return $u;
 }
 private function auth(User $u): array {$this->app['auth']->forgetGuards();return ['Authorization'=>'Bearer '.$u->createToken('test')->plainTextToken];}
 private function event(?User $owner,bool $categorized=false): string {
  $id=(string)Str::uuid();$text=json_encode(['fr'=>'Test','ar'=>'اختبار']);
  $cats=$categorized?[['id'=>'vip','fr'=>'VIP','ar'=>'VIP','capacity'=>3,'price'=>100],['id'=>'standard','fr'=>'Standard','ar'=>'عادي','capacity'=>3,'price'=>50]]:[];
  DB::table('events')->insert(['id'=>$id,'title'=>$text,'description'=>$text,'city'=>$text,'venue'=>$text,'date'=>now('Africa/Casablanca')->toDateString(),'category'=>'music','price_cents'=>10000,'capacity'=>6,'status'=>'published','image'=>'/images/music.jpg','organizer_id'=>$owner?->id,'ticket_categories'=>json_encode($cats),'created_at'=>now(),'updated_at'=>now()]);
  return $id;
 }
 private function reserve(string $event,array $extra=[]) {
  $this->app['auth']->forgetGuards();
  return $this->postJson('/api/orders',array_replace(['eventId'=>$event,'customer'=>'Test client','email'=>'buyer@example.test','quantity'=>1],$extra));
 }
 private function map(string $event): array {$this->app['auth']->forgetGuards();return $this->getJson('/api/events/'.$event.'/seats')->assertOk()->json('seats');}
 private function configure(User $actor,string $id,string $mode){return $this->putJson('/api/admin/events/'.$id.'/seating',['mode'=>$mode,'rowSize'=>3,'holdMinutes'=>15],$this->auth($actor));}
 public function test_choice_block_expiry_refund_and_isolation(): void {
  $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);Queue::fake();config(['eventora.ticket_auto_email'=>false]);
  $admin=$this->user('admin');$owner=$this->user('organizer');$other=$this->user('organizer');$scanner=$this->user('scanner');
  $eid=$this->event($owner,true);$foreign=$this->event($other);$path='/api/admin/events/'.$eid.'/seating';
  $this->configure($other,$eid,'choice')->assertNotFound();$this->configure($scanner,$eid,'choice')->assertForbidden();
  $this->configure($owner,$eid,'choice')->assertOk();$this->configure($other,$foreign,'choice')->assertOk();
  $seats=$this->map($eid);$this->assertCount(6,$seats);$this->assertArrayNotHasKey('order_id',$seats[0]);
  $first=$seats[0]['id'];$second=$seats[1]['id'];$standard=$seats[3]['id'];$foreignSeat=$this->map($foreign)[0]['id'];
  $this->patchJson($path.'/block',['seatId'=>$second,'blocked'=>true],$this->auth($owner))->assertOk();
  $this->reserve($eid,['categoryId'=>'vip'])->assertUnprocessable();
  $this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$standard]])->assertConflict();
  $this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$foreignSeat]])->assertConflict();
  $this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$second]])->assertConflict();
  $one=$this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$first]])->assertCreated()->assertJsonPath('seatLabels.0',$seats[0]['label'])->json('reference');
  $this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$first]])->assertConflict();
  $this->configure($owner,$eid,'free')->assertConflict();
  $this->patchJson($path.'/block',['seatId'=>$first,'blocked'=>true],$this->auth($admin))->assertConflict();
  $this->postJson('/api/admin/orders/'.$one.'/cash',[],$this->auth($owner))->assertOk();
  $this->assertSame('sold',$this->map($eid)[0]['state']);
  $ticket=DB::table('tickets')->where('order_id',$one)->first();
  $this->assertSame($first,$ticket->seat_id);$this->assertSame($seats[0]['label'],$ticket->seat_label);
  $this->postJson('/api/admin/orders/'.$one.'/refund',['codes'=>[$ticket->code],'reason'=>'Refund test'],$this->auth($owner))->assertCreated();
  $this->assertDatabaseHas('event_seats',['id'=>$first,'order_id'=>null]);
  $this->postJson('/api/admin/check-in',['code'=>$ticket->code],$this->auth($owner))->assertOk()->assertJsonPath('result','invalid');
  $two=$this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$first]])->assertCreated()->json('reference');
  DB::table('orders')->where('id',$two)->update(['seat_hold_expires_at'=>now()->subMinute()]);
  $this->postJson('/api/admin/orders/'.$two.'/cash',[],$this->auth($owner))->assertConflict();
  $this->assertDatabaseHas('orders',['id'=>$two,'status'=>'cancelled']);$this->assertDatabaseHas('event_seats',['id'=>$first,'order_id'=>null]);
  $three=$this->reserve($eid,['categoryId'=>'vip','seatIds'=>[$first]])->assertCreated()->json('reference');
  $this->postJson('/api/admin/orders/'.$three.'/cancel',[],$this->auth($owner))->assertOk();
  $this->assertDatabaseHas('event_seats',['id'=>$first,'order_id'=>null]);
 }
 public function test_auto_contiguous_and_legacy_free(): void {
  $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);Queue::fake();config(['eventora.ticket_auto_email'=>false]);$owner=$this->user('organizer');$eid=$this->event($owner);$legacy=$this->event($owner);
  $this->configure($owner,$eid,'auto')->assertOk();
  $order=$this->reserve($eid,['quantity'=>3])->assertCreated()->assertJsonPath('seatLabels.0','Z1-R1-S1')->assertJsonPath('seatLabels.2','Z1-R1-S3')->json('reference');
  $this->postJson('/api/admin/orders/'.$order.'/cash',[],$this->auth($owner))->assertOk();
  $this->assertSame(3,DB::table('tickets')->where('order_id',$order)->whereNotNull('seat_id')->count());
  $free=$this->reserve($legacy)->assertCreated()->assertJsonPath('seatLabels',[])->json('reference');
  $this->postJson('/api/admin/orders/'.$free.'/cash',[],$this->auth($owner))->assertOk();
  $this->assertDatabaseHas('tickets',['order_id'=>$free,'seat_id'=>null,'seat_label'=>null]);
  $this->configure($owner,$legacy,'choice')->assertConflict();
  $hold=$this->reserve($eid)->assertCreated()->json('reference');
  DB::table('orders')->where('id',$hold)->update(['seat_hold_expires_at'=>now()->subMinute()]);
  $this->artisan('tixora:expire-seats')->assertSuccessful();
  $this->assertDatabaseHas('orders',['id'=>$hold,'status'=>'cancelled']);
 }
 public function test_studio_zone_geometry_and_locked_plan(): void {
  $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
  $owner=$this->user('organizer');$other=$this->user('organizer');$eid=$this->event($owner,true);
  $url='/api/admin/events/'.$eid.'/seating';
  $layout=[
   ['categoryId'=>'standard','capacity'=>3,'rowSize'=>2,'aisleAfter'=>1,'color'=>'violet'],
   ['categoryId'=>'vip','capacity'=>3,'rowSize'=>3,'aisleAfter'=>1,'color'=>'gold'],
  ];
  $body=['mode'=>'choice','rowSize'=>2,'holdMinutes'=>15,'layout'=>$layout];
  $this->putJson($url,$body,$this->auth($other))->assertNotFound();
  $this->putJson($url,$body,$this->auth($owner))->assertOk();
  $seats=$this->map($eid);
  $this->assertCount(6,$seats);
  $this->assertSame('standard',$seats[0]['categoryId']);
  $this->assertSame('Z1-R2-S1',$seats[2]['label']);
  $this->assertSame('Z2-R1-S3',$seats[5]['label']);
  $this->getJson('/api/events/'.$eid.'/seats')->assertOk()->assertJsonPath('layout.0.aisleAfter',1)->assertJsonPath('layout.1.color','gold');
  $invalid=$body;$invalid['layout'][0]['capacity']=4;
  $this->putJson($url,$invalid,$this->auth($owner))->assertConflict();
  $invalid=$body;$invalid['layout'][0]['aisleAfter']=2;
  $this->putJson($url,$invalid,$this->auth($owner))->assertUnprocessable();
  $invalid=$body;$invalid['layout'][1]['categoryId']='standard';
  $this->putJson($url,$invalid,$this->auth($owner))->assertUnprocessable();
  $this->assertSame($seats,$this->map($eid));
  $this->reserve($eid,['categoryId'=>'standard','seatIds'=>[$seats[0]['id']]])->assertCreated();
  $this->putJson($url,$body,$this->auth($owner))->assertConflict();
  $this->assertSame($seats[0]['id'],$this->map($eid)[0]['id']);
  $this->assertSame('reserved',$this->map($eid)[0]['state']);
 }
}
