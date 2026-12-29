import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const routes=read('backend/routes/api.php'),controller=read('backend/app/Http/Controllers/CustomerNotificationController.php'),service=read('backend/app/Services/CustomerNotifications.php'),push=read('backend/app/Services/CustomerWebPush.php');
assert.match(routes,/CustomerNotificationController/);
assert.match(controller,/customer->identity\(\$r\)/);
assert.match(controller,/where\('recipient',\$owner\)->where\('id',\$v\['id'\]\)/);
assert.match(controller,/where\('session_hash',hash\('sha256',\$r->bearerToken\(\)/);
assert.match(service,/insertOrIgnore/);
assert.match(service,/order->id\.'\|'\.\$kind\.'\|'\.\$key/);
for(const [file,kinds] of [
 ['backend/app/Http/Controllers/EventoraController.php',['reservation_created','payment_confirmed','reservation_cancelled','eventChanged']],
 ['backend/app/Http/Controllers/RefundController.php',['refund_requested','refund_confirmed','reservation_cancelled']],
 ['backend/app/Services/SeatInventory.php',['reservation_expired']]
])for(const kind of kinds)assert.ok(read(file).includes(kind));
assert.match(push,/allow_redirects'=>false/);
assert.match(push,/withBody\('','application\/octet-stream'\)/);
assert.match(push,/where\('expires_at','>',time\(\)\)/);
assert.match(push,/fcm\.googleapis\.com/);
assert.match(read('backend/app/Http/Controllers/CustomerController.php'),/customer_push_subscriptions'\)->where\('session_hash',\$hash\)->delete/);
const proxy=read('src/app/api/[...path]/route.ts');
assert.ok(proxy.includes('customer\\/notifications'));
assert.match(proxy,/endpoint==='customer\/notifications'&&page/);
const client=read('src/components/notification-center.tsx');
assert.match(client,/Notification\.requestPermission\(\)/);
assert.match(client,/userVisibleOnly:true/);
assert.match(client,/customer\/notifications\/push\/unsubscribe/);
assert.match(client,/clearInterval\(timer\)/);
assert.match(read('src/components/customer-account.tsx'),/NotificationCenter key={data.email}/);
const css=read('src/app/globals.css');
assert.match(css,/\.premium-home \.category>span:nth-child\(2\)\{\s*grid-column:1\/-1;grid-row:2/);
assert.match(css,/repeat\(auto-fit,minmax\(min\(100%,178px\),1fr\)\)/);
// Execute service worker push/click listeners with mocked platform, no external traffic.
const events={},calls=[];
const self={location:{origin:'https://test.example'},addEventListener:(name,fn)=>events[name]=fn,registration:{showNotification:async(...args)=>calls.push(args)},clients:{matchAll:async()=>[],openWindow:async(path)=>calls.push(path)}};
vm.runInNewContext(read('public/sw.js'),{self,URL});
let promise;
events.push({waitUntil:p=>promise=p,data:{json:()=>{throw Error('Should not read private payload');}}});await promise;
assert.equal(calls[0][0],'TIXORA');assert.equal(calls[0][1].tag,'tixora-activity');assert.match(calls[0][1].body,/Nouvelle activité/);
events.notificationclick({notification:{close(){},data:{path:'https://evil.example'}},waitUntil:p=>promise=p});await promise;
assert.equal(calls[1],'/fr/account#activite');
console.log('V41 notification contracts, category layout and service worker behavior PASS');

// Execute the actual Next proxy with a fake upstream: customer cookie only, pagination, CSRF, no caching.
const {createRequire}=await import('node:module');const {default:ts}=await import('typescript');const {loadTicketPdf}=await import('./load-ticket-pdf.mjs');
const require=createRequire(import.meta.url),{NextRequest}=require('next/server'),m={exports:{}};
new Function('require','module','exports',ts.transpile(proxy,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(k=>k==='@/lib/ticket-pdf'?loadTicketPdf().exports:require(k),m,m.exports);
const before=globalThis.fetch,originBefore=process.env.EVENTORA_PUBLIC_ORIGIN;
process.env.EVENTORA_PUBLIC_ORIGIN='https://test.example';
const context=path=>({params:Promise.resolve({path:path.split('/')})});
const cookie='tixora_customer_session='+ 'a'.repeat(64)+'; eventora_session=not-a-customer';
try{
 let calls=0;globalThis.fetch=async(url,opts)=>{
  calls++;assert.equal(opts.headers.Authorization,'Bearer '+'a'.repeat(64));
  assert.equal(opts.cache,'no-store');assert.ok(url.endsWith('/customer/notifications?page=2'));
  return Response.json({items:[],unread:0,hasMore:false});
 };
 let r=await m.exports.GET(new NextRequest('https://test.example/api/customer/notifications?page=2'),context('customer/notifications'));
 assert.equal(r.status,401);assert.equal(calls,0);
 r=await m.exports.GET(new NextRequest('https://test.example/api/customer/notifications?page=2',{headers:{cookie}}),context('customer/notifications'));
 assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(calls,1);
 r=await m.exports.POST(new NextRequest('https://test.example/api/customer/notifications/read-all',{method:'POST',headers:{cookie,origin:'https://evil.example'},body:'{}'}),context('customer/notifications/read-all'));
 assert.equal(r.status,403);assert.equal(calls,1);
 globalThis.fetch=async(url,opts)=>{assert.ok(url.endsWith('/customer/notifications/read-all'));assert.equal(opts.headers.Authorization,'Bearer '+'a'.repeat(64));return Response.json({ok:true});};
 r=await m.exports.POST(new NextRequest('https://test.example/api/customer/notifications/read-all',{method:'POST',headers:{cookie,origin:'https://test.example','content-type':'application/json'},body:'{}'}),context('customer/notifications/read-all'));
 assert.equal(r.status,200);
}finally{globalThis.fetch=before;if(originBefore===undefined)delete process.env.EVENTORA_PUBLIC_ORIGIN;else process.env.EVENTORA_PUBLIC_ORIGIN=originBefore;}
console.log('V41 real proxy against simulated API: pagination, cookie isolation, CSRF and no-store PASS');
