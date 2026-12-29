<?php
namespace App\Http\Controllers;

use App\Services\EventAccess;
use App\Services\EventFinance;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

final class FinanceController extends Controller
{
 private function event(Request $r,string $id,bool $lock=false): object {
  abort_unless(Str::isUuid($id),404);
  $q=EventAccess::events($r->user())->whereNotNull('organizer_id')->where('id',$id);
  if($lock)$q->lockForUpdate();
  $event=$q->first();abort_unless($event,404);return $event;
 }
 private function report(object $event): array {
  $id=$event->id;
  $rates=DB::table('event_commission_rates')->where('event_id',$id)->orderByDesc('id')->get();
  $rate=$rates->first();$rateBps=$rate?(int)$rate->rate_bps:null;
  $totals=DB::table('orders')->where('event_id',$id)->where('status','paid')
   ->selectRaw('COALESCE(SUM(quantity * unit_price_cents),0) AS gross, COALESCE(SUM(refunded_cents),0) AS refunded, COALESCE(SUM(refund_pending_cents),0) AS pending')->first();
  $fees=DB::table('ticket_refunds')->whereIn('order_id',DB::table('orders')->where('event_id',$id)->where('status','paid')->select('id'));
  $confirmedFees=(int)(clone $fees)->where('status','confirmed')->sum('fee_cents');
  $pendingFees=(int)(clone $fees)->where('status','pending')->sum('fee_cents');
  $records=DB::table('event_finance_settlements')->where('event_id',$id)->orderByDesc('created_at')->orderByDesc('id')->get();
  $active=$records->whereNull('voided_at');
  $numbers=EventFinance::calculate((int)$totals->gross,(int)$totals->refunded,(int)$totals->pending,$rateBps,
   (int)$active->where('direction','to_platform')->sum('amount_cents'),(int)$active->where('direction','to_organizer')->sum('amount_cents'));
  return ['cancellationFeeCents'=>$confirmedFees,'pendingCancellationFeeCents'=>$pendingFees,'id'=>$id,'title'=>json_decode($event->title,true),'date'=>$event->date,
   'organizer'=>DB::table('users')->where('id',$event->organizer_id)->value('name'),
   'rateBps'=>$rateBps,'rateLocked'=>$records->isNotEmpty(),
   'rateHistory'=>$rates->map(fn($r)=>['rateBps'=>(int)$r->rate_bps,'date'=>(string)$r->created_at])->values(),
   'settlements'=>$records->map(fn($s)=>['id'=>$s->id,'direction'=>$s->direction,'amountCents'=>(int)$s->amount_cents,'reference'=>$s->reference,
    'transferDate'=>$s->transfer_date,'recordedAt'=>(string)$s->created_at,'voidedAt'=>$s->voided_at?(string)$s->voided_at:null,'voidReason'=>$s->void_reason])->values()]+$numbers;
 }
 public function index(Request $r) {
  // Scope on the server; never accept a collaborator ID from the client.
  $rows=EventAccess::events($r->user())->whereNotNull('organizer_id')->orderByDesc('created_at')->get(['id','title','date','organizer_id']);
  return response()->json($rows->map(function($event){
   $rate=DB::table('event_commission_rates')->where('event_id',$event->id)->orderByDesc('id')->value('rate_bps');
   return ['id'=>$event->id,'title'=>json_decode($event->title,true),'date'=>$event->date,'rateBps'=>$rate===null?null:(int)$rate,
    'organizer'=>DB::table('users')->where('id',$event->organizer_id)->value('name')];
  })->values(),200,['Cache-Control'=>'no-store']);
 }
 public function show(Request $r,string $id) {
  // Use the same event lock as payment/refund operations, so the financial view stays consistent.
  $data=DB::transaction(fn()=> $this->report($this->event($r,$id,true)),3);
  return response()->json($data,200,['Cache-Control'=>'no-store']);
 }
 public function rate(Request $r,string $id) {
  $v=$r->validate(['rateBps'=>'required|integer|min:0|max:10000','confirmed'=>'required|accepted','expectedRateBps'=>'present|nullable|integer|min:0|max:10000']);
  return DB::transaction(function() use($r,$id,$v){
   $this->event($r,$id,true);
   $old=DB::table('event_commission_rates')->where('event_id',$id)->orderByDesc('id')->value('rate_bps');
   $expected=$v['expectedRateBps']===null?null:(int)$v['expectedRateBps'];
   abort_unless(($old===null?null:(int)$old)===$expected,409,'Commission changed. Refresh.');
   abort_if(DB::table('event_finance_settlements')->where('event_id',$id)->exists(),409,'Commission locked after first settlement.');
   if($old===null||(int)$old!==(int)$v['rateBps'])DB::table('event_commission_rates')->insert(['event_id'=>$id,'rate_bps'=>(int)$v['rateBps'],'created_by'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);
   return ['ok'=>true];
  },3);
 }
 public function settlement(Request $r,string $id) {
  $v=$r->validate(['direction'=>'required|in:to_platform,to_organizer','amountCents'=>'required|integer|min:1|max:100000000000000',
   'reference'=>'required|string|min:3|max:100','transferDate'=>'required|date_format:Y-m-d','confirmed'=>'required|accepted']);
  abort_if($v['transferDate']>now('Africa/Casablanca')->toDateString(),422,'Transfer date must not be in the future.');
  $ref=trim($v['reference']);abort_if(mb_strlen($ref)<3,422,'Invalid settlement reference.');
  return DB::transaction(function() use($r,$id,$v,$ref){
   $event=$this->event($r,$id,true);
   $existing=DB::table('event_finance_settlements')->where('event_id',$id)->where('reference',$ref)->first();
   if($existing){
    abort_unless($existing->voided_at===null&&$existing->direction===$v['direction']&&(int)$existing->amount_cents===(int)$v['amountCents']&&$existing->transfer_date===$v['transferDate'],409,'Reference already used.');
    return response()->json(['id'=>$existing->id,'ok'=>true]);
   }
   $report=$this->report($event);
   abort_if($report['rateBps']===null,409,'Configure the commission rate first.');
   $room=$v['direction']==='to_platform'?$report['platformRoomCents']:$report['organizerRoomCents'];
   abort_if((int)$v['amountCents']>$room,409,'Amount exceeds available theoretical share.');
   $key=(string)Str::uuid();
   DB::table('event_finance_settlements')->insert(['id'=>$key,'event_id'=>$id,'direction'=>$v['direction'],'amount_cents'=>(int)$v['amountCents'],
    'reference'=>$ref,'transfer_date'=>$v['transferDate'],'created_by'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);
   return response()->json(['id'=>$key,'ok'=>true],201);
  },3);
 }
 public function voidSettlement(Request $r,string $id,string $settlementId) {
  abort_unless(Str::isUuid($settlementId),404);
  $v=$r->validate(['reason'=>'required|string|min:5|max:300','confirmed'=>'required|accepted']);
  abort_if(mb_strlen(trim($v['reason']))<5,422,'Invalid reason.');
  return DB::transaction(function() use($r,$id,$settlementId,$v){
   $this->event($r,$id,true);
   $row=DB::table('event_finance_settlements')->where('id',$settlementId)->where('event_id',$id)->lockForUpdate()->first();
   abort_unless($row,404);abort_if($row->voided_at!==null,409,'Record already voided.');
   DB::table('event_finance_settlements')->where('id',$settlementId)->update(['voided_at'=>now(),'voided_by'=>$r->user()->id,'void_reason'=>trim($v['reason']),'updated_at'=>now()]);
   return ['ok'=>true];
  },3);
 }
}
