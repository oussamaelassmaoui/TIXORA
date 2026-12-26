<?php
namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Services\ImageUploads;
use Illuminate\Validation\Rule;
use Illuminate\Database\UniqueConstraintViolationException;

class OrganizerProfileController extends Controller {
 private static function publicQuery(){
  return DB::table('organizer_profiles as p')->join('users as u','u.id','=','p.user_id')
   ->where('u.role','organizer')->where('u.active',true)->where('p.published',true)->where('p.admin_hidden',false);
 }
 private static function publicFields(object $p):array {
  return ['slug'=>$p->slug,'name'=>$p->name,'description'=>$p->description,'city'=>$p->city,'country'=>$p->country,
   'website'=>$p->website,'instagram'=>$p->instagram,'facebook'=>$p->facebook,'tiktok'=>$p->tiktok,
   'contactEmail'=>$p->contact_email,'phone'=>$p->phone,'logo'=>ImageUploads::display($p->logo),'cover'=>ImageUploads::display($p->cover),'verified'=>(bool)$p->verified];
 }
 public static function eventProfiles(array $owners){
  return self::publicQuery()->whereIn('p.user_id',array_values(array_unique(array_filter($owners))))
   ->get(['p.user_id','p.slug','p.name','p.logo','p.verified'])->keyBy('user_id');
 }
 public static function eventIdentity(object $p):array{
  return ['slug'=>$p->slug,'name'=>$p->name,'logo'=>ImageUploads::display($p->logo),'verified'=>(bool)$p->verified];
 }
 public function index(){
  $today=now('Africa/Casablanca')->toDateString();
  $rows=self::publicQuery()->orderByDesc('p.verified')->orderBy('p.name')->orderBy('p.slug')->get(['p.*']);
  $counts=DB::table('events')->whereIn('organizer_id',$rows->pluck('user_id'))->where('status','published')
   ->selectRaw('organizer_id, COUNT(*) AS total, SUM(CASE WHEN date >= ? THEN 1 ELSE 0 END) AS upcoming',[$today])->groupBy('organizer_id')->get()->keyBy('organizer_id');
  return response()->json($rows->map(fn($p)=>self::publicFields($p)+['total'=>(int)($counts->get($p->user_id)->total??0),'upcoming'=>(int)($counts->get($p->user_id)->upcoming??0)])->values(),200,['Cache-Control'=>'no-store']);
 }
 public function show(string $slug){
  $p=self::publicQuery()->where('p.slug',$slug)->first(['p.*']);abort_unless($p,404);
  $past=DB::table('events')->where('organizer_id',$p->user_id)->where('status','published')->where('date','<',now('Africa/Casablanca')->toDateString())
   ->orderByDesc('date')->orderByDesc('id')->get(['id','title','city','date','image'])->map(fn($e)=>[
    'id'=>$e->id,'title'=>json_decode($e->title,true),'city'=>json_decode($e->city,true),'date'=>$e->date,'image'=>ImageUploads::display($e->image)??'/images/eventora-fallback.svg'
   ])->values();
  return response()->json(['profile'=>self::publicFields($p),'past'=>$past],200,['Cache-Control'=>'no-store']);
 }
 private function account(Request $r,int $id){
  abort_unless($r->user()->role==='admin'||($r->user()->role==='organizer'&&(int)$r->user()->id===$id),404);
  $u=DB::table('users')->where('id',$id)->where('role','organizer')->first(['id','name','active']);abort_unless($u,404);return $u;
 }
 private function adminFields(object $u,?object $p):array {
  return ['id'=>(int)$u->id,'accountName'=>$u->name,'active'=>(bool)$u->active,'profile'=>$p?self::publicFields($p)+[
   'published'=>(bool)$p->published,'adminHidden'=>(bool)$p->admin_hidden
  ]:null];
 }
 public function adminIndex(Request $r){
  $users=DB::table('users')->where('role','organizer');
  if($r->user()->role!=='admin')$users->where('id',$r->user()->id);
  $rows=$users->orderBy('name')->get(['id','name','active']);
  $profiles=DB::table('organizer_profiles')->whereIn('user_id',$rows->pluck('id'))->get()->keyBy('user_id');
  return response()->json($rows->map(fn($u)=>$this->adminFields($u,$profiles->get($u->id)))->values(),200,['Cache-Control'=>'private, no-store']);
 }
 public function save(Request $r,int $id){
  $u=$this->account($r,$id);
  ImageUploads::metadata($r,['logoUpload','coverUpload'],$r->isMethod('POST'));
  $logo=ImageUploads::validated($r,'logoUpload',1024);
  $cover=ImageUploads::validated($r,'coverUpload');
  $v=$r->validate([
   'name'=>'required|string|max:100','slug'=>['required','string','max:64','regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/D',Rule::unique('organizer_profiles','slug')->ignore($id,'user_id')],
   'description'=>'nullable|string|max:3000','city'=>'nullable|string|max:100','country'=>'nullable|string|max:100',
   'website'=>'nullable|url:https|max:255','instagram'=>'nullable|url:https|max:255','facebook'=>'nullable|url:https|max:255','tiktok'=>'nullable|url:https|max:255',
   'contactEmail'=>'nullable|email|max:255','phone'=>'nullable|string|max:40','published'=>'required|boolean',
   'verified'=>'sometimes|boolean','adminHidden'=>'sometimes|boolean',
   'removeLogo'=>'sometimes|boolean','removeCover'=>'sometimes|boolean'
  ]);
  if($r->user()->role!=='admin')abort_if(array_key_exists('verified',$v)||array_key_exists('adminHidden',$v),403);
  foreach(['website','instagram','facebook','tiktok'] as $key){
   if(empty($v[$key]))continue;
   $url=parse_url($v[$key]);abort_unless(is_array($url)&&!isset($url['user'])&&!isset($url['pass'])&&isset($url['host']),422,'Lien HTTPS invalide.');
   if($key!=='website'){$host=strtolower($url['host']);$domain=$key.'.com';abort_unless($host===$domain||str_ends_with($host,'.'.$domain),422,'Lien réseau social invalide.');}
  }
  $created=[];
  try{
   $files=[];
   if($logo)$files['logo']=ImageUploads::store($logo,$created);
   if($cover)$files['cover']=ImageUploads::store($cover,$created);
   $p=DB::transaction(function()use($u,$id,$v,$r,$files){
    $locked=DB::table('users')->where('id',$id)->where('role','organizer')->lockForUpdate()->first();abort_unless($locked,404);
    if($r->user()->role!=='admin')abort_unless($locked->active,403);
    $old=DB::table('organizer_profiles')->where('user_id',$id)->first();
    abort_if($old&&$old->slug!==$v['slug'],422,'Le lien public est permanent.');
    $values=['slug'=>$v['slug'],'name'=>trim($v['name']),'published'=>$v['published'],'updated_at'=>now()];
    foreach(['description','city','country','website','instagram','facebook','tiktok','phone'] as $key)$values[$key]=$v[$key]??null;
    $values['contact_email']=$v['contactEmail']??null;
    foreach(['logo'=>'Logo','cover'=>'Cover'] as $key=>$suffix){
     if(isset($files[$key]))$values[$key]=$files[$key];
     elseif(!empty($v['remove'.$suffix]))$values[$key]=null;
    }
    if($r->user()->role!=='admin'&&$old&&$old->name!==$values['name'])$values['verified']=false;
    if($r->user()->role==='admin'){
     if(array_key_exists('verified',$v))$values['verified']=$v['verified'];
     if(array_key_exists('adminHidden',$v))$values['admin_hidden']=$v['adminHidden'];
    }
    if($old)DB::table('organizer_profiles')->where('user_id',$id)->update($values);
    else DB::table('organizer_profiles')->insert($values+['user_id'=>$id,'created_at'=>now()]);
    return DB::table('organizer_profiles')->where('user_id',$id)->first();
   });
  }catch(\Throwable $e){
   ImageUploads::cleanupFailed($created);
   if($e instanceof UniqueConstraintViolationException)abort(422,'Ce lien est déjà utilisé.');
   throw $e;
  }
  return response()->json($this->adminFields($u,$p),200,['Cache-Control'=>'private, no-store']);
 }
}
