<?php
namespace Tests\Feature;

use App\Services\CustomerNotifications;
use App\Services\CustomerWebPush;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class CustomerNotificationsTest extends TestCase {
 use RefreshDatabase;
 private function session(string $email): array{
  $token=bin2hex(random_bytes(32));DB::table('customer_sessions')->insert(['token_hash'=>hash('sha256',$token),'email'=>$email,'expires_at'=>time()+3600]);
  return ['Authorization'=>'Bearer '.$token];
 }
 private function order(string $email): object {
  $event=(string)Str::uuid();$id=(string)Str::uuid();
  DB::table('events')->insert(['id'=>$event,'title'=>json_encode(['fr'=>'Exemple','ar'=>'مثال']),'description'=>json_encode(['fr'=>'','ar'=>'']),'city'=>json_encode(['fr'=>'Rabat','ar'=>'الرباط']),'venue'=>json_encode(['fr'=>'Salle','ar'=>'قاعة']),'category'=>'music','date'=>now('Africa/Casablanca')->addDay()->toDateString(),'price_cents'=>10000,'capacity'=>20,'status'=>'published','image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now()]);
  DB::table('orders')->insert(['id'=>$id,'event_id'=>$event,'customer'=>'Test','email'=>$email,'quantity'=>1,'unit_price_cents'=>10000,'method'=>'cash','status'=>'pending','created_at'=>now(),'updated_at'=>now()]);
  return DB::table('orders')->where('id',$id)->first();
 }
 public function test_private_persistent_read_state_and_deduplication(): void {
  $a=$this->order('a@example.test');$b=$this->order('b@example.test');
  $ha=$this->session('a@example.test');$hb=$this->session('b@example.test');
  CustomerNotifications::record($a,'reservation_created');CustomerNotifications::record($a,'reservation_created');
  CustomerNotifications::record($a,'payment_confirmed');CustomerNotifications::record($b,'reservation_created');
  $this->getJson('/api/customer/notifications')->assertUnauthorized();
  $data=$this->getJson('/api/customer/notifications',$ha)->assertOk()->assertJsonCount(2,'items')->assertJsonPath('unread',2);
  $id=$data->json('items.0.id');$other=$this->getJson('/api/customer/notifications',$hb)->assertOk()->assertJsonCount(1,'items')->json('items.0.id');
  $this->postJson('/api/customer/notifications/read',['id'=>$other],$ha)->assertNotFound();
  $this->postJson('/api/customer/notifications/read',['id'=>$id],$ha)->assertOk();
  $this->postJson('/api/customer/notifications/read',['id'=>$id],$ha)->assertOk();
  $this->getJson('/api/customer/notifications/count',$ha)->assertJsonPath('unread',1);
  $this->postJson('/api/customer/notifications/read-all',[],$ha)->assertOk();
  $this->getJson('/api/customer/notifications/count',$this->session('a@example.test'))->assertJsonPath('unread',0);
  $this->getJson('/api/customer/notifications/count',$hb)->assertJsonPath('unread',1);
  $this->postJson('/api/customer/logout',[],$ha)->assertOk();
  $this->getJson('/api/customer/notifications',$ha)->assertUnauthorized();
 }
 public function test_push_allowlist_and_signature(): void {
  $this->assertSame('https://fcm.googleapis.com',CustomerWebPush::origin('https://fcm.googleapis.com/fcm/send/example:123'));
  foreach(['http://fcm.googleapis.com/fcm/send/a','https://localhost/fcm/send/a','https://fcm.googleapis.com.evil.example/fcm/send/a','https://fcm.googleapis.com@evil.example/fcm/send/a','https://fcm.googleapis.com:444/fcm/send/a','https://fcm.googleapis.com/fcm/send/a?redirect=1'] as $url)$this->assertNull(CustomerWebPush::origin($url));
  $der=hex2bin('3006020101020102');
  $this->assertSame(str_repeat("\0",31)."\x01".str_repeat("\0",31)."\x02",CustomerWebPush::joseSignature($der));
 }
 public function test_push_preview_is_private_and_returns_only_current_delivery_kind(): void {
  $own=$this->order('a@example.test');$ha=$this->session('a@example.test');$other=$this->session('b@example.test');
  $secondSession=$this->session('a@example.test');
  $device=hash('sha256','fixture-device');$sessionHash=hash('sha256',substr($ha['Authorization'],7));$owner=CustomerNotifications::recipient('a@example.test');
  DB::table('customer_push_subscriptions')->insert(['id'=>$device,'recipient'=>$owner,'session_hash'=>$sessionHash,'endpoint'=>'fixture-encrypted-endpoint','created_at'=>now()]);
  CustomerNotifications::record($own,'payment_confirmed');
  $path='/api/customer/notifications/push/preview';
  $this->postJson($path,['device'=>$device])->assertUnauthorized();
  $this->postJson($path,['device'=>$device],$other)->assertNotFound();
  $this->postJson($path,['device'=>$device],$secondSession)->assertNotFound();
  $this->postJson($path,['device'=>str_repeat('0',64)],$ha)->assertNotFound();
  $this->postJson($path,['device'=>'invalid'], $ha)->assertUnprocessable();
  $this->postJson($path,['device'=>$device],$ha)->assertOk()->assertExactJson(['kind'=>'payment_confirmed']);
  // Reading the notice clears the eligible preview, without deleting history.
  $this->postJson('/api/customer/notifications/read-all',[],$ha)->assertOk();
  $this->postJson($path,['device'=>$device],$ha)->assertOk()->assertExactJson(['kind'=>null]);
  $this->postJson('/api/customer/logout',[],$ha)->assertOk();
  $this->postJson($path,['device'=>$device],$ha)->assertUnauthorized();
 }
 public function test_dismissal_is_private_persistent_and_preserves_deduplication(): void {
  $a=$this->order('a@example.test');$b=$this->order('b@example.test');
  $ha=$this->session('a@example.test');$hb=$this->session('b@example.test');
  CustomerNotifications::record($a,'reservation_created');
  CustomerNotifications::record($a,'payment_confirmed');
  CustomerNotifications::record($b,'reservation_created');
  $first=$this->getJson('/api/customer/notifications',$ha)->assertJsonCount(2,'items')->json('items.0.id');
  $other=$this->getJson('/api/customer/notifications',$hb)->json('items.0.id');
  $this->postJson('/api/customer/notifications/dismiss-all',[])->assertUnauthorized();
  $this->postJson('/api/customer/notifications/dismiss',['id'=>$other],$ha)->assertNotFound();
  $this->postJson('/api/customer/notifications/dismiss',['id'=>$first],$ha)->assertOk();
  $this->postJson('/api/customer/notifications/dismiss',['id'=>$first],$ha)->assertOk();
  $this->getJson('/api/customer/notifications',$ha)->assertJsonCount(1,'items')->assertJsonPath('unread',1);
  $this->postJson('/api/customer/notifications/dismiss-all',[],$ha)->assertOk();
  $this->getJson('/api/customer/notifications',$this->session('a@example.test'))->assertJsonCount(0,'items')->assertJsonPath('unread',0);
  $this->getJson('/api/customer/notifications/count',$hb)->assertJsonPath('unread',1);
  CustomerNotifications::record($a,'reservation_created');
  CustomerNotifications::record($a,'payment_confirmed');
  $this->getJson('/api/customer/notifications',$ha)->assertJsonCount(0,'items');
  $this->assertSame(2,DB::table('customer_notifications')->where('order_id',$a->id)->whereNotNull('dismissed_at')->count());
  $this->assertDatabaseHas('orders',['id'=>$a->id]);
  CustomerNotifications::record($a,'reservation_cancelled');
  $this->getJson('/api/customer/notifications',$ha)->assertJsonCount(1,'items')->assertJsonPath('unread',1);
 }
 public function test_new_reservation_creates_one_notification(): void {
  $o=$this->order('first@example.test');$e=DB::table('events')->where('id',$o->event_id)->first();
  $response=$this->postJson('/api/orders',['eventId'=>$e->id,'customer'=>'Client','email'=>'a@example.test','quantity'=>1,'requestId'=>str_repeat('a',64)])->assertCreated();
  $id=$response->json('reference');
  $this->postJson('/api/orders',['eventId'=>$e->id,'customer'=>'Client','email'=>'a@example.test','quantity'=>1,'requestId'=>str_repeat('a',64)])->assertOk();
  $this->assertSame(1,DB::table('customer_notifications')->where('order_id',$id)->count());
  $this->assertDatabaseHas('customer_notifications',['order_id'=>$id,'kind'=>'reservation_created']);
 }
}
