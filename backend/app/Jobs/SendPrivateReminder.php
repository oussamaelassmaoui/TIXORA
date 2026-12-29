<?php
namespace App\Jobs;
use App\Services\PrivateFinance;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Log;
final class SendPrivateReminder implements ShouldQueue {
 use Dispatchable,InteractsWithQueue,Queueable;
 public int $tries=1;public int $timeout=60;
 public function __construct(public string $eventId,public string $guestId){}
 public function handle(): void {
  $q=DB::table('private_guests')->where('id',$this->guestId)->where('event_id',$this->eventId);
  if($q->where('reminder_status','queued')->update(['reminder_status'=>'sending'])!==1)return;
  $q=DB::table('private_guests')->where('id',$this->guestId)->where('event_id',$this->eventId);
  try{
   $g=$q->first();$e=DB::table('private_events')->where('id',$this->eventId)->first();
   if(!$g||!$e||!$e->reminders_enabled||!PrivateFinance::ready($e)||!$g->email||$g->revoked_at||!$g->code||$g->rsvp_status==='declined'||config('mail.default')!=='smtp'||now('Africa/Casablanca')->gte(\Illuminate\Support\Carbon::parse($e->date.' '.$e->time,'Africa/Casablanca'))){$q->update(['reminder_status'=>'skipped']);return;}
   $sent=Mail::mailer('smtp')->raw("Bonjour,\nRappel de votre invitation : ".$e->title."\n".$e->date." à ".$e->time." — ".$e->venue."\nPrésentez votre invitation à l’entrée.\nTIXORA",fn($m)=>$m->to($g->email)->subject('Rappel de votre événement privé'));
   if($sent===null)throw new \RuntimeException('SMTP unconfirmed');$q->update(['reminder_status'=>'sent']);
  }catch(\Throwable $ex){$q->update(['reminder_status'=>'failed']);Log::warning('Private reminder failed',['exception'=>get_class($ex)]);}
 }
 public function failed(?\Throwable $ex):void {DB::table('private_guests')->where('id',$this->guestId)->whereIn('reminder_status',['queued','sending'])->update(['reminder_status'=>'failed']);}
}
