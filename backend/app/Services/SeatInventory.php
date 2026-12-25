<?php
namespace App\Services;

use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Support\Carbon;
use Illuminate\Database\Query\Builder;

final class SeatInventory {
 public const MAX_SEATS=5000;
 public static function numbered(object $event): bool {return in_array($event->seating_mode??'free',['auto','choice'],true);}
 public static function zones(object $event): array {
  $categories=json_decode($event->ticket_categories??'[]',true)?:[];
  if(!$categories)return [['id'=>null,'fr'=>'Standard','ar'=>'عادي','capacity'=>(int)$event->capacity]];
  abort_unless(collect($categories)->every(fn($c)=>isset($c['capacity']))&&array_sum(array_column($categories,'capacity'))===(int)$event->capacity,422,'Numbered seating requires independent capacities for every tariff.');
  return $categories;
 }
 /** All mutations below must hold the event row lock, as do existing payment/refund handlers. */
 public static function rebuild(object $event,string $mode,int $rowSize,int $hold): void {
  abort_if(DB::table('orders')->where('event_id',$event->id)->exists(),409,'Seating plan is locked once an order exists.');
  if($mode!=='free'){
   abort_if((int)$event->capacity>self::MAX_SEATS,422,'Numbered plans support up to 5000 seats.');
   $zones=self::zones($event);
  }
  DB::table('event_seats')->where('event_id',$event->id)->delete();
  if($mode!=='free'){
   $batch=[];
   foreach($zones as $z=>$zone)for($i=0;$i<(int)$zone['capacity'];$i++){
    $row=intdiv($i,$rowSize)+1;$seat=$i%$rowSize+1;
    $batch[]=['id'=>(string)Str::uuid(),'event_id'=>$event->id,'category_id'=>$zone['id'],'zone_no'=>$z+1,'row_no'=>$row,'seat_no'=>$seat,'label'=>'Z'.($z+1).'-R'.$row.'-S'.$seat];
    if(count($batch)>=100){DB::table('event_seats')->insert($batch);$batch=[];}
   }
   if($batch)DB::table('event_seats')->insert($batch);
  }
  DB::table('events')->where('id',$event->id)->update(['seating_mode'=>$mode,'seat_hold_minutes'=>$hold,'seat_row_size'=>$rowSize,'updated_at'=>now()]);
 }
 public static function assertCompatible(object $old,array $next): void {
  if(!self::numbered($old))return;
  $map=function($categories){$result=[];foreach($categories as $c)$result[$c['id']]=(int)($c['capacity']??0);ksort($result);return $result;};
  abort_unless((int)$old->capacity===(int)$next['capacity']&&$map(json_decode($old->ticket_categories??'[]',true)?:[])===$map(json_decode($next['ticket_categories'],true)?:[]),409,'Disable numbered seating before changing capacity or tariff structure.');
 }
 public static function expired(object $order): bool {
  return $order->status==='pending'&&$order->seat_hold_expires_at!==null&&Carbon::parse($order->seat_hold_expires_at)->lte(now());
 }
 public static function releaseOrder(string $id): void {DB::table('event_seats')->where('order_id',$id)->update(['order_id'=>null]);}
 public static function expireOrder(object $order): bool {
  if(!self::expired($order))return false;
  if($order->promo_id!==null)DB::table('promo_codes')->where('id',$order->promo_id)->where('uses','>',0)->decrement('uses',1,['updated_at'=>now()]);
  self::releaseOrder($order->id);
  DB::table('orders')->where('id',$order->id)->update(['status'=>'cancelled','cancelled_at'=>now(),'updated_at'=>now()]);
  return true;
 }
 public static function expireEvent(object $event): int {
  if(!self::numbered($event))return 0;$count=0;
  $due=DB::table('orders')->where('event_id',$event->id)->where('status','pending')->whereNotNull('seat_hold_expires_at')->where('seat_hold_expires_at','<=',now())->lockForUpdate()->get();
  foreach($due as $o)if(self::expireOrder($o))$count++;
  return $count;
 }
 public static function sweep(): int {
  $count=0;
  $ids=DB::table('orders')->where('status','pending')->whereNotNull('seat_hold_expires_at')->where('seat_hold_expires_at','<=',now())->distinct()->orderBy('event_id')->pluck('event_id');
  foreach($ids as $id)$count+=DB::transaction(function() use($id){$e=DB::table('events')->where('id',$id)->lockForUpdate()->first();return $e?self::expireEvent($e):0;},3);
  return $count;
 }
 private static function freeQuery(object $e,?string $category): Builder {
  return DB::table('event_seats')->where('event_id',$e->id)->where('category_id',$category)->where('blocked',false)->whereNull('order_id')->orderBy('zone_no')->orderBy('row_no')->orderBy('seat_no');
 }
 public static function choose(object $e,?string $category,int $qty,array $ids): array {
  if(!self::numbered($e)){abort_if($ids,422,'This event uses free seating.');return [];}
  $q=self::freeQuery($e,$category);
  if($e->seating_mode==='choice'){
   abort_unless(count($ids)===$qty,422,'Select one seat per ticket.');
   $rows=$q->whereIn('id',$ids)->lockForUpdate()->get();
   abort_unless($rows->count()===$qty,409,'Selected seats are no longer available.');
   return $rows->all();
  }
  abort_if($ids,422,'Seats are assigned automatically.');
  $rows=$q->lockForUpdate()->get();
  abort_if($rows->count()<$qty,409,'Not enough available seats.');
  // Prefer adjacent seats in the same row. Fall back to the first available seats.
  foreach($rows->groupBy('row_no') as $row){
   $run=[];$last=0;
   foreach($row as $s){if((int)$s->seat_no!==$last+1)$run=[];$run[]=$s;$last=(int)$s->seat_no;if(count($run)===$qty)return $run;}
  }
  return $rows->take($qty)->all();
 }
 public static function claim(array $seats,string $orderId): void {
  if(!$seats)return;$ids=array_map(fn($s)=>$s->id,$seats);
  $count=DB::table('event_seats')->whereIn('id',$ids)->whereNull('order_id')->where('blocked',false)->update(['order_id'=>$orderId]);
  abort_unless($count===count($ids),409,'Selected seats are no longer available.');
 }
 public static function releaseRefunded(string $orderId,$tickets): void {
  $ids=$tickets->pluck('seat_id')->filter()->all();
  if($ids)DB::table('event_seats')->whereIn('id',$ids)->where('order_id',$orderId)->update(['order_id'=>null]);
 }
 public static function counts(object $e): array {
  // Read-only availability also regards overdue holds as free, before the cleanup job runs.
  return DB::table('event_seats as s')->leftJoin('orders as o','o.id','=','s.order_id')
   ->where('s.event_id',$e->id)->where('s.blocked',false)->where(fn($q)=>$q->whereNull('s.order_id')
    ->orWhere(fn($p)=>$p->where('o.status','pending')->where('o.seat_hold_expires_at','<=',now())))
   ->groupBy('s.category_id')->selectRaw('s.category_id, COUNT(*) AS free_count')->get()->mapWithKeys(fn($r)=>[($r->category_id??'__uncategorized__')=>(int)$r->free_count])->all();
 }
}
