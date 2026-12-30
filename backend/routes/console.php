<?php
use Illuminate\Support\Facades\Artisan;
use App\Models\User;
use Illuminate\Support\Facades\Hash;

Artisan::command('eventora:admin', function () {
    $email = strtolower(trim($this->ask('Admin email')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || User::where('email', $email)->exists()) {
        $this->error('Invalid email or account already exists.'); return 1;
    }
    $password = $this->secret('Password (12 characters minimum)');
    if (!is_string($password) || strlen($password) < 12 || strlen($password) > 72) {
        $this->error('Password must be 12–72 bytes.'); return 1;
    }
    $user = new User(['name' => 'TIXORA Admin', 'email' => $email, 'password' => Hash::make($password)]);
    $user->role = 'admin'; $user->active = true; $user->save();
    $this->info('Admin created.'); return 0;
})->purpose('Create an administrator interactively');

Artisan::command('tixora:expire-seats', function () {
 $this->info('Expired reservations: '.\App\Services\SeatInventory::sweep());
})->purpose('Release expired numbered-seat reservations');
\Illuminate\Support\Facades\Schedule::command('tixora:expire-seats')->everyMinute()->withoutOverlapping();

// Inventory only: old files are deliberately retained until an operator reviews backups and references.
Artisan::command('tixora:images-audit {--list : List unreferenced generated paths}', function () {
    $referenced=[];
    foreach (\Illuminate\Support\Facades\DB::table('events')->select('image')->cursor() as $row) {
        if(is_string($row->image)&&preg_match('#^/api/covers/[a-f0-9]{32}\.(jpg|png|webp)$#D',$row->image))$referenced[$row->image]=true;
    }
    foreach (\Illuminate\Support\Facades\DB::table('organizer_profiles')->select('logo','cover')->cursor() as $row) {
        foreach ([$row->logo,$row->cover] as $value) if(is_string($value)&&preg_match('#^/api/covers/[a-f0-9]{32}\.(jpg|png|webp)$#D',$value))$referenced[$value]=true;
    }
    foreach (['local','public'] as $disk) {
        $count=0;$unreferenced=0;
        foreach (\Illuminate\Support\Facades\Storage::disk($disk)->allFiles('event-covers') as $path) {
            if(!preg_match('#^event-covers/[a-f0-9]{32}\.(jpg|png|webp)$#D',$path))continue;
            $count++;
            if(isset($referenced['/api/covers/'.basename($path)]))continue;
            $unreferenced++;
            if($this->option('list'))$this->line($disk.': '.$path);
        }
        $this->info($disk.': '.$count.' files, '.$unreferenced.' without a current DB reference (retained).');
    }
    $this->info('Read-only inventory; no files or records deleted.');
})->purpose('Count and optionally list unreferenced image files without deleting anything');

// CLI-only smoke test with synthetic data, no database writes or real ticket identifiers.
Artisan::command('tixora:pdf-check', function () {
    try {
        $bytes=app(\App\Services\TicketPdf::class)->selfTest();
        $this->info('PDF renderer OK: '.$bytes.' bytes.');return 0;
    } catch (\Throwable $e) {
        $this->error('PDF renderer failed. See the TIXORA PDF generation failed entry in Laravel logs.');return 1;
    }
})->purpose('Check the portable PDF renderer without accessing customer data');

// Opt-in only; each reminder is queued at most once. No sends on deploy/migration.
Artisan::command('tixora:private-reminders',function(){
 $now=\Illuminate\Support\Carbon::now('Africa/Casablanca');$count=0;
 foreach(\Illuminate\Support\Facades\DB::table('private_events')->where('status','draft')->where('reminders_enabled',true)->whereBetween('date',[$now->toDateString(),$now->copy()->addDay()->toDateString()])->get() as $e){
  $start=\Illuminate\Support\Carbon::parse($e->date.' '.$e->time,'Africa/Casablanca');
  if($start->lte($now)||$start->gt($now->copy()->addHours(24))||!\App\Services\PrivateFinance::ready($e))continue;
  foreach(\Illuminate\Support\Facades\DB::table('private_guests')->where('event_id',$e->id)->whereNull('revoked_at')->whereNotNull('code')->whereNotNull('email')->where('rsvp_status','!=','declined')->whereNull('reminder_status')->limit(100)->get(['id']) as $g){
   \Illuminate\Support\Facades\DB::transaction(function()use($e,$g,&$count){
    if(\Illuminate\Support\Facades\DB::table('private_guests')->where('id',$g->id)->whereNull('reminder_status')->update(['reminder_status'=>'queued'])===1){
     \App\Jobs\SendPrivateReminder::dispatch($e->id,$g->id)->onQueue('tickets')->afterCommit();$count++;
    }
   });
  }
 }
 $this->info('Private reminders queued: '.$count);
})->purpose('Queue opt-in private event reminders in the 24h window');
\Illuminate\Support\Facades\Schedule::command('tixora:private-reminders')->everyFifteenMinutes()->withoutOverlapping();

// V41: in-app reminders and optional generic Web Push, never on the reservation request path.
Artisan::command('tixora:notification-reminders',function(){
 \App\Services\CustomerNotifications::reminders();
})->purpose('Record upcoming paid-event reminders');
Artisan::command('tixora:push-key',function(){
 if(\App\Services\CustomerWebPush::publicKey()){$this->info('VAPID key already configured.');return 0;}
 if(!\App\Services\CustomerWebPush::generate()){$this->error('Unable to create VAPID key. Check PHP OpenSSL and private storage permissions.');return 1;}
 $this->info('VAPID key created in private storage. Keep it backed up securely.');return 0;
})->purpose('Create a persistent private Web Push signing key without exposing it');
Artisan::command('tixora:push-send',function(){\App\Services\CustomerWebPush::drain();})->purpose('Process pending generic Web Push alerts');
\Illuminate\Support\Facades\Schedule::command('tixora:notification-reminders')->everyFifteenMinutes()->withoutOverlapping();
\Illuminate\Support\Facades\Schedule::command('tixora:push-send')->everyMinute()->withoutOverlapping();

// V42 — new transactional e-mails through the existing tickets database worker.
Artisan::command('tixora:activity-mail',function(){\App\Services\CustomerActivityEmail::queue();})->purpose('Queue fresh activity e-mails, without replaying history');
\Illuminate\Support\Facades\Schedule::command('tixora:activity-mail')->everyMinute()->withoutOverlapping();

// Local/SSH preview only. No real customer data, no SMTP and no queued job.
Artisan::command('tixora:email-preview {kind=payment_confirmed} {locale=fr}',function(){
 $kind=(string)$this->argument('kind');$locale=(string)$this->argument('locale');
 if(!in_array($locale,['fr','ar'],true)||!in_array($kind,[...\App\Services\CustomerActivityEmail::KINDS,'payment_confirmed','refund_requested','refund_confirmed','login','private_invitation','private_reminder'],true)){$this->error('Invalid template or locale.');return 1;}
 $event=(object)['id'=>'00000000-0000-4000-8000-000000000001','title'=>json_encode(['fr'=>'Événement de démonstration','ar'=>'فعالية تجريبية'],JSON_UNESCAPED_UNICODE),'date'=>now('Africa/Casablanca')->addDay()->toDateString(),'ticket_details'=>'{"time":"20:00"}','venue'=>'{"fr":"Salle de démonstration","ar":"قاعة تجريبية"}','city'=>'{"fr":"Casablanca","ar":"الدار البيضاء"}','image'=>'/images/music.jpg','status'=>'published'];
 $order=(object)['id'=>'DEMO-REFERENCE','customer'=>'Client test','ticket_locale'=>$locale,'quantity'=>2,'cancelled_quantity'=>0,'unit_price_cents'=>25000];
 if($kind==='login')$mail=\App\Services\TransactionalEmail::build($kind,$locale,['code'=>'123456']);
 elseif(str_starts_with($kind,'private_'))$mail=\App\Services\TransactionalEmail::privateEvent($kind,(object)['name'=>'Invité test','places'=>2],(object)['title'=>$locale==='ar'?'دعوة تجريبية':'Invitation de démonstration','date'=>$event->date,'time'=>'20:00','venue'=>'Casablanca','design'=>json_encode(['locale'=>$locale])]);
 else $mail=\App\Services\TransactionalEmail::order($kind,$order,$event,str_starts_with($kind,'refund_')?(object)['quantity'=>1,'amount_cents'=>22500,'fee_cents'=>2500]:null,$kind==='event_changed'?['date'=>'2027-01-01','time'=>'18:00','venue'=>'{"fr":"Ancienne salle","ar":"القاعة السابقة"}']:[]);
 $path='email-previews/'.$kind.'-'.$locale.'.html';
 if(!\Illuminate\Support\Facades\Storage::disk('local')->put($path,$mail['html'])){$this->error('Preview could not be saved.');return 1;}
 $this->info('Preview (synthetic data, no email sent): '.\Illuminate\Support\Facades\Storage::disk('local')->path($path));return 0;
})->purpose('Render a synthetic email HTML preview in private storage');
