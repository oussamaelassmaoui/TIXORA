import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
// No actual account or Laravel state. The mock returns known roles only for authenticated requests.
const roles=['scanner','manager','organizer','admin'];
const calls=[];
const backend=createServer((req,res)=>{
  calls.push({url:req.url,authorization:req.headers.authorization});
  res.setHeader('content-type','application/json');
  if(req.url==='/api/admin/me'){
    const role=(req.headers.authorization??'').replace('Bearer fixture-','');
    if(roles.includes(role))return res.end(JSON.stringify({id:1,role,name:'Fixture'}));
  }
  res.statusCode=401;res.end(JSON.stringify({message:'Unauthorized'}));
});
backend.listen(0,'127.0.0.1');await once(backend,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const child=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,LARAVEL_API_URL:'http://127.0.0.1:'+backend.address().port+'/api'},stdio:['ignore','pipe','pipe']});
let logs='';child.stdout.on('data',data=>logs+=data);child.stderr.on('data',data=>logs+=data);
const base='http://127.0.0.1:'+port;
try{
 let up=false;for(let i=0;i<80;i++){try{if((await fetch(base+'/pro-sw.js')).ok){up=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
 assert.ok(up,logs);
 const sw=await fetch(base+'/pro-sw.js');assert.equal(sw.status,200);
 assert.match(sw.headers.get('content-type'),/javascript/);assert.match(sw.headers.get('cache-control'),/no-store/);
 assert.equal(sw.headers.get('service-worker-allowed'),'/pro/');
 assert.match(await sw.text(),/tixora-pro-offline-/);
 const clientSw=await fetch(base+'/sw.js');assert.equal(clientSw.headers.get('service-worker-allowed'),'/');
 const manifest=await fetch(base+'/branding/tixora-pro.webmanifest');assert.equal(manifest.status,200);
 assert.match(manifest.headers.get('content-type'),/application\/manifest\+json/);
 const pro=await manifest.json();assert.equal(pro.scope,'/pro/');assert.equal(pro.id,'/pro/');
 for(const icon of pro.icons)assert.equal((await fetch(base+icon.src)).status,200);
 const redirect=await fetch(base+'/pro',{redirect:'manual'});assert.equal(redirect.status,307);assert.equal(redirect.headers.get('location'),'/pro/fr');
 for(const locale of ['fr','ar']){
   const offline=await fetch(base+'/pwa/pro-offline-'+locale+'.html');assert.equal(offline.status,200);
   assert.ok((await offline.text()).includes('href="/pro/'+locale+'"'));
   const response=await fetch(base+'/pro/'+locale);assert.equal(response.status,200);
   const html=await response.text();
   assert.ok(html.includes('/branding/tixora-pro.webmanifest'));
   assert.ok(!html.includes('/branding/tixora.webmanifest'));
   assert.ok(html.includes('/branding/pro-icon-180.png'));
   assert.ok(html.includes('name="theme-color" content="#17132b"'));
   assert.ok(html.includes('noindex')&&html.includes('lang="'+locale+'"'));
   assert.ok(html.includes('dir="'+(locale==='ar'?'rtl':'ltr')+'"'));
   for(const path of ['/'+locale,'/'+locale+'/admin']){
     const old=await fetch(base+path);assert.equal(old.status,200);
     const page=await old.text();assert.ok(page.includes('/branding/tixora.webmanifest'));assert.ok(!page.includes('/branding/tixora-pro.webmanifest'));
   }
 }
 assert.equal((await fetch(base+'/pro/en')).status,404);
 const prior=calls.length;const denied=await fetch(base+'/api/admin/me');assert.equal(denied.status,401);assert.equal(calls.length,prior);
 for(const role of roles){
   const res=await fetch(base+'/api/admin/me',{headers:{cookie:'eventora_session=fixture-'+role}});
   assert.equal(res.status,200);assert.equal((await res.json()).role,role);assert.match(res.headers.get('cache-control'),/no-store/);
   assert.equal(calls.at(-1).authorization,'Bearer fixture-'+role);
 }
 console.log('V33 HTTP: both manifests and worker scopes, PRO redirects, FR/AR, noindex, icons, legacy routes, unauthenticated 401 and all 4 mocked role sessions — PASS.');
}catch(e){console.error(logs);throw e;}finally{child.kill();backend.close();}
