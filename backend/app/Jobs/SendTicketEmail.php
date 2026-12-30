<?php
namespace App\Jobs;
use App\Services\TicketPdf;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;
class SendTicketEmail implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;
    public int $tries=1;
    public int $timeout=75;
    public function __construct(public string $orderId) {}
    public function handle(TicketPdf $renderer): void
    {
        // Single conditional claim: duplicate queued jobs cannot send the same order again.
        $claimed=DB::table('orders')->where('id',$this->orderId)->where('status','paid')->whereColumn('cancelled_quantity','<','quantity')
            ->where('ticket_email_status','queued')->update(['ticket_email_status'=>'sending','ticket_email_attempt_at'=>now()]);
        if($claimed!==1)return;
        try{
            if(config('mail.default')!=='smtp')throw new \RuntimeException('Configure an SMTP mailer first');
            $order=DB::table('orders')->where('id',$this->orderId)->first();
            $pdf=$renderer->render($this->orderId);
            $name='TIXORA-billets-'.$order->id.'.pdf';
            $event=DB::table('events')->where('id',$order->event_id)->first();
            if(!$event)throw new \RuntimeException('Event unavailable');
            $template=\App\Services\TransactionalEmail::order('payment_confirmed',$order,$event);
            $sent=\App\Services\TransactionalEmail::send($order->email,$template,['bytes'=>$pdf,'name'=>$name]);
            if($sent===null)throw new \RuntimeException('SMTP send not confirmed');
            DB::table('orders')->where('id',$this->orderId)->where('ticket_email_status','sending')
                ->update(['ticket_email_status'=>'sent','ticket_email_sent_at'=>now()]);
        }catch(Throwable $e){
            // Do not roll back an already-paid order or automatically resend an ambiguous SMTP failure.
            DB::table('orders')->where('id',$this->orderId)->where('ticket_email_status','sending')->update(['ticket_email_status'=>'failed']);
            Log::warning('TIXORA ticket e-mail failed',['order_id'=>$this->orderId,'exception'=>get_class($e)]);
        }
    }
    public function failed(?Throwable $e): void {
        DB::table('orders')->where('id',$this->orderId)->where('ticket_email_status','queued')->update(['ticket_email_status'=>'failed']);
    }
}
