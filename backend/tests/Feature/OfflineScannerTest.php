<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class OfflineScannerTest extends TestCase {
 use RefreshDatabase;
 private function staff(string $role,?string $event=null): User {
  $u=User::create(['name'=>$role,'email'=>Str::uuid().'@example.test','password'=>'Test123456!']);
  $u->role=$role;$u->active=true;$u->scanner_event_id=$event;$u->save();return $u;
 }
 private function makeEvent():array {
  $id=(string)Str::uuid();$order=(string)Str::uuid();$code=strtoupper(bin2hex(random_bytes(24)));$title=json_encode(['fr'=>'Test','ar'=>'اختبار']);
  DB::table('events')->insert(['id'=>$id,'title'=>$title,'description'=>$title,'city'=>$title,'venue'=>$title,'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),'price_cents'=>10000,'capacity'=>10,'status'=>'published','image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now()]);
  DB::table('orders')->insert(['id'=>$order,'event_id'=>$id,'customer'=>'Client confidentiel','email'=>'client@example.test','quantity'=>1,'unit_price_cents'=>10000,'method'=>'cash','status'=>'paid','paid_at'=>now(),'created_at'=>now(),'updated_at'=>now()]);
  $ticket=DB::table('tickets')->insertGetId(['order_id'=>$order,'code'=>$code,'created_at'=>now(),'updated_at'=>now()]);
  return [$id,$order,$code,(string)$ticket];
 }
 public function test_exclusive_station_scope_hash_idempotent_sync_and_close():void {
  [$event,,$code,$ticket]=$this->makeEvent();[$other]=$this->makeEvent();
  $scanner=$this->staff('scanner',$event);
  $this->getJson('/api/admin/offline-scan/events')->assertUnauthorized();
  Sanctum::actingAs($scanner,['scanner']);
  $this->getJson('/api/admin/offline-scan/events')->assertOk()->assertJsonCount(1,'events')->assertJsonPath('events.0.id',$event);
  $this->postJson('/api/admin/offline-scan/prepare',['eventId'=>$other,'sessionId'=>(string)Str::uuid()])->assertNotFound();
  $session=(string)Str::uuid();$payload=['eventId'=>$event,'sessionId'=>$session];
  $prepared=$this->postJson('/api/admin/offline-scan/prepare',$payload)->assertOk()->assertJsonPath('tickets.0.id',$ticket)->assertJsonPath('tickets.0.hash',hash('sha256',$code));
  $this->assertStringNotContainsString($code,$prepared->getContent());
  $this->assertStringNotContainsString('Client confidentiel',$prepared->getContent());
  $this->postJson('/api/admin/offline-scan/prepare',$payload)->assertOk();
  $this->postJson('/api/admin/offline-scan/prepare',['eventId'=>$event,'sessionId'=>(string)Str::uuid()])->assertStatus(409);
  $this->postJson('/api/admin/check-in',['code'=>$code])->assertStatus(409);
  $entry=['clientId'=>(string)Str::uuid(),'ticketId'=>$ticket,'hash'=>hash('sha256',$code),'proof'=>$prepared->json('tickets.0.proof')];
  $sync='/api/admin/offline-scan/'.$session.'/sync';
  $this->postJson($sync,['entries'=>[$entry]])->assertOk()->assertJsonPath('results.0.result','valid');
  $this->postJson($sync,['entries'=>[$entry]])->assertOk()->assertJsonPath('results.0.result','valid');
  $this->assertDatabaseCount('offline_scan_receipts',1);
  $entry['clientId']=(string)Str::uuid();
  $this->postJson($sync,['entries'=>[$entry]])->assertOk()->assertJsonPath('results.0.result','used');
  $this->postJson('/api/admin/offline-scan/'.$session.'/close')->assertOk()->assertJsonPath('closed',true);
  $this->postJson('/api/admin/check-in',['code'=>$code])->assertOk()->assertJsonPath('result','used');
 }
 public function test_changed_payment_and_forged_proof_are_refused_and_expired_lease_releases_online():void {
  [$event,$order,$code,$ticket]=$this->makeEvent();$scanner=$this->staff('scanner',$event);Sanctum::actingAs($scanner,['scanner']);
  $id=(string)Str::uuid();$data=$this->postJson('/api/admin/offline-scan/prepare',['eventId'=>$event,'sessionId'=>$id])->assertOk();
  $entry=['clientId'=>(string)Str::uuid(),'ticketId'=>$ticket,'hash'=>hash('sha256',$code),'proof'=>str_repeat('0',64)];
  $this->postJson('/api/admin/offline-scan/'.$id.'/sync',['entries'=>[$entry]])->assertOk()->assertJsonPath('results.0.result','invalid');
  DB::table('orders')->where('id',$order)->update(['status'=>'cancelled']);
  $entry['clientId']=(string)Str::uuid();$entry['proof']=$data->json('tickets.0.proof');
  $this->postJson('/api/admin/offline-scan/'.$id.'/sync',['entries'=>[$entry]])->assertOk()->assertJsonPath('results.0.result','invalid');
  $this->assertNull(DB::table('tickets')->where('id',$ticket)->value('checked_at'));
  DB::table('offline_scan_sessions')->where('id',$id)->update(['expires_at'=>now()->subMinute()]);
  DB::table('orders')->where('id',$order)->update(['status'=>'paid']);
  $this->postJson('/api/admin/check-in',['code'=>$code])->assertOk()->assertJsonPath('result','valid');
 }
}
