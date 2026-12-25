// Run after npm run build; no real orders, users or email.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import sharp from 'sharp';
const event={id:'event-test',status:'published',title:{fr:'Festival test',ar:'مهرجان تجريبي'},description:{fr:'Description publique',ar:'وصف عام'},city:{fr:'Rabat',ar:'الرباط'},venue:{fr:'Salle test',ar:'قاعة اختبار'},date:'2027-12-01',price:90,remaining:5,image:'/images/festival.jpg',ticket_details:{time:'20:00'},ticket_categories:[]};
const api=createServer((req,res)=>{res.setHeader('Content-Type','application/json');if(req.url==='/api/events')res.end(JSON.stringify([event]));else{res.statusCode=503;res.end('{}');}});
api.listen(0,'127.0.0.1');await once(api,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,TIXORA_SITE_URL:'https://tixora-demo.ma',LARAVEL_API_URL:'http://127.0.0.1:'+api.address().port+'/api'},stdio:['ignore','pipe','pipe']});
let logs='';app.stdout.on('data',d=>logs+=d);app.stderr.on('data',d=>logs+=d);
const base='http://127.0.0.1:'+port;
try {
 let started=false;
 for(let i=0;i<80;i++){try{await fetch(base+'/robots.txt');started=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}
 assert.ok(started,logs);
 for(const locale of ['fr','ar']){
  for(const route of ['', '/events/event-test','/account','/admin']){
   const response=await fetch(base+'/'+locale+route,{headers:{'User-Agent':'facebookexternalhit/1.1'}});
   const html=await response.text();assert.equal(response.status,200,locale+route);
   assert.ok(html.includes('/branding/tixora.webmanifest'),locale+route+' manifest missing');
   assert.ok(html.includes('/branding/icon-180.png'),locale+route+' apple icon missing');
   if(route===''||route==='/events/event-test')assert.ok(html.includes('/branding/logo-navbar-dark.webp'),locale+route+' logo missing');
   assert.ok(!html.includes('/branding/tixora-original.webp'),locale+route+' old branding');
  }
 }
 const manifest=await fetch(base+'/branding/tixora.webmanifest');assert.equal(manifest.status,200);
 const m=await manifest.json();assert.equal(m.short_name,'TIXORA');
 for(const {src,sizes} of m.icons){const response=await fetch(base+src);assert.equal(response.status,200);const {width,height}=await sharp(Buffer.from(await response.arrayBuffer())).metadata();assert.equal(width+'x'+height,sizes);}
 for(const src of ['/favicon.ico?v=brand29','/branding/logo-full-dark.webp','/branding/logo-full-light.png','/branding/logo-navbar-white.png','/branding/symbol.svg'])assert.equal((await fetch(base+src)).status,200);
 console.log('V29: 8 FR/AR pages, shared branding, favicon, manifest, PWA icon dimensions and asset availability — PASS (mock Laravel).');
}catch(e){console.error(logs);throw e;}finally{app.kill();api.close();}
