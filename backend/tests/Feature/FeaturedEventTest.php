<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class FeaturedEventTest extends TestCase
{
    use RefreshDatabase;

    public function test_featured_setting_is_saved_and_public_events_remain_filtered(): void
    {
        $admin=User::create(['name'=>'Test','email'=>'featured@example.test','password'=>Hash::make('LocalTestPass123!')]);
        $admin->role='admin'; $admin->save();
        $token=$this->postJson('/api/login',['email'=>$admin->email,'password'=>'LocalTestPass123!'])->assertOk()->json('token');
        $headers=['Authorization'=>'Bearer '.$token];
        $payload=[
            'title'=>['fr'=>'Concert test','ar'=>'حفل تجريبي'],
            'description'=>['fr'=>'','ar'=>''],
            'city'=>['fr'=>'Rabat','ar'=>'الرباط'],
            'venue'=>['fr'=>'Salle','ar'=>'قاعة'],
            'category'=>'music','date'=>now('Africa/Casablanca')->addDay()->toDateString(),
            'price'=>100,'capacity'=>20,'status'=>'published',
        ];
        $this->postJson('/api/admin/events',$payload)->assertUnauthorized();
        $this->postJson('/api/admin/events',$payload+['is_featured'=>'invalid'],$headers)->assertUnprocessable();
        $id=$this->postJson('/api/admin/events',$payload,$headers)->assertCreated()->json('id');
        $public=fn()=>collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$id);
        $this->assertFalse($public()['is_featured']);
        $this->putJson('/api/admin/events/'.$id,$payload+['is_featured'=>true],$headers)->assertOk();
        $this->assertTrue($public()['is_featured']);
        $this->assertSame(20,$public()['remaining']);
        // Older clients may omit the flag; the existing setting must survive.
        $this->putJson('/api/admin/events/'.$id,$payload,$headers)->assertOk();
        $this->assertTrue($public()['is_featured']);
        $draft=$this->postJson('/api/admin/events',array_replace($payload,['status'=>'draft','is_featured'=>true]),$headers)->assertCreated()->json('id');
        $past=$this->postJson('/api/admin/events',array_replace($payload,['date'=>now('Africa/Casablanca')->subDay()->toDateString(),'is_featured'=>true]),$headers)->assertCreated()->json('id');
        $publicIds=collect($this->getJson('/api/events')->assertOk()->json())->pluck('id');
        $this->assertFalse($publicIds->contains($draft));
        $this->assertFalse($publicIds->contains($past));
        $this->putJson('/api/admin/events/'.$id,$payload+['is_featured'=>false],$headers)->assertOk();
        $this->assertFalse($public()['is_featured']);
        $this->patchJson('/api/admin/events/'.$id.'/status',['status'=>'archived'],$headers)->assertOk();
        $this->assertNull($public());
    }
}
