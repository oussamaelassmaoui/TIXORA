<?php
namespace App\Jobs;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
class SendRefundEmail implements ShouldQueue {
 use Dispatchable,InteractsWithQueue,Queueable;
 public int $tries=1;public int $timeout=60;
 public function __construct(public string $refundId,public string $phase){}
 public function handle(): void {
  try{
   $f=DB::table('ticket_refunds')->where('id',$this->refundId)->first();if(!$f)return;
   // A delayed request email must not contradict an already confirmed refund.
   if(($this->phase==='requested'&&$f->status!=='pending')||($this->phase==='confirmed'&&$f->status!=='confirmed'))return;
   $o=DB::table('orders')->where('id',$f->order_id)->first();if(!$o)return;
   if(config('mail.default')!=='smtp')throw new \RuntimeException('SMTP required');
   $e=DB::table('events')->where('id',$o->event_id)->first();if(!$e)return;
   $kind=$this->phase==='confirmed'?'refund_confirmed':'refund_requested';
   $sent=\App\Services\TransactionalEmail::send($o->email,\App\Services\TransactionalEmail::order($kind,$o,$e,$f));
   if($sent===null)throw new \RuntimeException('SMTP send not confirmed');
  }catch(\Throwable $e){Log::warning('TIXORA refund email failed',['refund_id'=>$this->refundId,'phase'=>$this->phase,'exception'=>get_class($e)]);}
 }
}
