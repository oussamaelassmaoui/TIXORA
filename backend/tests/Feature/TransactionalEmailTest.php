<?php
namespace Tests\Feature;
use App\Jobs\SendCustomerActivityEmail;
use App\Services\CustomerActivityEmail;
use App\Services\CustomerNotifications;
use App\Services\TransactionalEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Tests\TestCase;

class TransactionalEmailTest extends TestCase {
 use RefreshDatabase;
 private function event(): object {
  $id=(string)Str::uuid();
  DB::table('events')->insert(['id'=>$id,'title'=>json_encode(['fr'=>'Fête <script>','ar'=>'حفل']),'description'=>json_encode(['fr'=>'','ar'=>'']),'city'=>json_encode(['fr'=>'Rabat','ar'=>'الرباط']),'venue'=>json_encode(['fr'=>'Salle','ar'=>'قاعة']),'category'=>'music','date'=>now('Africa/Casablanca')->addDay()->toDateString(),'price_cents'=>25000,'capacity'=>20,'status'=>'published','image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now()]);
  return DB::table('events')->where('id',$id)->first();
 }
 private function order(object $e,string $locale='fr'): object {
  $id=(string)Str::uuid();
  DB::table('orders')->insert(['id'=>$id,'event_id'=>$e->id,'customer'=>'<script>alert(1)</script>','email'=>'client@example.test','quantity'=>2,'unit_price_cents'=>25000,'method'=>'cash','status'=>'pending','ticket_locale'=>$locale,'created_at'=>now(),'updated_at'=>now()]);
  return DB::table('orders')->where('id',$id)->first();
 }
 public function test_templates_have_localized_html_text_and_escaped_content(): void {
  config(['eventora.website'=>'https://tixora.example.test']);
  $e=$this->event();$o=$this->order($e);
  $m=TransactionalEmail::order('payment_confirmed',$o,$e);
  $this->assertStringContainsString('500,00 MAD',$m['html']);
  $this->assertStringContainsString('https://tixora.example.test/images/music.jpg',$m['html']);
  $this->assertStringContainsString('#event-calendar',$m['html']);
  $this->assertStringContainsString('&lt;script&gt;',$m['html']);
  $this->assertStringNotContainsString('<script>',$m['html']);
  $this->assertStringContainsString('500,00 MAD',$m['text']);
  $o->ticket_locale='ar';$e->image='https://tracker.evil.test/secret';
  $m=TransactionalEmail::order('payment_confirmed',$o,$e);
  $this->assertStringContainsString('dir="rtl"',$m['html']);
  $this->assertStringContainsString('/ar/account',$m['html']);
  $this->assertStringNotContainsString('tracker.evil.test',$m['html']);
  $login=TransactionalEmail::build('login','ar',['code'=>'123456']);
  $this->assertStringContainsString('123456',$login['html']);
  $this->assertStringContainsString('123456',$login['text']);
  $this->assertStringNotContainsString('123456',$login['subject']);
  $this->assertStringNotContainsString('/account',$login['html']);
  $private=TransactionalEmail::privateEvent('private_invitation',(object)['name'=>'Invité','places'=>2],(object)['title'=>'Mariage','date'=>'2027-02-01','time'=>'19:00','venue'=>'Rabat','design'=>'{"locale":"ar"}']);
  $this->assertStringContainsString('dir="rtl"',$private['html']);
  $this->assertStringNotContainsString('/account',$private['html']);
 }
 public function test_all_templates_are_renderable_and_refund_amount_is_actual(): void {
  $e=$this->event();$o=$this->order($e);
  foreach(CustomerActivityEmail::KINDS as $kind) foreach(['fr','ar'] as $locale){
   $o->ticket_locale=$locale;$m=TransactionalEmail::order($kind,$o,$e);
   $this->assertNotEmpty($m['subject']);$this->assertNotEmpty($m['text']);$this->assertStringContainsString('<html lang="'.$locale.'"',$m['html']);
  }
  $o->ticket_locale='fr';$refund=(object)['quantity'=>1,'amount_cents'=>22500,'fee_cents'=>2500];
  $m=TransactionalEmail::order('refund_requested',$o,$e,$refund);
  $this->assertStringContainsString('225,00 MAD',$m['text']);$this->assertStringContainsString('25,00 MAD',$m['text']);
  $m=TransactionalEmail::order('refund_confirmed',$o,$e,$refund);
  $this->assertStringContainsString('225,00 MAD',$m['text']);
 }
 public function test_real_mailer_builds_html_text_and_pdf_without_network(): void {
  config(['mail.default'=>'smtp','mail.mailers.smtp'=>['transport'=>'array'],'mail.from.address'=>'support@example.test','mail.from.name'=>'TIXORA']);
  $e=$this->event();$o=$this->order($e);
  $template=TransactionalEmail::order('payment_confirmed',$o,$e);
  $sent=TransactionalEmail::send($o->email,$template,['bytes'=>'%PDF-test','name'=>'TIXORA-test.pdf']);
  $this->assertNotNull($sent);
  $message=$sent->getSymfonySentMessage()->getOriginalMessage();
  $this->assertStringContainsString('Vos billets sont prêts',$message->getHtmlBody());
  $this->assertStringContainsString('500,00 MAD',$message->getTextBody());
  $this->assertCount(1,$message->getAttachments());
  $this->assertSame('TIXORA-test.pdf',$message->getAttachments()[0]->getFilename());
 }
 public function test_new_notice_email_is_claimed_once_and_no_payment_duplicate(): void {
  config(['mail.default'=>'smtp']);$e=$this->event();$o=$this->order($e);
  CustomerNotifications::record($o,'reservation_created');
  CustomerNotifications::record($o,'reservation_created');
  CustomerNotifications::record($o,'payment_confirmed');
  $n=DB::table('customer_notifications')->where('kind','reservation_created')->first();
  $this->assertSame('pending',$n->email_state);
  $this->assertEquals(1,DB::table('customer_notifications')->where('email_state','pending')->count());
  $this->assertNull(DB::table('customer_notifications')->where('kind','payment_confirmed')->value('email_state'));
  DB::table('customer_notifications')->where('id',$n->id)->update(['email_state'=>'queued']);
  $mailer=\Mockery::mock(\Illuminate\Mail\Mailer::class);
  $mailer->shouldReceive('send')->once()->andReturnUsing(function($views,$data,$callback){
   $this->assertSame(['html'=>'emails.tixora-html','text'=>'emails.tixora-text'],$views);
   $this->assertStringContainsString('Réservation enregistrée',$data['html']);
   $message=\Mockery::mock(\Illuminate\Mail\Message::class);
   $message->shouldReceive('to')->once()->with('client@example.test')->andReturnSelf();
   $message->shouldReceive('subject')->once()->andReturnSelf();
   $callback($message);return new \stdClass;
  });
  Mail::shouldReceive('mailer')->once()->with('smtp')->andReturn($mailer);
  (new SendCustomerActivityEmail($n->id))->handle();
  (new SendCustomerActivityEmail($n->id))->handle();
  $this->assertDatabaseHas('customer_notifications',['id'=>$n->id,'email_state'=>'sent']);
 }
 public function test_stale_reservation_is_skipped_without_smtp(): void {
  $e=$this->event();$o=$this->order($e);
  CustomerNotifications::record($o,'reservation_created');
  $n=DB::table('customer_notifications')->where('order_id',$o->id)->first();
  DB::table('orders')->where('id',$o->id)->update(['status'=>'paid']);
  DB::table('customer_notifications')->where('id',$n->id)->update(['email_state'=>'queued']);
  Mail::shouldReceive('mailer')->never();
  (new SendCustomerActivityEmail($n->id))->handle();
  $this->assertDatabaseHas('customer_notifications',['id'=>$n->id,'email_state'=>'skipped']);
 }
}
