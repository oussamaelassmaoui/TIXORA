<?php
namespace App\Http\Controllers;

use App\Services\PublicTranslation;
use Illuminate\Support\Facades\DB;

class PublicTranslationController extends Controller
{
    public function languages(PublicTranslation $service) {
        return ['languages'=>$service->languages()];
    }
    public function usage(PublicTranslation $service) { return $service->usage()+$service->cacheStats(); }
    public function index(string $lang, PublicTranslation $service) {
        abort_unless(!in_array($lang,['fr','ar'],true)&&in_array($lang,array_column($service->languages(),'code'),true),404);
        $texts=json_decode(file_get_contents(resource_path('translations/public-fr.json')),true,512,JSON_THROW_ON_ERROR);
        $rows=DB::table('events')->where('status','published')->where('date','>=',now('Africa/Casablanca')->toDateString())->get(['title','description','category','ticket_categories']);
        $categories=DB::table('event_categories')->where(fn($q)=>$q->where('active',true)->orWhereIn('id',$rows->pluck('category')->unique()->all()))->pluck('name_fr');
        foreach($categories as $name)$texts[]=$name;
        foreach($rows as $event){
            foreach(['title','description'] as $field)$texts[]=json_decode($event->$field,true)['fr']??'';
            foreach(json_decode($event->ticket_categories??'[]',true)??[] as $ticket)$texts[]=$ticket['fr']??'';
        }
        $texts=array_values(array_unique(array_filter($texts,fn($s)=>is_string($s)&&trim($s)!=='')));
        $map=$service->translate($texts,'fr',$lang);
        $usage=$service->usage();
        $pending=count($map)<count($texts);
        return ['translations'=>(object)$map,'pending'=>$pending,
            'unavailable'=>$pending&&(!$usage['configured']||$usage['remaining']===0||$usage['blocked'])];
    }
}
