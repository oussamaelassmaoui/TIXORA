<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class RefundTest extends TestCase {
 use RefreshDatabase;
 private function staff(string $role): array {
  $u=User::create(['name'=>'Test','email'=>$role.'@example.test','password'=>Hash::make('LocalTestPass123!')]);
  $u->role=$role;$u->save();return ['Authorization'=>'Bearer '.$u->createToken('test')->plainTextToken];
 }
 private function customer(string $email): array {
  $token=bin2hex(random_bytes(32));Cache::put('tixora:customer:session:'.hash('sha256',$token),$email,3600);
  return ['Authorization'=>'Bearer '.$token];
 }
 public function test_refunds_preserve_paid_price_release_stock_and_block_qr(): void {
  Queue::fake();$this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
  $admin=$this->staff('admin');$manager=$this->staff('manager');$customer=$this->customer('client@example.test');$other=$this->customer('other@example.test');
  $event=$this->postJson('/api/admin/events',[
   'title'=>['fr'=>'Test','ar'=>'اختبار'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],'venue'=>['fr'=>'Test','ar'=>'اختبار'],
   'category'=>'music','date'=>now('Africa/Casablanca')->addDays(5)->toDateString(),'price'=>300,'capacity'=>10,'status'=>'published',
   'cancel_hours'=>48,'allow_partial_refunds'=>true,
  ],$admin)->assertCreated()->json('id');
  $this->postJson('/api/admin/promos',['code'=>'SALE20','type'=>'percent','value'=>20],$admin)->assertCreated();
  $ref=$this->postJson('/api/orders',['eventId'=>$event,'customer'=>'Test','email'=>'client@example.test','quantity'=>3,'promoCode'=>'SALE20','expectedTotalCents'=>72000])->assertCreated()->json('reference');
  $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$admin)->assertOk();
  $codes=DB::table('tickets')->where('order_id',$ref)->orderBy('id')->pluck('code')->all();
  $body=['codes'=>[$codes[0]],'reason'=>'Client request'];
  $this->postJson('/api/customer/orders/'.$ref.'/refund',$body,$other)->assertNotFound();
  $this->postJson('/api/admin/orders/'.$ref.'/refund',$body,$manager)->assertForbidden();
  $refund=$this->postJson('/api/customer/orders/'.$ref.'/refund',$body,$customer)->assertCreated()->assertJsonPath('amount',240)->json('id');
  $this->postJson('/api/customer/orders/'.$ref.'/refund',$body,$customer)->assertStatus(409);
  $this->assertDatabaseHas('orders',['id'=>$ref,'quantity'=>3,'cancelled_quantity'=>1,'refund_pending_cents'=>24000,'refunded_cents'=>0]);
  $this->getJson('/api/customer/orders',$customer)->assertOk()->assertJsonPath('orders.0.activeQuantity',2)->assertJsonPath('orders.0.refundStatus','partial_pending');
  $this->assertSame(8,collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$event)['remaining']);
  $this->getJson('/api/admin/tickets/'.$codes[0].'/pdf',$admin)->assertNotFound();
  $this->getJson('/api/customer/orders/'.$ref.'/tickets/'.$codes[0].'/pdf',$customer)->assertNotFound();
  $this->postJson('/api/admin/check-in',['code'=>$codes[0]],$admin)->assertOk()->assertJsonPath('result','invalid');
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$manager)->assertForbidden();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$admin)->assertOk();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$admin)->assertStatus(409);
  $this->assertDatabaseHas('orders',['id'=>$ref,'refunded_cents'=>24000,'refund_pending_cents'=>0,'refund_pending_count'=>0]);
  // Deadline rejects customer, even with unused tickets; admin can override.
  DB::table('events')->where('id',$event)->update(['date'=>now('Africa/Casablanca')->toDateString()]);
  $this->postJson('/api/customer/orders/'.$ref.'/refund',['codes'=>[$codes[1]],'reason'=>'Too late'],$customer)->assertStatus(409);
  $second=$this->postJson('/api/admin/orders/'.$ref.'/refund',['codes'=>[$codes[1],$codes[2]],'reason'=>'Organizer cancelled'],$admin)->assertCreated()->assertJsonPath('amount',480)->json('id');
  $this->getJson('/api/customer/orders/'.$ref.'/pdf',$customer)->assertNotFound();
  $this->postJson('/api/admin/refunds/'.$second.'/confirm',['receivedConfirmation'=>true],$admin)->assertOk();
  $this->getJson('/api/customer/orders',$customer)->assertOk()->assertJsonPath('orders.0.refundStatus','refunded')->assertJsonPath('orders.0.refundedAmount',720);
  $this->assertDatabaseHas('orders',['id'=>$ref,'status'=>'paid','quantity'=>3,'cancelled_quantity'=>3,'refunded_cents'=>72000]);
  $this->assertDatabaseCount('tickets',3);
  $this->assertDatabaseCount('ticket_refunds',2);
 }
 public function test_used_ticket_is_never_cancelled_and_policy_denies_partial(): void {
  Queue::fake();$this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
  $admin=$this->staff('admin');$customer=$this->customer('client@example.test');
  $event=$this->postJson('/api/admin/events',[
   'title'=>['fr'=>'Test','ar'=>'اختبار'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],'venue'=>['fr'=>'Test','ar'=>'اختبار'],
   'category'=>'music','date'=>now('Africa/Casablanca')->addDays(5)->toDateString(),'price'=>100,'capacity'=>5,'status'=>'published','cancel_hours'=>48,'allow_partial_refunds'=>false,
  ],$admin)->assertCreated()->json('id');
  $ref=$this->postJson('/api/orders',['eventId'=>$event,'customer'=>'Test','email'=>'client@example.test','quantity'=>2])->assertCreated()->json('reference');
  $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$admin)->assertOk();
  $codes=DB::table('tickets')->where('order_id',$ref)->orderBy('id')->pluck('code')->all();
  $this->postJson('/api/customer/orders/'.$ref.'/refund',['codes'=>[$codes[0]],'reason'=>'Partial'],$customer)->assertStatus(409);
  DB::table('tickets')->where('code',$codes[0])->update(['checked_at'=>now()]);
  $this->postJson('/api/admin/orders/'.$ref.'/refund',['codes'=>[$codes[0]],'reason'=>'Used ticket'],$admin)->assertStatus(409);
  $this->assertDatabaseCount('ticket_refunds',0);
  $pending=$this->postJson('/api/orders',['eventId'=>$event,'customer'=>'Test','email'=>'client@example.test','quantity'=>1])->assertCreated()->json('reference');
  $this->postJson('/api/customer/orders/'.$pending.'/cancel',[],$customer)->assertOk();
  $this->assertDatabaseHas('orders',['id'=>$pending,'status'=>'cancelled']);
 }
 public function test_dynamic_fees_use_snapshot_paid_price_and_server_quote(): void {
  Queue::fake();$this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
  $admin=$this->staff('admin');$customer=$this->customer('client@example.test');$other=$this->customer('other@example.test');
  $event=$this->postJson('/api/admin/events',[
   'title'=>['fr'=>'Test','ar'=>'اختبار'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],'venue'=>['fr'=>'Test','ar'=>'اختبار'],
   'category'=>'music','date'=>now('Africa/Casablanca')->addDays(5)->toDateString(),'price'=>200,'capacity'=>20,'status'=>'published','cancel_hours'=>48,'allow_partial_refunds'=>true,
   'cancel_fee_type'=>'percent','cancel_fee_value'=>1500,
  ],$admin)->assertCreated()->json('id');
  $body=['eventId'=>$event,'customer'=>'Test','email'=>'client@example.test','quantity'=>3];
  $this->postJson('/api/orders',$body)->assertStatus(409);
  $this->postJson('/api/admin/promos',['code'=>'FEE20','type'=>'percent','value'=>20],$admin)->assertCreated();
  $ref=$this->postJson('/api/orders',$body+['cancelFeeType'=>'percent','cancelFeeValue'=>1500,'promoCode'=>'FEE20','expectedTotalCents'=>48000])->assertCreated()->assertJsonPath('amount',480)->json('reference');
  $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$admin)->assertOk();
  DB::table('events')->where('id',$event)->update(['cancel_fee_type'=>'fixed','cancel_fee_value'=>99999]);
  $this->getJson('/api/customer/orders',$customer)->assertOk()->assertJsonPath('orders.0.cancelFeeType','percent')->assertJsonPath('orders.0.cancelFeeValue',1500);
  $codes=DB::table('tickets')->where('order_id',$ref)->orderBy('id')->pluck('code')->all();
  $request=['codes'=>[$codes[0]],'reason'=>'Client request','fullRefund'=>true];
  $this->postJson('/api/customer/orders/'.$ref.'/refund',$request+['expectedRefundCents'=>16000],$customer)->assertStatus(409);
  $this->assertDatabaseCount('ticket_refunds',0);
  $this->postJson('/api/customer/orders/'.$ref.'/refund',$request+['expectedRefundCents'=>13600],$other)->assertNotFound();
  $refund=$this->postJson('/api/customer/orders/'.$ref.'/refund',$request+['expectedRefundCents'=>13600],$customer)->assertCreated()->assertJsonPath('amount',136)->assertJsonPath('feeAmount',24)->json('id');
  $this->assertDatabaseHas('ticket_refunds',['id'=>$refund,'fee_cents'=>2400,'amount_cents'=>13600,'status'=>'pending']);
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$admin)->assertOk();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$admin)->assertStatus(409);
  $this->getJson('/api/customer/orders',$customer)->assertOk()->assertJsonPath('orders.0.refunds.0.feeAmount',24)->assertJsonPath('orders.0.refunds.0.status','confirmed');
  $this->getJson('/api/customer/orders',$other)->assertOk()->assertJsonCount(0,'orders');
  $override=$this->postJson('/api/admin/orders/'.$ref.'/refund',['codes'=>[$codes[1]],'reason'=>'Exceptional waiver','fullRefund'=>true,'expectedRefundCents'=>16000],$admin)->assertCreated()->assertJsonPath('amount',160)->assertJsonPath('feeAmount',0)->json('id');
  $this->postJson('/api/admin/refunds/'.$override.'/confirm',['receivedConfirmation'=>true],$admin)->assertOk();
  // A fixed fee greater than the actual price is capped. New reservations use the new policy.
  $fresh=$this->postJson('/api/orders',array_replace($body,['quantity'=>1,'cancelFeeType'=>'fixed','cancelFeeValue'=>99999]))->assertCreated()->json('reference');
  $this->postJson('/api/admin/orders/'.$fresh.'/cash',[],$admin)->assertOk();
  $code=DB::table('tickets')->where('order_id',$fresh)->value('code');
  $zero=$this->postJson('/api/customer/orders/'.$fresh.'/refund',['codes'=>[$code],'reason'=>'Fixed fee test','expectedRefundCents'=>0],$customer)->assertCreated()->assertJsonPath('amount',0)->assertJsonPath('feeAmount',200)->json('id');
  $this->postJson('/api/admin/refunds/'.$zero.'/confirm',['receivedConfirmation'=>true],$admin)->assertOk();
 }
}
