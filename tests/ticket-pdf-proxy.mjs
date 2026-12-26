import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn,spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {setTimeout as sleep} from 'node:timers/promises';
const code='1234567890ABCDEF'.repeat(3),order='01234567-89ab-cdef-0123-456789abcdef';
const fixture=spawnSync(process.execPath,['backend/resources/ticket-pdf/render-ticket.mjs'],{input:JSON.stringify({locale:'fr',demo:true,order:{id:'DEMO',customer:'Test',quantity:1,unitPrice:100},event:{title:'Test',city:'Rabat',venue:'Salle',date:'2030-01-01',category:'music'},tickets:[{code}]}),maxBuffer:12*1024*1024});
assert.equal(fixture.status,0,fixture.stderr.toString());
const pdf=fixture.stdout;let requests=0,scenario='ok',lastRef;
const backend=createServer(async(req,res)=>{
 requests++;
 assert.match(req.headers['x-tixora-pdf-ref'],/^[a-f0-9]{32}$/);lastRef=req.headers['x-tixora-pdf-ref'];
 assert.match(req.headers.accept,/application\/json, application\/pdf/);
 if(req.method==='POST'){
  let body='';for await(const part of req)body+=part;
  assert.equal(JSON.parse(body).token,'demo-token');
  assert.equal(req.headers.authorization,undefined);
 }else assert.match(req.headers.authorization??'',/^Bearer (staff-fixture|customer-fixture)$/);
 if(scenario==='denied'){res.writeHead(404,{'Content-Type':'application/json'});res.end(JSON.stringify({message:'private internal detail'}));return;}
 if(scenario==='expired'){res.writeHead(401,{'Content-Type':'application/json'});res.end('{}');return;}
 if(scenario==='failed'){res.writeHead(500,{'Content-Type':'text/html'});res.end('<html>private path</html>');return;}
 if(scenario==='html'){res.writeHead(200,{'Content-Type':'text/html'});res.end('<html>not a pdf</html>');return;}
 if(scenario==='truncated'){res.writeHead(200,{'Content-Type':'application/pdf'});res.end('%PDF-1.4\n truncated');return;}
 if(scenario==='large'){res.writeHead(200,{'Content-Type':'application/pdf','Content-Length':9*1024*1024});res.end(Buffer.alloc(9*1024*1024));return;}
 res.writeHead(200,{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="untrusted-name.pdf"'});res.end(pdf);
});
backend.listen(18081,'127.0.0.1');await once(backend,'listening');
const base='http://127.0.0.1:18082';
const child=spawn(process.execPath,['.next/standalone/server.js'],{env:{...process.env,PORT:'18082',HOSTNAME:'127.0.0.1',LARAVEL_API_URL:'http://127.0.0.1:18081/api',EVENTORA_PUBLIC_ORIGIN:base},stdio:['ignore','ignore','inherit']});
try{
 let ready=false;for(let i=0;i<60;i++){try{await fetch(base+'/api/admin/me');ready=true;break;}catch{await sleep(250);}}assert.ok(ready);
 const admin='/api/admin/tickets/'+code+'/pdf',customer='/api/customer/orders/'+order+'/tickets/'+code+'/pdf',guest='/api/orders/'+order+'/pdf';
 const h={Cookie:'eventora_session=staff-fixture'},c={Cookie:'tixora_customer_session=customer-fixture'};
 let r=await fetch(base+admin);assert.equal(r.status,401);assert.equal(requests,0);
 for(const [path,headers,view] of [[admin,h,false],[admin,h,true],[customer,c,true],['/api/admin/orders/'+order+'/pdf',h,false],['/api/customer/orders/'+order+'/pdf',c,false]]){
  r=await fetch(base+path+(view?'?view=inline':''),{headers});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/pdf');assert.match(r.headers.get('content-disposition'),view?/^inline; filename="TIXORA-/:/^attachment; filename="TIXORA-/);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal(r.headers.get('x-tixora-pdf-ref'),lastRef);if(r.headers.has('content-length'))assert.equal(Number(r.headers.get('content-length')),pdf.length);assert.deepEqual(Buffer.from(await r.arrayBuffer()),pdf);
 }
 r=await fetch(base+guest,{method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify({token:'demo-token'})});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),pdf);
 for(const [name,status] of [['denied',404],['expired',401],['failed',502],['html',502],['truncated',502],['large',502]]){
  scenario=name;r=await fetch(base+customer,{headers:c});assert.equal(r.status,status,name);assert.match(r.headers.get('content-type'),/application\/json/);const body=await r.json();assert.equal(body.reference,lastRef);assert.equal(body.message,'Ticket PDF unavailable');assert.equal(r.headers.get('cache-control'),'private, no-store');if(status===401)assert.match(r.headers.get('set-cookie'),/tixora_customer_session=/);
 }
 console.log('PDF proxy: authenticated admin/customer, anonymous denial, guest POST, inline/attachment, byte-exact PDF, no-store, safe errors and correlation — PASS');
}finally{child.kill();backend.close();}
