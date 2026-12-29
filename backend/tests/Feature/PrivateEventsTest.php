<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PrivateEventsTest extends TestCase {
 use RefreshDatabase;
 private function staff(string $role): User {
  $u=User::create(['name'=>$role,'email'=>$role.Str::random(6).'@example.test','password'=>'Testing123456!']);$u->role=$role;$u->active=true;$u->save();return $u;
 }
 public function test_private_workflow_payment_and_partial_access(): void {
  $admin=$this->staff('admin');$scanner=$this->staff('scanner');$other=$this->staff('scanner');
  $this->getJson('/api/admin/private-events')->assertUnauthorized();
  Sanctum::actingAs($admin);
  $id=$this->postJson('/api/admin/private-events',['title'=>'Private test','client'=>'Client','category'=>'Mariage','date'=>now('Africa/Casablanca')->toDateString(),'time'=>'19:00','venue'=>'Salle','capacity'=>5,'price_cents'=>10000,'release_percent'=>100])->assertCreated()->json('id');
  $base='/api/admin/private-events/'.$id;
  $this->post($base.'/sheet',['file'=>UploadedFile::fake()->createWithContent('guests.csv',"Nom;Personnes\nFamille;4\n")],['Accept'=>'application/json'])->assertOk()->assertJsonPath('rows.0.1','4');
  $guests=['guests'=>[['name'=>'Famille','places'=>4]]];
  $this->postJson($base.'/guests',$guests)->assertOk()->assertJsonPath('added',1);
  $this->postJson($base.'/guests',$guests)->assertOk()->assertJsonPath('skipped',1);
  $this->postJson($base.'/guests',['guests'=>[['name'=>'Autre','places'=>2]]])->assertUnprocessable();
  $this->postJson($base.'/issue')->assertConflict();$this->assertNull(DB::table('private_guests')->value('code'));
  $this->postJson($base.'/payment',['amount_cents'=>5000,'method'=>'cash','reference'=>'R1'])->assertOk()->assertJsonPath('unlocked',false);
  $this->postJson($base.'/payment',['amount_cents'=>5000,'method'=>'cash','reference'=>'R1'])->assertOk()->assertJsonPath('paid_cents',5000);
  $this->postJson($base.'/issue')->assertConflict();
  $this->postJson($base.'/payment',['amount_cents'=>5000,'method'=>'transfer','reference'=>'R2'])->assertOk()->assertJsonPath('unlocked',true);
  $this->postJson($base.'/issue')->assertOk()->assertJsonPath('issued',1);
  $g=DB::table('private_guests')->first();$code='P-'.$g->code;
  $this->postJson($base.'/issue')->assertOk()->assertJsonPath('issued',0);
  $this->getJson($base)->assertOk()->assertJsonMissingPath('guests.0.code');
  $this->putJson($base.'/guests/'.$g->id,['name'=>'Famille modifiée','places'=>4])->assertOk();
  $this->assertDatabaseHas('private_guests',['id'=>$g->id,'code'=>$g->code]);
  $this->postJson($base.'/assign',['users'=>[$scanner->id]])->assertOk();
  $this->getJson('/api/events')->assertOk()->assertJsonMissing(['id'=>$id]);
  $scan='/api/admin/private-scan/'.$id;
  Sanctum::actingAs($other);$this->postJson($scan,['code'=>$code,'quantity'=>0,'operation'=>(string)Str::uuid()])->assertNotFound();
  Sanctum::actingAs($scanner);$this->getJson($base)->assertForbidden();
  $this->postJson($scan,['code'=>$code,'quantity'=>0,'operation'=>(string)Str::uuid()])->assertOk()->assertJsonPath('remaining',4);
  $op=(string)Str::uuid();$payload=['code'=>$code,'quantity'=>2,'operation'=>$op];
  $this->postJson($scan,$payload)->assertOk()->assertJsonPath('remaining',2);
  $this->postJson($scan,$payload)->assertOk()->assertJsonPath('remaining',2);
  $this->postJson($scan,['code'=>$code,'quantity'=>3,'operation'=>(string)Str::uuid()])->assertConflict();
  $this->postJson($scan,['code'=>$code,'quantity'=>2,'operation'=>(string)Str::uuid()])->assertOk()->assertJsonPath('remaining',0);
  Sanctum::actingAs($admin);
  $this->getJson($base)->assertOk()->assertJsonPath('event.phase','in_progress');
  $this->postJson($base.'/status',['status'=>'completed'])->assertOk();
  $this->getJson($base)->assertOk()->assertJsonPath('can_reopen',true)->assertJsonPath('event.phase','completed')->assertJsonPath('event.unlocked',false);
  Sanctum::actingAs($scanner);
  $this->postJson($base.'/reopen')->assertForbidden();
  $this->postJson($scan,['code'=>$code,'quantity'=>0,'operation'=>(string)Str::uuid()])->assertConflict();
  Sanctum::actingAs($this->staff('manager'));
  $this->getJson($base)->assertOk()->assertJsonPath('can_reopen',false);
  $this->postJson($base.'/reopen')->assertForbidden();
  Sanctum::actingAs($admin);
  $this->postJson($base.'/reopen')->assertOk()->assertJsonPath('unlocked',true)->assertJsonPath('paid_cents',10000)->assertJsonPath('entered',4);
  $this->assertDatabaseHas('private_guests',['id'=>$g->id,'code'=>$g->code,'entered'=>4]);
  $this->postJson($base.'/reopen')->assertConflict();
  $this->postJson($base.'/status',['status'=>'completed'])->assertOk();
  DB::table('private_events')->where('id',$id)->update(['date'=>now('Africa/Casablanca')->subDay()->toDateString()]);
  $this->postJson($base.'/reopen')->assertConflict();
  DB::table('private_events')->where('id',$id)->update(['date'=>now('Africa/Casablanca')->toDateString()]);
  $this->postJson($base.'/reopen')->assertOk();
  $this->postJson($base.'/status',['status'=>'cancelled'])->assertOk();
  $this->postJson($base.'/reopen')->assertConflict();
  Sanctum::actingAs($scanner);$this->postJson($scan,['code'=>$code,'quantity'=>0,'operation'=>(string)Str::uuid()])->assertConflict();
 }
}
