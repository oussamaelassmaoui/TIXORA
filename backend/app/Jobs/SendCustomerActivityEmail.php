<?php
namespace App\Jobs;
use App\Services\CustomerActivityEmail;
use App\Services\TransactionalEmail;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

final class SendCustomerActivityEmail implements ShouldQueue {
 use Dispatchable,InteractsWithQueue,Queueable;
 public int $tries=1;public int $timeout=60;
 public function __construct(public string $noticeId){}
 private function query(){return DB::table('customer_notifications')->where('id',$this->noticeId);}
 public function handle(): void {
  if($this->query()->where('email_state','queued')->update(['email_state'=>'sending','email_attempt_at'=>now()])!==1)return;
  try{
   $n=$this->query()->first();$o=$n?DB::table('orders')->where('id',$n->order_id)->first():null;
   $e=$o?DB::table('events')->where('id',$o->event_id)->first():null;
   $ctx=json_decode($n->email_context??'{}',true)?:[];
   if(!$n||!$o||!$e||!CustomerActivityEmail::eligible($n,$o,$e,$ctx)){
    $this->query()->where('email_state','sending')->update(['email_state'=>'skipped']);return;
   }
   if(config('mail.default')!=='smtp')throw new \RuntimeException('SMTP unavailable');
   $template=TransactionalEmail::order($n->kind,$o,$e,null,$ctx['previous']??[]);
   if(TransactionalEmail::send($o->email,$template)===null)throw new \RuntimeException('SMTP unconfirmed');
   $this->query()->where('email_state','sending')->update(['email_state'=>'sent']);
  }catch(\Throwable $e){
   $this->query()->where('email_state','sending')->update(['email_state'=>'failed']);
   Log::warning('TIXORA activity email failed',['exception'=>get_class($e)]);
  }
 }
 public function failed(?\Throwable $e): void {$this->query()->whereIn('email_state',['queued','sending'])->update(['email_state'=>'failed']);}
}
