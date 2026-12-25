<?php
namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class EventCategoryTest extends TestCase
{
    use RefreshDatabase;
    private function headers(string $role): array {
        $u=User::create(['name'=>'Test','email'=>$role.'@example.test','password'=>Hash::make('LocalTestPass123!')]);
        $u->role=$role;$u->save();
        return ['Authorization'=>'Bearer '.$this->postJson('/api/login',['email'=>$u->email,'password'=>'LocalTestPass123!'])->assertOk()->json('token')];
    }
    public function test_catalog_crud_archive_and_existing_event_preservation(): void {
        $admin=$this->headers('admin'); $manager=$this->headers('manager');
        $this->getJson('/api/event-categories')->assertOk()->assertJsonCount(8);
        $payload=['fr'=>'Cinéma','ar'=>'سينما','icon'=>'art','color'=>'pink','position'=>0];
        $this->postJson('/api/admin/event-categories',$payload)->assertUnauthorized();
        $this->postJson('/api/admin/event-categories',$payload,$manager)->assertForbidden();
        $this->postJson('/api/admin/event-categories',array_replace($payload,['icon'=>'invalid']),$admin)->assertUnprocessable();
        $id=$this->postJson('/api/admin/event-categories',$payload,$admin)->assertCreated()->json('id');
        $this->getJson('/api/event-categories')->assertOk()->assertJsonPath('0.id',$id);
        $this->postJson('/api/admin/event-categories',$payload,$admin)->assertUnprocessable();
        $event=['title'=>['fr'=>'Film','ar'=>'فيلم'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],'venue'=>['fr'=>'Salle','ar'=>'قاعة'],'category'=>$id,'date'=>now('Africa/Casablanca')->addDay()->toDateString(),'price'=>100,'capacity'=>5,'status'=>'published'];
        $eventId=$this->postJson('/api/admin/events',$event,$manager)->assertCreated()->json('id');
        $this->putJson('/api/admin/event-categories/'.$id,array_replace($payload,['fr'=>'Cinéma et films']),$admin)->assertOk();
        $public=fn()=>collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$eventId);
        $this->assertSame('Cinéma et films',$public()['category_label']['fr']);
        $this->patchJson('/api/admin/event-categories/'.$id.'/status',['active'=>false],$manager)->assertForbidden();
        $this->patchJson('/api/admin/event-categories/'.$id.'/status',['active'=>false],$admin)->assertOk();
        $this->assertFalse(collect($this->getJson('/api/event-categories')->assertOk()->json())->contains('id',$id));
        $this->assertSame('Cinéma et films',$public()['category_label']['fr']);
        $this->postJson('/api/admin/events',$event,$admin)->assertUnprocessable();
        $this->putJson('/api/admin/events/'.$eventId,$event,$manager)->assertOk();
        $this->postJson('/api/orders',['eventId'=>$eventId,'customer'=>'Test','email'=>'buyer@example.test','quantity'=>1])->assertCreated();
        $this->patchJson('/api/admin/event-categories/'.$id.'/status',['active'=>true],$admin)->assertOk();
        $this->assertTrue(collect($this->getJson('/api/event-categories')->assertOk()->json())->contains('id',$id));
    }
}
