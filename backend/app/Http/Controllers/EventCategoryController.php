<?php
namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

class EventCategoryController extends Controller
{
    private const ICONS=['music','festival','business','art','sport','workshop','exhibition','other'];
    private const COLORS=['purple','orange','blue','pink'];

    public static function catalog(bool $activeOnly=false) {
        $q=DB::table('event_categories')->orderBy('position')->orderBy('id');
        if($activeOnly)$q->where('active',true);
        return $q->get()->map(fn($c)=>[
            'id'=>$c->id,'fr'=>$c->name_fr,'ar'=>$c->name_ar,'icon'=>$c->icon,
            'color'=>$c->color,'active'=>(bool)$c->active,'position'=>(int)$c->position,
        ])->values();
    }

    public function index() {
        return response()->json(self::catalog(true),200,['Cache-Control'=>'no-store']);
    }

    private function fields(Request $r, ?string $id=null): array {
        $r->merge(['fr'=>is_string($r->input('fr'))?trim($r->input('fr')):$r->input('fr'),
                   'ar'=>is_string($r->input('ar'))?trim($r->input('ar')):$r->input('ar')]);
        if($r->filled('source_locale')){
            $r->validate(['source_locale'=>'required|in:fr,ar','fr'=>'nullable|string|max:80','ar'=>'nullable|string|max:80']);
            $pair=app(\App\Services\PublicTranslation::class)->complete(['name'=>$r->only(['fr','ar'])],$r->input('source_locale'));
            $r->merge($pair['name']);
        }
        $fr=Rule::unique('event_categories','name_fr');
        $ar=Rule::unique('event_categories','name_ar');
        if($id!==null){$fr->ignore($id,'id');$ar->ignore($id,'id');}
        $v=$r->validate([
            'fr'=>['required','string','max:80',$fr],
            'ar'=>['required','string','max:80',$ar],
            'icon'=>['required',Rule::in(self::ICONS)],'color'=>['required',Rule::in(self::COLORS)],
            'position'=>'required|integer|min:0|max:9999',
        ]);
        return ['name_fr'=>$v['fr'],'name_ar'=>$v['ar'],'icon'=>$v['icon'],'color'=>$v['color'],'position'=>(int)$v['position'],'updated_at'=>now()];
    }

    public function create(Request $r) {
        $v=$this->fields($r);
        $id='c_'.bin2hex(random_bytes(8));
        DB::table('event_categories')->insert($v+['id'=>$id,'active'=>true,'created_at'=>now()]);
        return response()->json(['id'=>$id],201);
    }
    public function edit(Request $r,string $id) {
        abort_unless(DB::table('event_categories')->where('id',$id)->exists(),404);
        $v=$this->fields($r,$id);
        DB::table('event_categories')->where('id',$id)->update($v);
        return ['ok'=>true];
    }
    public function status(Request $r,string $id) {
        $v=$r->validate(['active'=>'required|boolean']);
        return DB::transaction(function() use($id,$v){
            abort_unless(DB::table('event_categories')->where('id',$id)->lockForUpdate()->first(),404);
            DB::table('event_categories')->where('id',$id)->update(['active'=>(bool)$v['active'],'updated_at'=>now()]);
            return ['ok'=>true];
        },3);
    }
}
