<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;
use RuntimeException;
use Illuminate\Support\Facades\Log;
use Throwable;
use Symfony\Component\HttpKernel\Exception\ServiceUnavailableHttpException;
class TicketPdf
{
    public function render(string $orderId, ?string $onlyCode = null): string
    {
        $ref=$this->reference();
        try { return $this->renderOrder($orderId,$onlyCode,$ref); }
        catch(Throwable $e) {
            // No exception chaining, command, payload, ticket code, customer or filesystem path in logs.
            Log::error('TIXORA PDF request failed',['reference'=>$ref,'exception'=>get_class($e)]);
            throw new ServiceUnavailableHttpException(null,'Ticket PDF unavailable (reference '.$ref.')');
        }
    }
    private function reference(): string
    {
        $supplied=app()->bound('request')?request()->header('X-Tixora-Pdf-Ref'):null;
        return is_string($supplied)&&preg_match('/^[a-f0-9]{32}$/D',$supplied)?$supplied:bin2hex(random_bytes(16));
    }
    private function renderOrder(string $orderId,?string $onlyCode,string $ref): string
    {
        $order=DB::table('orders')->where('id',$orderId)->where('status','paid')->first();
        if(!$order)throw new RuntimeException('Paid order not found');
        $event=DB::table('events')->where('id',$order->event_id)->first();
        if(!$event)throw new RuntimeException('Event not found');
        $all=DB::table('tickets')->where('order_id',$orderId)->orderBy('id')->get();
        if($all->count()!==(int)$order->quantity)throw new RuntimeException('Ticket count mismatch');
        $tickets=$all->map(fn($t,$i)=>['code'=>$t->code,'number'=>$i+1,'used'=>$t->checked_at!==null,'inactive'=>$event->status!=='published','refundId'=>$t->refund_id,'seatLabel'=>$t->seat_label])->filter(fn($t)=>$t['refundId']===null)->values();
        if($onlyCode!==null)$tickets=$tickets->filter(fn($t)=>$t['code']===$onlyCode)->values();
        if($tickets->isEmpty())throw new RuntimeException('Ticket not found');
        $locale=($order->ticket_locale??'fr')==='ar'?'ar':'fr';
        $localized=function($value) use($locale) { $v=json_decode($value,true)?:[]; return ($v[$locale]??'')?:($v['fr']??''); };
        $eventCategory=DB::table('event_categories')->where('id',$event->category)->first();
        $categoryLabel=$eventCategory?($locale==='ar'?$eventCategory->name_ar:$eventCategory->name_fr):null;
        $details=json_decode($event->ticket_details??'{}',true)?:[];
        $category=json_decode($order->ticket_category??'null',true);
        $root=dirname(base_path());
        $cover=null;$coverData=null;$image=(string)($event->image??'');
        if(preg_match('#^/api/covers/([a-f0-9]{32}\.(jpg|png|webp))$#D',$image,$m)){
            $location=ImageUploads::location($m[1]);
            if($location)$cover=\Illuminate\Support\Facades\Storage::disk($location[0])->path($location[1]);
        } elseif(preg_match('#^/images/(music|festival|conference|art)\.jpg$#D',$image)){
            $candidate=resource_path('ticket-pdf'.$event->image);
            $cover=is_file($candidate)?$candidate:$root.'/public'.$event->image;
        } else {$coverData=ImageUploads::legacyData($image);}
        $data=[
            'locale'=>$locale,
            'order'=>['id'=>$order->id,'customer'=>$order->customer,'unitPrice'=>((int)$order->unit_price_cents)/100,'quantity'=>(int)$order->quantity,
                'category'=>$category[$locale]??($locale==='ar'?'عادي':'Standard'),'paidAt'=>\Illuminate\Support\Carbon::parse($order->paid_at??$order->created_at)->utc()->toIso8601String()],
            'event'=>['title'=>$localized($event->title),'city'=>$localized($event->city),'venue'=>$localized($event->venue),'date'=>$event->date,
                'category'=>$event->category,'categoryLabel'=>$categoryLabel,'subtitle'=>mb_substr(strip_tags($localized($event->description)),0,140),'coverPath'=>$cover,'coverData'=>$coverData,'time'=>$details['time']??null,'address'=>$details['address']??null,'organizer'=>$details['organizer']??null,'instructions'=>$details['instructions'][$locale]??null],
            'contact'=>['website'=>config('eventora.website'),'email'=>config('eventora.support_email'),'phone'=>config('eventora.support_phone')],
            'tickets'=>$tickets->all(),
        ];
        return $this->generate($data,$ref);
    }
    /** Run the same binary, working directory and fonts as production; uses no database. */
    public function selfTest(): int
    {
        $data=['locale'=>'fr','demo'=>true,'order'=>['id'=>'DEMO','customer'=>'Test PDF','unitPrice'=>100,'quantity'=>1],
            'event'=>['title'=>'Test TIXORA','city'=>'Rabat','venue'=>'Salle','date'=>'2030-01-01','category'=>'music'],
            'tickets'=>[['code'=>str_repeat('A',48),'number'=>1]]];
        return strlen($this->generate($data,$this->reference()));
    }
    private function generate(array $data,string $ref): string
    {
        $stage='renderer_path';$started=microtime(true);$process=null;
        try {
            $configured=config('eventora.pdf_renderer');
            $renderer=$configured?:resource_path('ticket-pdf/render-ticket.mjs');
            if(!$configured&&!is_file($renderer))$renderer=dirname(base_path()).'/scripts/render-ticket.mjs';
            if(!is_file($renderer)||!is_readable($renderer))throw new RuntimeException('Renderer unavailable');
            $stage='node_start';
            $process=new Process([config('eventora.node_binary','node'),$renderer],dirname($renderer));
            if (PHP_OS_FAMILY === 'Windows') {
                $systemRoot=getenv('SystemRoot',true) ?: getenv('WINDIR',true) ?: 'C:\\Windows';
                $process->setEnv(['SystemRoot'=>$systemRoot,'WINDIR'=>$systemRoot]);
            }
            $process->setInput(json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
            $process->setTimeout(30);
            $process->start();
            $stage='node_execute';
            $process->wait();
            $diagnostics=[];
            foreach(['PDF_BRAND_FALLBACK','PDF_COVER_FALLBACK','PDF_FONT_FAILED','PDF_RENDER_FAILED','ERR_MODULE_NOT_FOUND','MODULE_NOT_FOUND','ERR_DLOPEN_FAILED','EACCES','ENOENT','ncrypto::CSPRNG'] as $tag)
                if(str_contains($process->getErrorOutput(),$tag))$diagnostics[]=$tag;
            if(!$process->isSuccessful()){
                if($process->getExitCode()===127)$stage='node_not_found';
                throw new RuntimeException('Renderer exited unsuccessfully');
            }
            $stage='pdf_validation';
            $pdf=$process->getOutput();
            if(!str_starts_with($pdf,'%PDF-')||!str_ends_with(rtrim($pdf),"%%EOF")||strlen($pdf)>8*1024*1024)throw new RuntimeException('Invalid PDF');
            if($diagnostics)Log::warning('TIXORA PDF degraded image rendering',['reference'=>$ref,'diagnostics'=>$diagnostics]);
            return $pdf;
        }catch(Throwable $e){
            Log::error('TIXORA PDF generation failed',['reference'=>$ref,'stage'=>$stage,'exception'=>get_class($e),
                'exit_code'=>$process&&$process->isTerminated()?$process->getExitCode():null,
                'diagnostics'=>$diagnostics??[],'duration_ms'=>(int)((microtime(true)-$started)*1000),'platform'=>PHP_OS_FAMILY]);
            throw new RuntimeException('Ticket PDF unavailable (reference '.$ref.')');
        }
    }
}
