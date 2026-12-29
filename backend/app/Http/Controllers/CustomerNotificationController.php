<?php
namespace App\Http\Controllers;
use App\Services\CustomerNotifications;
use App\Services\CustomerWebPush;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Carbon;

class CustomerNotificationController extends Controller {
 private function owner(Request $r,CustomerController $customer): string {return CustomerNotifications::recipient($customer->identity($r));}
 private function json(array $data){return response()->json($data,200,['Cache-Control'=>'private, no-store']);}
 public function index(Request $r,CustomerController $customer){
  $owner=$this->owner($r,$customer);$v=$r->validate(['page'=>'nullable|integer|min:1|max:10000']);
  $base=DB::table('customer_notifications')->where('recipient',$owner);
  $unread=(clone $base)->whereNull('read_at')->count();
  $rows=DB::table('customer_notifications as n')->join('orders as o','o.id','=','n.order_id')->join('events as e','e.id','=','o.event_id')
   ->where('n.recipient',$owner)->orderByDesc('n.created_at')->orderByDesc('n.id')->offset((($v['page']??1)-1)*30)->limit(31)
   ->get(['n.id','n.kind','n.order_id','n.created_at','n.read_at','e.title']);
  return $this->json(['unread'=>$unread,'hasMore'=>$rows->count()>30,'items'=>$rows->take(30)->map(fn($n)=>[
   'id'=>$n->id,'kind'=>$n->kind,'orderId'=>$n->order_id,'title'=>json_decode($n->title,true),
   'createdAt'=>Carbon::parse($n->created_at)->utc()->toIso8601String(),'readAt'=>$n->read_at?Carbon::parse($n->read_at)->utc()->toIso8601String():null,
  ])->values()->all()]);
 }
 public function count(Request $r,CustomerController $customer){
  return $this->json(['unread'=>DB::table('customer_notifications')->where('recipient',$this->owner($r,$customer))->whereNull('read_at')->count()]);
 }
 public function read(Request $r,CustomerController $customer){
  $owner=$this->owner($r,$customer);$v=$r->validate(['id'=>'required|uuid']);
  $q=DB::table('customer_notifications')->where('recipient',$owner)->where('id',$v['id']);abort_unless((clone $q)->exists(),404);
  $q->whereNull('read_at')->update(['read_at'=>now()]);return $this->json(['ok'=>true]);
 }
 public function readAll(Request $r,CustomerController $customer){
  DB::table('customer_notifications')->where('recipient',$this->owner($r,$customer))->whereNull('read_at')->update(['read_at'=>now()]);
  return $this->json(['ok'=>true]);
 }
 public function pushConfig(Request $r,CustomerController $customer){
  $this->owner($r,$customer);$hash=hash('sha256',$r->bearerToken()??'');
  return $this->json(['publicKey'=>CustomerWebPush::publicKey(),'active'=>DB::table('customer_push_subscriptions')->where('session_hash',$hash)->exists()]);
 }
 public function subscribe(Request $r,CustomerController $customer){
  $owner=$this->owner($r,$customer);$hash=hash('sha256',$r->bearerToken()??'');
  abort_unless(CustomerWebPush::publicKey()&&DB::table('customer_sessions')->where('token_hash',$hash)->where('expires_at','>',time())->exists(),503,'Push unavailable');
  $v=$r->validate(['endpoint'=>'required|string|max:2048']);abort_unless(CustomerWebPush::origin($v['endpoint']),422,'Unsupported push service');
  $id=hash('sha256',$v['endpoint']);
  DB::transaction(function()use($id,$owner,$hash,$v){
   $session=DB::table('customer_sessions')->where('token_hash',$hash)->lockForUpdate()->first();
   abort_unless($session&&$session->expires_at>time(),401);
   $old=DB::table('customer_push_subscriptions')->where('id',$id)->lockForUpdate()->first();
   // Rebinding the browser endpoint across sessions discards its old private delivery queue.
   if($old&&$old->session_hash!==$hash){DB::table('customer_push_subscriptions')->where('id',$id)->delete();$old=null;}
   if(!$old){
    abort_if(DB::table('customer_push_subscriptions')->where('session_hash',$hash)->count()>=5,422,'Too many devices');
    DB::table('customer_push_subscriptions')->insert(['id'=>$id,'recipient'=>$owner,'session_hash'=>$hash,'endpoint'=>Crypt::encryptString($v['endpoint']),'created_at'=>now()]);
   }
  },3);
  return $this->json(['ok'=>true]);
 }
 public function unsubscribe(Request $r,CustomerController $customer){
  $this->owner($r,$customer);$v=$r->validate(['endpoint'=>'required|string|max:2048']);
  DB::table('customer_push_subscriptions')->where('session_hash',hash('sha256',$r->bearerToken()??''))->where('id',hash('sha256',$v['endpoint']))->delete();
  return $this->json(['ok'=>true]);
 }
}
