<?php
namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\ValidationException;
use Throwable;

class PublicTranslation
{
    private const ENDPOINT='https://api.cognitive.microsofttranslator.com';
    private const DEFAULT_LANGUAGES=[
        'fr'=>'Français','ar'=>'العربية','en'=>'English','es'=>'Español','de'=>'Deutsch',
        'it'=>'Italiano','pt'=>'Português','nl'=>'Nederlands','tr'=>'Türkçe','ru'=>'Русский',
        'zh-Hans'=>'简体中文','ja'=>'日本語','ko'=>'한국어','hi'=>'हिन्दी',
    ];
    public function enabled(): bool { return (bool)config('eventora.translation_enabled'); }
    public function configured(): bool { return $this->enabled()&&trim((string)config('eventora.azure_translator_key'))!==''; }
    private function month(): string { return now('UTC')->format('Y-m'); }
    public function limit(): int { return max(0,min(2000000,(int)config('eventora.translation_monthly_limit',1900000))); }
    private function client() { return Http::acceptJson()->asJson()->connectTimeout(3)->timeout(15)->withoutRedirecting(); }

    public function languages(): array
    {
        if(!$this->enabled()) return [];
        $configured=trim((string)config('eventora.translation_languages','en,es,de,it,pt,nl,tr,ru,zh-Hans,ja,ko,hi'));
        $selected=array_map('trim',explode(',',$configured));
        $catalog=self::DEFAULT_LANGUAGES;
        // No key is needed for language discovery. Only call for non-default choices.
        if($configured==='all'||array_diff($selected,array_keys($catalog))){
            $remote=Cache::remember('tixora:azure:languages:v1',86400,function(){
                try {
                    $rows=$this->client()->timeout(5)->get(self::ENDPOINT.'/languages',['api-version'=>'3.0','scope'=>'translation'])->throw()->json('translation');
                    $out=[];foreach($rows??[] as $code=>$row){
                        if(preg_match('/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/D',$code)&&is_string($row['nativeName']??null))$out[$code]=$row['nativeName'];
                    }
                    return $out;
                }catch(Throwable $e){return [];}
            });
            $catalog=array_replace($catalog,$remote);
        }
        $out=[];
        foreach($catalog as $code=>$name){
            if(in_array($code,['fr','ar'],true)||$configured==='all'||in_array($code,$selected,true))$out[]=['code'=>$code,'name'=>$name];
        }
        return $out;
    }

    // Count UTF-16 units conservatively, including attempted calls with uncertain provider outcomes.
    public static function units(string $text): int { return intdiv(strlen(mb_convert_encoding($text,'UTF-16LE','UTF-8')),2); }
    public function usage(): array
    {
        $month=$this->month();
        $row=DB::table('tixora_translation_usage')->where('month',$month)->first();
        $used=(int)($row->characters??0);
        return ['enabled'=>$this->enabled(),'configured'=>$this->configured(),'month'=>$month,
            'used'=>$used,'requests'=>(int)($row->requests??0),'limit'=>$this->limit(),
            'remaining'=>max(0,$this->limit()-$used),
            'blocked'=>!empty($row->blocked_until)&&now('UTC')->lt(\Illuminate\Support\Carbon::parse($row->blocked_until,'UTC'))];
    }

    // Admin-only diagnostics. Counts actual persisted translations, not estimated savings.
    public function cacheStats(): array
    {
        $byLanguage=DB::table('tixora_translations')->selectRaw('target, COUNT(*) AS total')
            ->groupBy('target')->orderBy('target')->get()
            ->map(fn($row)=>['language'=>$row->target,'count'=>(int)$row->total])->all();
        return ['cached_translations'=>array_sum(array_column($byLanguage,'count')),
            'cached_languages'=>$byLanguage];
    }

    private function reserve(int $cost,string $month): bool
    {
        $limit=$this->limit();
        if($cost<=0||$cost>$limit)return false;
        DB::table('tixora_translation_usage')->insertOrIgnore(['month'=>$month,'characters'=>0,'requests'=>0,'created_at'=>now('UTC'),'updated_at'=>now('UTC')]);
        // Atomic conditional increment: concurrent requests cannot exceed the local cap.
        return DB::table('tixora_translation_usage')->where('month',$month)
            ->where('characters','<=',$limit-$cost)
            ->where(fn($q)=>$q->whereNull('blocked_until')->orWhere('blocked_until','<=',now('UTC')))
            ->update(['characters'=>DB::raw('characters + '.(int)$cost),'requests'=>DB::raw('requests + 1'),'updated_at'=>now('UTC')])===1;
    }

