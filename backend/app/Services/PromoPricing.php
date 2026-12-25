<?php
namespace App\Services;

use Illuminate\Support\Facades\DB;

class PromoPricing
{
    public static function normalize(string $code): string { return strtoupper(trim($code)); }

    // Integer cents, half-up rounding, never a negative price.
    public static function discount(int $price,string $type,int $value): int {
        return min($price, $type==='percent' ? intdiv($price*$value+50,100) : $value);
    }

    public static function quote(string $code,object $event,?array $category,int $price,int $quantity,bool $lock=false): array {
        abort_unless(preg_match('/^[A-Z0-9][A-Z0-9_-]{2,31}$/D',self::normalize($code)),422,'PROMO_UNAVAILABLE');
        $query=DB::table('promo_codes')->where('code',self::normalize($code));
        $promo=($lock?$query->lockForUpdate():$query)->first();
        abort_unless($promo && $promo->active
            && (!$promo->expires_on||$promo->expires_on>=now('Africa/Casablanca')->toDateString())
            && ($promo->max_uses===null||(int)$promo->uses<(int)$promo->max_uses)
            && ($promo->event_id===null||$promo->event_id===$event->id)
            && ($promo->category_id===null||$promo->category_id===($category['id']??null)),422,'PROMO_UNAVAILABLE');
        $discount=self::discount($price,$promo->type,(int)$promo->value);
        abort_if($discount<=0,422,'PROMO_UNAVAILABLE');
        return ['id'=>$promo->id,'code'=>$promo->code,'subtotalCents'=>$price*$quantity,
            'discountCents'=>$discount*$quantity,'totalCents'=>($price-$discount)*$quantity,'unitCents'=>$price-$discount];
    }
}
