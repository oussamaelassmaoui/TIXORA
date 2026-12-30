<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Jobs\SendTicketEmail;
use App\Services\TicketPdf;
use App\Services\ImageUploads;
use App\Services\PromoPricing;
use App\Services\RefundPolicy;
use App\Services\SecurityAudit;
use App\Services\EventAccess;
use App\Services\SeatInventory;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class EventoraController extends Controller
{
    private const ALLOCATED_STATUSES = ['pending','paid'];
    private const IMAGES = ['music'=>'/images/music.jpg','festival'=>'/images/festival.jpg','business'=>'/images/conference.jpg','art'=>'/images/art.jpg','sport'=>'/images/eventora-fallback.svg','workshop'=>'/images/eventora-fallback.svg','exhibition'=>'/images/eventora-fallback.svg','other'=>'/images/eventora-fallback.svg'];
    private function today(): string { return now('Africa/Casablanca')->toDateString(); }
    private function event($row): array {
        $e = (array)$row;
        $e['image']=ImageUploads::display($e['image']??null)??'/images/eventora-fallback.svg';
        foreach (['title','description','city','venue'] as $key) $e[$key] = json_decode($e[$key], true);
        $e['ticket_details'] = json_decode($e['ticket_details'] ?? '{}',true);
        $e['ticket_categories'] = json_decode($e['ticket_categories'] ?? '[]',true);
        $e['price'] = ((int)$e['price_cents'])/100;
        $e['capacity'] = (int)$e['capacity'];
        $e['is_featured'] = (bool)($e['is_featured'] ?? false);
        $e['cancel_fee_type']=RefundPolicy::feeType($row); $e['cancel_fee_value']=RefundPolicy::feeValue($row);
        $e['cancel_hours']=(int)$e['cancel_hours']; $e['allow_partial_refunds']=(bool)$e['allow_partial_refunds'];
        unset($e['price_cents'],$e['created_at'],$e['updated_at'],$e['seat_layout']);
        return $e;
    }
    private function order($o): array {
        return ['id'=>$o->id,'eventId'=>$o->event_id,'customer'=>$o->customer,'email'=>$o->email,
            'promoCode'=>$o->promo_code??null,'discount'=>((int)($o->original_unit_price_cents??$o->unit_price_cents)-(int)$o->unit_price_cents)*(int)$o->quantity/100,
            'quantity'=>(int)$o->quantity,'unitPrice'=>((int)$o->unit_price_cents)/100,'method'=>$o->method,
            'ticketCategory'=>json_decode($o->ticket_category??'null',true),'status'=>$o->status,'date'=>substr($o->created_at,0,10),'paidDate'=>$o->paid_at ? substr($o->paid_at,0,10) : null,
            'seatLabels'=>json_decode($o->seat_labels??'null',true),'seatHoldExpiresAt'=>$o->seat_hold_expires_at?Carbon::parse($o->seat_hold_expires_at)->utc()->toIso8601String():null,
            'ticketEmailStatus'=>$o->ticket_email_status ?? null,'ticketEmailSentAt'=>$o->ticket_email_sent_at ? Carbon::parse($o->ticket_email_sent_at)->utc()->toIso8601String() : null]+RefundPolicy::fields($o);
    }
    private function allocated(string $id): int {
        return (int)DB::table('orders')->where('event_id',$id)->whereIn('status',self::ALLOCATED_STATUSES)->selectRaw('COALESCE(SUM(quantity-cancelled_quantity),0) AS allocated')->first()->allocated;
    }
    private function eventRow(string $id, ?User $actor=null) {
        abort_unless(Str::isUuid($id),404);
        $e=DB::table('events')->where('id',$id)->lockForUpdate()->first(); abort_unless($e,404); if($actor)EventAccess::requireEvent($actor,$e); return $e;
    }
    private function orderRow(string $id, ?User $actor=null) {
        abort_unless(Str::isUuid($id),404);
        $ref=DB::table('orders')->where('id',$id)->first(); abort_unless($ref,404);
        $event=$this->eventRow($ref->event_id,$actor);
        $order=DB::table('orders')->where('id',$id)->lockForUpdate()->first(); abort_unless($order,404);
        return [$event,$order];
    }
    public function login(Request $r) {
        $v=$r->validate(['email'=>'required|email|max:255','password'=>'required|string|max:72']);
        abort_if(strlen($v['password'])>72 || str_contains($v['password'],chr(0)),401,'Invalid credentials.');
        $u=User::where('email',strtolower(trim($v['email'])))->first();
        $hash=$u?->password ?? '$2y$12$Cq.Z0V.i2pumvZnB72yr2eOC/BvGrG04z3nqtT4v.HQXTiRFxTCfS';
        $ok=Hash::check($v['password'],$hash);
        if(!$u||!$ok||!in_array($u->role,['admin','manager','scanner','organizer'],true)||!EventAccess::active($u)){
            SecurityAudit::record($u?->id,'login.failed',401);
            abort(401,'Invalid credentials.');
        }
        return DB::transaction(function() use($u,$hash){
            // Recheck account under a row lock: disabling or changing credentials cannot race token issuance.
            $user=User::whereKey($u->id)->lockForUpdate()->firstOrFail();
            abort_unless(EventAccess::active($user)&&in_array($user->role,['admin','manager','scanner','organizer'],true)&&hash_equals($hash,$user->password),401,'Invalid credentials.');
            $abilities=[$user->role];
            $token=$user->createToken('eventora-workspace',$abilities,now()->addHours(8))->plainTextToken;
            SecurityAudit::record($user->id,'login.success',200);
            return response()->json(['token'=>$token,'name'=>$user->name,'role'=>$user->role]);
        },3);
    }
    public function logout(Request $r) {
        $r->user()->currentAccessToken()?->delete();
        SecurityAudit::record($r->user()->id,'logout',200);return ['ok'=>true];
    }
    public function securityOverview(Request $r) {
        $logs=DB::table('tixora_security_audit as a')->leftJoin('users as u','a.actor_id','=','u.id')
            ->orderByDesc('a.id')->limit(100)->get(['a.id','a.action','a.target_id','a.status','a.created_at','u.name as actor']);
        return response()->json(['logs'=>$logs],200,['Cache-Control'=>'private, no-store']);
    }
    // Category IDs are stable; prices/names are snapshots in existing orders.
    // Portable across SQLite/MySQL: read only the three inventory columns, not customer data.
    private function inventory(array $ids): array {
        $inventory=[];
        foreach(array_chunk($ids,500) as $chunk) {
            foreach(DB::table('orders')->whereIn('event_id',$chunk)->whereIn('status',self::ALLOCATED_STATUSES)
                ->select('event_id','ticket_category','quantity','cancelled_quantity')->cursor() as $o) {
                $category=json_decode($o->ticket_category??'null',true);
                $key=$category['id']??'__uncategorized__';
                $inventory[$o->event_id][$key]=($inventory[$o->event_id][$key]??0)+((int)$o->quantity-(int)$o->cancelled_quantity);
            }
        }
        return $inventory;
    }
    private function independent(array $categories): bool {
        return count($categories)>0 && array_reduce($categories,fn($ok,$c)=>$ok&&isset($c['capacity']),true);
    }
    private function inventoryMatches(array $categories,array $counts): bool {
        $known=array_column($categories,'capacity','id');
        foreach($counts as $key=>$count)if(!isset($known[$key])||$count>(int)$known[$key])return false;
        return true;
    }
    private function eventsWithInventory($rows) {
        $inventory=$this->inventory($rows->pluck('id')->all());
        $catalog=EventCategoryController::catalog()->keyBy('id');
        return $rows->map(function($row) use($inventory,$catalog) {
            $e=$this->event($row); $cat=$catalog->get($row->category);
            $e['category_label']=$cat?['fr'=>$cat['fr'],'ar'=>$cat['ar']]:['fr'=>'Autres','ar'=>'أخرى'];
            $counts=$inventory[$row->id]??[];
            $categories=$e['ticket_categories']??[];
            $independent=$this->independent($categories);
            $remaining=max(0,$e['capacity']-array_sum($counts));
            $consistent=!$independent||$this->inventoryMatches($categories,$counts);
            $e['category_mode']=$independent?'independent':'shared';
            $e['remaining']=$consistent?$remaining:0;
            if($independent) {
                foreach($categories as &$c) {
                    $c['capacity']=(int)$c['capacity'];
                    $c['remaining']=$consistent?max(0,min($remaining,$c['capacity']-($counts[$c['id']]??0))):0;
                }
                unset($c);
                $e['ticket_categories']=$categories;
            }
            if(SeatInventory::numbered($row)){
                $available=SeatInventory::counts($row);$e['remaining']=array_sum($available);
                if($independent){foreach($categories as &$c)$c['remaining']=$available[$c['id']]??0;unset($c);$e['ticket_categories']=$categories;}
            }
            return $e;
        })->values();
    }
    public function publicEvents() {
        $rows=DB::table('events')->where('status','published')->where('date','>=',$this->today())->orderByDesc('created_at')->orderByDesc('id')->get();
        $profiles=OrganizerProfileController::eventProfiles($rows->pluck('organizer_id')->all());
        return response()->json($this->eventsWithInventory($rows)->map(function($event) use($profiles){
            $p=$profiles->get($event['organizer_id']);if($p)$event['organizerProfile']=OrganizerProfileController::eventIdentity($p);
            unset($event['organizer_id']);return $event;
        }),200,['Cache-Control'=>'no-store']);
    }
    public function me(Request $r) { return ['id'=>$r->user()->id,'name'=>$r->user()->name,'role'=>$r->user()->role]; }
    public function data(Request $r) {
        $actor=$r->user();
        $operators=DB::table('users')->pluck('name','id');
        $rows=EventAccess::events($actor)->orderBy('date')->get();
        // Creation metadata is for the authenticated administration list only.
        // Preserve the existing date ordering for the administration overview and reports.
        $creationDates=$rows->pluck('created_at','id');
        $events=$this->eventsWithInventory($rows)->map(function($e) use($actor,$operators,$creationDates){
            $created=$creationDates->get($e['id']);
            $e['createdAt']=$created ? Carbon::parse($created)->utc()->toIso8601String() : null;
            if($actor->role==='admin')$e['organizer_name']=$operators[$e['organizer_id']]??null;
            return $e;
        });
        $staff=EventAccess::staff($actor)->orderBy('created_at')->get();
        $assignments=DB::table('users')->whereIn('id',$staff->pluck('user_id')->filter())->pluck('scanner_event_id','id');
        $manage=in_array($actor->role,['admin','organizer'],true);
        return response()->json([
            'eventCategories'=>EventCategoryController::catalog(),
            'events'=>$events,
            'orders'=>EventAccess::orders($actor)->orderBy('created_at')->orderBy('id')->get()->map(fn($o)=>$this->order($o))->values(),
            'refunds'=>$manage?RefundController::records($actor):[],
            'ticketRecords'=>EventAccess::tickets($actor)->orderByDesc('created_at')->orderByDesc('id')->get()->map(fn($t)=>['id'=>(int)$t->id,'createdAt'=>$t->created_at ? Carbon::parse($t->created_at)->utc()->toIso8601String() : null,'code'=>$t->code,'orderId'=>$t->order_id,'used'=>$t->checked_at!==null,'refundId'=>$t->refund_id,'seatLabel'=>$t->seat_label,'checkedAt'=>$t->checked_at ? Carbon::parse($t->checked_at)->utc()->toIso8601String() : null,'checkedBy'=>$operators[$t->checked_by]??null])->values(),
            'promos'=>$manage?PromoController::records($actor):[],
            'staff'=>$staff->map(fn($s)=>['id'=>$s->id,'name'=>$s->name,'email'=>$s->email,'role'=>$s->role,'active'=>(bool)$s->active,'accountReady'=>$s->user_id!==null,'eventId'=>$assignments[$s->user_id]??null])->values(),
            'checked'=>EventAccess::tickets($actor)->whereNotNull('checked_at')->pluck('code'),
            'today'=>$this->today(),
        ],200,['Cache-Control'=>'private, no-store']);
    }
    private function validateEvent(Request $r): array {
        if($r->filled('source_locale')){
            $r->validate(['source_locale'=>'required|in:fr,ar',
                'title'=>'required|array:fr,ar','title.*'=>'nullable|string|max:100',
                'description'=>'required|array:fr,ar','description.*'=>'nullable|string|max:4000',
                'city'=>'required|array:fr,ar','city.*'=>'nullable|string|max:100',
                'venue'=>'required|array:fr,ar','venue.*'=>'nullable|string|max:180',
                'ticket_categories'=>'nullable|array|max:8','ticket_categories.*'=>'array:id,fr,ar,price,capacity',
                'ticket_categories.*.fr'=>'nullable|string|max:40','ticket_categories.*.ar'=>'nullable|string|max:40']);
            $pairs=$r->only(['title','description','city','venue']);
            $categories=$r->input('ticket_categories')??[];
            foreach($categories as $i=>$c)$pairs['tariff_'.$i]=$c;
            $pairs=app(\App\Services\PublicTranslation::class)->complete($pairs,$r->input('source_locale'),['city','venue']);
            foreach($categories as $i=>$c){$categories[$i]=$pairs['tariff_'.$i];unset($pairs['tariff_'.$i]);}
            $r->merge($pairs+['ticket_categories'=>$categories]);
        }
        $v=$r->validate([
            'title'=>'required|array:fr,ar','title.fr'=>'required|string|max:100','title.ar'=>'required|string|max:100',
            'description'=>'required|array:fr,ar','description.fr'=>'nullable|string|max:4000','description.ar'=>'nullable|string|max:4000',
            'city'=>'required|array:fr,ar','city.fr'=>'required|string|max:100','city.ar'=>'required|string|max:100',
            'venue'=>'required|array:fr,ar','venue.fr'=>'required|string|max:180','venue.ar'=>'required|string|max:180',
            'category'=>['required','string','max:20',Rule::exists('event_categories','id')],'date'=>'required|date_format:Y-m-d',
            'price'=>'required|numeric|min:0|max:1000000|decimal:0,2','capacity'=>'required|integer|min:1|max:1000000',
            'status'=>['required',Rule::in(['draft','published','archived'])],
            'is_featured'=>'sometimes|required|boolean',
            'cancel_fee_type'=>'required_with:cancel_fee_value|in:percent,fixed','cancel_fee_value'=>'required_with:cancel_fee_type|integer|min:0|max:100000000',
            'cancel_hours'=>'sometimes|required|integer|in:-1,24,48,72,168','allow_partial_refunds'=>'sometimes|required|boolean',
            'ticket_details'=>'nullable|array:time,address,organizer,instructions',
            'ticket_details.time'=>'nullable|date_format:H:i',
            'ticket_details.address'=>'nullable|string|max:180',
            'ticket_details.organizer'=>'nullable|string|max:100',
            'ticket_details.instructions'=>'nullable|array:fr,ar',
            'ticket_details.instructions.fr'=>'nullable|string|max:320',
            'ticket_details.instructions.ar'=>'nullable|string|max:320',
            'ticket_categories'=>'nullable|array|max:8',
            'ticket_categories.*'=>'required|array:id,fr,ar,price,capacity',
            'ticket_categories.*.capacity'=>'nullable|integer|min:1|max:1000000',
            'ticket_categories.*.id'=>'required|string|alpha_dash|max:64|distinct',
            'ticket_categories.*.fr'=>'required|string|max:40',
            'ticket_categories.*.ar'=>'required|string|max:40',
            'ticket_categories.*.price'=>'required|numeric|min:0|max:1000000|decimal:0,2',
        ]);
        if(isset($v['cancel_fee_type'])){
            abort_if((int)$v['cancel_fee_value']>($v['cancel_fee_type']==='percent'?10000:100000000),422,'Invalid cancellation fee.');
            $v['cancel_fee_value']=(int)$v['cancel_fee_value'];
        }
        foreach (['title','description','city','venue'] as $k) {
            $v[$k]=json_encode(['fr'=>$v[$k]['fr']??'','ar'=>$v[$k]['ar']??''],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        }
        $v['price_cents']=(int)round($v['price']*100); unset($v['price']);
        $v['ticket_details']=json_encode($v['ticket_details']??[],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        $categories=$v['ticket_categories']??[];
        $withCapacity=count(array_filter($categories,fn($c)=>isset($c['capacity'])));
        abort_if($withCapacity>0&&$withCapacity!==count($categories),422,'Set a capacity for every category, or use shared capacity.');
        if($withCapacity)abort_if((int)array_sum(array_column($categories,'capacity'))!==(int)$v['capacity'],422,'Sum of category capacities must equal event capacity.');
        foreach($categories as &$category) {
            $category['price']=(float)$category['price'];
            if(isset($category['capacity']))$category['capacity']=(int)$category['capacity'];
            else unset($category['capacity']);
        }
        unset($category);
        $v['ticket_categories']=json_encode($categories,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        $v['image']=self::IMAGES[$v['category']]??'/images/eventora-fallback.svg';
        $v['updated_at']=now(); return $v;
    }
    private function finalizeCategories(array $v, ?object $old=null): array {
        $categories=json_decode($v['ticket_categories'],true)?:[];
        $existing=$old?(json_decode($old->ticket_categories??'[]',true)?:[]):[];
        $oldIds=array_column($existing,'id');
        foreach($categories as &$category) {
            // New IDs are server generated. Existing IDs never depend on the name or price.
            if(!in_array($category['id'],$oldIds,true))$category['id']=(string)Str::uuid();
        }
        unset($category);
        if($old&&$this->independent($categories)) {
            $counts=$this->inventory([$old->id])[$old->id]??[];
            abort_unless($this->inventoryMatches($categories,$counts),409,'Existing active reservations must belong to a retained category with sufficient capacity. Keep shared capacity if legacy reservations have no matching category.');
        }
        $v['ticket_categories']=json_encode($categories,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
        return $v;
    }
    private function requireActiveCategory(string $id): void {
        $category=DB::table('event_categories')->where('id',$id)->lockForUpdate()->first();
        abort_unless($category&&(bool)$category->active,422,'Event category is archived or unavailable.');
    }
    public function createEvent(Request $r) {
        ImageUploads::metadata($r,['cover']);
        $file=ImageUploads::validated($r,'cover');
        $v=$this->finalizeCategories($this->validateEvent($r));
        if($r->user()->role==='organizer'){
            $v['organizer_id']=$r->user()->id; $v['is_featured']=false;
        }
        $created=[];
        try {
            if($file)$v['image']=ImageUploads::store($file,$created);
            return DB::transaction(function() use($v) {
                $this->requireActiveCategory($v['category']);
                $id=(string)Str::uuid(); DB::table('events')->insert($v+['id'=>$id,'created_at'=>now()]);
                return response()->json(['id'=>$id],201);
            },3);
        } catch(\Throwable $e){ImageUploads::cleanupFailed($created);throw $e;}
    }
    public function editEvent(Request $r,string $id) {
        abort_unless(EventAccess::events($r->user())->where('id',$id)->exists(),404);
        ImageUploads::metadata($r,['cover'],$r->isMethod('POST'));
        $file=ImageUploads::validated($r,'cover');
        $v=$this->validateEvent($r);
        $created=[];
        try {
            if($file)$v['image']=ImageUploads::store($file,$created);
            return DB::transaction(function () use($id,$v,$r,$file) {
                $old=$this->eventRow($id,$r->user());
                $this->publication($r->user(),$old,$v['status']);
                if($r->user()->role==='organizer')unset($v['is_featured']);
                if($old->category!==$v['category'])$this->requireActiveCategory($v['category']);
                if(!$file)$v['image']=$old->image;
                abort_if($v['capacity']<$this->allocated($id),409,'Capacity below existing reservations.');
                $v=$this->finalizeCategories($v,$old);
                SeatInventory::assertCompatible($old,$v);
                DB::table('events')->where('id',$id)->update($v); \App\Services\CustomerNotifications::eventChanged($old,$v); return ['ok'=>true];
            },3);
        } catch(\Throwable $e){ImageUploads::cleanupFailed($created);throw $e;}
    }
    private function publication(User $actor,object $event,string $status): void {
        if($event->organizer_id!==null&&$actor->role==='manager'&&$status==='published'&&$event->status!=='published')
            abort(403,'Publication by administrator or event owner required.');
    }
    public function eventStatus(Request $r,string $id) {
        $v=$r->validate(['status'=>['required',Rule::in(['draft','published','archived'])]]);
        return DB::transaction(function () use($id,$v,$r) {
            $event=$this->eventRow($id,$r->user()); $this->publication($r->user(),$event,$v['status']); DB::table('events')->where('id',$id)->update($v+['updated_at'=>now()]); \App\Services\CustomerNotifications::eventChanged($event,$v); return ['ok'=>true];
        },3);
    }
    public function reserve(Request $r) {
        $v=$r->validate(['eventId'=>'required|uuid','customer'=>'required|string|max:100','email'=>'required|email|max:255','quantity'=>'required|integer|min:1|max:5','categoryId'=>'nullable|string|max:64','locale'=>'nullable|in:fr,ar','promoCode'=>'nullable|string|max:32','expectedTotalCents'=>'required_with:promoCode|nullable|integer|min:0|max:500000000','seatIds'=>'sometimes|array|max:5','seatIds.*'=>'required|uuid|distinct','cancelFeeType'=>'required_with:cancelFeeValue|in:percent,fixed','cancelFeeValue'=>'required_with:cancelFeeType|integer|min:0|max:100000000','requestId'=>'nullable|string|regex:/^[a-f0-9]{64}$/D']);
        return DB::transaction(function () use($v) {
            $e=$this->eventRow($v['eventId']);
            SeatInventory::expireEvent($e);
            $requestId=$v['requestId']??null;
            abort_if($requestId&&!config('app.key'),503,'Reservation service unavailable.');
            $reservationKey=$requestId?hash('sha256',$requestId):null;
            $fingerprint=$requestId?hash_hmac('sha256',json_encode(array_merge([$v['eventId'],$v['customer'],strtolower($v['email']),(int)$v['quantity'],$v['categoryId']??null,$v['locale']??'fr',$v['promoCode']??null,isset($v['expectedTotalCents'])?(int)$v['expectedTotalCents']:null],empty($v['seatIds'])?[]:[$v['seatIds']],empty($v['cancelFeeValue'])?[]:[['cancelFeeType'=>$v['cancelFeeType'],'cancelFeeValue'=>(int)$v['cancelFeeValue']]]),JSON_THROW_ON_ERROR),(string)config('app.key')):null;
            $retryToken=$requestId?hash_hmac('sha256','tixora:reservation:v1:'.$e->id.':'.$requestId,(string)config('app.key')):null;
            if($reservationKey){
                $previous=DB::table('orders')->where('event_id',$e->id)->where('reservation_key',$reservationKey)->first();
                if($previous){
                    abort_unless(hash_equals((string)$previous->reservation_fingerprint,$fingerprint)&&hash_equals((string)$previous->download_token_hash,hash('sha256',$retryToken)),409,'Reservation retry conflict.');
                    return response()->json(['reference'=>$previous->id,'status'=>$previous->status,'amount'=>($previous->unit_price_cents*$previous->quantity)/100,
                        'promoCode'=>$previous->promo_code,'discount'=>(($previous->original_unit_price_cents??$previous->unit_price_cents)-$previous->unit_price_cents)*$previous->quantity/100,'downloadToken'=>$retryToken,'seatLabels'=>json_decode($previous->seat_labels??'null',true),'seatHoldExpiresAt'=>$previous->seat_hold_expires_at?Carbon::parse($previous->seat_hold_expires_at)->utc()->toIso8601String():null],200);
                }
            }
            // A stale page or old client may not silently accept newly introduced fees.
            $feeType=RefundPolicy::feeType($e);$feeValue=RefundPolicy::feeValue($e);
            abort_if((int)($v['cancelFeeValue']??0)!==$feeValue||($feeValue>0&&($v['cancelFeeType']??null)!==$feeType),409,'CANCELLATION_POLICY_CHANGED');
            abort_if($e->status!=='published'||$e->date<$this->today(),409,'Event unavailable.');
            abort_if($this->allocated($e->id)+$v['quantity']>$e->capacity,409,'Not enough places.');
            $categories=json_decode($e->ticket_categories??'[]',true)?:[];
            $category=null;
            if($categories){
                foreach($categories as $candidate)if($candidate['id']===($v['categoryId']??null))$category=$candidate;
                abort_unless($category,422,'Select a valid ticket category.');
                if($this->independent($categories)) {
                    $counts=$this->inventory([$e->id])[$e->id]??[];
                    abort_unless($this->inventoryMatches($categories,$counts),409,'Category inventory requires review.');
                    abort_if(($counts[$category['id']]??0)+$v['quantity']>(int)$category['capacity'],409,'Not enough places in this category.');
                }
            }
            $seats=SeatInventory::choose($e,$category['id']??null,(int)$v['quantity'],$v['seatIds']??[]);
            $seatLabels=array_map(fn($s)=>$s->label,$seats);
            $expires=$seats?now()->addMinutes((int)$e->seat_hold_minutes):null;
            $price=$category?(int)round($category['price']*100):(int)$e->price_cents;
            $original=$price;$promo=null;
            if(isset($v['promoCode'])&&trim($v['promoCode'])!=='') {
                $promo=PromoPricing::quote($v['promoCode'],$e,$category,$price,(int)$v['quantity'],true);
                abort_if((int)$v['expectedTotalCents']!==$promo['totalCents'],409,'PROMO_PRICE_CHANGED');
                $price=$promo['unitCents'];
                $consumed=DB::table('promo_codes')->where('id',$promo['id'])
                    ->where(fn($q)=>$q->whereNull('max_uses')->orWhereColumn('uses','<','max_uses'))
                    ->increment('uses',1,['updated_at'=>now()]);
                abort_unless($consumed===1,422,'PROMO_UNAVAILABLE');
            }
            if($category)unset($category['capacity'],$category['remaining']);
            $token=$retryToken??bin2hex(random_bytes(32));
            $id=(string)Str::uuid();
            DB::table('orders')->insert(['id'=>$id,'event_id'=>$e->id,'customer'=>$v['customer'],'email'=>strtolower($v['email']),
                'quantity'=>$v['quantity'],'cancel_fee_type'=>$feeType,'cancel_fee_value'=>$feeValue,'cancel_hours'=>$e->cancel_hours,'allow_partial_refunds'=>$e->allow_partial_refunds,'unit_price_cents'=>$price,'original_unit_price_cents'=>$promo?$original:null,'promo_id'=>$promo['id']??null,'promo_code'=>$promo['code']??null,'ticket_category'=>$category?json_encode($category,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE):null,'ticket_locale'=>$v['locale']??'fr','download_token_hash'=>hash('sha256',$token),'reservation_key'=>$reservationKey,'reservation_fingerprint'=>$fingerprint,'method'=>'cash','status'=>'pending','seat_hold_expires_at'=>$expires,'seat_labels'=>$seats?json_encode($seatLabels,JSON_THROW_ON_ERROR):null,'created_at'=>now(),'updated_at'=>now()]);
            SeatInventory::claim($seats,$id);
            \App\Services\CustomerNotifications::record((object)['id'=>$id,'email'=>$v['email']],'reservation_created');
            return response()->json(['reference'=>$id,'status'=>'pending','amount'=>($price*$v['quantity'])/100,'promoCode'=>$promo['code']??null,'discount'=>(($original-$price)*$v['quantity'])/100,'downloadToken'=>$token,'seatLabels'=>$seatLabels,'seatHoldExpiresAt'=>$expires?->utc()->toIso8601String()],201);
        },3);
    }
    public function cash(Request $r,string $id) {
        $result=DB::transaction(function () use($r,$id) {
            [$e,$o]=$this->orderRow($id,$r->user());
            if(SeatInventory::expireOrder($o))return ['expired'=>true];
            abort_if($o->status!=='pending'||$o->method!=='cash'||$e->status!=='published'||$e->date<$this->today(),409,'Cannot confirm payment.');
            DB::table('orders')->where('id',$id)->update(['status'=>'paid','paid_at'=>now(),'paid_by'=>$r->user()->id,'ticket_email_status'=>config('eventora.ticket_auto_email')?'queued':null,'updated_at'=>now()]);
            $seats=SeatInventory::numbered($e)?DB::table('event_seats')->where('order_id',$id)->orderBy('zone_no')->orderBy('row_no')->orderBy('seat_no')->lockForUpdate()->get():collect();
            if(SeatInventory::numbered($e))abort_unless($seats->count()===(int)$o->quantity,409,'Seat allocation mismatch.');
            for ($i=0;$i<$o->quantity;$i++) DB::table('tickets')->insert(['order_id'=>$id,'code'=>strtoupper(bin2hex(random_bytes(24))),'seat_id'=>$seats->get($i)?->id,'seat_label'=>$seats->get($i)?->label,'created_at'=>now(),'updated_at'=>now()]);
            \App\Services\CustomerNotifications::record($o,'payment_confirmed');
            return ['ok'=>true];
        },3);
        if(isset($result['expired']))return response()->json(['message'=>'Seat hold expired.'],409);
        if(config('eventora.ticket_auto_email'))$this->dispatchTicketEmail($id);
        return $result+['ticketEmailStatus'=>DB::table('orders')->where('id',$id)->value('ticket_email_status')];
    }
    private function dispatchTicketEmail(string $id): void {
        try { \Illuminate\Support\Facades\Bus::dispatch((new SendTicketEmail($id))->onQueue('tickets')); }
        catch (\Throwable $e) {
            DB::table('orders')->where('id',$id)->where('ticket_email_status','queued')->update(['ticket_email_status'=>'failed']);
            \Illuminate\Support\Facades\Log::warning('TIXORA ticket e-mail dispatch failed',['order_id'=>$id,'exception'=>get_class($e)]);
        }
    }
    public function ticketEmail(Request $r,string $id) {
        DB::transaction(function() use($id,$r) {
            [, $order]=$this->orderRow($id,$r->user());
            abort_if($order->status!=='paid'||$order->cancelled_quantity>=$order->quantity,409,'No active paid tickets.');
            abort_if(in_array($order->ticket_email_status,['sending'],true),409,'E-mail already sending.');
            DB::table('orders')->where('id',$id)->update(['ticket_email_status'=>'queued']);
        },3);
        $this->dispatchTicketEmail($id);
        return ['ok'=>true,'ticketEmailStatus'=>DB::table('orders')->where('id',$id)->value('ticket_email_status')];
    }
    public function ticketPdf(Request $r,string $code,TicketPdf $renderer) {
        abort_unless(preg_match('/^[A-F0-9]{48}$/D',$code),404);
        $ticket=EventAccess::tickets($r->user())->where('code',$code)->whereNull('refund_id')->first();abort_unless($ticket,404);
        abort_unless(DB::table('orders')->where('id',$ticket->order_id)->where('status','paid')->exists(),404);
        return response($renderer->render($ticket->order_id,$code),200,[
            'Content-Type'=>'application/pdf','Content-Disposition'=>'inline; filename="TIXORA-billet-'.substr($code,0,12).'.pdf"','Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff'
        ]);
    }
    public function cover(string $name) {
        $location=ImageUploads::location($name);abort_unless($location,404);
        [$disk,$path]=$location;
        $mime=match(pathinfo($name,PATHINFO_EXTENSION)){'png'=>'image/png','webp'=>'image/webp',default=>'image/jpeg'};
        return response(\Illuminate\Support\Facades\Storage::disk($disk)->get($path),200,['Content-Type'=>$mime,'Cache-Control'=>'public, max-age=86400','X-Content-Type-Options'=>'nosniff']);
    }
    public function orderPdf(Request $r,string $id,TicketPdf $renderer) {
        abort_unless(EventAccess::orders($r->user())->where('id',$id)->exists(),404);
        return $this->renderOrderPdf($id,$renderer);
    }
    private function renderOrderPdf(string $id,TicketPdf $renderer) {
        abort_unless(Str::isUuid($id)&&DB::table('orders')->where('id',$id)->where('status','paid')->whereColumn('cancelled_quantity','<','quantity')->exists(),404);
        return response($renderer->render($id),200,['Content-Type'=>'application/pdf','Content-Disposition'=>'attachment; filename="TIXORA-billets.pdf"','Cache-Control'=>'private, no-store','X-Content-Type-Options'=>'nosniff']);
    }
    public function guestPdf(Request $r,string $id,TicketPdf $renderer) {
        $v=$r->validate(['token'=>'required|string|size:64']);
        $o=DB::table('orders')->where('id',$id)->first();
        abort_unless($o&&$o->download_token_hash&&hash_equals($o->download_token_hash,hash('sha256',$v['token'])),404);
        abort_unless($o->status==='paid',409,'Payment not confirmed.');
        return $this->renderOrderPdf($id,$renderer);
    }
    public function cancel(Request $r,string $id) {
        return DB::transaction(function () use($id,$r) {
            [, $o]=$this->orderRow($id,$r->user()); abort_if($o->status!=='pending',409,'Only unpaid reservations can be cancelled.');
            if($o->promo_id!==null) {
                DB::table('promo_codes')->where('id',$o->promo_id)->where('uses','>',0)->decrement('uses',1,['updated_at'=>now()]);
            }
            SeatInventory::releaseOrder($id);
            DB::table('orders')->where('id',$id)->update(['status'=>'cancelled','cancelled_at'=>now(),'updated_at'=>now()]); \App\Services\CustomerNotifications::record($o,'reservation_cancelled'); return ['ok'=>true];
        },3);
    }
    private function staffPasswordValue(Request $r): string {
        $v=$r->validate(['password'=>'required|string|min:12|max:72']);
        abort_unless(strlen($v['password'])>=12 && strlen($v['password'])<=72 && !str_contains($v['password'],chr(0)),422,'Password must be 12–72 bytes.');
        return $v['password'];
    }
    private function createStaffUser($staff,string $password,?string $eventId=null): User {
        abort_if(User::where('email',strtolower($staff->email))->exists(),409,'Email already associated with a login. Use another address; existing accounts cannot be overwritten.');
        $user=new User(['name'=>$staff->name,'email'=>strtolower($staff->email),'password'=>Hash::make($password)]);
        $user->role=$staff->role; $user->scanner_event_id=$eventId; $user->active=(bool)$staff->active; $user->save();
        return $user;
    }
    public function addStaff(Request $r) {
        $r->merge(['email'=>strtolower(trim((string)$r->input('email')))]);
        $v=$r->validate(['name'=>'required|string|max:100','email'=>'required|email|max:255|unique:event_staff,email|unique:users,email','role'=>['required',Rule::in(['manager','scanner','organizer'])],'eventId'=>'nullable|uuid']);
        $password=$this->staffPasswordValue($r);
        return DB::transaction(function () use($v,$password,$r) {
            $eventId=$v['eventId']??null;unset($v['eventId']);
            if($r->user()->role==='organizer')abort_unless($v['role']==='scanner'&&$eventId!==null,403);
            abort_if($eventId!==null&&$v['role']!=='scanner',422,'Only scanners are assigned to an event.');
            if($eventId!==null)$this->eventRow($eventId,$r->user());
            $staff=(object)($v+['active'=>true]); $user=$this->createStaffUser($staff,$password,$eventId);
            DB::table('event_staff')->insert($v+['id'=>(string)Str::uuid(),'user_id'=>$user->id,'active'=>true,'created_at'=>now(),'updated_at'=>now()]);
            return response()->json(['ok'=>true],201);
        },3);
    }
    public function staffPassword(Request $r,string $id) {
        abort_unless(Str::isUuid($id),404); $password=$this->staffPasswordValue($r);
        return DB::transaction(function () use($id,$password,$r) {
            $staff=EventAccess::staff($r->user())->where('id',$id)->lockForUpdate()->first(); abort_unless($staff,404);
            if($staff->user_id===null) {
                $user=$this->createStaffUser($staff,$password);
                DB::table('event_staff')->where('id',$id)->update(['user_id'=>$user->id,'updated_at'=>now()]);
            } else {
                $user=User::whereKey($staff->user_id)->lockForUpdate()->firstOrFail();
                abort_unless(in_array($user->role,['manager','scanner','organizer'],true),409);
                $user->password=Hash::make($password);$user->save();
                $user->tokens()->delete();
            }
            return ['ok'=>true];
        },3);
    }
    public function staffStatus(Request $r,string $id) {
        $v=$r->validate(['active'=>'required|boolean']); abort_unless(Str::isUuid($id),404);
        return DB::transaction(function () use($id,$v,$r) {
            $staff=EventAccess::staff($r->user())->where('id',$id)->lockForUpdate()->first();abort_unless($staff,404);
            if($staff->user_id!==null) {
                $user=User::whereKey($staff->user_id)->lockForUpdate()->firstOrFail();
                abort_unless(in_array($user->role,['manager','scanner','organizer'],true),409);
                $user->active=$v['active'];$user->save();$user->tokens()->delete();
                if($user->role==='organizer'&&!$v['active']){
                    $delegates=DB::table('users')->where('role','scanner')->whereIn('scanner_event_id',EventAccess::events($user)->select('id'))->select('id');
                    DB::table('personal_access_tokens')->where('tokenable_type',$user->getMorphClass())->whereIn('tokenable_id',$delegates)->delete();
                }
            }
            DB::table('event_staff')->where('id',$id)->update($v+['updated_at'=>now()]);
            return ['ok'=>true];
        },3);
    }
    public function checkInHistory(Request $r) {
        $start=now('Africa/Casablanca')->startOfDay()->utc();
        $end=now('Africa/Casablanca')->addDay()->startOfDay()->utc();
        return DB::table('tickets as t')->join('orders as o','o.id','=','t.order_id')->join('events as e','e.id','=','o.event_id')
            ->leftJoin('users as u','u.id','=','t.checked_by')->whereIn('e.id',EventAccess::events($r->user())->select('id'))->where('t.checked_at','>=',$start)->where('t.checked_at','<',$end)
            ->orderByDesc('t.checked_at')->orderByDesc('t.id')->limit(100)
            ->get(['t.id','t.checked_at','o.customer','e.title','u.name as operator'])
            ->map(fn($t)=>['id'=>$t->id,'customer'=>$t->customer,'event'=>json_decode($t->title,true),'operator'=>$t->operator,'checkedAt'=>Carbon::parse($t->checked_at)->utc()->toIso8601String()])->values();
    }
    public function checkIn(Request $r) {
        $v=$r->validate(['code'=>'required|string|max:64']); $code=strtoupper(trim($v['code']));
        if(!preg_match('/^[A-F0-9]{48}$/D',$code))return ['result'=>'invalid'];
        return DB::transaction(function () use($r,$code) {
            $operator=User::whereKey($r->user()->id)->lockForUpdate()->first();
            abort_unless($operator && EventAccess::active($operator) && in_array($operator->role,['admin','manager','scanner','organizer'],true),403);
            $ref=DB::table('tickets')->where('code',$code)->first(); if(!$ref)return ['result'=>'invalid'];
            if(!EventAccess::orders($operator)->where('id',$ref->order_id)->exists())return ['result'=>'invalid'];
            [$e,$o]=$this->orderRow($ref->order_id,$operator);
            // Same event-row lock as offline preparation: no ordinary check-in can
            // race an exclusive offline station for this event.
            abort_if(Schema::hasTable('offline_scan_sessions')&&DB::table('offline_scan_sessions')->where('event_id',$e->id)->whereNull('closed_at')->where('expires_at','>',now())->exists(),409,'Poste hors connexion actif pour cet événement. Utilisez ce poste jusqu’à sa clôture ou expiration.');

            $ticket=DB::table('tickets')->where('id',$ref->id)->lockForUpdate()->first();
            if(!$ticket)return ['result'=>'invalid'];
            if($ticket->refund_id!==null)return ['result'=>'invalid'];
            if($ticket->checked_at!==null)return ['result'=>'used'];
            if($o->status!=='paid'||$e->status!=='published'||$e->date!==$this->today())return ['result'=>'invalid'];
            $checkedAt=now();
            $updated=DB::table('tickets')->where('id',$ticket->id)->whereNull('checked_at')->whereNull('refund_id')->update(['checked_at'=>$checkedAt,'checked_by'=>$r->user()->id,'updated_at'=>$checkedAt]);
            if($updated!==1)return ['result'=>'used'];
            return ['result'=>'valid','customer'=>$o->customer,'seatLabel'=>$ticket->seat_label,'checkedAt'=>$checkedAt->utc()->toIso8601String()];
        },3);
    }
}
