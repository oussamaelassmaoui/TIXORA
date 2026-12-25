<?php
namespace App\Services;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Database\Query\Builder;

/** All staff object permissions derive from server-side ownership, never request data. */
final class EventAccess
{
 public static function events(User $user): Builder {
  $q=DB::table('events');
  if($user->role==='organizer')return $q->where('organizer_id',$user->id);
  if($user->role==='scanner' && $user->scanner_event_id!==null)return $q->where('id',$user->scanner_event_id);
  if(in_array($user->role,['admin','manager','scanner'],true))return $q;
  return $q->whereRaw('1=0');
 }
 public static function orders(User $user): Builder {
  return DB::table('orders')->whereIn('event_id',self::events($user)->select('id'));
 }
 public static function tickets(User $user): Builder {
  return DB::table('tickets')->whereIn('order_id',self::orders($user)->select('id'));
 }
 public static function allows(User $user, object $event): bool {
  return match($user->role){
   'admin','manager'=>true,
   'organizer'=>(string)$event->organizer_id===(string)$user->id,
   'scanner'=>$user->scanner_event_id===null||$user->scanner_event_id===$event->id,
   default=>false,
  };
 }
 public static function requireEvent(User $user, object $event): void {
  abort_unless(self::allows($user,$event),404);
 }
 public static function active(User $user): bool {
  if(!$user->active)return false;
  if($user->role!=='scanner'||$user->scanner_event_id===null)return true;
  // A disabled organizer cannot retain access through a delegated scanner.
  return DB::table('events as e')->leftJoin('users as owner','owner.id','=','e.organizer_id')
   ->where('e.id',$user->scanner_event_id)->where(fn($q)=>$q->whereNull('e.organizer_id')->orWhere('owner.active',true))->exists();
 }
 public static function staff(User $user): Builder {
  $q=DB::table('event_staff');
  if($user->role==='admin')return $q;
  if($user->role==='organizer')return $q->where('role','scanner')->whereIn('user_id',
   DB::table('users')->where('role','scanner')->whereIn('scanner_event_id',self::events($user)->select('id'))->select('id'));
  return $q->whereRaw('1=0');
 }
}
