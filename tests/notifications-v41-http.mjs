// Local standalone integration smoke. No live orders, customer data, or real push.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {cpSync,mkdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const token='a'.repeat(64);const cookie='tixora_customer_session='+token;
const id='00000000-0000-4000-8000-000000000001';
let unread=1,dismissed=false;const backend=createServer((req,res)=>{
 res.setHeader('content-type','application/json');
 if(req.url.startsWith('/api/customer/notifications')&&req.headers.authorization!=='Bearer '+token){res.statusCode=401;return res.end('{}');}
 if(req.url==='/api/customer/notifications?page=2')return res.end(JSON.stringify({items:dismissed?[]:[{id,kind:'payment_confirmed',orderId:id,title:{fr:'Test',ar:'اختبار'},createdAt:'2026-12-29T12:00:00Z',readAt:null}],unread,hasMore:false}));
 if(req.url==='/api/customer/notifications/count')return res.end(JSON.stringify({unread}));
 if(req.url==='/api/customer/notifications/read-all'&&req.method==='POST'){unread=0;return res.end('{"ok":true}');}
 if(req.url==='/api/customer/notifications/push/preview'&&req.method==='POST')return res.end(JSON.stringify({kind:dismissed?null:'payment_confirmed'}));
 if(['/api/customer/notifications/dismiss','/api/customer/notifications/dismiss-all'].includes(req.url)&&req.method==='POST'){dismissed=true;unread=0;return res.end('{"ok":true}');}
 if(req.url==='/api/health')return res.end('{"ok":true}');
 if(req.url==='/api/events'||req.url==='/api/event-categories'||req.url==='/api/organizers')return res.end('[]');
 res.statusCode=404;res.end('{}');
});
backend.listen(0,'127.0.0.1');await once(backend,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
assert.ok(existsSync('.next/standalone/server.js'),'Build standalone first');
mkdirSync('.next/standalone/.next',{recursive:true});cpSync('public','.next/standalone/public',{recursive:true});cpSync('.next/static','.next/standalone/.next/static',{recursive:true});
const base='http://127.0.0.1:'+port,app=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,PORT:String(port),HOSTNAME:'127.0.0.1',EVENTORA_PUBLIC_ORIGIN:base,LARAVEL_API_URL:'http://127.0.0.1:'+backend.address().port+'/api'},stdio:['ignore','pipe','pipe']});
let logs='';app.stdout.on('data',d=>logs+=d);app.stderr.on('data',d=>logs+=d);
try{
 let started=false;for(let i=0;i<60;i++){try{await fetch(base+'/api/health');started=true;break;}catch{await new Promise(r=>setTimeout(r,200));}}
 assert.ok(started,logs);
 for(const route of ['/fr','/ar','/fr/account','/ar/account','/sw.js'])assert.equal((await fetch(base+route)).status,200,route);
 let r=await fetch(base+'/api/customer/notifications?page=2');assert.equal(r.status,401);
 r=await fetch(base+'/api/customer/notifications?page=2',{headers:{cookie}});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal((await r.json()).items[0].kind,'payment_confirmed');
 r=await fetch(base+'/api/customer/notifications/read-all',{method:'POST',headers:{cookie,origin:'https://evil.example','content-type':'application/json'},body:'{}'});assert.equal(r.status,403);
 r=await fetch(base+'/api/customer/notifications/read-all',{method:'POST',headers:{cookie,origin:base,'content-type':'application/json'},body:'{}'});assert.equal(r.status,200);
 r=await fetch(base+'/api/customer/notifications/count',{headers:{cookie}});assert.equal((await r.json()).unread,0);
 const post=(path,body={},requestOrigin=base,c=cookie)=>fetch(base+'/api/customer/notifications/'+path,{method:'POST',headers:{cookie:c,origin:requestOrigin,'content-type':'application/json'},body:JSON.stringify(body)});
 r=await post('push/preview',{device:'b'.repeat(64)});assert.equal(r.status,200);assert.equal((await r.json()).kind,'payment_confirmed');
 r=await post('dismiss-all',{},base,'');assert.equal(r.status,401);
 r=await post('dismiss-all',{},'https://evil.example');assert.equal(r.status,403);
 r=await post('dismiss',{id});assert.equal(r.status,200);
 r=await post('dismiss-all');assert.equal(r.status,200);
 r=await fetch(base+'/api/customer/notifications?page=2',{headers:{cookie}});assert.deepEqual((await r.json()).items,[]);
 r=await post('push/preview',{device:'b'.repeat(64)});assert.equal((await r.json()).kind,null);
 console.log('V41.1 standalone HTTP: 5 FR/AR/worker routes + 12 private inbox requests against fake API PASS');
}catch(e){console.error(logs);throw e;}finally{app.kill();backend.close();}
