import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {webcrypto,createHash} from 'node:crypto';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {loadTicketPdf} from './load-ticket-pdf.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sw=read('public/sw.js'),proxy=read('src/app/api/[...path]/route.ts');
const backend=read('backend/app/Http/Controllers/CustomerNotificationController.php');
assert.match(backend,/where\('s\.id',\$device\)->where\('s\.session_hash',\$hash\)->where\('s\.recipient',\$owner\)->where\('n\.recipient',\$owner\)/);
assert.match(backend,/whereNull\('n\.read_at'\)/);
assert.match(backend,/this->json\(\['kind'=>in_array\(\$kind,\$kinds,true\)\?\$kind:null\]\)/);
assert.match(read('backend/routes/api.php'),/Route::post\('\/push\/preview','pushPreview'\)/);
assert.match(read('src/components/pwa.tsx'),/postMessage\(\{type:'TIXORA_PUSH_LOCALE',locale\}\)/);
assert.ok(backend.includes("whereNull('dismissed_at')"));
assert.ok(backend.includes("whereNull('n.dismissed_at')"));
assert.ok(read('backend/app/Services/CustomerWebPush.php').includes("whereNull('n.dismissed_at')"));
assert.ok(read('backend/database/migrations/2026_12_30_000021_add_dismissed_at_to_customer_notifications.php').includes("timestamp('dismissed_at')->nullable()"));
assert.ok(read('src/components/notification-center.tsx').includes('Tout supprimer'));
const handlers={},storage=new Map(),notifications=[],network=[],opened=[];
const origin='https://tixora.test',endpoint='https://fcm.googleapis.com/fcm/send/fixture';
const expectedHash=createHash('sha256').update(endpoint).digest('hex');
let result={kind:'payment_confirmed'},status=200,throwNetwork=false,windows=[];
const self={location:{origin},navigator:{language:'fr-MA'},addEventListener:(name,fn)=>handlers[name]=fn,
 registration:{pushManager:{getSubscription:async()=>({endpoint})},showNotification:async(title,options)=>notifications.push({title,...options})},
 clients:{matchAll:async()=>windows,openWindow:async path=>opened.push(path)}};
const caches={open:async(name)=>{
 if(!storage.has(name))storage.set(name,new Map());const map=storage.get(name);
 return {put:async(key,value)=>map.set(key,value.clone()),match:async key=>map.get(key)?.clone()};
}};
vm.runInNewContext(sw,{self,caches,URL,Response,TextEncoder,Uint8Array,crypto:webcrypto,AbortController,setTimeout,clearTimeout,
 fetch:async(url,opts)=>{network.push({url:String(url),opts});if(throwNetwork)throw Error('offline');return Response.json(result,{status});}});
