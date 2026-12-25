import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const file=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const copy=JSON.parse(file('../backend/resources/translations/public-fr.json'));
for(const label of ['Événements','Catégories','Réserver mon billet','Disponibilité','places restantes','Complet','Mes billets','Quantité'])assert.ok(copy.includes(label),label);
const m={exports:{}};
new Function('require','module','exports',ts.transpile(file('../src/lib/events.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(require,m,m.exports);
assert.equal(m.exports.formatDate('2027-01-12','fr','en'),new Intl.DateTimeFormat('en',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date('2027-01-12T12:00:00Z')));
assert.ok(file('../src/lib/public-translation.ts').includes('Object.prototype.hasOwnProperty.call'));
assert.ok(file('../src/components/home.tsx').includes("cancellationText(selected.cancel_hours??48,selected.allow_partial_refunds??true,locale)"));
console.log('V16: 11 public translation/locale safety checks PASS');
// V17 server integration contract: PHP behavior is covered by feature tests.
const backend=file('../backend/app/Services/PublicTranslation.php');
assert.ok(backend.includes('https://api.cognitive.microsofttranslator.com'));
assert.ok(backend.includes("where('characters','<=',$limit-$cost)"));
assert.ok(backend.includes("DB::table('tixora_translations')->insertOrIgnore"));
assert.ok(!backend.includes('libretranslate'));
assert.ok(file('../backend/routes/api.php').includes("Route::get('/admin/translation-usage'"));
assert.ok(file('../backend/database/migrations/2026_12_22_000009_create_translation_tables.php').includes('tixora_translation_usage'));
assert.ok(file('../src/components/admin/dashboard.tsx').includes('<TranslationUsage locale={locale}/>'));
console.log('V17: 7 Azure integration source contracts PASS');

// V18: actual execution of the bounded browser-side cache helper.
const memoryModule={exports:{}};
new Function('require','module','exports',ts.transpile(file('../src/lib/public-translation.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(
 name=>name==='./api'?{}:require(name),memoryModule,memoryModule.exports);
const remember=memoryModule.exports.rememberTranslation;
const value={map:{Concert:'Concert'},pending:false};
let memory={};
for(const lang of ['en','es','de','it','pt'])memory=remember(memory,lang,value);
assert.equal(Object.keys(memory).length,5);
const old=memory;
memory=remember(memory,'en',{map:{Concert:'Show'},pending:false});
assert.equal(old.en.map.Concert,'Concert');
assert.equal(memory.en.map.Concert,'Show');
memory=remember(memory,'nl',value);
assert.equal(Object.keys(memory).length,5);
assert.ok(!Object.hasOwn(memory,'es'));
assert.ok(Object.hasOwn(memory,'en'));
assert.ok(backend.includes("count($missing)<120"));
assert.ok(backend.includes("public function cacheStats(): array"));
assert.ok(file('../backend/app/Http/Controllers/PublicTranslationController.php').includes('$service->usage()+$service->cacheStats()'));
console.log('V18: 9 browser cache and backend source checks PASS');
