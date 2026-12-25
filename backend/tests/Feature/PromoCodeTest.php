<?php
namespace Tests\Feature;

use App\Models\User;
use App\Services\PromoPricing;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Tests\TestCase;

class PromoCodeTest extends TestCase
{
    use RefreshDatabase;
    public function test_integer_price_math(): void {
        $this->assertSame(3005,PromoPricing::discount(15025,'percent',20));
        $this->assertSame(1,PromoPricing::discount(1,'percent',50));
        $this->assertSame(15025,PromoPricing::discount(15025,'fixed',20000));
        $this->assertSame(15025,PromoPricing::discount(15025,'percent',100));
    }
    private function token(string $role): array {
        $u=User::create(['name'=>'Promo Test','email'=>$role.'@example.test','password'=>Hash::make('LocalTestPass123!')]);
        $u->role=$role;$u->save();
        return ['Authorization'=>'Bearer '.$u->createToken('test')->plainTextToken];
    }
    private function event(array $h): array {
        $id=$this->postJson('/api/admin/events',[
            'title'=>['fr'=>'Concert test','ar'=>'اختبار'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],
            'venue'=>['fr'=>'Test','ar'=>'اختبار'],'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),
            'price'=>100,'capacity'=>20,'status'=>'published','ticket_categories'=>[
                ['id'=>'standard','fr'=>'Standard','ar'=>'عادي','price'=>100],
                ['id'=>'vip','fr'=>'VIP','ar'=>'مميز','price'=>300],
            ],
        ],$h)->assertCreated()->json('id');
        $record=collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$id);
        return [$id,$record['ticket_categories'][0]['id'],$record['ticket_categories'][1]['id']];
    }
    public function test_promo_scope_quota_cancellation_paid_price_and_admin_access(): void {
        Queue::fake();
        $this->withoutMiddleware(\Illuminate\Routing\Middleware\ThrottleRequests::class);
        $admin=$this->token('admin');$manager=$this->token('manager');
        [$event,$standard,$vip]=$this->event($admin);
        [$other,,$otherVip]=$this->event($admin);
        $promo=['code'=>'tixora20','type'=>'percent','value'=>20,'eventId'=>$event,'categoryId'=>$vip,'maxUses'=>1,'expiresOn'=>now('Africa/Casablanca')->toDateString()];
        $this->postJson('/api/admin/promos',$promo)->assertUnauthorized();
        $this->postJson('/api/admin/promos',$promo,$manager)->assertForbidden();
        $id=$this->postJson('/api/admin/promos',$promo,$admin)->assertCreated()->json('id');
        $this->postJson('/api/admin/promos',$promo,$admin)->assertStatus(422);
        $q=['eventId'=>$event,'categoryId'=>$vip,'quantity'=>2,'promoCode'=>' tixora20 '];
        $this->postJson('/api/promo/quote',array_replace($q,['categoryId'=>$standard]))->assertStatus(422);
        $this->postJson('/api/promo/quote',array_replace($q,['eventId'=>$other,'categoryId'=>$otherVip]))->assertStatus(422);
        $this->postJson('/api/promo/quote',$q)->assertOk()->assertJsonPath('subtotalCents',60000)->assertJsonPath('discountCents',12000)->assertJsonPath('totalCents',48000);
        $this->assertDatabaseHas('promo_codes',['id'=>$id,'uses'=>0]);
        $payload=$q+['customer'=>'Test','email'=>'client@example.test','expectedTotalCents'=>48000];
        $this->postJson('/api/orders',array_replace($payload,['expectedTotalCents'=>1]))->assertStatus(409);
        $this->assertDatabaseHas('promo_codes',['id'=>$id,'uses'=>0]);
        $ref=$this->postJson('/api/orders',$payload)->assertCreated()->assertJsonPath('amount',480)->assertJsonPath('discount',120)->json('reference');
        $this->assertDatabaseHas('orders',['id'=>$ref,'unit_price_cents'=>24000,'original_unit_price_cents'=>30000,'promo_code'=>'TIXORA20']);
        $this->postJson('/api/orders',$payload)->assertStatus(422);
        $this->postJson('/api/admin/orders/'.$ref.'/cancel',[],$admin)->assertOk();
        $this->assertDatabaseHas('promo_codes',['id'=>$id,'uses'=>0]);
        $ref=$this->postJson('/api/orders',$payload)->assertCreated()->json('reference');
        $this->patchJson('/api/admin/promos/'.$id,['active'=>false],$admin)->assertOk();
        $this->postJson('/api/promo/quote',$q)->assertStatus(422);
        $this->postJson('/api/admin/orders/'.$ref.'/cash',[],$admin)->assertOk();
        $this->assertDatabaseHas('orders',['id'=>$ref,'status'=>'paid','unit_price_cents'=>24000]);
        $data=$this->getJson('/api/admin/data',$admin)->assertOk();
        $data->assertJsonPath('promos.0.paidCount',1)->assertJsonPath('promos.0.revenue',480)->assertJsonPath('promos.0.discount',120);
        $this->getJson('/api/admin/data',$manager)->assertOk()->assertJsonCount(0,'promos');
        $fixed=['code'=>'FIXED','type'=>'fixed','value'=>500,'maxUses'=>10];
        $this->postJson('/api/admin/promos',$fixed,$admin)->assertCreated();
        $this->postJson('/api/promo/quote',array_replace($q,['promoCode'=>'FIXED']))->assertOk()->assertJsonPath('totalCents',0);
        DB::table('promo_codes')->where('code','FIXED')->update(['expires_on'=>now('Africa/Casablanca')->subDay()->toDateString()]);
        $this->postJson('/api/promo/quote',array_replace($q,['promoCode'=>'FIXED']))->assertStatus(422);
        $regular=collect($payload)->except(['promoCode','expectedTotalCents'])->all();
        $this->postJson('/api/orders',$regular)->assertCreated()->assertJsonPath('amount',600);
    }
}
