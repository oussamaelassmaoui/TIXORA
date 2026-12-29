import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
const id='01234567-89ab-cdef-0123-456789abcdef';
const fixture=spawnSync(process.execPath,['backend/resources/ticket-pdf/render-private-invitation.mjs'],{input:JSON.stringify({preview:true,event:{title:'Test',date:'2027-01-01',time:'19:00',venue:'Salle'},design:{theme:'classic',locale:'fr',format:'a5',orientation:'portrait',accent:'#946e35'},guests:[{name:'Exemple',places:1}]}),maxBuffer:10*1024*1024});
assert.equal(fixture.status,0);let requests=0;
const backend=createServer(async(req,res)=>{
 requests++;if(req.url.endsWith('/private-rsvp'))assert.equal(req.headers.authorization,undefined);else assert.equal(req.headers.authorization,'Bearer fixture');
 const body=[];for await(const part of req)body.push(part);
 const bytes=Buffer.concat(body);
 if(req.url.endsWith('/sheet')){
  assert.match(req.headers['content-type'],/^multipart\/form-data; boundary=/);assert.ok(bytes.includes(Buffer.from('Nom;Personnes')));
 }else if(req.url.endsWith('/payment'))assert.equal(JSON.parse(bytes).amount_cents,25000);
 if(req.url.endsWith('/batch/2/pdf')){res.writeHead(429,{'Content-Type':'application/json','Retry-After':'17'});res.end('{}');return;}
 if(req.url.endsWith('/pdf')){res.writeHead(200,{'Content-Type':'application/pdf'});res.end(fixture.stdout);}
 else{res.writeHead(200,{'Content-Type':'application/json'});res.end('{}');}
});
backend.listen(18191,'127.0.0.1');await once(backend,'listening');const base='http://127.0.0.1:18192';
const child=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,PORT:'18192',HOSTNAME:'127.0.0.1',LARAVEL_API_URL:'http://127.0.0.1:18191/api',EVENTORA_PUBLIC_ORIGIN:base},stdio:['ignore','ignore','inherit']});
try{
 let ready=false;for(let i=0;i<60;i++){try{await fetch(base+'/api/admin/me');ready=true;break;}catch{await sleep(250);}}assert.ok(ready);
 const path=base+'/api/admin/private-events',headers={Cookie:'eventora_session=fixture',Origin:base};
 assert.equal((await fetch(path)).status,401);assert.equal(requests,0);
 assert.equal((await fetch(path+'/../private-events/'+id+'/payment',{method:'POST',headers:{...headers,Origin:'https://example.invalid'},body:'{}'})).status,403);
 assert.equal((await fetch(base+'/api/private-events',{headers})).status,404);
 assert.equal((await fetch(path,{headers})).status,200);
 assert.equal((await fetch(path+'/'+id+'/reopen',{method:'POST',headers})).status,200);
 const form=new FormData();form.append('file',new Blob(['Nom;Personnes\nTest;1']), 'guests.csv');
 assert.equal((await fetch(path+'/'+id+'/sheet',{method:'POST',headers,body:form})).status,200);
 assert.equal((await fetch(path+'/'+id+'/payment',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({amount_cents:25000})})).status,200);
 for(const suffix of ['/preview/pdf','/guests/'+id+'/pdf','/batch/1/pdf']){
  const r=await fetch(path+'/'+id+suffix,{headers});assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.match(r.headers.get('content-disposition'),/TIXORA-invitations.pdf/);assert.deepEqual(Buffer.from(await r.arrayBuffer()),fixture.stdout);
 }
 const limited=await fetch(path+'/'+id+'/batch/2/pdf',{headers});assert.equal(limited.status,429);assert.equal(limited.headers.get('retry-after'),'17');assert.match(limited.headers.get('x-tixora-pdf-ref'),/^[a-f0-9]{32}$/);
 const biz=base+'/api/admin/private-business/'+id;
 assert.equal((await fetch(biz)).status,401);
 assert.equal((await fetch(biz,{headers})).status,200);
 assert.equal((await fetch(biz+'/documents',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({kind:'quote'})})).status,200);
 assert.equal((await fetch(biz+'/documents/'+id+'/pdf',{headers})).status,200);
 assert.equal((await fetch(base+'/api/private-rsvp',{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({token:'a'.repeat(64)})})).status,200);
 const big=new FormData();big.append('file',new Blob([Buffer.alloc(500*1024)]),'big.xlsx');const n=requests;assert.equal((await fetch(path+'/'+id+'/sheet',{method:'POST',headers,body:big})).status,413);assert.equal(requests,n);
 console.log('Private proxy: auth, origin, private paths, multipart, payment JSON, PDF bytes and size limits PASS');
}finally{child.kill();backend.close();}
