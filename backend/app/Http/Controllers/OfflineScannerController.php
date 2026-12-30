<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\EventAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

final class OfflineScannerController extends Controller
{
 private const MAX_TICKETS=5000;
 private function ready(): void {abort_unless(Schema::hasTable('offline_scan_sessions')&&Schema::hasTable('offline_scan_receipts')&&(string)config('app.key')!=='',503,'Scanner Offline non configuré.');}
 private function today(): string {return now('Africa/Casablanca')->toDateString();}
 private function actor(Request $r): User {
  $user=User::whereKey($r->user()->id)->lockForUpdate()->first();
  abort_unless($user&&EventAccess::active($user)&&in_array($user->role,['admin','manager','scanner','organizer'],true),403);
  return $user;
 }
 private function event(User $user,string $id): object {
  $event=DB::table('events')->where('id',$id)->lockForUpdate()->first();
  abort_unless($event,404);EventAccess::requireEvent($user,$event);return $event;
 }
 private function session(User $user,string $id): array {
  $ref=DB::table('offline_scan_sessions')->where('id',$id)->where('operator_id',$user->id)->first();
  abort_unless($ref,404);
  $event=$this->event($user,$ref->event_id);
  $session=DB::table('offline_scan_sessions')->where('id',$id)->lockForUpdate()->first();
  abort_unless($session,404);
  return [$event,$session];
 }
 private function proof(string $session,string $ticket,string $hash): string {return hash_hmac('sha256',$session.':'.$ticket.':'.$hash,(string)config('app.key'));}
 private function reply(array $value) {return response()->json($value,200,['Cache-Control'=>'private, no-store']);}
 public function events(Request $r) {
  $this->ready();
  $events=EventAccess::events($r->user())->where('status','published')->where('date',$this->today())->orderBy('id')->limit(200)->get(['id','title','date']);
  return $this->reply(['events'=>$events->map(fn($e)=>['id'=>$e->id,'title'=>json_decode($e->title,true),'date'=>$e->date])->values()->all()]);
 }
 public function prepare(Request $r) {
  $this->ready();
  $v=$r->validate(['eventId'=>'required|uuid','sessionId'=>'required|uuid']);
  return DB::transaction(function()use($r,$v){
   $actor=$this->actor($r);$event=$this->event($actor,$v['eventId']);
   abort_unless($event->status==='published'&&$event->date===$this->today(),409,'Événement non disponible aujourd’hui.');
   $now=now();
   $existing=DB::table('offline_scan_sessions')->where('id',$v['sessionId'])->first();
   if($existing){
    abort_unless((string)$existing->operator_id===(string)$actor->id&&$existing->event_id===$event->id&&$existing->closed_at===null&&Carbon::parse($existing->expires_at)->gt($now),409,'Session indisponible.');
    // Replaying a lost preparation response is permitted only for the same owner/session.
    abort_if(DB::table('offline_scan_receipts')->where('session_id',$existing->id)->exists(),409,'Session déjà utilisée.');
    $expires=Carbon::parse($existing->expires_at);
   }else{
    abort_if(DB::table('offline_scan_sessions')->where('event_id',$event->id)->whereNull('closed_at')->where('expires_at','>',$now)->exists(),409,'Un poste hors connexion est déjà actif pour cet événement.');
    $end=now('Africa/Casablanca')->addDay()->startOfDay()->utc();
    $expires=$now->copy()->addHours(2);if($expires->gt($end))$expires=$end;
   }
   // No names, emails, original QR codes or already consumed tickets in the device roster.
   $tickets=DB::table('tickets as t')->join('orders as o','o.id','=','t.order_id')
    ->where('o.event_id',$event->id)->where('o.status','paid')->whereNull('t.checked_at')->whereNull('t.refund_id')
    ->orderBy('t.id')->limit(self::MAX_TICKETS+1)->get(['t.id','t.code']);
   abort_if($tickets->count()>self::MAX_TICKETS,422,'Plus de 5 000 billets : utilisez le contrôle connecté.');
   abort_if($tickets->isEmpty(),409,'Aucun billet payé disponible pour ce poste.');
   if(!$existing)DB::table('offline_scan_sessions')->insert(['id'=>$v['sessionId'],'operator_id'=>$actor->id,'event_id'=>$event->id,'event_day'=>$event->date,'expires_at'=>$expires,'created_at'=>$now,'updated_at'=>$now]);
   return $this->reply(['sessionId'=>$v['sessionId'],'eventId'=>$event->id,'title'=>json_decode($event->title,true),'expiresAt'=>$expires->utc()->toIso8601String(),'serverNow'=>$now->utc()->toIso8601String(),
    'tickets'=>$tickets->map(function($t)use($v){$hash=hash('sha256',strtoupper($t->code));return ['id'=>(string)$t->id,'hash'=>$hash,'proof'=>$this->proof($v['sessionId'],(string)$t->id,$hash)];})->values()->all()]);
  },3);
 }
 public function sync(Request $r,string $id) {
  $this->ready();
  $v=$r->validate(['entries'=>'required|array|min:1|max:50','entries.*.clientId'=>'required|uuid|distinct','entries.*.ticketId'=>'required|string|regex:/^[1-9][0-9]{0,18}$/D','entries.*.hash'=>'required|string|regex:/^[a-f0-9]{64}$/D','entries.*.proof'=>'required|string|regex:/^[a-f0-9]{64}$/D']);
  return DB::transaction(function()use($r,$id,$v){
   $actor=$this->actor($r);[$event,$session]=$this->session($actor,$id);
   // Permit reconciliation later the same event day even after the lease expired.
   // Client time is never trusted to override event/date/payment/refund checks.
   $results=[];
   foreach($v['entries'] as $entry){
    $saved=DB::table('offline_scan_receipts')->where('session_id',$id)->where('client_id',$entry['clientId'])->first();
    if($saved){
     abort_unless((string)$saved->ticket_id===$entry['ticketId'],409,'Référence de synchronisation incohérente.');
     $results[]=['clientId'=>$entry['clientId'],'result'=>$saved->result];continue;
    }
    $result='invalid';
    if(hash_equals($this->proof($id,$entry['ticketId'],$entry['hash']),$entry['proof'])&&$session->closed_at===null&&$session->event_day===$this->today()&&$event->date===$session->event_day&&$event->status==='published'){
     $ref=DB::table('tickets')->where('id',$entry['ticketId'])->first();
     if($ref){
      $order=DB::table('orders')->where('id',$ref->order_id)->where('event_id',$event->id)->lockForUpdate()->first();
      if($order){
       $ticket=DB::table('tickets')->where('id',$ref->id)->lockForUpdate()->first();
       if($ticket&&hash_equals(hash('sha256',strtoupper($ticket->code)),$entry['hash'])&&$ticket->refund_id===null&&$order->status==='paid'){
        if($ticket->checked_at!==null)$result='used';
        else{
         $now=now();
         $result=DB::table('tickets')->where('id',$ticket->id)->whereNull('checked_at')->whereNull('refund_id')->update(['checked_at'=>$now,'checked_by'=>$actor->id,'updated_at'=>$now])===1?'valid':'used';
        }
       }
      }
     }
    }
    DB::table('offline_scan_receipts')->insert(['session_id'=>$id,'client_id'=>$entry['clientId'],'ticket_id'=>$entry['ticketId'],'result'=>$result,'created_at'=>now()]);
    $results[]=['clientId'=>$entry['clientId'],'result'=>$result];
   }
   return $this->reply(['results'=>$results]);
  },3);
 }
 public function close(Request $r,string $id) {
  $this->ready();
  return DB::transaction(function()use($r,$id){
   $actor=$this->actor($r);[, $session]=$this->session($actor,$id);
   if($session->closed_at===null)DB::table('offline_scan_sessions')->where('id',$id)->update(['closed_at'=>now(),'updated_at'=>now()]);
   return $this->reply(['closed'=>true]);
  },3);
 }
}
