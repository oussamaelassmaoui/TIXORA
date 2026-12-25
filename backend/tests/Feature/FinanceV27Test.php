<?php
namespace Tests\Feature;

use App\Models\User;
use App\Services\EventFinance;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class FinanceV27Test extends TestCase {
 use RefreshDatabase;
 private function staff(string $role): User {
  $u=User::create(['name'=>$role,'email'=>Str::uuid().'@example.test','password'=>'TestPassword123!']);
  $u->role=$role;$u->active=true;$u->save();return $u;
 }
 private function auth(User $u): array {
  $this->app['auth']->forgetGuards();
  return ['Authorization'=>'Bearer '.$u->createToken('test')->plainTextToken];
 }
 private function event(?User $owner): string {
  $id=(string)Str::uuid();$text=json_encode(['fr'=>'Test','ar'=>'اختبار']);
  DB::table('events')->insert(['id'=>$id,'title'=>$text,'description'=>$text,'city'=>$text,'venue'=>$text,'date'=>now('Africa/Casablanca')->addDays(5)->toDateString(),'category'=>'music','price_cents'=>10000,'capacity'=>50,'status'=>'published','image'=>'/images/music.jpg','organizer_id'=>$owner?->id,'created_at'=>now(),'updated_at'=>now()]);
  return $id;
 }
 private function reserve(string $id,int $qty=1): string {
  $this->app['auth']->forgetGuards();
  return $this->postJson('/api/orders',['eventId'=>$id,'customer'=>'Test client','email'=>'buyer@example.test','quantity'=>$qty])->assertCreated()->json('reference');
 }
 public function test_integer_calculations(): void {
  $this->assertSame(1,EventFinance::commission(5,1000));
  $this->assertSame(0,EventFinance::commission(4,1000));
  $this->assertSame(0,EventFinance::commission(12345,0));
  $this->assertSame(12345,EventFinance::commission(12345,10000));
  $this->assertSame(PHP_INT_MAX,EventFinance::commission(PHP_INT_MAX,10000));
  $r=EventFinance::calculate(30000,10000,10000,1000,2500,10000);
  $this->assertSame(20000,$r['netCents']);$this->assertSame(10000,$r['availableCents']);
  $this->assertSame(2000,$r['commissionCents']);$this->assertSame(18000,$r['organizerShareCents']);
  $this->assertSame(0,$r['platformRoomCents']);$this->assertSame(1500,$r['platformExcessCents']);
  $this->assertSame(1000,$r['organizerExcessCents']);
  $this->assertNull(EventFinance::calculate(10000,0,0,null,0,0)['commissionCents']);
  $this->expectException(\RuntimeException::class);
  EventFinance::calculate(100,90,11,1000,0,0);
 }
 public function test_scope_rates_refunds_and_manual_settlement_history(): void {
  Queue::fake();config(['eventora.ticket_auto_email'=>false,'eventora.admin_totp_required'=>false]);
  $admin=$this->staff('admin');$one=$this->staff('organizer');$two=$this->staff('organizer');$manager=$this->staff('manager');$scanner=$this->staff('scanner');
  $event=$this->event($one);$other=$this->event($two);$legacy=$this->event(null);$path='/api/admin/finance/'.$event;
  $this->getJson('/api/admin/finance',$this->auth($one))->assertOk()->assertJsonCount(1)->assertJsonPath('0.id',$event);
  $this->getJson('/api/admin/finance',$this->auth($admin))->assertOk()->assertJsonCount(2);
  $this->getJson('/api/admin/finance',$this->auth($manager))->assertForbidden();
  $this->getJson('/api/admin/finance',$this->auth($scanner))->assertForbidden();
  $this->getJson('/api/admin/finance/'.$other,$this->auth($one))->assertNotFound();
  $this->getJson('/api/admin/finance/'.$legacy,$this->auth($admin))->assertNotFound();
  $this->app['auth']->forgetGuards();$this->getJson('/api/admin/finance')->assertUnauthorized();
  $order=$this->reserve($event,3);$pending=$this->reserve($event);
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('grossCents',0)->assertJsonPath('commissionCents',null);
  $this->postJson('/api/admin/orders/'.$order.'/cash',[],$this->auth($one))->assertOk();
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('grossCents',30000)->assertJsonPath('rateBps',null)->assertJsonMissingPath('email');
  $rate=['rateBps'=>1000,'expectedRateBps'=>null,'confirmed'=>true];
  $this->patchJson($path.'/rate',$rate,$this->auth($one))->assertForbidden();
  $this->patchJson($path.'/rate',array_replace($rate,['rateBps'=>10001]),$this->auth($admin))->assertUnprocessable();
  $this->patchJson($path.'/rate',$rate,$this->auth($admin))->assertOk();
  $this->patchJson($path.'/rate',$rate,$this->auth($admin))->assertConflict();
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('commissionCents',3000)->assertJsonPath('organizerShareCents',27000);
  $codes=DB::table('tickets')->where('order_id',$order)->pluck('code')->all();
  $refund=$this->postJson('/api/admin/orders/'.$order.'/refund',['codes'=>[$codes[0]],'reason'=>'Test remboursement'],$this->auth($one))->assertCreated()->json('id');
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('pendingRefundCents',10000)->assertJsonPath('commissionAvailableCents',2000)->assertJsonPath('commissionCents',3000);
  $transfer=['direction'=>'to_platform','amountCents'=>2000,'reference'=>'CASH-001','transferDate'=>now('Africa/Casablanca')->toDateString(),'confirmed'=>true];
  $this->postJson($path.'/settlements',$transfer,$this->auth($one))->assertForbidden();
  $this->postJson($path.'/settlements',array_replace($transfer,['amountCents'=>2001]),$this->auth($admin))->assertConflict();
  $settlement=$this->postJson($path.'/settlements',$transfer,$this->auth($admin))->assertCreated()->json('id');
  $this->postJson($path.'/settlements',$transfer,$this->auth($admin))->assertOk()->assertJsonPath('id',$settlement);
  $this->assertDatabaseCount('event_finance_settlements',1);
  $this->patchJson($path.'/rate',['rateBps'=>2000,'expectedRateBps'=>1000,'confirmed'=>true],$this->auth($admin))->assertConflict();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$this->auth($one))->assertOk();
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('refundedCents',10000)->assertJsonPath('netCents',20000)->assertJsonPath('commissionCents',2000)->assertJsonPath('platformRoomCents',0);
  $second=$this->postJson('/api/admin/orders/'.$order.'/refund',['codes'=>[$codes[1]],'reason'=>'Test remboursement 2'],$this->auth($one))->assertCreated()->json('id');
  $this->postJson('/api/admin/refunds/'.$second.'/confirm',['receivedConfirmation'=>true],$this->auth($one))->assertOk();
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('platformExcessCents',1000);
  $this->postJson('/api/admin/finance/'.$other.'/settlements/'.$settlement.'/void',['reason'=>'Correction test','confirmed'=>true],$this->auth($admin))->assertNotFound();
  $this->postJson($path.'/settlements/'.$settlement.'/void',['reason'=>'Correction test','confirmed'=>true],$this->auth($one))->assertForbidden();
  $this->postJson($path.'/settlements/'.$settlement.'/void',['reason'=>'Correction test','confirmed'=>true],$this->auth($admin))->assertOk();
  $this->getJson($path,$this->auth($one))->assertOk()->assertJsonPath('platformRecordedCents',0)->assertJsonPath('rateLocked',true)->assertJsonPath('settlements.0.voidReason','Correction test');
  $this->postJson($path.'/settlements',$transfer,$this->auth($admin))->assertConflict();
  $this->assertDatabaseHas('orders',['id'=>$pending,'status'=>'pending']);
  $this->assertDatabaseHas('orders',['id'=>$order,'status'=>'paid','refunded_cents'=>20000]);
  $this->app['auth']->forgetGuards();$this->getJson('/api/events')->assertOk()->assertJsonMissingPath('0.rateBps')->assertJsonMissingPath('0.settlements');
  $one->active=false;$one->save();$this->getJson($path,$this->auth($one))->assertForbidden();
 }
}
