<?php
namespace App\Services;
use Illuminate\Support\Carbon;

class RefundPolicy
{
 public static function hours(object $order,object $event): int {return (int)($order->cancel_hours??$event->cancel_hours??48);}
 public static function partial(object $order,object $event): bool {return (bool)($order->allow_partial_refunds??$event->allow_partial_refunds??true);}
 public static function start(object $event): Carbon {
  $details=json_decode($event->ticket_details??'{}',true)?:[];
  $time=$details['time']??'00:00';
  if(!is_string($time)||!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/D',$time))$time='00:00';
  return Carbon::parse($event->date.' '.$time,'Africa/Casablanca');
 }
 public static function customerAllowed(object $order,object $event): bool {
  $now=now('Africa/Casablanca');$start=self::start($event);
  if($event->status!=='published'||$now->gte($start))return false;
  if($order->status==='pending')return true;
  $hours=self::hours($order,$event);
  return $order->status==='paid'&&(int)($order->refund_pending_count??0)===0&&$hours>=0&&$now->getTimestamp()<=$start->getTimestamp()-$hours*3600&&(int)$order->cancelled_quantity<(int)$order->quantity;
 }
 public static function fields(object $o): array {
  $cancelled=(int)($o->cancelled_quantity??0);$pending=(int)($o->refund_pending_count??0);
  return ['activeQuantity'=>$o->status==='cancelled'?0:max(0,(int)$o->quantity-$cancelled),
   'cancelledQuantity'=>$cancelled,'refundedAmount'=>((int)($o->refunded_cents??0))/100,'refundPendingAmount'=>((int)($o->refund_pending_cents??0))/100,
   'refundStatus'=>$cancelled===0?null:($cancelled===(int)$o->quantity?($pending?'refund_pending':'refunded'):($pending?'partial_pending':'partial_refunded'))];
 }
}
