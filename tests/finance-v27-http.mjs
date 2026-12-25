// Actual Next.js production proxy with a synthetic local upstream.
// Run after npm run build. Does not execute Laravel or verify its gates.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
let calls=[];
const upstream=createServer((req,res)=>{
 let body='';req.on('data',c=>body+=c);req.on('end',()=>{
  calls.push({url:req.url,method:req.method,auth:req.headers.authorization,body});
  res.setHeader('content-type','application/json');
  if(req.headers.authorization!=='Bearer test-admin'){res.statusCode=403;res.end('{"message":"Forbidden"}');return;}
  res.end('{"ok":true}');
 });
});
upstream.listen(0,'127.0.0.1');await once(upstream,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const env={...process.env,LARAVEL_API_URL:'http://127.0.0.1:'+upstream.address().port+'/api'};delete env.EVENTORA_PUBLIC_ORIGIN;
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env,stdio:['ignore','pipe','pipe']});
let logs='';app.stdout.on('data',d=>logs+=d);app.stderr.on('data',d=>logs+=d);
const base='http://127.0.0.1:'+port,id='12345678-1234-1234-1234-123456789abc',path='/api/admin/finance',cookie='eventora_session=test-admin';
const call=(p,method='GET',token=cookie,origin=base,body={confirmed:true})=>fetch(base+p,{method,headers:{...(token?{cookie:token}:{}),...(method!=='GET'?{origin,'content-type':'application/json'}:{})},...(method!=='GET'?{body:JSON.stringify(body)}:{})});
try{
 let started=false;
 for(let i=0;i<80;i++){try{await fetch(base+'/robots.txt');started=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}
 assert.ok(started,logs);
 assert.equal((await call(path,'GET','')).status,401);
 assert.equal((await call(path,'GET','tixora_customer_session=test-admin')).status,401);
 assert.equal(calls.length,0);
 for(const [p,m] of [[path,'GET'],[path+'/'+id,'GET'],[path+'/'+id+'/rate','PATCH'],[path+'/'+id+'/settlements','POST'],[path+'/'+id+'/settlements/'+id+'/void','POST']]){
  const before=calls.length,res=await call(p,m);assert.equal(res.status,200);assert.equal(calls.length,before+1);
  assert.equal(calls.at(-1).auth,'Bearer test-admin');assert.equal(calls.at(-1).url,p);assert.equal(calls.at(-1).method,m);
  assert.ok(res.headers.get('cache-control').includes('no-store'));
 }
 const before=calls.length;
 assert.equal((await call(path+'/'+id+'/rate','PATCH',cookie,'https://foreign.example')).status,403);
 assert.equal((await call(path+'/'+id+'/rate','GET')).status,404);
 assert.equal(calls.length,before);
 assert.equal((await call(path,'GET','eventora_session=test-scanner')).status,403);
 console.log('V27 actual Next proxy: 5 finance routes, staff-cookie requirement, customer-cookie rejection, cross-origin mutation blocked, method restriction, upstream 403, no-store — PASS (mock API).');
}catch(e){console.error(logs);throw e;}finally{app.kill();upstream.close();}
