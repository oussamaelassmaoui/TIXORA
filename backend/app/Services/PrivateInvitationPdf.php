<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Process\Process;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;

final class PrivateInvitationPdf {
 private function event(string $id,bool $preview=false,bool $allowArchive=false): object {
  $e=DB::table('private_events')->where('id',$id)->first();abort_unless($e,404);
  if(!$preview&&!($allowArchive&&in_array($e->status,['completed','cancelled'],true))){
   $paid=PrivateFinance::paid($id);
   abort_unless($e->status==='draft'&&$paid*100 >= (int)$e->price_cents*(int)$e->release_percent,409,'Invitations verrouillées.');
  }
  return $e;
 }
 public function preview(string $id): string {return $this->render($this->event($id,true),[(object)['name'=>'Exemple / مثال','places'=>2,'table_name'=>'T01','category'=>'VIP','code'=>null]],true);}
 public function forEvent(string $id,string $guest,bool $allowArchive=false): string {
  $e=$this->event($id,false,$allowArchive);$g=DB::table('private_guests')->where('id',$guest)->where('event_id',$id)->whereNull('revoked_at')->whereNotNull('code')->first();abort_unless($g,404,'Invitation non émise.');
  return $this->render($e,[$g]);
 }
 public function batch(string $id,int $page,bool $allowArchive=false): string {
  abort_unless($page>=1&&$page<=250,404);$e=$this->event($id,false,$allowArchive);
  $guests=DB::table('private_guests')->where('event_id',$id)->whereNull('revoked_at')->whereNotNull('code')->orderBy('id')->forPage($page,20)->get();abort_if($guests->isEmpty(),404);
  return $this->render($e,$guests->all());
 }
 public function commercial(array $snapshot): string {
  return $this->run(['commercial'=>$snapshot]);
 }
 private function run(array $data): string {
  $script=resource_path('ticket-pdf/render-private-invitation.mjs');
  $p=new Process([config('eventora.node_binary','node'),$script],dirname($script));
  if(PHP_OS_FAMILY==='Windows'){$root=getenv('SystemRoot',true)?:getenv('WINDIR',true)?:'C:\\Windows';$p->setEnv(['SystemRoot'=>$root,'WINDIR'=>$root]);}
  try{$p->setInput(json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));$p->setTimeout(30);$p->mustRun();
   $bytes=$p->getOutput();if(!str_starts_with($bytes,'%PDF-')||!str_ends_with(rtrim($bytes),'%%EOF')||strlen($bytes)>8*1024*1024)throw new \RuntimeException('Invalid PDF');return $bytes;
  }catch(\Throwable $e){$ref=bin2hex(random_bytes(8));Log::warning('Private PDF failed',['reference'=>$ref,'exception'=>get_class($e)]);throw new ServiceUnavailableHttpException(null,'PDF indisponible (réf. '.$ref.').');}
 }
 private function render(object $e,array $guests,bool $preview=false): string {
  $ref=bin2hex(random_bytes(8));
  try {
   $background=null;
   if($e->background&&preg_match('#^private-invitations/[a-f0-9]{32}\.(jpg|png|webp)$#D',$e->background)){
    $background=Storage::disk('local')->path($e->background);
    if(!is_file($background))throw new \RuntimeException('Missing background');
   }
   $logo=null;if($e->logo_path&&preg_match('#^private-invitations/[a-f0-9]{32}\.(jpg|png|webp)$#D',$e->logo_path))$logo=Storage::disk('local')->path($e->logo_path);
   $archive=!$preview&&in_array($e->status,['completed','cancelled'],true);
   $data=['preview'=>$preview,'archive'=>$archive,'event'=>['title'=>$e->title,'date'=>$e->date,'time'=>$e->time,'venue'=>$e->venue,'category'=>$e->category],'design'=>json_decode($e->design,true),
    'background'=>$background,'logo'=>$logo,'guests'=>array_map(fn($g)=>['name'=>$g->name,'places'=>(int)$g->places,'table'=>$g->table_name,'category'=>$g->category,'code'=>($preview||$archive)?null:'P-'.$g->code],$guests)];
   return $this->run($data);
  }catch(\Throwable $ex){Log::warning('Private invitation PDF failed',['reference'=>$ref,'exception'=>get_class($ex)]);throw new ServiceUnavailableHttpException(null,'PDF invitation indisponible (réf. '.$ref.').');}
 }
}
