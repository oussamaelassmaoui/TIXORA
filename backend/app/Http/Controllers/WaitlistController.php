<?php
namespace App\Http\Controllers;
use App\Services\Waitlist;
use App\Services\EventAccess;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class WaitlistController extends Controller {
 private function lockedEvent(string $id): object {
  $e=DB::table('events')->where('id',$id)->lockForUpdate()->first();abort_unless($e,404);return $e;
 }
 public function join(Request $r,CustomerController $customer){
  $email=$customer->identity($r);
  $v=$r->validate(['eventId'=>'required|uuid','categoryId'=>'nullable|string|max:64','customer'=>'required|string|max:100','locale'=>'nullable|in:fr,ar']);
  abort_unless(config('mail.default')==='smtp',503,'Email service unavailable.');
  return DB::transaction(function()use($email,$v){
   $e=$this->lockedEvent($v['eventId']);$category=$v['categoryId']??'';
   abort_unless(Waitlist::enabled($e)&&Waitlist::category($e,$category),409,'Waitlist unavailable.');
   Waitlist::reconcile($e);
   $existing=DB::table('event_waitlist')->where('event_id',$e->id)->where('category_id',$category)->where('email',$email)->whereIn('status',['waiting','offered'])->get()->first(fn($w)=>hash_equals($email,$w->email));
   if($existing)return response()->json(Waitlist::record($existing,$e),200);
   abort_if(Waitlist::remaining($e,$category,Waitlist::counts($e))>0,409,'PLACES_AVAILABLE');
   abort_if(DB::table('event_waitlist')->where('email',$email)->whereIn('status',['waiting','offered'])->count()>=20,429,'Too many active registrations.');
   $id=DB::table('event_waitlist')->insertGetId(['event_id'=>$e->id,'category_id'=>$category,'email'=>$email,'customer'=>$v['customer'],'locale'=>$v['locale']??'fr','status'=>'waiting','created_at'=>now(),'updated_at'=>now()]);
   return response()->json(Waitlist::record(DB::table('event_waitlist')->where('id',$id)->first(),$e),201);
  },3);
 }
 public function index(Request $r,CustomerController $customer){
  $email=$customer->identity($r);
  return response()->json(self::records(DB::table('event_waitlist')->where('email',$email),false,$email),200,['Cache-Control'=>'private, no-store']);
 }
 private static function records($query,bool $admin,?string $email=null){
  $rows=$query->orderByRaw("CASE WHEN status IN ('waiting','offered') THEN 0 ELSE 1 END")->orderByDesc('id')->limit(250)->get();
  $events=DB::table('events')->whereIn('id',$rows->pluck('event_id'))->get()->keyBy('id');
  return $rows->filter(fn($w)=>$events->has($w->event_id)&&($email===null||hash_equals($email,$w->email)))->map(fn($w)=>Waitlist::record($w,$events[$w->event_id],$admin))->values();
 }
 public function adminIndex(Request $r){
  return response()->json(self::records(DB::table('event_waitlist')->whereIn('event_id',EventAccess::events($r->user())->select('id')),true),200,['Cache-Control'=>'private, no-store']);
 }
 public function claim(Request $r,int $id,CustomerController $customer,EventoraController $orders){
  $email=$customer->identity($r);
  $w=DB::table('event_waitlist')->where('id',$id)->first();abort_unless($w&&hash_equals($email,$w->email),404);
  // Only server-sourced data is passed into the existing reservation path.
  $r->replace(['eventId'=>$w->event_id,'customer'=>$w->customer,'email'=>$email,'quantity'=>1,'categoryId'=>$w->category_id?:null,'locale'=>$w->locale,'promoCode'=>null,'expectedTotalCents'=>null,'requestId'=>null]);
  return $orders->reserve($r,$id);
 }
 public function cancel(Request $r,int $id,CustomerController $customer){return $this->change($r,$id,$customer->identity($r),'cancel');}
 public function adminChange(Request $r,int $id){
  $v=$r->validate(['action'=>'required|in:cancel,resend']);
  return $this->change($r,$id,null,$v['action']);
 }
 private function change(Request $r,int $id,?string $email,string $action){
  $ref=DB::table('event_waitlist')->where('id',$id)->first();abort_unless($ref,404);
  return DB::transaction(function()use($r,$id,$email,$action,$ref){
   $e=$this->lockedEvent($ref->event_id);
   $w=DB::table('event_waitlist')->where('id',$id)->first();abort_unless($w,404);
   if($email!==null)abort_unless(hash_equals($email,$w->email),404);else EventAccess::requireEvent($r->user(),$e);
   if($action==='cancel'){
    abort_unless(in_array($w->status,['waiting','offered'],true),409,'Waitlist entry closed.');
    DB::table('event_waitlist')->where('id',$id)->update(['status'=>'cancelled','updated_at'=>now()]);
    Waitlist::reconcile($e);
   }else{
    abort_unless(Waitlist::enabled($e)&&$w->status==='offered'&&\Illuminate\Support\Carbon::parse($w->expires_at)->gt(now()),409,'Offer expired.');
    abort_if($w->mail_status==='sending'&&\Illuminate\Support\Carbon::parse($w->updated_at)->gt(now()->subMinutes(2)),409,'Email sending.');
    abort_if($w->mail_status==='sent'&&\Illuminate\Support\Carbon::parse($w->updated_at)->gt(now()->subMinute()),429,'Wait before resending.');
    DB::table('event_waitlist')->where('id',$id)->update(['mail_status'=>'pending','updated_at'=>now()]);
   }
   return ['ok'=>true];
  },3);
 }
}
