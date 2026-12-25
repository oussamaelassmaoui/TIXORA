<?php
namespace App\Services;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Process\Process;
use RuntimeException;
class TicketPdf
{
    public function render(string $orderId, ?string $onlyCode = null): string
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
        $cover=null;
        if(preg_match('#^/api/covers/([a-f0-9]{32}\.(jpg|png))$#D',$event->image,$m)){
            $cover=\Illuminate\Support\Facades\Storage::disk('local')->path('event-covers/'.$m[1]);
        } elseif(preg_match('#^/images/(music|festival|conference|art)\.jpg$#D',$event->image)){
            $cover=$root.'/public'.$event->image;
        }
        $data=[
            'locale'=>$locale,
            'order'=>['id'=>$order->id,'customer'=>$order->customer,'unitPrice'=>((int)$order->unit_price_cents)/100,'quantity'=>(int)$order->quantity,
                'category'=>$category[$locale]??($locale==='ar'?'عادي':'Standard'),'paidAt'=>\Illuminate\Support\Carbon::parse($order->paid_at??$order->created_at)->utc()->toIso8601String()],
            'event'=>['title'=>$localized($event->title),'city'=>$localized($event->city),'venue'=>$localized($event->venue),'date'=>$event->date,
                'category'=>$event->category,'categoryLabel'=>$categoryLabel,'subtitle'=>mb_substr(strip_tags($localized($event->description)),0,140),'coverPath'=>$cover,'time'=>$details['time']??null,'address'=>$details['address']??null,'organizer'=>$details['organizer']??null,'instructions'=>$details['instructions'][$locale]??null],
            'contact'=>['website'=>config('eventora.website'),'email'=>config('eventora.support_email'),'phone'=>config('eventora.support_phone')],
            'tickets'=>$tickets->all(),
        ];
        $process=new Process([config('eventora.node_binary','node'),$root.DIRECTORY_SEPARATOR.'scripts'.DIRECTORY_SEPARATOR.'render-ticket.mjs'],$root);
        if (PHP_OS_FAMILY === 'Windows') {
            $systemRoot=getenv('SystemRoot',true) ?: getenv('WINDIR',true) ?: 'C:\\Windows';
            $process->setEnv(['SystemRoot'=>$systemRoot,'WINDIR'=>$systemRoot]);
        }
        $process->setInput(json_encode($data,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE));
        $process->setTimeout(30);
        $process->mustRun();
        $pdf=$process->getOutput();
        if(!str_starts_with($pdf,'%PDF-')||strlen($pdf)>8*1024*1024)throw new RuntimeException('Invalid PDF');
        return $pdf;
    }
}
