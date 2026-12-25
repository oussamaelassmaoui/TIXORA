<?php
namespace App\Services;
use App\Jobs\SendWaitlistEmail;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

final class Waitlist {
 public static function categories(object $e): array {return json_decode($e->ticket_categories??'[]',true)?:[];}
 public static function category(object $e,string $id): ?array {
  $categories=self::categories($e);
  if(!$categories)return $id===''?['id'=>'','fr'=>'Standard','ar'=>'عادي','price'=>$e->price_cents/100]:null;
  foreach($categories as $c)if($c['id']===$id)return $c;
  return null;
 }
 public static function enabled(object $e): bool {
  return (bool)$e->waitlist_enabled&&$e->status==='published'&&$e->date>=now('Africa/Casablanca')->toDateString();
 }
 public static function holds(string $id,$at=null) {
  return DB::table('event_waitlist')->where('event_id',$id)->where('status','offered')->where('expires_at','>',$at??now());
 }
 public static function counts(object $e,$at=null): array {
  $counts=[];
  foreach(DB::table('orders')->where('event_id',$e->id)->whereIn('status',['pending','paid'])->lockForUpdate()->get(['ticket_category','quantity','cancelled_quantity']) as $o){
   $key=json_decode($o->ticket_category??'null',true)['id']??'';
   $counts[$key]=($counts[$key]??0)+(int)$o->quantity-(int)$o->cancelled_quantity;
  }
  foreach(self::holds($e->id,$at)->lockForUpdate()->get(['category_id']) as $h)$counts[$h->category_id]=($counts[$h->category_id]??0)+1;
  return $counts;
 }
 public static function remaining(object $e,string $category,array $counts): int {
  $c=self::category($e,$category);if(!$c)return 0;
  $total=max(0,(int)$e->capacity-array_sum($counts));
  $categories=self::categories($e);
  if($categories&&count(array_filter($categories,fn($c)=>isset($c['capacity'])))===count($categories)){
   $known=array_column($categories,'capacity','id');
   foreach($counts as $key=>$count)if($count>0&&(!isset($known[$key])||$count>$known[$key]))return 0;
   return max(0,min($total,(int)$c['capacity']-($counts[$category]??0)));
  }
  return $total;
 }
 // Called only with the event row locked, in the same transaction as inventory writes.
 public static function reconcile(object $e): void {
  $at=now();
  $active=DB::table('event_waitlist')->where('event_id',$e->id)->whereIn('status',['waiting','offered']);
  if(!self::enabled($e)){$active->update(['status'=>'cancelled','updated_at'=>now()]);return;}
  DB::table('event_waitlist')->where('event_id',$e->id)->where('status','offered')->where('expires_at','<=',$at)->update(['status'=>'expired','updated_at'=>now()]);
  $valid=array_column(self::categories($e),'id')?:[''];
  (clone $active)->whereNotIn('category_id',$valid)->update(['status'=>'cancelled','updated_at'=>now()]);
  if(config('mail.default')!=='smtp')return;
  $counts=self::counts($e,$at);
  // ID order is FIFO; a full independent tariff does not block another tariff.
  foreach(DB::table('event_waitlist')->where('event_id',$e->id)->where('status','waiting')->orderBy('id')->lockForUpdate()->get() as $w){
   if(array_sum($counts)>=(int)$e->capacity)break;
   if(self::remaining($e,$w->category_id,$counts)<1)continue;
   $category=self::category($e,$w->category_id);
   DB::table('event_waitlist')->where('id',$w->id)->update(['status'=>'offered','expires_at'=>now()->addMinutes((int)$e->waitlist_minutes),
    'offer_price_cents'=>(int)round($category['price']*100),'mail_status'=>'pending','updated_at'=>now()]);
   $counts[$w->category_id]=($counts[$w->category_id]??0)+1;
  }
 }
 public static function run(): void {
  DB::table('event_waitlist')->whereIn('status',['waiting','offered'])->distinct()->select('event_id')->orderBy('event_id')->chunkById(100,function($rows){
   foreach($rows as $row)DB::transaction(function()use($row){
    $e=DB::table('events')->where('id',$row->event_id)->lockForUpdate()->first();
    if($e)self::reconcile($e);
   },3);
  },'event_id');
  DB::table('event_waitlist')->where('status','offered')->where('expires_at','>',now())->where('mail_status','pending')->orderBy('id')->chunkById(100,function($rows){
   foreach($rows as $w)try{SendWaitlistEmail::dispatch($w->id)->onQueue('tickets');}catch(\Throwable $e){Log::warning('TIXORA waitlist dispatch failed',['id'=>$w->id,'exception'=>get_class($e)]);}
  });
 }
 public static function record(object $w,object $e,bool $admin=false): array {
  $category=self::category($e,$w->category_id);
  $status=$w->status;
  if(in_array($status,['waiting','offered'],true)&&(!self::enabled($e)||!$category))$status='cancelled';
  elseif($status==='offered'&&\Illuminate\Support\Carbon::parse($w->expires_at)->lte(now()))$status='expired';
  $position=$status==='waiting'?1+DB::table('event_waitlist')->where('event_id',$e->id)->where('category_id',$w->category_id)->where('status','waiting')->where('id','<',$w->id)->count():null;
  return ['id'=>(int)$w->id,'eventId'=>$e->id,'title'=>json_decode($e->title,true),'category'=>$category?['fr'=>$category['fr'],'ar'=>$category['ar']]:null,
   'status'=>$status,'position'=>$position,'expiresAt'=>$w->expires_at?\Illuminate\Support\Carbon::parse($w->expires_at)->utc()->toIso8601String():null,
   'price'=>$w->offer_price_cents===null?null:$w->offer_price_cents/100,'orderId'=>$w->order_id,'mailStatus'=>$w->mail_status]+($admin?['customer'=>$w->customer,'email'=>$w->email]:[]);
 }
}
