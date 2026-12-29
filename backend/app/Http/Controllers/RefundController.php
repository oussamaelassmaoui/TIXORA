<?php
namespace App\Http\Controllers;
use App\Services\RefundPolicy;
use App\Services\EventAccess;
use App\Services\SeatInventory;
use App\Models\User;
use App\Jobs\SendRefundEmail;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Bus;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class RefundController extends Controller
{
 private function lockedOrder(string $id): array {
  abort_unless(Str::isUuid($id),404);
  $ref=DB::table('orders')->where('id',$id)->first();abort_unless($ref,404);
  $event=DB::table('events')->where('id',$ref->event_id)->lockForUpdate()->first();abort_unless($event,404);
  $o=DB::table('orders')->where('id',$id)->lockForUpdate()->first();abort_unless($o,404);
  return [$event,$o];
 }
 private function notice(string $id,string $phase): void {
  try{Bus::dispatch((new SendRefundEmail($id,$phase))->onQueue('tickets'));}
  catch(\Throwable $e){Log::warning('TIXORA refund email dispatch failed',['refund_id'=>$id,'phase'=>$phase,'exception'=>get_class($e)]);}
 }
 public static function records(User $actor) {
  $users=DB::table('users')->pluck('name','id');
  return DB::table('ticket_refunds')->whereIn('order_id',EventAccess::orders($actor)->select('id'))->orderByDesc('created_at')->get()->map(fn($f)=>[
   'id'=>$f->id,'orderId'=>$f->order_id,'quantity'=>(int)$f->quantity,'amount'=>((int)$f->amount_cents)/100,'feeAmount'=>((int)$f->fee_cents)/100,'status'=>$f->status,
   'reason'=>$f->reason,'requestedBy'=>$f->requested_by===null?null:($users[$f->requested_by]??null),'confirmedBy'=>$users[$f->confirmed_by]??null,
   'date'=>(string)$f->created_at,'confirmedAt'=>$f->confirmed_at?(string)$f->confirmed_at:null,
  ])->values();
 }
 public function adminRequest(Request $r,string $id){return $this->requestRefund($r,$id,null);}
 public function customerRequest(Request $r,string $id,CustomerController $customer){return $this->requestRefund($r,$id,$customer->identity($r));}
 private function requestRefund(Request $r,string $id,?string $email) {
  $v=$r->validate(['codes'=>'required|array|min:1|max:5','codes.*'=>'required|string|distinct|regex:/^[A-F0-9]{48}$/D','reason'=>'required|string|min:3|max:500','fullRefund'=>'sometimes|boolean','expectedRefundCents'=>'sometimes|integer|min:0|max:500000000']);
  $result=DB::transaction(function() use($r,$id,$email,$v) {
   [$e,$o]=$this->lockedOrder($id);
   if($email!==null)abort_unless(hash_equals($email,strtolower($o->email)),404);
   else EventAccess::requireEvent($r->user(),$e);
   abort_unless($o->status==='paid',409,'Order not paid.');
   abort_if((int)$o->refund_pending_count>0,409,'REFUND_IN_PROGRESS');
   if($email!==null)abort_unless(RefundPolicy::customerAllowed($o,$e),409,'CANCELLATION_CLOSED');
   $count=count($v['codes']);$active=(int)$o->quantity-(int)$o->cancelled_quantity;
   if($email!==null&&!RefundPolicy::partial($o,$e))abort_unless($count===$active,409,'PARTIAL_NOT_ALLOWED');
   abort_if($count>$active,409,'TICKET_UNAVAILABLE');
   $selected=DB::table('tickets')->where('order_id',$id)->whereIn('code',$v['codes'])->lockForUpdate()->get();
   abort_unless($selected->count()===$count&&$selected->every(fn($t)=>$t->checked_at===null&&$t->refund_id===null),409,'TICKET_UNAVAILABLE');
   // Customer cannot waive fees. Staff may waive them explicitly; old staff clients default to full.
   $full=$email===null&&($e->status!=='published'||!array_key_exists('fullRefund',$v)||(bool)$v['fullRefund']);
   $quote=RefundPolicy::feeQuote($o,$count,$full);$amount=$quote['amount'];
   abort_if(($quote['fee']>0&&!array_key_exists('expectedRefundCents',$v))||(array_key_exists('expectedRefundCents',$v)&&(int)$v['expectedRefundCents']!==$amount),409,'REFUND_AMOUNT_CHANGED');
   $refund=(string)Str::uuid();
   DB::table('ticket_refunds')->insert(['id'=>$refund,'order_id'=>$id,'quantity'=>$count,'amount_cents'=>$amount,'fee_cents'=>$quote['fee'],'status'=>'pending',
    'reason'=>$v['reason'],'requested_by'=>$email===null?$r->user()->id:null,'created_at'=>now(),'updated_at'=>now()]);
   $affected=DB::table('tickets')->whereIn('id',$selected->pluck('id'))->whereNull('refund_id')->whereNull('checked_at')->update(['refund_id'=>$refund,'updated_at'=>now()]);
   abort_unless($affected===$count,409,'TICKET_UNAVAILABLE');
   SeatInventory::releaseRefunded($id,$selected);
   DB::table('orders')->where('id',$id)->update(['cancelled_quantity'=>(int)$o->cancelled_quantity+$count,'refund_pending_cents'=>(int)$o->refund_pending_cents+$amount,
    'refund_pending_count'=>(int)$o->refund_pending_count+1,'updated_at'=>now()]);
   \App\Services\CustomerNotifications::record($o,'refund_requested',$refund);
   return ['id'=>$refund,'amount'=>$amount/100,'feeAmount'=>$quote['fee']/100,'quantity'=>$count,'status'=>'pending'];
  },3);
  $this->notice($result['id'],'requested');
  return response()->json($result,201);
 }
 public function confirm(Request $r,string $id) {
  abort_unless(Str::isUuid($id),404);
  $r->validate(['receivedConfirmation'=>'required|accepted']);
  $ref=DB::table('ticket_refunds')->where('id',$id)->first();abort_unless($ref,404);
  $result=DB::transaction(function() use($r,$id,$ref) {
   [$e, $o]=$this->lockedOrder($ref->order_id);
   EventAccess::requireEvent($r->user(),$e);
   $f=DB::table('ticket_refunds')->where('id',$id)->lockForUpdate()->first();
   abort_unless($f&&$f->status==='pending',409,'Already confirmed.');
   abort_unless((int)$o->refund_pending_count>0&&(int)$o->refund_pending_cents>=(int)$f->amount_cents&&
     (int)$o->refunded_cents+(int)$f->amount_cents<=(int)$o->quantity*(int)$o->unit_price_cents,409,'Refund ledger mismatch.');
   DB::table('ticket_refunds')->where('id',$id)->update(['status'=>'confirmed','confirmed_by'=>$r->user()->id,'confirmed_at'=>now(),'updated_at'=>now()]);
   DB::table('orders')->where('id',$o->id)->update(['refund_pending_count'=>(int)$o->refund_pending_count-1,
    'refund_pending_cents'=>(int)$o->refund_pending_cents-(int)$f->amount_cents,'refunded_cents'=>(int)$o->refunded_cents+(int)$f->amount_cents,'updated_at'=>now()]);
   \App\Services\CustomerNotifications::record($o,'refund_confirmed',$id);
   return ['ok'=>true];
  },3);
  $this->notice($id,'confirmed');
  return $result;
 }
 public function customerCancel(Request $r,string $id,CustomerController $customer) {
  $email=$customer->identity($r);
  return DB::transaction(function() use($id,$email){
   [$e,$o]=$this->lockedOrder($id);abort_unless(hash_equals($email,strtolower($o->email)),404);
   abort_unless($o->status==='pending'&&RefundPolicy::customerAllowed($o,$e),409,'CANCELLATION_CLOSED');
   if($o->promo_id!==null)DB::table('promo_codes')->where('id',$o->promo_id)->where('uses','>',0)->decrement('uses',1,['updated_at'=>now()]);
   SeatInventory::releaseOrder($id);
   DB::table('orders')->where('id',$id)->update(['status'=>'cancelled','cancelled_at'=>now(),'updated_at'=>now()]);
   \App\Services\CustomerNotifications::record($o,'reservation_cancelled');
   return ['ok'=>true];
  },3);
 }
}
