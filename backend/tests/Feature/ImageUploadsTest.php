<?php
namespace Tests\Feature;
use App\Models\User;
use App\Services\ImageUploads;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class ImageUploadsTest extends TestCase {
    use RefreshDatabase;
    private const PNG='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
    private const WEBP='UklGRjgAAABXRUJQVlA4ICwAAACQAQCdASoBAAEAAUAmJaACdLoAA5gA/vWJH/6gz/yDP/IM/VS/amCSMnIAAA==';
    private const WIDE='iVBORw0KGgoAAAANSUhEUgAAB4EAAAABCAIAAABfSU9cAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAOUlEQVRYhe3YMQ0AAAzDsGEZtqIryqHYZykIfGayFQECBAgQIECAAAECBAgQIECAAAECBAgQyMMuPhiZ6akQN+ldAAAAAElFTkSuQmCC';
    private function user(string $role): User {
        $u=User::factory()->create();$u->role=$role;$u->active=true;$u->save();return $u;
    }
    private function headers(User $u): array {
        $this->app['auth']->forgetGuards();
        return ['Accept'=>'application/json','Authorization'=>'Bearer '.$u->createToken('test')->plainTextToken];
    }
    private function image(): UploadedFile {return UploadedFile::fake()->createWithContent('image.png',base64_decode(self::PNG));}
    private function payload(): array {return ['title'=>['fr'=>'Concert','ar'=>'حفل'],'description'=>['fr'=>'','ar'=>''],'city'=>['fr'=>'Rabat','ar'=>'الرباط'],'venue'=>['fr'=>'Salle','ar'=>'قاعة'],'category'=>'music','date'=>now('Africa/Casablanca')->addDay()->toDateString(),'price'=>100,'capacity'=>20,'status'=>'draft'];}
    private function upload(string $uri,array $metadata,array $files,array $headers) {
        return $this->post($uri,['metadata'=>json_encode($metadata,JSON_UNESCAPED_UNICODE)]+$files,$headers+['Content-Type'=>'multipart/form-data; boundary=fixture']);
    }
    public function test_event_upload_replacement_publication_and_legacy():void {
        Storage::fake('public');Storage::fake('local');
        $h=$this->headers($this->user('admin'));$p=$this->payload();
        $id=$this->upload('/api/admin/events',$p,['cover'=>$this->image()],$h)->assertCreated()->json('id');
        $path=DB::table('events')->where('id',$id)->value('image');
        $this->assertMatchesRegularExpression('#^/api/covers/[a-f0-9]{32}\.png$#',$path);
        Storage::disk('public')->assertExists('event-covers/'.basename($path));
        $this->get($path)->assertOk()->assertHeader('Content-Type','image/png');
        $this->putJson('/api/admin/events/'.$id,$p,$h)->assertOk();
        $this->assertDatabaseHas('events',['id'=>$id,'image'=>$path]);
        $this->assertCount(1,Storage::disk('public')->allFiles());
        $this->upload('/api/admin/events/'.$id.'/multipart',$p,['cover'=>UploadedFile::fake()->createWithContent('cover.webp',base64_decode(self::WEBP))],$h)->assertOk();
        $new=DB::table('events')->where('id',$id)->value('image');$this->assertNotSame($path,$new);
        $this->assertStringEndsWith('.webp',$new);$this->get($new)->assertOk()->assertHeader('Content-Type','image/webp');
        Storage::disk('public')->assertExists('event-covers/'.basename($path));
        $this->patchJson('/api/admin/events/'.$id.'/status',['status'=>'published'],$h)->assertOk();
        $this->assertSame($new,collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$id)['image']);
        $legacy='data:image/png;base64,'.self::PNG;DB::table('events')->where('id',$id)->update(['image'=>$legacy]);
        $this->putJson('/api/admin/events/'.$id,array_replace($p,['status'=>'published']),$h)->assertOk();
        $this->assertSame($legacy,collect($this->getJson('/api/events')->assertOk()->json())->firstWhere('id',$id)['image']);
        $oldName=str_repeat('a',32).'.png';Storage::disk('local')->put('event-covers/'.$oldName,base64_decode(self::PNG));
        $this->get('/api/covers/'.$oldName)->assertOk();
    }
    public function test_invalid_and_unauthorized_uploads_leave_no_files():void {
        Storage::fake('public');Storage::fake('local');$p=$this->payload();
        $this->upload('/api/admin/events',$p,['cover'=>$this->image()],[]+['Accept'=>'application/json'])->assertUnauthorized();
        $h=$this->headers($this->user('admin'));
        $this->upload('/api/admin/events',$p,['cover'=>UploadedFile::fake()->createWithContent('big.png',base64_decode(self::PNG).str_repeat('x',ImageUploads::MAX_BYTES))],$h)->assertUnprocessable();
        $this->upload('/api/admin/events',$p,['cover'=>UploadedFile::fake()->createWithContent('bad.png','not an image')],$h)->assertUnprocessable();
        $this->upload('/api/admin/events',$p,['cover'=>UploadedFile::fake()->createWithContent('wide.png',base64_decode(self::WIDE))],$h)->assertUnprocessable();
        $this->putJson('/api/admin/events/not-found',$p,$h)->assertNotFound();
        $this->postJson('/api/admin/events',$p+['cover'=>self::PNG],$h)->assertUnprocessable();
        $this->assertCount(0,Storage::disk('public')->allFiles());
    }
    public function test_organizer_images_are_scoped_and_preserved():void {
        Storage::fake('public');Storage::fake('local');$owner=$this->user('organizer');$other=$this->user('organizer');
        $uri='/api/admin/organizer-profiles/'.$owner->id;
        $p=['name'=>'Studio','slug'=>'studio-fixture','published'=>true];
        $this->upload($uri.'/multipart',$p,['logoUpload'=>$this->image()],$this->headers($other))->assertNotFound();
        $h=$this->headers($owner);
        $this->upload($uri.'/multipart',$p,['logoUpload'=>$this->image(),'coverUpload'=>$this->image()],$h)->assertOk();
        $old=DB::table('organizer_profiles')->where('user_id',$owner->id)->first();
        $this->putJson($uri,$p,$h)->assertOk();
        $this->assertDatabaseHas('organizer_profiles',['user_id'=>$owner->id,'logo'=>$old->logo,'cover'=>$old->cover]);
        $this->assertCount(2,Storage::disk('public')->allFiles());
        $this->upload($uri.'/multipart',array_replace($p,['slug'=>'different-slug']),['logoUpload'=>$this->image()],$h)->assertUnprocessable();
        $this->assertCount(2,Storage::disk('public')->allFiles());
    }
}
