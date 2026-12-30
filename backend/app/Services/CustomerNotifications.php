<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Support\Carbon;

final class CustomerNotifications {
 public static function recipient(string $email): string {return hash('sha256',strtolower($email));}
 // Called inside the existing transaction. No network or email in the reservation path.
 public static function record(object $order,string $kind,string $key='',array $context=[]): void {
  $id=(string)Str::uuid();$recipient=self::recipient($order->email);$now=now();
  $created=DB::table('customer_notifications')->insertOrIgnore([
   'id'=>$id,'recipient'=>$recipient,'order_id'=>$order->id,'kind'=>$kind,
   'dedup'=>hash('sha256',$order->id.'|'.$kind.'|'.$key),'created_at'=>$now,
   'email_state'=>in_array($kind,CustomerActivityEmail::KINDS,true)?'pending':null,
   'email_context'=>$context?json_encode($context,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE):null,
  ]);
  if(!$created)return;
  $subscriptions=DB::table('customer_push_subscriptions as s')->join('customer_sessions as c','c.token_hash','=','s.session_hash')
   ->where('s.recipient',$recipient)->where('c.expires_at','>',time())->pluck('s.id');
  foreach($subscriptions as $subscription)DB::table('customer_push_deliveries')->insertOrIgnore([
   'notification_id'=>$id,'subscription_id'=>$subscription,'available_at'=>$now,
  ]);
 }
 public static function eventChanged(object $old,array $new): void {
  $status=$new['status']??$old->status;
  $oldDetails=json_decode($old->ticket_details??'null',true)??[];
  $details=json_decode($new['ticket_details']??$old->ticket_details??'null',true)??[];
  $changed=($new['date']??$old->date)!==$old->date||($details['time']??null)!==($oldDetails['time']??null)
   ||json_decode($new['venue']??$old->venue,true)!==json_decode($old->venue,true)
   ||json_decode($new['city']??$old->city,true)!==json_decode($old->city,true)
   ||($details['address']??null)!==($oldDetails['address']??null);
  $kind=$status!==$old->status&&$old->status==='published'?'event_unavailable':($status!==$old->status&&$status==='published'?'event_available':($changed&&$status==='published'?'event_changed':null));
  if(!$kind)return;
  $key=(string)Str::uuid();
  $previous=['date'=>$old->date,'time'=>$oldDetails['time']??null,'venue'=>$old->venue,'city'=>$old->city,'address'=>$oldDetails['address']??null];
  $current=['date'=>$new['date']??$old->date,'time'=>$details['time']??null,'venue'=>$new['venue']??$old->venue,'city'=>$new['city']??$old->city,'address'=>$details['address']??null,'status'=>$status];
  $context=['previous'=>$previous,'current'=>$current];
  DB::table('orders')->where('event_id',$old->id)->whereIn('status',['paid','pending'])->whereColumn('cancelled_quantity','<','quantity')
   ->orderBy('id')->chunkById(100,function($orders)use($kind,$key,$context){foreach($orders as $o)self::record($o,$kind,$key,$context);});
 }
 public static function reminders(): void {
  $now=Carbon::now('Africa/Casablanca');
  DB::table('events')->where('status','published')->whereBetween('date',[$now->toDateString(),$now->copy()->addDay()->toDateString()])
   ->orderBy('id')->chunkById(50,function($events)use($now){foreach($events as $candidate) {
    DB::transaction(function()use($candidate,$now){
     $e=DB::table('events')->where('id',$candidate->id)->lockForUpdate()->first();
     if(!$e||$e->status!=='published')return;
     $details=json_decode($e->ticket_details??'null',true)??[];$time=$details['time']??null;
     if(!is_string($time)||!preg_match('/^\d{2}:\d{2}$/D',$time))return;
     $start=Carbon::parse($e->date.' '.$time,'Africa/Casablanca');
     if($start->lte($now)||$start->gt($now->copy()->addHours(24)))return;
     DB::table('orders')->where('event_id',$e->id)->where('status','paid')->whereColumn('cancelled_quantity','<','quantity')->orderBy('id')
      ->chunkById(100,function($orders)use($start){foreach($orders as $o)self::record($o,'event_reminder',$start->toIso8601String(),['start'=>$start->toIso8601String()]);});
    },3);
   }});
 }
}
