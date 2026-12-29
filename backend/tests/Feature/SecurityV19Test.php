<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class SecurityV19Test extends TestCase {
    use RefreshDatabase;
    private const SECRET='GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    private function admin(): User {
        config(['app.key'=>'base64:'.base64_encode(str_repeat('x',32))]);
        $u=User::create(['name'=>'Admin','email'=>'v19@example.test','password'=>'TestPass12345!']);
        $u->role='admin';$u->active=true;$u->save();return $u;
    }
    private function auth(string $token): array {
        $this->app['auth']->forgetGuards();return ['Authorization'=>'Bearer '.$token];
    }
    public function test_previous_totp_enrollment_and_configuration_no_longer_block_admin(): void {
        $u=$this->admin();
        // Even an old encrypted enrollment and cached setting do not require an OTP in V20.2.
        $u->admin_totp_secret=self::SECRET;$u->save();
        config(['eventora.admin_totp_required'=>true]);
        $payload=['email'=>$u->email,'password'=>'TestPass12345!'];
        $this->postJson('/api/login',array_replace($payload,['password'=>'wrong-password']))->assertUnauthorized();
        $token=$this->postJson('/api/login',$payload)->assertOk()->assertJsonMissingPath('requiresOtp')->json('token');
        $this->getJson('/api/admin/me',$this->auth($token))->assertOk()->assertJsonPath('role','admin');
        $this->getJson('/api/admin/security',$this->auth($token))->assertOk()->assertJsonStructure(['logs'])->assertJsonMissingPath('totpEnabled');
        $this->assertDatabaseHas('tixora_security_audit',['actor_id'=>$u->id,'action'=>'login.success','status'=>200]);
        $this->assertDatabaseHas('tixora_security_audit',['actor_id'=>$u->id,'action'=>'login.failed','status'=>401]);
        $u->active=false;$u->save();
        $this->getJson('/api/admin/me',$this->auth($token))->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/login',$payload)->assertUnauthorized();
    }
    public function test_scanner_permissions_remain_restricted(): void {
        $u=$this->admin();$u->role='scanner';$u->save();
        $token=$this->postJson('/api/login',['email'=>$u->email,'password'=>'TestPass12345!'])->assertOk()->json('token');
        $this->getJson('/api/admin/security',$this->auth($token))->assertForbidden();
        $this->postJson('/api/admin/check-in',['code'=>'invalid'],$this->auth($token))->assertOk()->assertJsonPath('result','invalid');
    }
    public function test_reservation_retry_does_not_allocate_twice(): void {
        $this->admin();
        $event=(string)Str::uuid();$title=json_encode(['fr'=>'Test','ar'=>'Test']);
        DB::table('events')->insert(['id'=>$event,'title'=>$title,'description'=>$title,'city'=>$title,'venue'=>$title,'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),'price_cents'=>10000,'capacity'=>1,'status'=>'published','image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now()]);
        $payload=['eventId'=>$event,'customer'=>'Test','email'=>'customer@example.test','quantity'=>1,'requestId'=>bin2hex(random_bytes(32))];
        // Catalogue polling must not consume the reservation-specific quota.
        for($i=0;$i<12;$i++){
            $this->getJson('/api/events')->assertOk();
            $this->getJson('/api/event-categories')->assertOk();
        }
        $first=$this->postJson('/api/orders',$payload)->assertCreated()->json();
        $this->postJson('/api/orders',$payload)->assertOk()->assertJsonPath('reference',$first['reference'])->assertJsonPath('downloadToken',$first['downloadToken']);
        $this->postJson('/api/orders',array_replace($payload,['customer'=>'Different']))->assertStatus(409);
        $this->assertDatabaseCount('orders',1);
        $this->postJson('/api/orders',array_replace($payload,['requestId'=>bin2hex(random_bytes(32))]))->assertStatus(409);
        for($i=0;$i<4;$i++)$this->postJson('/api/orders',$payload)->assertOk()->assertJsonPath('reference',$first['reference']);
        $this->postJson('/api/orders',$payload)->assertStatus(429)->assertHeader('Retry-After');
        $this->assertDatabaseCount('orders',1);
    }
}
