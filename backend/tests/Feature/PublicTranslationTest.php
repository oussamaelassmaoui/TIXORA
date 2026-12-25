<?php
namespace Tests\Feature;
use App\Services\PublicTranslation;
use Illuminate\Support\Facades\Http;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class PublicTranslationTest extends TestCase {
    use RefreshDatabase;
    private function configure(int $limit=1900000): void {
        config(['eventora.translation_enabled'=>true,'eventora.azure_translator_key'=>'test-only',
            'eventora.azure_translator_region'=>'westeurope','eventora.translation_monthly_limit'=>$limit,
            'eventora.translation_languages'=>'en,es']);
        Http::preventStrayRequests();
    }
    private function result(string $text,string $target): array {
        return ['translations'=>[['text'=>$text,'to'=>$target]]];
    }
    public function test_cache_manual_names_and_monthly_usage(): void {
        $this->configure();
        Http::fake(['https://api.cognitive.microsofttranslator.com/translate*'=>Http::response([$this->result('Concert translated','en')])]);
        $service=app(PublicTranslation::class);
        $this->assertSame(['Concert'=>'Concert translated'],$service->translate(['Concert'],'fr','en'));
        $this->assertSame(['Concert'=>'Concert translated'],$service->translate(['Concert'],'fr','en'));
        Http::assertSentCount(1);
        Http::assertSent(fn($r)=>$r->hasHeader('Ocp-Apim-Subscription-Key','test-only')&&$r->hasHeader('Ocp-Apim-Subscription-Region','westeurope')&&$r->data()===[['Text'=>'Concert']]);
        $this->assertDatabaseCount('tixora_translations',1);
        $this->assertSame(7,$service->usage()['used']);
        $this->assertSame(['name'=>['fr'=>'Concert','ar'=>'حفلة']],$service->complete(['name'=>['fr'=>'Concert','ar'=>'حفلة']],'fr'));
        $this->assertSame(['city'=>['fr'=>'Rabat','ar'=>'Rabat']],$service->complete(['city'=>['fr'=>'Rabat','ar'=>'']],'fr',['city']));
        $this->travelTo(now('UTC')->startOfMonth()->addMonth());
        $this->assertSame(0,$service->usage()['used']);
        $this->assertSame(['Concert'=>'Concert translated'],$service->translate(['Concert'],'fr','en'));
        Http::assertSentCount(1);
    }
    public function test_quota_blocks_new_requests_but_not_cached_text(): void {
        $this->configure(7);
        Http::fake(['*'=>Http::response([$this->result('Concert translated','en')])]);
        $service=app(PublicTranslation::class);
        $service->translate(['Concert'],'fr','en');
        $this->assertSame(0,$service->usage()['remaining']);
        $this->assertSame([],$service->translate(['Festival'],'fr','en'));
        $this->assertSame(['Concert'=>'Concert translated'],$service->translate(['Concert'],'fr','en'));
        Http::assertSentCount(1);
        $this->assertSame(2,PublicTranslation::units('😀'));
    }
    public function test_failed_call_is_counted_and_circuit_breaker_stops_retries(): void {
        $this->configure();
        Http::fake(['*'=>Http::response(['error'=>'test'],429)]);
        $service=app(PublicTranslation::class);
        $this->assertSame([],$service->translate(['Concert'],'fr','en'));
        $this->assertSame(7,$service->usage()['used']);
        $this->assertTrue($service->usage()['blocked']);
        $this->assertSame([],$service->translate(['Festival'],'fr','es'));
        Http::assertSentCount(1);
        $this->assertDatabaseCount('tixora_translations',0);
    }
    public function test_languages_and_invalid_target_and_restricted_usage(): void {
        $this->configure();
        Http::fake();
        $this->getJson('/api/translation-languages')->assertOk()->assertJsonPath('languages.2.code','en');
        $this->getJson('/api/translations/xx')->assertNotFound();
        $this->getJson('/api/admin/translation-usage')->assertUnauthorized();
        Http::assertNothingSent();
    }
    public function test_source_arabic_completion(): void {
        $this->configure();
        Http::fake(['*'=>Http::response([$this->result('Concert','fr')])]);
        $service=app(PublicTranslation::class);
        $this->assertSame(['name'=>['ar'=>'حفلة','fr'=>'Concert']],$service->complete(['name'=>['ar'=>'حفلة','fr'=>'']],'ar'));
    }
    public function test_reuses_cached_text_and_only_translates_edited_strings_per_language(): void {
        $this->configure();
        Http::fake(['*'=>function($request){
            $target=str_contains($request->url(),'to=es')?'es':'en';
            return Http::response(array_map(fn($row)=>$this->result($target.':'.$row['Text'],$target),$request->data()));
        }]);
        $service=app(PublicTranslation::class);
        $first=$service->translate(['Concert','Rabat'],'fr','en');
        $this->assertSame(['Concert'=>'en:Concert','Rabat'=>'en:Rabat'],$first);
        for($i=0;$i<20;$i++)$this->assertSame($first,$service->translate(['Concert','Rabat'],'fr','en'));
        Http::assertSentCount(1);
        $this->assertSame(['Concert modifié'=>'en:Concert modifié','Rabat'=>'en:Rabat'],$service->translate(['Concert modifié','Rabat'],'fr','en'));
        Http::assertSent(fn($r)=>$r->data()===[['Text'=>'Concert modifié']]);
        $this->assertSame(['Concert'=>'es:Concert'],$service->translate(['Concert'],'fr','es'));
        Http::assertSentCount(3);
        $this->assertSame(['cached_translations'=>4,'cached_languages'=>[['language'=>'en','count'=>3],['language'=>'es','count'=>1]]],$service->cacheStats());
        config(['eventora.azure_translator_key'=>'']);
        $this->assertSame($first,$service->translate(['Concert','Rabat'],'fr','en'));
        Http::assertSentCount(3);
    }
    public function test_first_batch_translates_more_than_fifty_short_labels(): void {
        $this->configure();
        Http::fake(['*'=>fn($r)=>Http::response(array_map(fn($row)=>$this->result('EN:'.$row['Text'],'en'),$r->data()))]);
        $texts=array_map(fn($i)=>'Libellé '.$i,range(1,110));
        $service=app(PublicTranslation::class);
        $this->assertCount(110,$service->translate($texts,'fr','en'));
        Http::assertSentCount(1);
        $this->assertSame(110,$service->cacheStats()['cached_translations']);
    }
    public function test_no_provider_preserves_manual_mode_and_rejects_missing_translation(): void {
        config(['eventora.translation_enabled'=>false]);
        Http::fake();
        $this->getJson('/api/translation-languages')->assertOk()->assertJsonPath('languages',[]);
        $this->expectException(\Illuminate\Validation\ValidationException::class);
        app(PublicTranslation::class)->complete(['name'=>['fr'=>'Un texte','ar'=>'']],'fr');
    }
}
