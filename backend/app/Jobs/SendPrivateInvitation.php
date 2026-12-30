<?php
namespace App\Jobs;
use App\Services\PrivateInvitationPdf;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
final class SendPrivateInvitation implements ShouldQueue {
 use Dispatchable,InteractsWithQueue,Queueable;
 public int $tries=1;public int $timeout=75;
 public function __construct(public string $eventId,public string $guestId){}
 private function query(){return DB::table('private_guests')->where('id',$this->guestId)->where('event_id',$this->eventId);}
 public function handle(PrivateInvitationPdf $pdf): void {
  if($this->query()->where('email_status','queued')->update(['email_status'=>'sending'])!==1)return;
  try{
   $g=$this->query()->first();if(!$g||$g->revoked_at||!$g->email||config('mail.default')!=='smtp')throw new \RuntimeException('Email unavailable');
   $bytes=$pdf->forEvent($this->eventId,$this->guestId);
   $e=DB::table('private_events')->where('id',$this->eventId)->first();if(!$e)throw new \RuntimeException('Event unavailable');
   $sent=\App\Services\TransactionalEmail::send($g->email,\App\Services\TransactionalEmail::privateEvent('private_invitation',$g,$e),['bytes'=>$bytes,'name'=>'TIXORA-invitation.pdf']);
   if($sent===null)throw new \RuntimeException('SMTP unconfirmed');
   $this->query()->where('email_status','sending')->update(['email_status'=>'sent']);
  }catch(\Throwable $ex){$this->query()->where('email_status','sending')->update(['email_status'=>'failed']);Log::warning('Private invitation email failed',['exception'=>get_class($ex)]);}
 }
 public function failed(?\Throwable $ex): void {$this->query()->whereIn('email_status',['queued','sending'])->update(['email_status'=>'failed']);}
}
