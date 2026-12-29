<?php
namespace App\Http\Controllers;
use App\Services\PrivateFinance;
use App\Services\PrivateInvitationPdf;
use App\Services\ImageUploads;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

final class PrivateBusinessController extends Controller {
 private function event(string $id,bool $lock=false): object {
  $q=DB::table('private_events')->where('id',$id);if($lock)$q->lockForUpdate();$e=$q->first();abort_unless($e,404);return $e;
 }
 private function active(object $e): void {abort_unless($e->status==='draft',409,'Événement fermé.');}
 private function guests(string $id){return DB::table('private_guests')->where('event_id',$id)->whereNull('revoked_at');}
 private function expenses(string $id){return DB::table('private_expenses')->where('event_id',$id)->whereNull('voided_at');}
 public function show(Request $r,string $id) {
  $e=$this->event($id);$guests=$this->guests($id);
  $contacts=DB::table('private_events')->where('id','!=',$id);
  $history=$e->client_email?$contacts->where('client_email',$e->client_email)->orderByDesc('date')->limit(30)->get(['id','title','date','status','price_cents']):[];
  return ['can_void'=>$r->user()->role==='admin','identity'=>json_decode($e->business_identity??'{}',true),'reminders_enabled'=>(bool)$e->reminders_enabled,'logo'=>!!$e->logo_path,
   'tables'=>DB::table('private_tables')->where('event_id',$id)->orderBy('name')->get(),
   'expenses'=>DB::table('private_expenses')->where('event_id',$id)->orderByDesc('created_at')->get(),
   'tasks'=>DB::table('private_tasks')->where('event_id',$id)->orderBy('due_date')->get(),
   'documents'=>DB::table('private_documents')->where('event_id',$id)->orderByDesc('created_at')->get(['id','kind','number','created_at']),
   'templates'=>DB::table('private_design_templates')->orderByDesc('created_at')->limit(100)->get(['id','name']),
   'history'=>$history,'confirmed'=>(int)(clone $guests)->where('rsvp_status','confirmed')->sum('places'),'declined'=>(int)(clone $guests)->where('rsvp_status','declined')->sum('places'),
   'pending'=>(int)(clone $guests)->where('rsvp_status','pending')->sum('places'),'expenses_cents'=>(int)$this->expenses($id)->sum('amount_cents'),'spent_cents'=>(int)$this->expenses($id)->where('paid',true)->sum('amount_cents')];
 }
 public function settings(Request $r,string $id) {
  $d=$r->validate(['issuer'=>'required|string|max:180','address'=>'nullable|string|max:240','identifier'=>'nullable|string|max:100','reminders_enabled'=>'required|boolean']);
  return DB::transaction(function()use($id,$d){$this->active($this->event($id,true));DB::table('private_events')->where('id',$id)->update(['business_identity'=>json_encode(array_diff_key($d,['reminders_enabled'=>true]),JSON_UNESCAPED_UNICODE),'reminders_enabled'=>$d['reminders_enabled'],'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function voidPayment(Request $r,string $id,string $item) {
  abort_unless($r->user()->role==='admin',403);$d=$r->validate(['reason'=>'required|string|max:240']);
  return DB::transaction(function()use($r,$id,$item,$d){$this->event($id,true);$q=DB::table('private_payments')->where('event_id',$id)->where('id',$item);$p=$q->first();abort_unless($p,404);
   if(!$p->voided_at)$q->update(['voided_at'=>now(),'voided_by'=>$r->user()->id,'void_reason'=>$d['reason']]);return ['paid_cents'=>PrivateFinance::paid($id)];});
 }
 public function expense(Request $r,string $id) {
  $d=$r->validate(['label'=>'required|string|max:180','provider'=>'nullable|string|max:180','contact'=>'nullable|string|max:180','amount_cents'=>'required|integer|min:1|max:100000000','paid'=>'required|boolean']);
  return DB::transaction(function()use($r,$id,$d){$this->active($this->event($id,true));abort_if($this->expenses($id)->count()>=1000,422,'Limite de dépenses.');DB::table('private_expenses')->insert([...$d,'id'=>(string)Str::uuid(),'event_id'=>$id,'created_by'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function expenseStatus(Request $r,string $id,string $item) {
  $d=$r->validate(['action'=>'required|in:paid,void']);
  return DB::transaction(function()use($id,$item,$d){$this->event($id,true);$q=$this->expenses($id)->where('id',$item);abort_unless($q->exists(),404);
   $q->update($d['action']==='paid'?['paid'=>true,'updated_at'=>now()]:['voided_at'=>now(),'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function task(Request $r,string $id) {
  $d=$r->validate(['label'=>'required|string|max:180','owner'=>'nullable|string|max:180','due_date'=>'nullable|date_format:Y-m-d']);
  return DB::transaction(function()use($id,$d){$this->active($this->event($id,true));abort_if(DB::table('private_tasks')->where('event_id',$id)->count()>=500,422);DB::table('private_tasks')->insert([...$d,'id'=>(string)Str::uuid(),'event_id'=>$id,'created_at'=>now(),'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function taskStatus(Request $r,string $id,string $item) {
  $d=$r->validate(['done'=>'required|boolean']);return DB::transaction(function()use($id,$item,$d){$this->active($this->event($id,true));$q=DB::table('private_tasks')->where('event_id',$id)->where('id',$item);abort_unless($q->exists(),404);$q->update(['done'=>$d['done'],'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function table(Request $r,string $id) {
  $d=$r->validate(['name'=>'required|string|max:40','capacity'=>'required|integer|min:1|max:100','x'=>'required|integer|min:5|max:95','y'=>'required|integer|min:5|max:95']);
  return DB::transaction(function()use($id,$d){$e=$this->event($id,true);$this->active($e);$tables=DB::table('private_tables')->where('event_id',$id);$old=$tables->get()->first(fn($t)=>mb_strtolower($t->name)===mb_strtolower($d['name']));
   $assigned=$this->guests($id)->get()->filter(fn($g)=>mb_strtolower($g->table_name??'')===mb_strtolower($d['name']))->sum('places');abort_if($assigned>$d['capacity'],422,'Places déjà attribuées.');
   abort_if((int)$tables->sum('capacity')-(int)($old->capacity??0)+$d['capacity']>(int)$e->capacity,422,'Capacité totale dépassée.');
   abort_if(!$old&&$tables->count()>=300,422,'300 tables maximum.');
   if($old)DB::table('private_tables')->where('id',$old->id)->update([...$d,'name'=>$old->name,'updated_at'=>now()]);
   else DB::table('private_tables')->insert([...$d,'id'=>(string)Str::uuid(),'event_id'=>$id,'created_at'=>now(),'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function seat(Request $r,string $id,string $item) {
  $d=$r->validate(['table_id'=>'nullable|uuid']);return DB::transaction(function()use($id,$item,$d){$this->active($this->event($id,true));$g=$this->guests($id)->where('id',$item)->first();abort_unless($g,404);abort_if($g->entered>0,409,'Entrée déjà enregistrée.');
   $t=isset($d['table_id'])?DB::table('private_tables')->where('event_id',$id)->where('id',$d['table_id'])->first():null;abort_if(isset($d['table_id'])&&!$t,404);
   if($t){$used=$this->guests($id)->where('id','!=',$item)->get()->filter(fn($x)=>mb_strtolower($x->table_name??'')===mb_strtolower($t->name))->sum('places');abort_if($used+$g->places>$t->capacity,422,'Table complète.');}
   DB::table('private_guests')->where('id',$item)->update(['table_name'=>$t?->name,'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function rsvpLink(string $id,string $item) {
  return DB::transaction(function()use($id,$item){$e=$this->event($id,true);abort_unless(PrivateFinance::ready($e)&&$e->date>=now('Africa/Casablanca')->toDateString(),409);$g=$this->guests($id)->where('id',$item)->whereNotNull('code')->first();abort_unless($g,404);
   $token=bin2hex(random_bytes(32));DB::table('private_guests')->where('id',$item)->update(['rsvp_hash'=>hash('sha256',$token)]);return ['token'=>$token];});
 }
 public function rsvp(Request $r) {
  $d=$r->validate(['token'=>['required','regex:/^[a-f0-9]{64}$/D'],'response'=>'nullable|in:confirmed,declined']);
  return DB::transaction(function()use($d){$g=DB::table('private_guests')->where('rsvp_hash',hash('sha256',$d['token']))->whereNull('revoked_at')->whereNotNull('code')->first();abort_unless($g,404);
   $e=$this->event($g->event_id,true);$g=DB::table('private_guests')->where('id',$g->id)->where('rsvp_hash',hash('sha256',$d['token']))->whereNull('revoked_at')->first();abort_unless($g&&PrivateFinance::ready($e)&&$e->date>=now('Africa/Casablanca')->toDateString(),404);
   if(isset($d['response'])){DB::table('private_guests')->where('id',$g->id)->update(['rsvp_status'=>$d['response'],'rsvp_at'=>now()]);$g->rsvp_status=$d['response'];}
   return response()->json(['title'=>$e->title,'date'=>$e->date,'time'=>$e->time,'venue'=>$e->venue,'places'=>(int)$g->places,'response'=>$g->rsvp_status])->header('Cache-Control','no-store');});
 }
 public function logo(Request $r,string $id) {
  ImageUploads::metadata($r,['logo']);$file=ImageUploads::validated($r,'logo',1024);$d=$r->validate(['remove'=>'sometimes|boolean']);$stored=null;
  try{return DB::transaction(function()use($r,$id,$file,$d,&$stored){$e=$this->event($id,true);$this->active($e);$path=$e->logo_path;
   if($file){$ext=match($file->getMimeType()){'image/jpeg'=>'jpg','image/png'=>'png','image/webp'=>'webp'};$stored='private-invitations/'.bin2hex(random_bytes(16)).'.'.$ext;abort_unless(Storage::disk('local')->put($stored,file_get_contents($file->getPathname())),500);$path=$stored;}elseif($d['remove']??false)$path=null;
   DB::table('private_events')->where('id',$id)->update(['logo_path'=>$path,'updated_at'=>now()]);return ['ok'=>true];});
  }catch(\Throwable $e){if($stored&&!DB::table('private_events')->where('logo_path',$stored)->exists()&&!DB::table('private_design_templates')->where('logo_path',$stored)->exists())Storage::disk('local')->delete($stored);throw $e;}
 }
 public function template(Request $r,string $id) {
  $d=$r->validate(['name'=>'required|string|max:100']);$e=$this->event($id);abort_if(DB::table('private_design_templates')->count()>=100,422);
  DB::table('private_design_templates')->insert(['id'=>(string)Str::uuid(),'name'=>$d['name'],'design'=>$e->design,'background'=>$e->background,'logo_path'=>$e->logo_path,'created_by'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);return ['ok'=>true];
 }
 public function applyTemplate(string $id,string $item) {
  return DB::transaction(function()use($id,$item){$this->active($this->event($id,true));$t=DB::table('private_design_templates')->where('id',$item)->first();abort_unless($t,404);DB::table('private_events')->where('id',$id)->update(['design'=>$t->design,'background'=>$t->background,'logo_path'=>$t->logo_path,'updated_at'=>now()]);return ['ok'=>true];});
 }
 public function document(Request $r,string $id) {
  $d=$r->validate(['kind'=>'required|in:quote,invoice,receipt,report','payment_id'=>'nullable|uuid']);
  return DB::transaction(function()use($r,$id,$d){$e=$this->event($id,true);abort_if(DB::table('private_documents')->where('event_id',$id)->count()>=500,422,'Limite documents.');
   $identity=json_decode($e->business_identity??'{}',true);$paid=PrivateFinance::paid($id);$g=$this->guests($id);
   $payment=null;if($d['kind']==='receipt'){$payment=DB::table('private_payments')->where('event_id',$id)->where('id',$d['payment_id']??'')->whereNull('voided_at')->first();abort_unless($payment,404);}
   if($d['kind']==='report')abort_unless($e->status!=='draft',409,'Clôturez avant le rapport final.');
   $uuid=(string)Str::uuid();$number='TIX-'.strtoupper($d['kind']).'-'.strtoupper(substr(str_replace('-','',$uuid),0,16));
   $snapshot=['identity'=>$identity,'kind'=>$d['kind'],'number'=>$number,'date'=>now('Africa/Casablanca')->toDateString(),'event'=>['title'=>$e->title,'client'=>$e->client,'date'=>$e->date,'venue'=>$e->venue],'price_cents'=>(int)$e->price_cents,'paid_cents'=>$paid,'payment'=>$payment?['id'=>$payment->id,'amount_cents'=>(int)$payment->amount_cents,'method'=>$payment->method,'reference'=>$payment->reference]:null];
   if($d['kind']==='report')$snapshot['report']=['places'=>(int)(clone $g)->sum('places'),'entered'=>(int)(clone $g)->sum('entered'),'expenses_cents'=>(int)$this->expenses($id)->sum('amount_cents'),'spent_cents'=>(int)$this->expenses($id)->where('paid',true)->sum('amount_cents')];
   DB::table('private_documents')->insert(['id'=>$uuid,'event_id'=>$id,'kind'=>$d['kind'],'number'=>$number,'snapshot'=>json_encode($snapshot,JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR),'created_by'=>$r->user()->id,'created_at'=>now(),'updated_at'=>now()]);return ['id'=>$uuid,'number'=>$number];});
 }
 public function documentPdf(string $id,string $item,PrivateInvitationPdf $pdf) {
  $doc=DB::table('private_documents')->where('event_id',$id)->where('id',$item)->first();abort_unless($doc,404);
  $snapshot=json_decode($doc->snapshot,true);if($doc->kind==='receipt')$snapshot['voided']=DB::table('private_payments')->where('id',$snapshot['payment']['id'])->whereNotNull('voided_at')->exists();
  return response($pdf->commercial($snapshot),200,['Content-Type'=>'application/pdf','Content-Disposition'=>'attachment; filename="TIXORA-document.pdf"','Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff']);
 }
}
