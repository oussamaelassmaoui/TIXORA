import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const calls=[],session=randomUUID();
const upstream=createServer(async(req,res)=>{
 let body='';for await (const chunk of req)body+=chunk;
 calls.push({path:req.url,method:req.method,authorization:req.headers.authorization,body});
 res.setHeader('content-type','application/json');
 if(req.headers.authorization!=='Bearer fixture-staff'){res.statusCode=403;return res.end(JSON.stringify({message:'Denied'}));}
 if(req.url.endsWith('/events'))return res.end(JSON.stringify({events:[]}));
 if(req.url.endsWith('/prepare'))return res.end(JSON.stringify({sessionId:session}));
 if(req.url.endsWith('/sync'))return res.end(JSON.stringify({results:[{clientId:JSON.parse(body).entries[0].clientId,result:'valid'}]}));
 if(req.url.endsWith('/close'))return res.end(JSON.stringify({closed:true}));
 res.statusCode=404;res.end('{}');
});
upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const base='http://127.0.0.1:'+port;
const env={...process.env,PORT:String(port),HOSTNAME:'127.0.0.1',LARAVEL_API_URL:'http://127.0.0.1:'+upstream.address().port+'/api'};delete env.EVENTORA_PUBLIC_ORIGIN;
const child=spawn(process.execPath,['.next/standalone/server.js'],{env,stdio:['ignore','pipe','pipe']});let logs='';child.stdout.on('data',v=>logs+=v);child.stderr.on('data',v=>logs+=v);
try{
 let ready=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/pro-sw.js')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,250));}assert.ok(ready,logs);
 for(const path of ['/pro/offline-scanner.html?lang=ar','/pro/offline-scanner-v51.js','/pro/offline-scanner-v51.css','/pwa/pro-offline-fr.html','/pwa/pro-offline-ar.html']){
  const response=await fetch(base+path);assert.equal(response.status,200,path);assert.ok((await response.text()).length>100,path);
 }
 const page=await fetch(base+'/pro/offline-scanner.html');assert.match(await page.text(),/Content-Security-Policy/);assert.match(page.headers.get('content-type'),/text\/html/);
 const api=base+'/api/admin/offline-scan/',cookie='eventora_session=fixture-staff';
 const missing=await fetch(api+'events');assert.equal(missing.status,401);assert.equal(calls.length,0);
 const get=await fetch(api+'events',{headers:{cookie}});assert.equal(get.status,200);assert.match(get.headers.get('cache-control'),/no-store/);
 const post=(path,body,origin=base)=>fetch(api+path,{method:'POST',headers:{cookie,origin,'content-type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post('prepare',{},'https://evil.example')).status,403);assert.equal(calls.length,1);
 assert.equal((await post('prepare',{eventId:randomUUID(),sessionId:session})).status,200);
 const entry={clientId:randomUUID(),ticketId:'1',hash:'a'.repeat(64),proof:'b'.repeat(64)};
 const sync=await post(session+'/sync',{entries:[entry]});assert.equal(sync.status,200);assert.equal((await sync.json()).results[0].clientId,entry.clientId);assert.deepEqual(JSON.parse(calls.at(-1).body),{entries:[entry]});
 assert.equal((await post(session+'/close',{})).status,200);
 assert.equal(calls.length,4);assert.ok(calls.every(c=>c.authorization==='Bearer fixture-staff'));
 assert.equal((await post('not-an-allowed-path',{})).status,404);
 console.log('V51 HTTP standalone: static offline shell, FR/AR links, authenticated proxy, no-store, origin rejection, prepare/sync/close against simulated API PASS');
}catch(e){console.error(logs);throw e;}finally{child.kill();upstream.close();}
