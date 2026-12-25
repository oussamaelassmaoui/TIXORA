// Production Next server, synthetic API only. Run after npm run build.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const profile={slug:'studio-test',name:'Studio Public',description:'Public only',city:'Rabat',country:'Maroc',verified:true,website:'https://example.test/',instagram:'javascript:alert(1)',logo:null,cover:null,contactEmail:'public@example.test',email:'private@example.test',user_id:42};
const event={id:'event-test',status:'published',title:{fr:'Concert test',ar:'حفل تجريبي'},description:{fr:'Description',ar:'وصف'},city:{fr:'Rabat',ar:'الرباط'},venue:{fr:'Salle test',ar:'قاعة'},date:'2027-12-01',price:90,remaining:5,image:'/images/festival.jpg',ticket_categories:[],organizerProfile:profile};
const past={id:'past-test',title:{fr:'Ancien spectacle',ar:'عرض سابق'},city:event.city,date:'2025-12-01',image:'/images/music.jpg'};
let outage=false,hidden=false;
const api=createServer((req,res)=>{
 res.setHeader('Content-Type','application/json');
 if(req.url==='/api/events')res.end(JSON.stringify([event,{...event,id:'other',title:{fr:'Autre organisateur',ar:'آخر'},organizerProfile:{slug:'another',name:'Other'}}]));
 else if(req.url==='/api/organizers'&&!outage)res.end(JSON.stringify(hidden?[]:[{...profile,upcoming:1,total:2}]));
 else if(req.url==='/api/organizers/studio-test'&&!outage&&!hidden)res.end(JSON.stringify({profile,past:[past]}));
 else {res.statusCode=outage?503:404;res.end('{}');}
});
api.listen(0,'127.0.0.1');await once(api,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,TIXORA_SITE_URL:'https://tixora-demo.ma',LARAVEL_API_URL:'http://127.0.0.1:'+api.address().port+'/api'},stdio:['ignore','pipe','pipe']});
let logs='';app.stdout.on('data',d=>logs+=d);app.stderr.on('data',d=>logs+=d);
const base='http://127.0.0.1:'+port;
const get=async path=>{const r=await fetch(base+path,{headers:{'User-Agent':'facebookexternalhit/1.1'}});return {status:r.status,html:await r.text()};};
try{
 let started=false;for(let i=0;i<80;i++){try{await fetch(base+'/robots.txt');started=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}assert.ok(started,logs);
 for(const locale of ['fr','ar']){
  const d=await get('/'+locale+'/organisateurs');assert.equal(d.status,200);assert.ok(d.html.includes('Studio Public'));assert.ok(d.html.includes('/'+locale+'/organisateurs/studio-test'));
  const p=await get('/'+locale+'/organisateurs/studio-test');assert.equal(p.status,200);assert.ok(p.html.includes('Studio Public'));assert.ok(p.html.includes(locale==='fr'?'Ancien spectacle':'عرض سابق'));assert.ok(p.html.includes(locale==='fr'?'Concert test':'حفل تجريبي'));
  assert.ok(!p.html.includes('private@example.test'));assert.ok(!p.html.includes('javascript:alert(1)'));assert.ok(!p.html.includes('Autre organisateur'));assert.ok(p.html.includes('/'+locale+'/events/event-test'));
  assert.ok(!p.html.includes('/'+locale+'/events/past-test'));
  const e=await get('/'+locale+'/events/event-test');assert.equal(e.status,200);assert.ok(e.html.includes('/'+locale+'/organisateurs/studio-test'));
 }
 assert.equal((await get('/fr/organisateurs/missing')).status,404);
 assert.equal((await get('/api/admin/organizer-profiles')).status,401);
 hidden=true;assert.equal((await get('/fr/organisateurs/studio-test')).status,404);
 hidden=false;outage=true;const temp=await get('/fr/organisateurs/studio-test');assert.equal(temp.status,200);assert.ok(temp.html.includes('noindex'));assert.ok(temp.html.includes('momentanément indisponible'));
 console.log('V31 production HTTP: FR/AR directory/profile/event link, past/current isolation, safe fields, no unauthorized admin proxy, hidden/missing 404, outage noindex — PASS (mock Laravel).');
}catch(e){console.error(logs);throw e;}finally{app.kill();api.close();}
