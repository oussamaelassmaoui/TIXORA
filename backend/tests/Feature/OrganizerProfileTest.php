<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

class OrganizerProfileTest extends TestCase {
 use RefreshDatabase;
 private function account(string $role,string $name):User{
  $u=User::create(['name'=>$name,'email'=>$name.'@example.test','password'=>'FixtureOnly123!']);
  $u->role=$role;$u->active=true;$u->save();return $u;
 }
 private function auth(User $u):array{
  $this->app['auth']->forgetGuards();
  return ['Authorization'=>'Bearer '.$u->createToken('fixture')->plainTextToken];
 }
 private function event(User $u,string $status,string $date):string{
  $id=(string)Str::uuid();$t=json_encode(['fr'=>'Test event','ar'=>'فعالية']);
  DB::table('events')->insert(['id'=>$id,'organizer_id'=>$u->id,'title'=>$t,'description'=>$t,'city'=>$t,'venue'=>$t,'category'=>'music','date'=>$date,'price_cents'=>10000,'capacity'=>50,'status'=>$status,'image'=>'/images/music.jpg','created_at'=>now(),'updated_at'=>now()]);
  return $id;
 }
 public function test_private_drafts_public_ownership_and_admin_moderation():void{
  $a=$this->account('admin','admin-v31');$one=$this->account('organizer','one-v31');$two=$this->account('organizer','two-v31');$manager=$this->account('manager','manager-v31');
  $uri='/api/admin/organizer-profiles/'.$one->id;
  $p=['name'=>'Studio public','slug'=>'studio-public','published'=>false,'description'=>'Description','website'=>'https://example.test','contactEmail'=>'contact@example.test'];
  $this->getJson('/api/admin/organizer-profiles',$this->auth($manager))->assertForbidden();
  $this->getJson('/api/admin/organizer-profiles',$this->auth($one))->assertOk()->assertJsonCount(1);
  $this->putJson($uri,$p,$this->auth($two))->assertNotFound();
  $this->putJson($uri,$p+['verified'=>true],$this->auth($one))->assertForbidden();
  $this->putJson($uri,array_replace($p,['website'=>'javascript:alert(1)']),$this->auth($one))->assertUnprocessable();
  $this->putJson($uri,$p,$this->auth($one))->assertOk();
  $this->getJson('/api/organizers/studio-public')->assertNotFound();
  $p['published']=true;
  $this->putJson($uri,$p,$this->auth($one))->assertOk();
  $this->putJson('/api/admin/organizer-profiles/'.$two->id,$p,$this->auth($two))->assertUnprocessable();
  $this->putJson($uri,array_replace($p,['slug'=>'changed-slug']),$this->auth($one))->assertUnprocessable();
  $today=now('Africa/Casablanca')->toDateString();$past=now('Africa/Casablanca')->subDay()->toDateString();
  $current=$this->event($one,'published',$today);$history=$this->event($one,'published',$past);$draft=$this->event($one,'draft',$today);$other=$this->event($two,'published',$today);
  $this->getJson('/api/organizers')->assertOk()->assertJsonCount(1)->assertJsonPath('0.total',2)->assertJsonPath('0.upcoming',1)->assertJsonMissingPath('0.user_id');
  $this->getJson('/api/organizers/studio-public')->assertOk()->assertJsonPath('profile.name','Studio public')->assertJsonMissingPath('profile.user_id')->assertJsonCount(1,'past')->assertJsonPath('past.0.id',$history);
  $events=collect($this->getJson('/api/events')->assertOk()->json());
  $this->assertSame('studio-public',$events->firstWhere('id',$current)['organizerProfile']['slug']);
  $this->assertArrayNotHasKey('organizer_id',$events->firstWhere('id',$current));$this->assertArrayNotHasKey('organizerProfile',$events->firstWhere('id',$other));$this->assertNull($events->firstWhere('id',$draft));
  $this->putJson($uri,$p+['verified'=>true,'adminHidden'=>true],$this->auth($a))->assertOk();
  $this->getJson('/api/organizers/studio-public')->assertNotFound();
  $this->putJson($uri,$p,$this->auth($one))->assertOk()->assertJsonPath('profile.adminHidden',true);
  $this->putJson($uri,$p+['verified'=>true,'adminHidden'=>false],$this->auth($a))->assertOk();
  $this->getJson('/api/organizers/studio-public')->assertOk()->assertJsonPath('profile.verified',true);
  $one->active=false;$one->save();
  $this->getJson('/api/organizers/studio-public')->assertNotFound();
  $this->assertArrayNotHasKey('organizerProfile',collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$current));
 }
}