    private function readCache(array $keys): array
    {
        $cached=[];
        foreach(array_chunk(array_values($keys),300) as $chunk){
            $cached+=DB::table('tixora_translations')->whereIn('id',$chunk)->pluck('translation','id')->all();
        }
        $out=[];foreach($keys as $text=>$id)if(isset($cached[$id]))$out[$text]=$cached[$id];
        return $out;
    }

    // Only server-selected public strings or validated admin content reach Azure.
    public function translate(array $texts,string $source,string $target): array
    {
        if(!$this->enabled()||$source===$target||!in_array($source,['fr','ar'],true))return [];
        $texts=array_values(array_unique(array_filter($texts,fn($s)=>is_string($s)&&trim($s)!==''&&mb_strlen($s)<=4000)));
        $keys=[];foreach($texts as $s)$keys[$s]=hash('sha256',json_encode(['azure-v3',$source,$target,$s],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR));
        $out=$this->readCache($keys);
        if(count($out)===count($keys)||!$this->configured())return $out;
        $lock=Cache::lock('tixora:azure:'.$source.':'.$target,60);
        if(!$lock->get())return $out;
        $month=$this->month();
        try {
            // Re-read after acquiring lock to avoid duplicate paid requests.
            $out=$this->readCache($keys);
            $remaining=$this->usage()['remaining'];$missing=[];$cost=0;
            foreach($keys as $s=>$id){
                if(isset($out[$s]))continue;
                $units=self::units((string)$s);
                if(count($missing)<120&&$cost+$units<=min(15000,$remaining)){$missing[]=(string)$s;$cost+=$units;}
            }
            if(!$missing||!$this->reserve($cost,$month))return $out;
            $headers=['Ocp-Apim-Subscription-Key'=>(string)config('eventora.azure_translator_key')];
            if($region=trim((string)config('eventora.azure_translator_region')))$headers['Ocp-Apim-Subscription-Region']=$region;
            $url=self::ENDPOINT.'/translate?'.http_build_query(['api-version'=>'3.0','from'=>$source,'to'=>$target,'textType'=>'plain'],'','&',PHP_QUERY_RFC3986);
            $result=$this->client()->withHeaders($headers)->post($url,array_map(fn($s)=>['Text'=>$s],$missing))->throw()->json();
            if(!is_array($result)||count($result)!==count($missing))throw new \RuntimeException('Invalid translation response');
            $rows=[];foreach($missing as $i=>$s){
                $entry=$result[$i]['translations'][0]??[];
                $value=$entry['text']??null;
                if(!is_string($value)||trim($value)===''||mb_strlen($value)>12000||strcasecmp((string)($entry['to']??''),$target)!==0)continue;
                $rows[]=['id'=>$keys[$s],'source'=>$source,'target'=>$target,'translation'=>$value,'created_at'=>now('UTC'),'updated_at'=>now('UTC')];
            }
            if(!$rows)throw new \RuntimeException('Empty translation response');
            DB::table('tixora_translations')->insertOrIgnore($rows);
            // Return only persisted values (including any winning concurrent insert).
            $out=$this->readCache($keys);
        }catch(Throwable $e){
            // Do not expose provider error bodies, keys, or editorial content. Do not refund uncertain calls.
            Log::warning('TIXORA Azure translation unavailable');
            DB::table('tixora_translation_usage')->where('month',$month)->update(['blocked_until'=>now('UTC')->addMinutes(2)]);
        }finally{$lock->release();}
        return $out;
    }

    // Manual translations take precedence; proper names are preserved.
    public function complete(array $pairs,string $source,array $properNames=[]): array
    {
        $target=$source==='fr'?'ar':'fr';$pending=[];
        foreach($pairs as $key=>&$pair){
            if(!is_array($pair))continue;
            if(trim((string)($pair[$target]??''))!==''||trim((string)($pair[$source]??''))==='')continue;
            if(in_array($key,$properNames,true))$pair[$target]=$pair[$source];
            else $pending[$key]=$pair[$source];
        }
        unset($pair);
        if($pending){
            $translated=$this->translate(array_values($pending),$source,$target);
            foreach($pending as $key=>$value){
                if(!isset($translated[$value]))throw ValidationException::withMessages(['source_locale'=>'Traduction indisponible ou quota atteint. Renseignez FR et AR manuellement ou vérifiez Azure Translator.']);
                $pairs[$key][$target]=$translated[$value];
            }
        }
        return $pairs;
    }
}
