<?php
namespace App\Services;
use App\Jobs\SendCustomerActivityEmail;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Carbon;

final class CustomerActivityEmail {
 // Payment/refund e-mails retain the existing job paths and are NOT duplicated.
 public const KINDS=['reservation_created','reservation_cancelled','reservation_expired','event_changed','event_unavailable','event_available','event_reminder'];
 public static function queue(): void {
  if(config('mail.default')!=='smtp')return;
  // Claim and database queue insertion must share the same DB transaction.
  $connection=config('queue.connections.database.connection')?:config('database.default');
  if($connection!==config('database.default')){
   Log::warning('TIXORA activity email queue must use the application database connection');return;
  }
  // Expire unsent stale notices; ambiguous SMTP attempts are never retried automatically.
  DB::table('customer_notifications')->where('email_state','pending')->where('created_at','<',now()->subDay())->update(['email_state'=>'skipped']);
  DB::table('customer_notifications')->whereIn('email_state',['queued','sending'])->where('email_attempt_at','<',now()->subDay())->update(['email_state'=>'failed']);
  $ids=DB::table('customer_notifications')->where('email_state','pending')->orderBy('created_at')->orderBy('id')->limit(20)->pluck('id');
  foreach($ids as $id){
   try{
    DB::transaction(function()use($id){
     if(DB::table('customer_notifications')->where('id',$id)->where('email_state','pending')->update(['email_state'=>'queued','email_attempt_at'=>now()])!==1)return;
     Bus::dispatch((new SendCustomerActivityEmail($id))->onConnection('database')->onQueue('tickets'));
    },3);
   }catch(\Throwable $e){Log::warning('TIXORA activity email queue failed',['exception'=>get_class($e)]);}
  }
 }
 public static function eligible(object $n,object $o,object $e,array $ctx): bool {
  if(!hash_equals($n->recipient,CustomerNotifications::recipient($o->email))||!in_array($n->kind,self::KINDS,true)||Carbon::parse($n->created_at)->lt(now()->subDay()))return false;
  if($n->kind==='reservation_created')return $o->status==='pending'&&!SeatInventory::expired($o)&&$e->status==='published'&&$e->date>=now('Africa/Casablanca')->toDateString();
  if(in_array($n->kind,['reservation_cancelled','reservation_expired'],true))return $o->status==='cancelled';
  if(!in_array($o->status,['pending','paid'],true)||(int)$o->cancelled_quantity>=(int)$o->quantity)return false;
  $details=json_decode($e->ticket_details??'{}',true)?:[];
  if($n->kind==='event_reminder'){
   if($o->status!=='paid'||$e->status!=='published'||empty($ctx['start'])||!preg_match('/^\d{2}:\d{2}$/D',(string)($details['time']??'')))return false;
   $start=Carbon::parse($e->date.' '.$details['time'],'Africa/Casablanca');
   return $start->toIso8601String()===$ctx['start']&&$start->gt(now())&&$start->lte(now()->addHours(24));
  }
  $c=$ctx['current']??null;if(!is_array($c))return false;
  // Do not send an older modification as if it were the current information.
  if(($c['status']??null)!==$e->status||($c['date']??null)!==$e->date||($c['time']??null)!==($details['time']??null)
    ||json_decode($c['venue']??'null',true)!==json_decode($e->venue,true)||json_decode($c['city']??'null',true)!==json_decode($e->city,true)||($c['address']??null)!==($details['address']??null))return false;
  return $n->kind==='event_unavailable'?$e->status!=='published':$e->status==='published';
 }
}
