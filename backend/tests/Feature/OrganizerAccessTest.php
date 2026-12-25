<?php
namespace Tests\Feature;

use App\Models\User;
use App\Services\TicketPdf;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class OrganizerAccessTest extends TestCase {
 use RefreshDatabase;
 private const PASSWORD='OrganizerTest123!';
 private function admin(): User {
  config(['eventora.admin_totp_required'=>false,'eventora.ticket_auto_email'=>false]);
  $u=User::create(['name'=>'Admin','email'=>'admin@example.test','password'=>self::PASSWORD]);
  $u->role='admin';$u->save();return $u;
 }
 private function auth(string $token): array {
  $this->app['auth']->forgetGuards();
  return ['Authorization'=>'Bearer '.$token];
 }
 private function login(string $email): string {
  $this->app['auth']->forgetGuards();
  return $this->postJson('/api/login',['email'=>$email,'password'=>self::PASSWORD])->assertOk()->json('token');
 }
 private function staff(string $token,string $email,string $role,?string $eventId=null): string {
  $this->postJson('/api/admin/staff',['name'=>$email,'email'=>$email,'role'=>$role,'password'=>self::PASSWORD,'eventId'=>$eventId],$this->auth($token))->assertCreated();
  return $this->login($email);
 }
 private function eventPayload(string $status='draft'): array {
  $text=['fr'=>'Test événement','ar'=>'فعالية تجريبية'];
  return ['title'=>$text,'description'=>$text,'city'=>$text,'venue'=>$text,'category'=>'music',
   'date'=>now('Africa/Casablanca')->toDateString(),'price'=>100,'capacity'=>50,'status'=>$status];
 }
 private function event(string $token): string {
  return $this->postJson('/api/admin/events',$this->eventPayload(),$this->auth($token))->assertCreated()->json('id');
 }
 private function reserve(string $event): array {
  return $this->postJson('/api/orders',['eventId'=>$event,'customer'=>'Client '.$event,'email'=>'client@example.test','quantity'=>1])->assertCreated()->json();
 }
 private function code(string $order): string {return DB::table('tickets')->where('order_id',$order)->value('code');}
 public function test_organizer_ownership_isolation_and_publication(): void {
  Queue::fake();$admin=$this->admin();$a=$this->login($admin->email);
  $one=$this->staff($a,'one@example.test','organizer');$two=$this->staff($a,'two@example.test','organizer');
  $e1=$this->event($one);$e2=$this->event($two);$legacy=$this->event($a);
  $owner=User::where('email','one@example.test')->firstOrFail();
  $this->assertDatabaseHas('events',['id'=>$e1,'organizer_id'=>$owner->id,'status'=>'draft']);
  $this->assertDatabaseHas('events',['id'=>$legacy,'organizer_id'=>null]);
  $direct=$this->postJson('/api/admin/events',$this->eventPayload('published')+['organizer_id'=>$admin->id,'is_featured'=>true],$this->auth($one))->assertCreated()->json('id');
  $this->assertDatabaseHas('events',['id'=>$direct,'organizer_id'=>$owner->id,'status'=>'published','is_featured'=>false]);
  $this->patchJson('/api/admin/events/'.$e1.'/status',['status'=>'published'],$this->auth($one))->assertOk();
  $this->patchJson('/api/admin/events/'.$e1.'/status',['status'=>'archived'],$this->auth($one))->assertOk();
  $this->putJson('/api/admin/events/'.$e1,$this->eventPayload('published')+['organizer_id'=>$admin->id,'is_featured'=>true],$this->auth($one))->assertOk();
  $this->assertDatabaseHas('events',['id'=>$e1,'organizer_id'=>$owner->id,'is_featured'=>false,'status'=>'published']);
  $this->putJson('/api/admin/events/'.$e2,$this->eventPayload('published'),$this->auth($one))->assertNotFound();
  $this->patchJson('/api/admin/events/'.$e2.'/status',['status'=>'published'],$this->auth($one))->assertNotFound();
  $this->patchJson('/api/admin/events/'.$legacy.'/status',['status'=>'published'],$this->auth($one))->assertNotFound();
  $manager=$this->staff($a,'manager@example.test','manager');
  $this->patchJson('/api/admin/events/'.$e2.'/status',['status'=>'published'],$this->auth($manager))->assertForbidden();
  $this->patchJson('/api/admin/events/'.$e2.'/status',['status'=>'published'],$this->auth($two))->assertOk();
  $this->patchJson('/api/admin/events/'.$legacy.'/status',['status'=>'published'],$this->auth($a))->assertOk();
  $this->getJson('/api/events')->assertOk()->assertJsonCount(4)->assertJsonMissingPath('0.organizer_id');
  $this->getJson('/api/admin/data',$this->auth($one))->assertOk()->assertJsonCount(2,'events');
  $this->getJson('/api/admin/data',$this->auth($a))->assertOk()->assertJsonCount(4,'events');
  $this->getJson('/api/admin/security',$this->auth($one))->assertForbidden();
  $this->getJson('/api/admin/translation-usage',$this->auth($one))->assertForbidden();
  $this->postJson('/api/admin/event-categories',[],$this->auth($one))->assertForbidden();
 }
 public function test_orders_tickets_promotions_refunds_and_scanners_are_scoped(): void {
  Queue::fake();$admin=$this->admin();$a=$this->login($admin->email);
  $one=$this->staff($a,'one@example.test','organizer');$two=$this->staff($a,'two@example.test','organizer');
  $e1=$this->event($one);$e2=$this->event($two);
  foreach([$e1,$e2] as $e)$this->patchJson('/api/admin/events/'.$e.'/status',['status'=>'published'],$this->auth($a))->assertOk();
  $r1=$this->reserve($e1);$r2=$this->reserve($e2);$o1=$r1['reference'];$o2=$r2['reference'];
  foreach(['cash','cancel','ticket-email'] as $action)$this->postJson('/api/admin/orders/'.$o2.'/'.$action,[],$this->auth($one))->assertNotFound();
  $this->postJson('/api/admin/orders/'.$o1.'/cash',[],$this->auth($one))->assertOk();
  $this->postJson('/api/admin/orders/'.$o2.'/cash',[],$this->auth($two))->assertOk();
  $c1=$this->code($o1);$c2=$this->code($o2);
  $this->mock(TicketPdf::class,function($mock) use($o1,$c1){
   $mock->shouldReceive('render')->with($o1)->andReturn('%PDF-test');
   $mock->shouldReceive('render')->with($o1,$c1)->andReturn('%PDF-test');
  });
  $this->getJson('/api/admin/orders/'.$o2.'/pdf',$this->auth($one))->assertNotFound();
  $this->getJson('/api/admin/tickets/'.$c2.'/pdf',$this->auth($one))->assertNotFound();
  $this->getJson('/api/admin/orders/'.$o1.'/pdf',$this->auth($one))->assertOk();
  $this->getJson('/api/admin/tickets/'.$c1.'/pdf',$this->auth($one))->assertOk();
  $this->postJson('/api/orders/'.$o1.'/pdf',['token'=>$r1['downloadToken']])->assertOk();
  $this->postJson('/api/admin/orders/'.$o1.'/ticket-email',[],$this->auth($one))->assertOk();
  $promo=['type'=>'percent','value'=>10];
  $p1=$this->postJson('/api/admin/promos',$promo+['code'=>'ONE10','eventId'=>$e1],$this->auth($one))->assertCreated()->json('id');
  $p2=$this->postJson('/api/admin/promos',$promo+['code'=>'TWO10','eventId'=>$e2],$this->auth($two))->assertCreated()->json('id');
  $global=$this->postJson('/api/admin/promos',$promo+['code'=>'ALL10'],$this->auth($a))->assertCreated()->json('id');
  $this->postJson('/api/admin/promos',$promo+['code'=>'NOEVENT'],$this->auth($one))->assertForbidden();
  $this->postJson('/api/admin/promos',$promo+['code'=>'CROSS','eventId'=>$e2],$this->auth($one))->assertNotFound();
  foreach([$p2,$global] as $p)$this->patchJson('/api/admin/promos/'.$p,['active'=>false],$this->auth($one))->assertNotFound();
  $this->patchJson('/api/admin/promos/'.$p1,['active'=>false],$this->auth($one))->assertOk();
  $this->postJson('/api/admin/staff',['email'=>'evil@example.test','name'=>'Evil','role'=>'organizer','password'=>self::PASSWORD],$this->auth($one))->assertForbidden();
  $this->postJson('/api/admin/staff',['email'=>'evil@example.test','name'=>'Evil','role'=>'scanner','password'=>self::PASSWORD],$this->auth($one))->assertForbidden();
  $this->postJson('/api/admin/staff',['email'=>'evil@example.test','name'=>'Evil','role'=>'scanner','password'=>self::PASSWORD,'eventId'=>$e2],$this->auth($one))->assertNotFound();
  $scanner=$this->staff($one,'scanner@example.test','scanner',$e1);
  $s2=$this->staff($two,'scanner2@example.test','scanner',$e2);
  $otherStaff=DB::table('event_staff')->where('email','scanner2@example.test')->value('id');
  $this->patchJson('/api/admin/staff/'.$otherStaff,['active'=>false],$this->auth($one))->assertNotFound();
  $this->postJson('/api/admin/staff/'.$otherStaff.'/password',['password'=>self::PASSWORD],$this->auth($one))->assertNotFound();
  $this->getJson('/api/admin/data',$this->auth($scanner))->assertForbidden();
  $this->postJson('/api/admin/check-in',['code'=>$c2],$this->auth($scanner))->assertOk()->assertJsonPath('result','invalid');
  $this->postJson('/api/admin/check-in',['code'=>$c2],$this->auth($one))->assertOk()->assertJsonPath('result','invalid');
  $this->postJson('/api/admin/orders/'.$o2.'/refund',['codes'=>[$c2],'reason'=>'Test remboursement'],$this->auth($one))->assertNotFound();
  $refund=$this->postJson('/api/admin/orders/'.$o1.'/refund',['codes'=>[$c1],'reason'=>'Test remboursement'],$this->auth($one))->assertCreated()->json('id');
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$this->auth($two))->assertNotFound();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$this->auth($scanner))->assertForbidden();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>false],$this->auth($one))->assertUnprocessable();
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$this->auth($one))->assertOk();
  $this->assertDatabaseHas('ticket_refunds',['id'=>$refund,'status'=>'confirmed','confirmed_by'=>User::where('email','one@example.test')->value('id')]);
  $this->assertDatabaseHas('orders',['id'=>$o1,'refunded_cents'=>10000,'refund_pending_cents'=>0,'refund_pending_count'=>0]);
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$this->auth($one))->assertStatus(409);
  $this->postJson('/api/admin/refunds/'.$refund.'/confirm',['receivedConfirmation'=>true],$this->auth($two))->assertNotFound();
  $this->postJson('/api/admin/check-in',['code'=>$c1],$this->auth($scanner))->assertOk()->assertJsonPath('result','invalid');
  $this->postJson('/api/admin/check-in',['code'=>$c2],$this->auth($s2))->assertOk()->assertJsonPath('result','valid');
  $this->postJson('/api/admin/check-in',['code'=>$c2],$this->auth($s2))->assertOk()->assertJsonPath('result','used');
  $this->getJson('/api/admin/check-ins',$this->auth($scanner))->assertOk()->assertJsonCount(0);
  $ownAdmission=$this->reserve($e1)['reference'];
  $this->postJson('/api/admin/orders/'.$ownAdmission.'/cash',[],$this->auth($one))->assertOk();
  $ownCode=$this->code($ownAdmission);
  $this->postJson('/api/admin/check-in',['code'=>$ownCode],$this->auth($scanner))->assertOk()->assertJsonPath('result','valid');
  $this->getJson('/api/admin/check-ins',$this->auth($scanner))->assertOk()->assertJsonCount(1);
  $this->getJson('/api/admin/data',$this->auth($one))->assertOk()->assertJsonCount(1,'events')->assertJsonCount(2,'orders')
   ->assertJsonCount(2,'ticketRecords')->assertJsonCount(1,'refunds')->assertJsonCount(1,'promos')->assertJsonCount(1,'staff')->assertJsonCount(1,'checked');
  $ownerStaff=DB::table('event_staff')->where('email','one@example.test')->value('id');
  $this->patchJson('/api/admin/staff/'.$ownerStaff,['active'=>false],$this->auth($a))->assertOk();
  $this->getJson('/api/admin/me',$this->auth($one))->assertUnauthorized();
  $this->getJson('/api/admin/me',$this->auth($scanner))->assertUnauthorized();
 }
}
