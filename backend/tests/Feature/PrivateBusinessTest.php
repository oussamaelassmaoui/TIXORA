<?php
namespace Tests\Feature;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;
class PrivateBusinessTest extends TestCase {
 use RefreshDatabase;
 private function staff(string $role): User {$u=User::create(['name'=>$role,'email'=>Str::random(8).'@example.test','password'=>'Testing123456!']);$u->role=$role;$u->active=true;$u->save();return $u;}
 public function test_business_rsvp_accounting_and_capacity():void {
  $admin=$this->staff('admin');Sanctum::actingAs($admin);
  $id=$this->postJson('/api/admin/private-events',['title'=>'Private test','client'=>'Test client','category'=>'Mariage','date'=>now('Africa/Casablanca')->addDay()->toDateString(),'time'=>'19:00','venue'=>'Salle','capacity'=>5,'price_cents'=>10000,'release_percent'=>50])->assertCreated()->json('id');
  $base='/api/admin/private-events/'.$id;$b='/api/admin/private-business/'.$id;
  $this->postJson($base.'/payment',['amount_cents'=>5000,'method'=>'cash','reference'=>'R1'])->assertOk()->assertJsonPath('unlocked',true);
  $this->postJson($base.'/guests',['guests'=>[['name'=>'Test A','places'=>2],['name'=>'Test B','places'=>3]]])->assertOk();
  $this->postJson($base.'/issue')->assertOk()->assertJsonPath('issued',2);
  $g=DB::table('private_guests')->where('name','Test A')->first();$g2=DB::table('private_guests')->where('name','Test B')->first();
  $this->postJson($b.'/tables',['name'=>'T01','capacity'=>3,'x'=>25,'y'=>25])->assertOk();
  $table=DB::table('private_tables')->value('id');
  $this->postJson($b.'/seat/'.$g->id,['table_id'=>$table])->assertOk();
  $this->postJson($b.'/seat/'.$g2->id,['table_id'=>$table])->assertUnprocessable();
  $token=$this->postJson($b.'/rsvp/'.$g->id)->assertOk()->json('token');
  $this->postJson('/api/private-rsvp',['token'=>$token,'response'=>'confirmed'])->assertOk()->assertJsonPath('response','confirmed')->assertJsonMissingPath('code');
  $this->getJson($b)->assertOk()->assertJsonPath('confirmed',2);
  $this->postJson($b.'/rsvp/'.$g->id)->assertOk();
  $this->postJson('/api/private-rsvp',['token'=>$token])->assertNotFound();
  $this->postJson($b.'/expenses',['label'=>'Traiteur','amount_cents'=>1200,'paid'=>true])->assertOk();
  $this->getJson($b)->assertOk()->assertJsonPath('spent_cents',1200);
  $p=DB::table('private_payments')->value('id');
  $this->postJson($b.'/documents',['kind'=>'receipt','payment_id'=>$p])->assertOk();
  $this->postJson($b.'/tasks',['label'=>'Accueil'])->assertOk();
  $task=DB::table('private_tasks')->value('id');$this->postJson($b.'/tasks/'.$task,['done'=>true])->assertOk();
  Sanctum::actingAs($this->staff('manager'));$this->postJson($b.'/payments/'.$p.'/void',['reason'=>'Erreur'])->assertForbidden();
  Sanctum::actingAs($admin);$this->postJson($b.'/payments/'.$p.'/void',['reason'=>'Erreur'])->assertOk()->assertJsonPath('paid_cents',0);
  $this->getJson($base)->assertOk()->assertJsonPath('event.unlocked',false);
  $this->assertDatabaseHas('private_guests',['id'=>$g->id,'code'=>$g->code]);
  $this->postJson($base.'/payment',['amount_cents'=>5000,'method'=>'cash','reference'=>'R1'])->assertConflict();
  $this->postJson($base.'/payment',['amount_cents'=>5000,'method'=>'cash','reference'=>'R2'])->assertOk()->assertJsonPath('unlocked',true);
  Sanctum::actingAs($this->staff('scanner'));$this->getJson($b)->assertForbidden();
 }
}
