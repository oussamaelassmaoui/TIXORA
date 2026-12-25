<?php
namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Str;
use Tests\TestCase;

class StaffAccessTest extends TestCase
{
    use RefreshDatabase;

    private function loginAs(string $email,string $password): array {
        $this->app['auth']->forgetGuards();
        $token=$this->postJson('/api/login',['email'=>$email,'password'=>$password])->assertOk()->json('token');
        $this->app['auth']->forgetGuards();
        return ['Authorization'=>'Bearer '.$token];
    }

    private function admin(): array {
        $u=User::create(['name'=>'Admin','email'=>'admin@example.test','password'=>'AdminTest123!']);
        $u->role='admin';$u->active=true;$u->save();
        return $this->loginAs($u->email,'AdminTest123!');
    }

    public function test_legacy_scanner_activation_permissions_and_revocation(): void {
        Queue::fake();
        $admin=$this->admin();
        $id=(string)Str::uuid();
        DB::table('event_staff')->insert(['id'=>$id,'name'=>'Scanner Test','email'=>'scanner@example.test','role'=>'scanner','active'=>true,'created_at'=>now(),'updated_at'=>now()]);
        $this->getJson('/api/admin/data',$admin)->assertOk()->assertJsonPath('staff.0.accountReady',false);
        $this->postJson('/api/admin/staff/'.$id.'/password',['password'=>'ScannerTest123!'],$admin)->assertOk();
        $staff=DB::table('event_staff')->where('id',$id)->first();
        $user=User::findOrFail($staff->user_id);
        $this->assertTrue(Hash::check('ScannerTest123!',$user->password));
        $this->assertSame('scanner',$user->role);
        // Fixture: one paid ticket for an event today.
        $event=(string)Str::uuid();$order=(string)Str::uuid();$code=strtoupper(bin2hex(random_bytes(24)));
        $title=json_encode(['fr'=>'Test','ar'=>'اختبار']);
        DB::table('events')->insert(['id'=>$event,'title'=>$title,'description'=>$title,'city'=>$title,'venue'=>$title,'category'=>'music','date'=>now('Africa/Casablanca')->toDateString(),'price_cents'=>10000,'capacity'=>10,'status'=>'published','image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now()]);
        DB::table('orders')->insert(['id'=>$order,'event_id'=>$event,'customer'=>'Test Client','email'=>'client@example.test','quantity'=>1,'unit_price_cents'=>10000,'method'=>'cash','status'=>'paid','paid_at'=>now(),'created_at'=>now(),'updated_at'=>now()]);
        DB::table('tickets')->insert(['order_id'=>$order,'code'=>$code,'created_at'=>now(),'updated_at'=>now()]);
        $scanner=$this->loginAs($user->email,'ScannerTest123!');
        $this->getJson('/api/admin/me',$scanner)->assertOk()->assertJsonPath('role','scanner');
        $this->getJson('/api/admin/data',$scanner)->assertForbidden();
        $this->getJson('/api/admin/orders/'.$order.'/pdf',$scanner)->assertForbidden();
        $this->getJson('/api/admin/tickets/'.$code.'/pdf',$scanner)->assertForbidden();
        $this->postJson('/api/admin/orders/'.$order.'/cash',[],$scanner)->assertForbidden();
        $this->postJson('/api/admin/staff',[],$scanner)->assertForbidden();
        $this->postJson('/api/admin/check-in',['code'=>$code],$scanner)->assertOk()->assertJsonPath('result','valid');
        $this->postJson('/api/admin/check-in',['code'=>$code],$scanner)->assertOk()->assertJsonPath('result','used');
        $this->assertDatabaseHas('tickets',['code'=>$code,'checked_by'=>$user->id]);
        $this->getJson('/api/admin/check-ins',$scanner)->assertOk()->assertJsonPath('0.operator','Scanner Test')->assertJsonMissingPath('0.code')->assertJsonMissingPath('0.email');
        $this->app['auth']->forgetGuards();
        $this->patchJson('/api/admin/staff/'.$id,['active'=>false],$admin)->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/me',$scanner)->assertUnauthorized();
        $this->postJson('/api/login',['email'=>$user->email,'password'=>'ScannerTest123!'])->assertUnauthorized();
    }

    public function test_manager_can_manage_but_cannot_create_or_modify_staff(): void {
        $admin=$this->admin();
        $this->postJson('/api/admin/staff',['name'=>'Manager Test','email'=>'manager@example.test','role'=>'manager','password'=>'ManagerTest123!'],$admin)->assertCreated();
        $id=DB::table('event_staff')->value('id');
        $manager=$this->loginAs('manager@example.test','ManagerTest123!');
        $this->getJson('/api/admin/data',$manager)->assertOk()->assertJsonCount(0,'staff');
        $this->postJson('/api/admin/staff',[],$manager)->assertForbidden();
        $this->patchJson('/api/admin/staff/'.$id,['active'=>false],$manager)->assertForbidden();
        $this->postJson('/api/admin/staff/'.$id.'/password',['password'=>'Changed123456!'],$manager)->assertForbidden();
        $this->app['auth']->forgetGuards();
        $this->postJson('/api/admin/staff/'.$id.'/password',['password'=>'Changed123456!'],$admin)->assertOk();
        $this->app['auth']->forgetGuards();
        $this->getJson('/api/admin/me',$manager)->assertUnauthorized();
    }
}
