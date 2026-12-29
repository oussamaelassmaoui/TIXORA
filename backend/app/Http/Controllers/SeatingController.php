<?php
namespace App\Http\Controllers;

use App\Services\EventAccess;
use App\Services\SeatInventory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class SeatingController extends Controller {
 private function event(string $id,?Request $r=null): object {
  abort_unless(Str::isUuid($id),404);
  $q=DB::table('events')->where('id',$id);$e=$q->lockForUpdate()->first();abort_unless($e,404);
  if($r)EventAccess::requireEvent($r->user(),$e);
  else abort_unless($e->status==='published'&&$e->date>=now('Africa/Casablanca')->toDateString(),404);
  return $e;
 }
 private function map(object $e,bool $admin): array {
  SeatInventory::expireEvent($e);
  $seats=SeatInventory::numbered($e)?DB::table('event_seats as s')->leftJoin('orders as o','o.id','=','s.order_id')->where('s.event_id',$e->id)->orderBy('s.zone_no')->orderBy('s.row_no')->orderBy('s.seat_no')->get(['s.*','o.status as order_status'])->map(fn($s)=>[
   'id'=>$s->id,'categoryId'=>$s->category_id,'zone'=>(int)$s->zone_no,'row'=>(int)$s->row_no,'number'=>(int)$s->seat_no,'label'=>$s->label,'state'=>$s->blocked?'blocked':($s->order_id!==null?($s->order_status==='paid'?'sold':'reserved'):'available')])->values():[];
  $data=['mode'=>$e->seating_mode,'holdMinutes'=>(int)$e->seat_hold_minutes,'rowSize'=>(int)$e->seat_row_size,'layout'=>SeatInventory::layout($e),'seats'=>$seats];
  if($admin)$data['locked']=DB::table('orders')->where('event_id',$e->id)->exists();
  return $data;
 }
 public function publicMap(string $id) {
  return response()->json(DB::transaction(fn()=> $this->map($this->event($id),false),3),200,['Cache-Control'=>'no-store']);
 }
 public function adminMap(Request $r,string $id) {
  return response()->json(DB::transaction(fn()=> $this->map($this->event($id,$r),true),3),200,['Cache-Control'=>'private, no-store']);
 }
 public function configure(Request $r,string $id) {
  $v=$r->validate(['mode'=>'required|in:free,auto,choice','rowSize'=>'required|integer|min:1|max:40','holdMinutes'=>'required|integer|min:15|max:525600',
   'layout'=>'sometimes|array|min:1|max:8','layout.*'=>'required|array:categoryId,capacity,rowSize,aisleAfter,color',
   'layout.*.categoryId'=>'present|nullable|string|max:64','layout.*.capacity'=>'required|integer|min:1|max:5000','layout.*.rowSize'=>'required|integer|min:1|max:40','layout.*.aisleAfter'=>'required|integer|min:0|max:39','layout.*.color'=>'required|in:violet,gold,blue,teal,rose,slate']);
  return DB::transaction(function()use($r,$id,$v){
   $e=$this->event($id,$r);SeatInventory::rebuild($e,$v['mode'],(int)$v['rowSize'],(int)$v['holdMinutes'],$v['layout']??[]);return ['ok'=>true];
  },3);
 }
 public function block(Request $r,string $id) {
  $v=$r->validate(['seatId'=>'required|uuid','blocked'=>'required|boolean']);
  return DB::transaction(function()use($r,$id,$v){
   $e=$this->event($id,$r);abort_unless(SeatInventory::numbered($e),409);SeatInventory::expireEvent($e);
   $s=DB::table('event_seats')->where('event_id',$id)->where('id',$v['seatId'])->lockForUpdate()->first();
   abort_unless($s,404);abort_if($s->order_id!==null,409,'Cannot block a reserved seat.');
   DB::table('event_seats')->where('id',$s->id)->update(['blocked'=>$v['blocked']]);return ['ok'=>true];
  },3);
 }
}
