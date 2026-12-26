import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
const fixture=new Uint8Array([82,73,70,70,1,2,3,4,87,69,66,80]);
let requests=0;
const backend=createServer(async(req,res)=>{
 try{
  requests++;
  if(req.url.startsWith('/api/covers/')){res.writeHead(200,{'Content-Type':'image/webp'});res.end(fixture);return;}
  assert.equal(req.headers.authorization,'Bearer fixture-token');
  const buffers=[];for await(const part of req)buffers.push(part);
  const raw=Buffer.concat(buffers);
  if(req.headers['content-type'].startsWith('multipart/form-data;')){
   const parsed=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':req.headers['content-type']},body:raw}).formData();
   const meta=JSON.parse(parsed.get('metadata'));assert.equal(meta.title,'Événement');
   const field=req.url.includes('organizer-profiles')?'logoUpload':'cover';
   assert.equal(parsed.get(field).type,'image/webp');
   assert.deepEqual(new Uint8Array(await parsed.get(field).arrayBuffer()),fixture);
   if(meta.fail){res.writeHead(400,{'Content-Type':'text/html'});res.end('<html>nginx error</html>');return;}
  }else{assert.equal(req.method,'PUT');assert.deepEqual(JSON.parse(raw),{title:'no image'});}
  res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true}));
 }catch(e){console.error(e);res.writeHead(500,{'Content-Type':'application/json'});res.end('{}');}
});
backend.listen(18081,'127.0.0.1');await once(backend,'listening');
const base='http://127.0.0.1:18082';
const child=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,PORT:'18082',HOSTNAME:'127.0.0.1',LARAVEL_API_URL:'http://127.0.0.1:18081/api',EVENTORA_PUBLIC_ORIGIN:base},stdio:['ignore','ignore','inherit']});
try{
 let ready=false;
 for(let i=0;i<60;i++){try{await fetch(base+'/api/admin/me');ready=true;break;}catch{await sleep(250);}}
 assert.ok(ready,'standalone started');
 const headers={Origin:base,Cookie:'eventora_session=fixture-token'};
 function form(field='cover',fail=false){const f=new FormData();f.set('metadata',JSON.stringify({title:'Événement',fail}));f.set(field,new File([fixture],'image.webp',{type:'image/webp'}));return f;}
 const path='/api/admin/events',edit=path+'/aabbcc/multipart',organizer='/api/admin/organizer-profiles/1/multipart';
 for(const [url,field] of [[path,'cover'],[edit,'cover'],[organizer,'logoUpload']]){
  const r=await fetch(base+url,{method:'POST',headers,body:form(field)});assert.equal(r.status,200,await r.text());
 }
 let r=await fetch(base+edit,{method:'POST',headers,body:form('cover',true)});assert.equal(r.status,400);assert.match(r.headers.get('content-type'),/json/);assert.ok(!(await r.text()).includes('<html>'));
 r=await fetch(base+path+'/aabbcc',{method:'PUT',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({title:'no image'})});assert.equal(r.status,200);
 r=await fetch(base+'/api/covers/'+'a'.repeat(32)+'.webp');assert.equal(r.status,200);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),fixture);
 const before=requests;
 r=await fetch(base+path,{method:'POST',headers:{Origin:base},body:form()});assert.equal(r.status,401);
 r=await fetch(base+path,{method:'POST',headers:{...headers,Origin:'https://wrong.test'},body:form()});assert.equal(r.status,403);
 const oversized=form();oversized.set('cover',new File([new Uint8Array(950*1024)],'big.webp',{type:'image/webp'}));r=await fetch(base+path,{method:'POST',headers,body:oversized});assert.equal(r.status,413);
 r=await fetch(base+edit,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:'{}'});assert.equal(r.status,415);
 assert.equal(requests,before);
 console.log('Standalone proxy: binary multipart + boundary, authentication, create/edit/organizer, WebP GET, HTML error, JSON no-image, 401/403/413/415: PASS');
}finally{child.kill();backend.close();}
