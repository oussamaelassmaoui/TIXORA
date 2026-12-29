import {loadTicketPdf} from './load-ticket-pdf.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const load=(file,imports={})=>{
 const m={exports:{}};
 const js=ts.transpile(read(file),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX});
 new Function('require','module','exports',js)(name=>imports[name]??require(name),m,m.exports);
 return m.exports;
};
const {currencyForCountry,requestedCurrency,estimatedPrice,formatMad,normalizeSnapshot,currencies,isCurrency}=load('../src/lib/currency.ts');
for(const [country,expected] of [['ES','EUR'],['MA','MAD'],['FR','EUR'],['GB','GBP'],['US','USD'],['CH','CHF'],['SA','SAR'],['CA','CAD'],['es','EUR'],['XX','MAD'],[null,'MAD']])assert.equal(currencyForCountry(country),expected);
assert.equal(requestedCurrency('USD','MA'),'USD');
assert.equal(requestedCurrency('auto','ES'),'EUR');
const now=Date.parse('2026-12-23T10:00:00Z');
const valid={base:'MAD',source:'Frankfurter',checkedAt:now/1000,stale:false,rates:{EUR:{rate:.09,date:'2026-12-23'},JPY:{rate:15,date:'2026-12-22'},USD:{rate:.1,date:'2026-12-23'}}};
const snapshot=normalizeSnapshot(valid,now);
assert.deepEqual(snapshot,valid);
assert.equal(estimatedPrice(20000,'EUR',snapshot.rates.EUR,'fr'),'≈ '+new Intl.NumberFormat('fr',{style:'currency',currency:'EUR',currencyDisplay:'code'}).format(18));
assert.equal(estimatedPrice(0,'JPY',snapshot.rates.JPY,'ja'),'≈ '+new Intl.NumberFormat('ja',{style:'currency',currency:'JPY',currencyDisplay:'code'}).format(0));
assert.equal(estimatedPrice(20000,'MAD',undefined,'fr'),formatMad(20000,'fr'));
assert.equal(estimatedPrice(20000,'EUR',undefined,'fr'),formatMad(20000,'fr'));
assert.equal(estimatedPrice(20000,'EUR',{rate:-1,date:'2026-12-23'},'fr'),formatMad(20000,'fr'));
assert.equal(normalizeSnapshot({...valid,checkedAt:(now-8*86400000)/1000},now),null);
assert.equal(normalizeSnapshot({...valid,base:'USD'},now),null);
assert.equal(normalizeSnapshot({...valid,source:'unknown'},now),null);
assert.equal(normalizeSnapshot({...valid,checkedAt:null},now),null);
assert.equal(normalizeSnapshot({...valid,checkedAt:now/1000+200},now),null);
assert.equal(normalizeSnapshot({...valid,checkedAt:(now-25*3600000)/1000},now).stale,true);
for(const rate of [-1,0,NaN,Infinity,'0.5',1e10]){
 assert.ok(!normalizeSnapshot({...valid,rates:{EUR:{rate,date:'2026-12-23'}}},now).rates.EUR);
}
for(const date of ['2026-12-24','2026-12-01','2026-02-31','invalid']){
 assert.ok(!normalizeSnapshot({...valid,rates:{EUR:{rate:.09,date}}},now).rates.EUR);
}
assert.ok(isCurrency('MAD'));assert.ok(!isCurrency('BTC'));
const backend=read('../backend/app/Services/CurrencyRates.php');
for(const code of currencies.filter(c=>c!=='MAD'))assert.ok(backend.includes("'"+code+"'"),code);
assert.ok(backend.includes("Cache::store('database')"));
assert.ok(backend.includes("->lock(self::KEY.':lock'"));
assert.ok(backend.includes('now()->addHour()'));
assert.ok(backend.includes('now()->addDays(7)'));
assert.ok(backend.includes("['base'=>'MAD'"));
const home=read('../src/components/home.tsx');
assert.ok(home.includes('formatPrice={displayEstimate}'));
assert.ok(home.includes('displayEstimate(minPrice(e))'));
assert.ok(home.includes('displayMoney(appliedQuote?.totalCents??subtotal)'));
assert.ok(home.includes('displayEstimate(appliedQuote?.totalCents??subtotal)'));
// Verify checkout request construction remains independent from selected currency, rate or estimate.
const ast=ts.createSourceFile('home.tsx',home,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
let payload='';
function visit(node){if(ts.isVariableDeclaration(node)&&node.name.getText(ast)==='details')payload=node.initializer.getText(ast);ts.forEachChild(node,visit)}
visit(ast);
assert.ok(payload.includes('expectedTotalCents:appliedQuote.totalCents'));
assert.ok(home.includes('sendReservation({...details,requestId},attemptKey)'));
assert.ok(!/currency|rate|estimate/i.test(payload));
const {NextRequest}=require('next/server');
const proxy=load('../src/app/api/[...path]/route.ts',{'@/lib/ticket-pdf':loadTicketPdf().exports});
const originalFetch=globalThis.fetch;
try{
 let count=0;
 globalThis.fetch=async(url,options)=>{count++;assert.match(url,/\/api\/currency-rates$/);assert.equal(options.method,'GET');assert.equal(options.headers.Authorization,undefined);return Response.json(valid)};
 const response=await proxy.GET(new NextRequest('http://localhost:3000/api/currency-rates'),{params:Promise.resolve({path:['currency-rates']})});
 assert.equal(response.status,200);assert.deepEqual(await response.json(),valid);assert.equal(count,1);
}finally{globalThis.fetch=originalFetch;}
console.log('V21.1: country mapping, indicative conversions, invalid/stale rates, existing MAD checkout and actual proxy (mock HTTP) — PASS');

// Render the actual carousel with the display formatter (no external images or API).
const {createElement}=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const availability=load('../src/lib/availability.ts');
const events=load('../src/lib/events.ts');
const featured=load('../src/lib/featured.ts',{'./availability':availability});
const Hero=load('../src/components/featured-hero.tsx',{'next/image':{default:({src,alt})=>createElement('img',{src,alt})},'@/lib/events':events,'@/lib/featured':featured,'@/lib/availability':availability}).default;
const event={id:'x',title:{fr:'Test',ar:'اختبار'},description:{fr:'',ar:''},category:'music',city:{fr:'Rabat',ar:'الرباط'},venue:{fr:'Salle',ar:'قاعة'},image:'/images/music.jpg',date:'2027-01-01',price:200,capacity:30,remaining:15};
const markup=renderToStaticMarkup(createElement(Hero,{events:[event],locale:'fr',fresh:true,loading:false,error:'',bookingOpen:false,onOpen:()=>{},formatPrice:cents=>estimatedPrice(cents,'EUR',snapshot.rates.EUR,'fr')}));
assert.match(markup,/≈ 18/);
assert.match(markup,/EUR/);
assert.doesNotMatch(markup,/<span>MAD<\/span>/);
console.log('V21: actual carousel renders EUR estimate — PASS');
