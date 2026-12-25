<?php
namespace App\Http\Controllers;

use App\Services\PromoPricing;
use App\Services\EventAccess;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class PromoController extends Controller
{
    public static function records(User $actor) {
        $stats=EventAccess::orders($actor)->whereNotNull('promo_id')->groupBy('promo_id')
            ->selectRaw("promo_id, SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) AS paid_count, SUM(CASE WHEN status = 'paid' THEN (original_unit_price_cents-unit_price_cents)*(quantity-cancelled_quantity) ELSE 0 END) AS discount_cents, SUM(CASE WHEN status = 'paid' THEN unit_price_cents*quantity-refunded_cents ELSE 0 END) AS revenue_cents")->get()->keyBy('promo_id');
        $query=DB::table('promo_codes');
        if($actor->role==='organizer')$query->whereIn('event_id',EventAccess::events($actor)->select('id'));
        return $query->orderByDesc('created_at')->get()->map(function($p) use($stats) {
            $s=$stats->get($p->id);
            return ['id'=>$p->id,'code'=>$p->code,'type'=>$p->type,'value'=>$p->type==='fixed'?((int)$p->value)/100:(int)$p->value,
                'eventId'=>$p->event_id,'categoryId'=>$p->category_id,'expiresOn'=>$p->expires_on,'maxUses'=>$p->max_uses===null?null:(int)$p->max_uses,
                'uses'=>(int)$p->uses,'active'=>(bool)$p->active,'paidCount'=>(int)($s->paid_count??0),
                'discount'=>((int)($s->discount_cents??0))/100,'revenue'=>((int)($s->revenue_cents??0))/100];
        })->values();
    }
    public function create(Request $r) {
        $r->merge(['code'=>PromoPricing::normalize(is_string($r->input('code'))?$r->input('code'):'')]);
        $v=$r->validate(['code'=>'required|string|regex:/^[A-Z0-9][A-Z0-9_-]{2,31}$/D|unique:promo_codes,code',
            'type'=>'required|in:percent,fixed','value'=>'required|numeric|min:0.01|max:1000000|decimal:0,2',
            'eventId'=>'nullable|uuid','categoryId'=>'nullable|string|max:64',
            'expiresOn'=>'nullable|date_format:Y-m-d','maxUses'=>'nullable|integer|min:1|max:1000000']);
        if($v['type']==='percent')abort_if((float)$v['value']<1||(float)$v['value']>100||floor((float)$v['value'])!==(float)$v['value'],422,'Percentage must be an integer from 1 to 100.');
        abort_if(isset($v['expiresOn'])&&$v['expiresOn']<now('Africa/Casablanca')->toDateString(),422,'Expiration must not be in the past.');
        try {
            return DB::transaction(function() use($v,$r) {
                $eventId=$v['eventId']??null;$categoryId=$v['categoryId']??null;
                if($r->user()->role==='organizer')abort_unless($eventId!==null,403);
                abort_if($categoryId!==null&&$eventId===null,422,'Select an event for the ticket category.');
                if($eventId!==null){
                    $event=DB::table('events')->where('id',$eventId)->lockForUpdate()->first();
                    abort_unless($event,422,'Unknown event.');
                    EventAccess::requireEvent($r->user(),$event);
                    if($categoryId!==null)abort_unless(in_array($categoryId,array_column(json_decode($event->ticket_categories??'[]',true)?:[],'id'),true),422,'Unknown ticket category.');
                }
                $id=(string)Str::uuid();
                DB::table('promo_codes')->insert(['id'=>$id,'code'=>$v['code'],'type'=>$v['type'],'value'=>$v['type']==='fixed'?(int)round($v['value']*100):(int)$v['value'],
                    'event_id'=>$eventId,'category_id'=>$categoryId,'expires_on'=>$v['expiresOn']??null,'max_uses'=>$v['maxUses']??null,'created_at'=>now(),'updated_at'=>now()]);
                return response()->json(['id'=>$id],201);
            },3);
        }catch(UniqueConstraintViolationException){abort(422,'Code already exists.');}
    }
    public function status(Request $r,string $id) {
        abort_unless(Str::isUuid($id),404);
        $v=$r->validate(['active'=>'required|boolean']);
        return DB::transaction(function() use($id,$v,$r) {
            $query=DB::table('promo_codes')->where('id',$id);
            if($r->user()->role==='organizer')$query->whereIn('event_id',EventAccess::events($r->user())->select('id'));
            abort_unless($query->lockForUpdate()->first(),404);
            DB::table('promo_codes')->where('id',$id)->update(['active'=>$v['active'],'updated_at'=>now()]);
            return ['ok'=>true];
        },3);
    }
    public function quote(Request $r) {
        $v=$r->validate(['eventId'=>'required|uuid','categoryId'=>'nullable|string|max:64','quantity'=>'required|integer|min:1|max:5','promoCode'=>'required|string|max:32']);
        $e=DB::table('events')->where('id',$v['eventId'])->first();
        abort_unless($e&&$e->status==='published'&&$e->date>=now('Africa/Casablanca')->toDateString(),409,'Event unavailable.');
        $categories=json_decode($e->ticket_categories??'[]',true)?:[];$category=null;
        foreach($categories as $c)if($c['id']===($v['categoryId']??null))$category=$c;
        abort_if($categories&&!$category,422,'Select a valid ticket category.');
        $price=$category?(int)round($category['price']*100):(int)$e->price_cents;
        $quote=PromoPricing::quote($v['promoCode'],$e,$category,$price,(int)$v['quantity']);
        unset($quote['id']);
        return response()->json($quote,200,['Cache-Control'=>'no-store']);
    }
}
