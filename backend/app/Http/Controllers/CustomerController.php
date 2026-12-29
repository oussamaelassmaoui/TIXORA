<?php

namespace App\Http\Controllers;

use App\Services\TicketPdf;
use App\Services\RefundPolicy;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class CustomerController extends Controller
{
    private const SESSION_SECONDS=28800;
    private const REMEMBER_SECONDS=2592000;
    private const CODE_SECONDS=600;
    private function email(Request $r): string {
        $v=$r->validate(['email'=>'required|email|max:255']);
        return strtolower(trim($v['email']));
    }
    private function emailKey(string $email): string {
        return 'tixora:customer:'.hash('sha256',$email);
    }
    private function proof(string $email,string $challenge,string $code): string {
        return hash_hmac('sha256',$email.'|'.$challenge.'|'.$code,(string)config('app.key'));
    }
    private function sessionKey(string $token): string {
        return 'tixora:customer:session:'.hash('sha256',$token);
    }
    public function identity(Request $r): string {
        $token=$r->bearerToken()??'';
        abort_unless(preg_match('/^[a-f0-9]{64}$/D',$token),401,'Customer session required.');
        $hash=hash('sha256',$token);
        $session=DB::table('customer_sessions')->where('token_hash',$hash)->first();
        if($session){
            abort_unless((int)$session->expires_at>now()->timestamp,401,'Customer session expired.');
            return $session->email;
        }
        // Compatibility with short-lived sessions issued before V30.
        $email=Cache::get($this->sessionKey($token));
        abort_unless(is_string($email)&&$email!=='',401,'Customer session expired.');
        return $email;
    }
    public function requestCode(Request $r) {
        $email=$this->email($r);
        $locale=$r->validate(['locale'=>'nullable|in:fr,ar'])['locale']??'fr';
        abort_unless(config('mail.default')==='smtp'&&config('app.key'),503,'Customer email service unavailable.');
        $key=$this->emailKey($email);
        $challenge=bin2hex(random_bytes(16));
        $code=(string)random_int(100000,999999);
        Cache::lock($key.':lock',10)->block(3,function() use($key,$email,$challenge,$code) {
            abort_if(RateLimiter::tooManyAttempts($key.':send',3)||Cache::has($key.':cooldown'),429,'Wait before requesting a new code.');
            RateLimiter::hit($key.':send',self::CODE_SECONDS);
            Cache::put($key.':cooldown',true,60);
            Cache::put($key.':otp',[
                'challenge'=>$challenge,'proof'=>$this->proof($email,$challenge,$code),
                'attempts'=>0,'expires'=>time()+self::CODE_SECONDS,
            ],self::CODE_SECONDS);
        });
        try {
            $body=$locale==='ar'
                ?"رمز الدخول إلى حساب تيكسورا: ".$code."\nصالح لمدة 10 دقائق. لا تشاركه مع أي شخص. تجاهل الرسالة إن لم تطلب الرمز."
                :"Votre code de connexion TIXORA : ".$code."\nValable 10 minutes. Ne le communiquez à personne. Ignorez ce message si vous ne l'avez pas demandé.";
            $sent=Mail::mailer('smtp')->raw($body,fn($message)=>$message->to($email)->subject('TIXORA | Code de connexion'));
            if($sent===null)throw new \RuntimeException('SMTP unavailable');
        }catch(\Throwable $e){
            // No email/code/SMTP secret in logs. Never return the code to the browser.
            Log::warning('TIXORA customer code delivery failed',['exception'=>get_class($e)]);
            abort(503,'Customer email service unavailable.');
        }
        return response()->json(['challenge'=>$challenge,'expiresIn'=>self::CODE_SECONDS,'retryAfter'=>60],200,['Cache-Control'=>'no-store']);
    }
    public function verifyCode(Request $r) {
        $email=$this->email($r);
        $v=$r->validate(['challenge'=>'required|string|regex:/^[a-f0-9]{32}$/D','code'=>'required|string|regex:/^[0-9]{6}$/D','remember'=>'sometimes|boolean']);
        $key=$this->emailKey($email);
        $valid=Cache::lock($key.':lock',10)->block(3,function() use($key,$email,$v) {
            $otp=Cache::get($key.':otp');
            if(!is_array($otp)||$otp['expires']<=time()||$otp['attempts']>=5||!hash_equals($otp['challenge'],$v['challenge']))return false;
            if(!hash_equals($otp['proof'],$this->proof($email,$v['challenge'],$v['code']))) {
                $otp['attempts']++;
                if($otp['attempts']>=5)Cache::forget($key.':otp');
                else Cache::put($key.':otp',$otp,max(1,$otp['expires']-time()));
                return false;
            }
            Cache::forget($key.':otp');
            return true;
        });
        abort_unless($valid,422,'Invalid or expired code.');
        $token=bin2hex(random_bytes(32));
        $ttl=($v['remember']??false)?self::REMEMBER_SECONDS:self::SESSION_SECONDS;
        $now=now()->timestamp;
        // Persist only the hash; clearing Laravel's general cache cannot revoke new sessions.
        DB::transaction(function() use($token,$email,$ttl,$now){
            DB::table('customer_sessions')->where('expires_at','<=',$now)->delete();
            DB::table('customer_sessions')->insert([
                'token_hash'=>hash('sha256',$token),'email'=>$email,'expires_at'=>$now+$ttl,
            ]);
        },3);
        return response()->json(['token'=>$token,'email'=>$email,'expiresIn'=>$ttl],200,['Cache-Control'=>'no-store']);
    }
    public function logout(Request $r) {
        $token=$r->bearerToken()??'';
        if(preg_match('/^[a-f0-9]{64}$/D',$token)){
            DB::transaction(function()use($token){
                $hash=hash('sha256',$token);
                DB::table('customer_sessions')->where('token_hash',$hash)->delete();
                DB::table('customer_push_subscriptions')->where('session_hash',$hash)->delete();
            },3);
            Cache::forget($this->sessionKey($token));
        }
        return response()->json(['ok'=>true],200,['Cache-Control'=>'no-store']);
    }
    public function orders(Request $r) {
        $email=$this->identity($r);
        // Exact identity check as well as indexed SQL lookup (collations may compare different strings equally).
        $orders=DB::table('orders')->join('events','events.id','=','orders.event_id')->where('orders.email',$email)
            ->select('orders.id','orders.email','orders.quantity','orders.unit_price_cents','orders.status','orders.promo_code','orders.original_unit_price_cents','orders.ticket_category','orders.created_at','orders.cancel_hours','orders.allow_partial_refunds','orders.cancel_fee_type','orders.cancel_fee_value','orders.cancelled_quantity','orders.refunded_cents','orders.refund_pending_cents','orders.refund_pending_count','orders.seat_labels','orders.seat_hold_expires_at',
                'events.title','events.date','events.city','events.venue','events.image','events.status as event_status','events.cancel_hours as event_cancel_hours','events.allow_partial_refunds as event_partial','events.ticket_details')
            ->orderByDesc('orders.created_at')->get()->filter(fn($o)=>hash_equals($email,strtolower($o->email)))->values();
        $ticketGroups=collect();$refundGroups=collect();
        foreach(array_chunk($orders->pluck('id')->all(),500) as $ids){
            $group=DB::table('ticket_refunds')->whereIn('order_id',$ids)->orderByDesc('created_at')->get()->groupBy('order_id');
            foreach($group as $id=>$refunds)$refundGroups->put($id,$refunds);
        }
        foreach(array_chunk($orders->where('status','paid')->pluck('id')->all(),500) as $ids) {
            $group=DB::table('tickets')->whereIn('order_id',$ids)->select('order_id','code','checked_at','refund_id','seat_label')->orderBy('id')->get()->groupBy('order_id');
            foreach($group as $id=>$tickets)$ticketGroups->put($id,$tickets);
        }
        $records=$orders->map(function($o) use($ticketGroups,$refundGroups) {
            $e=(object)['date'=>$o->date,'status'=>$o->event_status,'cancel_hours'=>$o->event_cancel_hours,'allow_partial_refunds'=>$o->event_partial,'ticket_details'=>$o->ticket_details];
            return [
            'id'=>$o->id,'quantity'=>(int)$o->quantity,'amount'=>((int)$o->unit_price_cents*(int)$o->quantity)/100,
            'promoCode'=>$o->promo_code,'discount'=>((int)($o->original_unit_price_cents??$o->unit_price_cents)-(int)$o->unit_price_cents)*(int)$o->quantity/100,
            'seatLabels'=>json_decode($o->seat_labels??'null',true),'seatHoldExpiresAt'=>$o->seat_hold_expires_at?\Illuminate\Support\Carbon::parse($o->seat_hold_expires_at)->utc()->toIso8601String():null,
            'status'=>$o->status,'createdAt'=>substr($o->created_at,0,10),'category'=>json_decode($o->ticket_category??'null',true),
            'event'=>['title'=>json_decode($o->title,true),'city'=>json_decode($o->city,true),'venue'=>json_decode($o->venue,true),'date'=>$o->date,'image'=>\App\Services\ImageUploads::display($o->image)??'/images/eventora-fallback.svg','status'=>$o->event_status],
            'canCancel'=>RefundPolicy::customerAllowed($o,$e),'allowPartial'=>RefundPolicy::partial($o,$e),'cancelHours'=>RefundPolicy::hours($o,$e),
            'refunds'=>($refundGroups->get($o->id)??collect())->map(fn($f)=>['id'=>$f->id,'orderId'=>$f->order_id,'quantity'=>(int)$f->quantity,'amount'=>((int)$f->amount_cents)/100,'feeAmount'=>((int)$f->fee_cents)/100,'status'=>$f->status,'date'=>(string)$f->created_at,'confirmedAt'=>$f->confirmed_at?(string)$f->confirmed_at:null])->values(),
            'tickets'=>($ticketGroups->get($o->id)??collect())->map(fn($t)=>['code'=>$t->code,'used'=>$t->checked_at!==null,'refundId'=>$t->refund_id,'seatLabel'=>$t->seat_label])->values(),
        ]+RefundPolicy::fields($o);
        })->values();
        return response()->json(['email'=>$email,'orders'=>$records,'today'=>now('Africa/Casablanca')->toDateString()],200,['Cache-Control'=>'private, no-store']);
    }
    public function pdf(Request $r,string $id,TicketPdf $renderer) {
        return $this->renderPdf($r,$id,null,$renderer);
    }
    public function individualPdf(Request $r,string $id,string $code,TicketPdf $renderer) {
        abort_unless(preg_match('/^[A-F0-9]{48}$/D',$code),404);
        return $this->renderPdf($r,$id,$code,$renderer);
    }
    private function renderPdf(Request $r,string $id,?string $code,TicketPdf $renderer) {
        $email=$this->identity($r);
        abort_unless(Str::isUuid($id),404);
        $order=DB::table('orders')->where('id',$id)->where('status','paid')->first();
        abort_unless($order&&$order->cancelled_quantity<$order->quantity&&hash_equals($email,strtolower($order->email)),404);
        if($code!==null)abort_unless(DB::table('tickets')->where('order_id',$id)->where('code',$code)->whereNull('refund_id')->exists(),404);
        return response($renderer->render($id,$code),200,[
            'Content-Type'=>'application/pdf','Content-Disposition'=>'attachment; filename="TIXORA-'.($code===null?'billets':'billet-'.substr($code,0,12)).'.pdf"',
            'Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff',
        ]);
    }
}
