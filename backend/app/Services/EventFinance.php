<?php
namespace App\Services;

/** Integer centimes only. Commission is rounded once on the event total. */
final class EventFinance
{
 public static function commission(int $amount,int $rateBps): int {
  if($amount<0||$rateBps<0||$rateBps>10000)throw new \InvalidArgumentException('Invalid commission inputs');
  return intdiv($amount,10000)*$rateBps+intdiv(($amount%10000)*$rateBps+5000,10000);
 }
 public static function calculate(int $gross,int $refunded,int $pending,?int $rate,int $platformRecorded,int $organizerRecorded): array {
  if(min($gross,$refunded,$pending,$platformRecorded,$organizerRecorded)<0||$refunded>$gross||$pending>$gross-$refunded)
   throw new \RuntimeException('Inconsistent financial totals');
  $net=$gross-$refunded;$available=$net-$pending;
  $commission=$rate===null?null:self::commission($net,$rate);
  $availableCommission=$rate===null?null:self::commission($available,$rate);
  $availableOrganizer=$availableCommission===null?null:$available-$availableCommission;
  return ['grossCents'=>$gross,'refundedCents'=>$refunded,'pendingRefundCents'=>$pending,'netCents'=>$net,'availableCents'=>$available,
   'commissionCents'=>$commission,'organizerShareCents'=>$commission===null?null:$net-$commission,
   'commissionAvailableCents'=>$availableCommission,'organizerAvailableCents'=>$availableOrganizer,
   'platformRecordedCents'=>$platformRecorded,'organizerRecordedCents'=>$organizerRecorded,
   'platformRoomCents'=>$availableCommission===null?null:max(0,$availableCommission-$platformRecorded),
   'organizerRoomCents'=>$availableOrganizer===null?null:max(0,$availableOrganizer-$organizerRecorded),
   'platformExcessCents'=>$availableCommission===null?null:max(0,$platformRecorded-$availableCommission),
   'organizerExcessCents'=>$availableOrganizer===null?null:max(0,$organizerRecorded-$availableOrganizer)];
 }
}
