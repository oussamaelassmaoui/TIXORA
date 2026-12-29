<?php
namespace App\Jobs;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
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
   $amount=number_format($f->amount_cents/100,2,'.','').' MAD';
   $fee=number_format($f->fee_cents/100,2,'.','').' MAD';
   $confirmed=$this->phase==='confirmed';
   $body="TIXORA\nRéférence : ".$o->id."\nBillets annulés : ".$f->quantity."\nMontant à rembourser : ".$amount."\nFrais d’annulation : ".$fee."\n".
     ($confirmed?"Remboursement confirmé par l'administration.":"Annulation enregistrée. Remboursement en attente de confirmation par l'administration.")."\nLes QR codes annulés ne sont plus valables.\n\nتم إلغاء التذاكر المحددة. ".($confirmed?'تم تأكيد استرجاع المبلغ.':'استرجاع المبلغ قيد الانتظار.');
   $sent=Mail::mailer('smtp')->raw($body,fn($m)=>$m->to($o->email)->subject('TIXORA | '.($confirmed?'Remboursement confirmé':'Annulation enregistrée')));
   if($sent===null)throw new \RuntimeException('SMTP send not confirmed');
  }catch(\Throwable $e){Log::warning('TIXORA refund email failed',['refund_id'=>$this->refundId,'phase'=>$this->phase,'exception'=>get_class($e)]);}
 }
}
