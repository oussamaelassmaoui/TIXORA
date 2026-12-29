<?php
namespace App\Http\Controllers;

use App\Services\PrivateGuestSheet;
use App\Services\PrivateFinance;
use App\Services\PrivateInvitationPdf;
use App\Services\ImageUploads;
use App\Jobs\SendPrivateInvitation;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class PrivateEventController extends Controller {
 private function event(string $id,bool $lock=false): object {
  $q=DB::table('private_events')->where('id',$id);if($lock)$q->lockForUpdate();
  $e=$q->first();abort_unless($e,404);return $e;
 }
 private function open(object $e): void {abort_unless($e->status==='draft',409,'Événement clôturé ou annulé.');}
 private function paid(string $id): int {return PrivateFinance::paid($id);}
 private function ready(object $e): bool {return $e->status==='draft'&&$this->paid($e->id)*100 >= (int)$e->price_cents*(int)$e->release_percent;}
 private function summary(object $e): array {
  $paid=$this->paid($e->id);
  $guests=DB::table('private_guests')->where('event_id',$e->id)->whereNull('revoked_at');
  $today=now('Africa/Casablanca')->toDateString();
  $phase=$e->status!=='draft'?$e->status:($e->date<$today?'past':($this->ready($e)?($e->date===$today?'in_progress':'confirmed'):'draft'));
  return [...array_diff_key((array)$e,array_flip(['business_identity','logo_path'])),'phase'=>$phase,'today'=>$today,'design'=>json_decode($e->design,true),'background'=>!!$e->background,'paid_cents'=>$paid,'unlocked'=>$this->ready($e),
   'guest_count'=>(clone $guests)->count(),'places'=>(int)(clone $guests)->sum('places'),'entered'=>(int)(clone $guests)->sum('entered'),'issued'=>(clone $guests)->whereNotNull('code')->count()];
 }
 public function index() {return DB::table('private_events')->orderByDesc('created_at')->limit(200)->get()->map(fn($e)=>$this->summary($e));}
 private function fields(Request $r): array {
  return $r->validate(['title'=>'required|string|max:180','client'=>'required|string|max:180','client_email'=>'nullable|email:rfc|max:254','client_phone'=>'nullable|string|max:40','category'=>'required|string|max:80','date'=>'required|date_format:Y-m-d','time'=>'required|date_format:H:i','venue'=>'required|string|max:240','capacity'=>'required|integer|min:1|max:10000','price_cents'=>'required|integer|min:1|max:100000000','release_percent'=>'required|integer|min:1|max:100']);
 }
 public function create(Request $r) {
  $id=(string)Str::uuid();$d=$this->fields($r);
  DB::table('private_events')->insert([...$d,'id'=>$id,'created_by'=>$r->user()->id,'status'=>'draft','design'=>json_encode(['theme'=>'classic','accent'=>'#946e35','message'=>'Nous avons le plaisir de vous inviter.','format'=>'a5','orientation'=>'portrait','locale'=>'fr','show_table'=>true,'show_places'=>true,'show_brand'=>true]),'created_at'=>now(),'updated_at'=>now()]);
  return response()->json($this->summary($this->event($id)),201);
 }
 public function edit(Request $r,string $id) {
  $d=$this->fields($r);
  return DB::transaction(function()use($id,$d){
   $e=$this->event($id,true);$this->open($e);
   $places=DB::table('private_guests')->where('event_id',$id)->whereNull('revoked_at')->sum('places');
   abort_if($d['capacity']<$places||$d['capacity']<DB::table('private_tables')->where('event_id',$id)->sum('capacity'),422,'Capacité inférieure aux places attribuées ou aux tables.');
   if(DB::table('private_payments')->where('event_id',$id)->exists())abort_if((int)$e->price_cents!==(int)$d['price_cents']||(int)$e->release_percent!==(int)$d['release_percent'],409,'Conditions financières verrouillées après paiement.');
   DB::table('private_events')->where('id',$id)->update([...$d,'updated_at'=>now()]);
   return $this->summary($this->event($id));
  });
 }
 public function show(Request $r,string $id) {
  $e=$this->event($id);
  return ['event'=>$this->summary($e),'can_reopen'=>$r->user()->role==='admin'&&$e->status==='completed'&&$e->date>=now('Africa/Casablanca')->toDateString(),'guests'=>DB::table('private_guests')->where('event_id',$id)->orderBy('name')->get(['id','name','email','phone','category','table_name','places','entered','revoked_at','email_status','rsvp_status','reminder_status',DB::raw('CASE WHEN code IS NULL THEN 0 ELSE 1 END as issued')]),
   'payments'=>DB::table('private_payments')->where('event_id',$id)->orderBy('created_at')->get(['id','amount_cents','method','reference','created_at','voided_at','void_reason']),
   'scanners'=>DB::table('users')->where('role','scanner')->where('active',true)->whereNull('scanner_event_id')->orderBy('name')->get(['id','name']),
   'assigned'=>DB::table('private_event_scanners')->where('event_id',$id)->pluck('user_id')];
 }
 public function sheet(Request $r,string $id) {
  $this->open($this->event($id));$r->validate(['file'=>'required|file|max:400']);return PrivateGuestSheet::read($r->file('file'));
 }
 private function guestRules(string $prefix=''): array {
  return collect(['name'=>'required|string|max:180','email'=>'nullable|email:rfc|max:254','phone'=>'nullable|string|max:40','category'=>'nullable|string|max:80','table_name'=>'nullable|string|max:40','places'=>'required|integer|min:1|max:100'])->mapWithKeys(fn($v,$k)=>[$prefix.$k=>$v])->all();
 }
 private function cleanGuest(array $row): array{return ['name'=>$row['name'],'email'=>$row['email']??null,'phone'=>$row['phone']??null,'category'=>$row['category']??null,'table_name'=>$row['table_name']??null,'places'=>(int)$row['places']];}
 private function fingerprint(array $g): string {return hash('sha256',mb_strtolower(trim($g['name'])).'|'.mb_strtolower(trim($g['email']??'')).'|'.preg_replace('/\s+/','',$g['phone']??''));}
 public function import(Request $r,string $id) {
  $d=$r->validate(['guests'=>'required|array|min:1|max:500','guests.*'=>'array:name,email,phone,category,table_name,places',...$this->guestRules('guests.*.')]);
  return DB::transaction(function()use($id,$d){
   $e=$this->event($id,true);$this->open($e);
   $existing=DB::table('private_guests')->where('event_id',$id)->whereNull('revoked_at')->get();
   $seen=[];foreach($existing as $g)$seen[$this->fingerprint((array)$g)]=true;
   $rows=[];$places=(int)$existing->sum('places');$skipped=0;
   foreach($d['guests'] as $row){
    $g=$this->cleanGuest($row);$key=$this->fingerprint($g);
    if(isset($seen[$key])){$skipped++;continue;}
    $seen[$key]=true;$places+=$g['places'];$rows[]=[...$g,'id'=>(string)Str::uuid(),'event_id'=>$id,'created_at'=>now(),'updated_at'=>now()];
   }
   abort_if($places>$e->capacity||$existing->count()+count($rows)>5000,422,'Capacité ou limite de 5 000 invitations dépassée. Aucun ajout.');
   PrivateFinance::checkTables($id,[...$existing->all(),...$rows]);
   foreach(array_chunk($rows,100) as $chunk)DB::table('private_guests')->insert($chunk);
   return ['added'=>count($rows),'skipped'=>$skipped];
  });
 }
 public function guest(Request $r,string $id,string $guest) {
  $d=$this->cleanGuest($r->validate($this->guestRules()));
  return DB::transaction(function()use($id,$guest,$d){
   $e=$this->event($id,true);$this->open($e);$q=DB::table('private_guests')->where('event_id',$id)->where('id',$guest)->whereNull('revoked_at');$g=$q->first();abort_unless($g,404);
   abort_if($d['places']<$g->entered||($g->entered>0&&$d['table_name']!==$g->table_name),422,'Des personnes sont déjà entrées.');
   $others=DB::table('private_guests')->where('event_id',$id)->where('id','!=',$guest)->whereNull('revoked_at')->get();
   abort_if($others->sum('places')+$d['places']>$e->capacity,422,'Capacité dépassée.');
   abort_if($others->contains(fn($x)=>$this->fingerprint((array)$x)===$this->fingerprint($d)),422,'Invité en double.');
   PrivateFinance::checkTables($id,[...$others->all(),$d]);
   $q->update([...$d,'updated_at'=>now()]);return ['ok'=>true];
  });
 }
 public function revoke(string $id,string $guest) {
  return DB::transaction(function()use($id,$guest){$e=$this->event($id,true);$this->open($e);
   $q=DB::table('private_guests')->where('event_id',$id)->where('id',$guest)->whereNull('revoked_at');
   $g=$q->first();abort_unless($g,404);abort_if($g->entered>0,409,'Entrées déjà enregistrées.');
   $q->update(['revoked_at'=>now(),'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function payment(Request $r,string $id) {
  $d=$r->validate(['amount_cents'=>'required|integer|min:1|max:100000000','method'=>'required|in:cash,transfer,other','reference'=>'required|string|max:100']);
  return DB::transaction(function()use($id,$d,$r){$e=$this->event($id,true);$this->open($e);
   $old=DB::table('private_payments')->where('event_id',$id)->where('reference',$d['reference'])->first();
   if($old){abort_if($old->voided_at,409,'Référence annulée : utilisez une nouvelle référence.');abort_unless((int)$old->amount_cents===(int)$d['amount_cents']&&$old->method===$d['method'],409,'Référence déjà utilisée.');return $this->summary($e);}
   abort_if($this->paid($id)+$d['amount_cents']>$e->price_cents,422,'Montant supérieur au solde.');
   DB::table('private_payments')->insert([...$d,'id'=>(string)Str::uuid(),'event_id'=>$id,'created_by'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);return $this->summary($e);
  });
 }
 public function issue(string $id) {
  return DB::transaction(function()use($id){$e=$this->event($id,true);abort_unless($this->ready($e),409,'Paiement requis avant émission des invitations.');
   $guests=DB::table('private_guests')->where('event_id',$id)->whereNull('revoked_at')->whereNull('code')->orderBy('id')->limit(500)->get(['id']);
   foreach($guests as $g)DB::table('private_guests')->where('id',$g->id)->update(['code'=>strtoupper(bin2hex(random_bytes(24))),'updated_at'=>now()]);
   return ['issued'=>$guests->count()];});
 }
 public function design(Request $r,string $id) {
  ImageUploads::metadata($r,['background']);
  $d=$r->validate(['theme'=>'required|in:classic,dark,modern','accent'=>['required','regex:/^#[0-9a-fA-F]{6}$/D'],'message'=>'nullable|string|max:240','format'=>'required|in:a4,a5,a6','orientation'=>'required|in:portrait,landscape','locale'=>'required|in:fr,ar','show_table'=>'required|boolean','show_places'=>'required|boolean','show_brand'=>'required|boolean','remove_background'=>'sometimes|boolean','font'=>'sometimes|in:dejavu,helvetica','layout'=>'sometimes|array:title,name,message,date,venue,details,qr,logo','layout.*'=>'required|array:x,y','layout.*.x'=>'required|numeric|min:15|max:85','layout.*.y'=>'required|numeric|min:8|max:90']);
  $file=ImageUploads::validated($r,'background');$stored=null;
  try{ return DB::transaction(function()use($id,$d,$file,&$stored){
   $e=$this->event($id,true);$this->open($e);$background=$e->background;
   if($file){$mime=$file->getMimeType();$ext=match($mime){'image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'};
    $stored='private-invitations/'.bin2hex(random_bytes(16)).'.'.$ext;
    abort_unless(Storage::disk('local')->put($stored,file_get_contents($file->getPathname())),500);$background=$stored;
   }elseif($d['remove_background']??false)$background=null;
   unset($d['remove_background']);
   DB::table('private_events')->where('id',$id)->update(['design'=>json_encode($d,JSON_UNESCAPED_UNICODE),'background'=>$background,'updated_at'=>now()]);
   return $this->summary($this->event($id));
  });}catch(\Throwable $ex){if($stored&&!DB::table('private_events')->where('background',$stored)->exists())Storage::disk('local')->delete($stored);throw $ex;}
 }
 public function assign(Request $r,string $id) {
  $d=$r->validate(['users'=>'present|array|max:50','users.*'=>'required|integer|distinct']);
  return DB::transaction(function()use($id,$d){$e=$this->event($id,true);$this->open($e);
   abort_unless(DB::table('users')->whereIn('id',$d['users'])->where('active',true)->where('role','scanner')->whereNull('scanner_event_id')->count()===count($d['users']),422,'Contrôleur non disponible.');
   DB::table('private_event_scanners')->where('event_id',$id)->delete();
   foreach($d['users'] as $uid)DB::table('private_event_scanners')->insert(['event_id'=>$id,'user_id'=>$uid]);return ['ok'=>true];});
 }
 public function status(Request $r,string $id) {
  $d=$r->validate(['status'=>'required|in:cancelled,completed']);
  return DB::transaction(function()use($id,$d){$e=$this->event($id,true);$this->open($e);DB::table('private_events')->where('id',$id)->update(['status'=>$d['status'],'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function reopen(Request $r,string $id) {
  abort_unless($r->user()->role==='admin',403);
  return DB::transaction(function()use($id){
   $e=$this->event($id,true);
   abort_unless($e->status==='completed'&&$e->date>=now('Africa/Casablanca')->toDateString(),409,'Seul un événement clôturé non passé peut être rouvert.');
   DB::table('private_events')->where('id',$id)->update(['status'=>'draft','updated_at'=>now()]);
   return $this->summary($this->event($id));
  });
 }
 public function pdf(Request $r,string $id,string $guest,PrivateInvitationPdf $pdf) {
  $data=$pdf->forEvent($id,$guest,true);return $this->pdfResponse($data);
 }
 public function preview(string $id,PrivateInvitationPdf $pdf){return $this->pdfResponse($pdf->preview($id));}
 public function batch(string $id,string $page,PrivateInvitationPdf $pdf){return $this->pdfResponse($pdf->batch($id,(int)$page,true));}
 private function pdfResponse(string $bytes){return response($bytes,200,['Content-Type'=>'application/pdf','Content-Disposition'=>'attachment; filename="TIXORA-invitations.pdf"','Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff']);}
 public function email(string $id,string $guest) {
  return DB::transaction(function()use($id,$guest){$e=$this->event($id,true);abort_unless($this->ready($e),409,'Paiement requis.');
   $q=DB::table('private_guests')->where('event_id',$id)->where('id',$guest)->whereNull('revoked_at')->whereNotNull('code');
   $g=$q->first();abort_unless($g&&$g->email,422,'Invitation ou email manquant.');
   abort_if(in_array($g->email_status,['queued','sending','sent'],true),409,'Envoi déjà enregistré.');
   $q->update(['email_status'=>'queued']);SendPrivateInvitation::dispatch($id,$guest)->onQueue('tickets')->afterCommit();return ['ok'=>true];});
 }
 // Scanner role must be explicitly assigned; public-scoped scanners never gain access.
 private function scannerEvent(Request $r,string $id): object {
  $e=$this->event($id);$u=$r->user();
  abort_unless(in_array($u->role,['admin','manager'],true)||($u->role==='scanner'&&$u->scanner_event_id===null&&DB::table('private_event_scanners')->where('event_id',$id)->where('user_id',$u->id)->exists()),404);
  return $e;
 }
 public function scanEvents(Request $r) {
  $q=DB::table('private_events')->where('status','draft')->where('date',now('Africa/Casablanca')->toDateString());$u=$r->user();
  if($u->role==='scanner')$q->whereIn('id',DB::table('private_event_scanners')->where('user_id',$u->id)->select('event_id'))->whereRaw($u->scanner_event_id===null?'1=1':'1=0');
  elseif(!in_array($u->role,['admin','manager'],true))return [];
  return $q->get(['id','title','date']);
 }
 public function scan(Request $r,string $id) {
  $d=$r->validate(['code'=>['required','regex:/^P-[A-F0-9]{48}$/D'],'quantity'=>'required|integer|min:0|max:100','operation'=>'required|uuid']);
  return DB::transaction(function()use($id,$r,$d){
   $e=$this->event($id,true);$this->scannerEvent($r,$id);
   abort_unless($this->ready($e)&&$e->date===now('Africa/Casablanca')->toDateString(),409,'Accès indisponible pour cet événement.');
   $g=DB::table('private_guests')->where('event_id',$id)->where('code',substr($d['code'],2))->whereNull('revoked_at')->lockForUpdate()->first();
   abort_unless($g,404,'Invitation invalide.');
   $qty=(int)$d['quantity'];$entered=(int)$g->entered;
   if($qty>0){
    $old=DB::table('private_checkins')->where('id',$d['operation'])->first();
    if($old){abort_unless($old->event_id===$id&&$old->guest_id===$g->id&&(int)$old->quantity===$qty&&(int)$old->user_id===(int)$r->user()->id,409,'Opération déjà utilisée.');}
    else{
     abort_if($entered+$qty>$g->places,409,'Nombre de places restantes insuffisant.');
     DB::table('private_guests')->where('id',$g->id)->update(['entered'=>$entered+$qty,'updated_at'=>now()]);
     DB::table('private_checkins')->insert(['id'=>$d['operation'],'event_id'=>$id,'guest_id'=>$g->id,'user_id'=>$r->user()->id,'quantity'=>$qty,'created_at'=>now(),'updated_at'=>now()]);$entered+=$qty;
    }
   }
   return ['name'=>$g->name,'category'=>$g->category,'table_name'=>$g->table_name,'places'=>(int)$g->places,'entered'=>$entered,'remaining'=>(int)$g->places-$entered];
  });
 }
}