async function fire(name,fields={}){let pending;handlers[name]({...fields,waitUntil:p=>pending=p});if(pending)await pending;}
await fire('push',{data:{json(){throw Error('Push payload must not be read');}}});
assert.equal(notifications.at(-1).body,'Paiement confirmé. Vos billets sont disponibles.');
assert.equal(notifications.at(-1).lang,'fr');
assert.equal(network.at(-1).url,origin+'/api/customer/notifications/push/preview');
assert.equal(network.at(-1).opts.credentials,'same-origin');
assert.equal(network.at(-1).opts.cache,'no-store');
assert.equal(network.at(-1).opts.redirect,'error');
assert.deepEqual(JSON.parse(network.at(-1).opts.body),{device:expectedHash});
await fire('message',{data:{type:'TIXORA_PUSH_LOCALE',locale:'ar'},source:{url:origin+'/ar/account'}});
result={kind:'refund_confirmed',privateName:'MUST NOT APPEAR',amount:500};
await fire('push');assert.match(notifications.at(-1).body,/تم تأكيد الاسترجاع/);
assert.equal(notifications.at(-1).dir,'rtl');
assert.ok(!JSON.stringify(notifications.at(-1)).includes('MUST NOT APPEAR'));
assert.ok(!JSON.stringify(notifications.at(-1)).includes('500'));
await fire('notificationclick',{notification:{close(){},data:{locale:'ar',path:'https://evil.example'}}});
assert.equal(opened.at(-1),'/ar/account#activite');
// Ignore spoofed source and invalid locales; preserve the selected Arabic language.
await fire('message',{data:{type:'TIXORA_PUSH_LOCALE',locale:'fr'},source:{url:'https://evil.test/fr/account'}});
await fire('message',{data:{type:'TIXORA_PUSH_LOCALE',locale:'fr'},source:{url:origin+'/ar/account'}});
result={kind:'__proto__'};await fire('push');assert.equal(notifications.at(-1).body,'نشاط جديد. افتح حسابك.');
result={kind:'payment_confirmed'};status=401;await fire('push');assert.equal(notifications.at(-1).body,'نشاط جديد. افتح حسابك.');
status=200;throwNetwork=true;await fire('push');assert.equal(notifications.at(-1).body,'نشاط جديد. افتح حسابك.');
throwNetwork=false;
await fire('message',{data:{type:'TIXORA_PUSH_LOCALE',locale:'fr'},source:{url:origin+'/fr/account'}});
result={kind:'event_reminder'};await fire('push');assert.match(notifications.at(-1).body,/moins de 24 h/);
assert.equal(storage.size,1);assert.equal([...storage.values()][0].size,1);
assert.equal(await [...storage.values()][0].values().next().value.clone().text(),'fr');
let navigated,focused=false;windows=[{url:origin+'/ar/account',navigate:async url=>{navigated=url},focus:async()=>{focused=true}}];
await fire('notificationclick',{notification:{close(){},data:{locale:'fr'}}});assert.equal(navigated,origin+'/fr/account#activite');assert.ok(focused);
// Execute actual Next route. No public access, no cross-origin mutation,
// only the customer session token forwarded to the fixed preview endpoint.
const require=createRequire(import.meta.url),{NextRequest}=require('next/server'),m={exports:{}};
new Function('require','module','exports',ts.transpile(proxy,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(k=>k==='@/lib/ticket-pdf'?loadTicketPdf().exports:require(k),m,m.exports);
const previous=globalThis.fetch,oldOrigin=process.env.EVENTORA_PUBLIC_ORIGIN;
process.env.EVENTORA_PUBLIC_ORIGIN=origin;
const context={params:Promise.resolve({path:['customer','notifications','push','preview']})};
const make=(cookie,requestOrigin=origin)=>new NextRequest(origin+'/api/customer/notifications/push/preview',{method:'POST',headers:{...(cookie?{cookie}:{}),origin:requestOrigin,'content-type':'application/json'},body:JSON.stringify({device:expectedHash})});
let upstreamCalls=0;
try {
 globalThis.fetch=async(url,opts)=>{upstreamCalls++;assert.ok(url.endsWith('/customer/notifications/push/preview'));assert.equal(opts.headers.Authorization,'Bearer '+'a'.repeat(64));assert.equal(opts.cache,'no-store');assert.deepEqual(JSON.parse(opts.body),{device:expectedHash});return Response.json({kind:'payment_confirmed'});};
 const cookie='tixora_customer_session='+ 'a'.repeat(64)+'; eventora_session=staff-fixture';
 assert.equal((await m.exports.POST(make(''),context)).status,401);
 assert.equal((await m.exports.POST(make(cookie,'https://evil.test'),context)).status,403);
 const response=await m.exports.POST(make(cookie),context);assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'no-store');assert.deepEqual(await response.json(),{kind:'payment_confirmed'});assert.equal(upstreamCalls,1);
}finally{globalThis.fetch=previous;if(oldOrigin===undefined)delete process.env.EVENTORA_PUBLIC_ORIGIN;else process.env.EVENTORA_PUBLIC_ORIGIN=oldOrigin;}
console.log('V41.1: FR/AR, device-bound preview, privacy, offline/auth fallback, safe click, actual proxy PASS');
