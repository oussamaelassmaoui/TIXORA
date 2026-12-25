// Run after npm run build. All data is synthetic and served by a local mock API.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {once} from 'node:events';
const origin='https://tixora-demo.ma';
const event={id:'event-test',status:'published',title:{fr:'Festival test SEO',ar:'مهرجان تجريبي'},description:{fr:'Description publique',ar:'وصف عام'},city:{fr:'Rabat',ar:'الرباط'},venue:{fr:'Salle test',ar:'قاعة اختبار'},date:'2027-12-01',price:90,remaining:5,image:'/images/festival.jpg',ticket_details:{time:'20:00'},ticket_categories:[]};
let outage=false;
const api=createServer((req,res)=>{res.setHeader('Content-Type','application/json');if(req.url==='/api/events'&&!outage)res.end(JSON.stringify([event,{...event,id:'draft',status:'draft'}]));else{res.statusCode=503;res.end('{}');}});
api.listen(0,'127.0.0.1');await once(api,'listening');
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{env:{...process.env,TIXORA_SITE_URL:origin,LARAVEL_API_URL:'http://127.0.0.1:'+api.address().port+'/api'},stdio:['ignore','pipe','pipe']});
let logs='';app.stdout.on('data',d=>logs+=d);app.stderr.on('data',d=>logs+=d);
const base='http://127.0.0.1:'+port;
async function get(path,agent='facebookexternalhit/1.1'){const res=await fetch(base+path,{headers:{'User-Agent':agent}});return {status:res.status,html:await res.text()};}
try{
 let started=false;
 for(let i=0;i<80;i++){try{await fetch(base+'/robots.txt');started=true;break;}catch{await new Promise(r=>setTimeout(r,250));}}
 assert.ok(started,logs);
 for(const [locale,title,agent] of [['fr','Festival test SEO','facebookexternalhit/1.1'],['ar','مهرجان تجريبي','WhatsApp/2.23']]){
  const {status,html}=await get('/'+locale+'/events/event-test?lang=es',agent);
  assert.equal(status,200);
  const head=html.split('</head>')[0];
  assert.ok(head.includes('property="og:title"')&&head.includes(title),head);
  assert.ok(head.includes(origin+'/images/festival.jpg'));
  assert.ok(head.includes('rel="canonical"')&&head.includes(origin+'/'+locale+'/events/event-test'));
  assert.ok(head.includes('hreflang="ar"')||head.includes('hrefLang="ar"'));
  assert.ok(html.includes('application/ld+json'));
  assert.ok(html.includes('/'+locale+'?event=event-test'));
 }
 assert.equal((await get('/fr/events/draft')).status,404);
 assert.equal((await get('/fr/events/missing')).status,404);
 const sitemap=await get('/sitemap.xml');assert.equal(sitemap.status,200);assert.ok(sitemap.html.includes(origin+'/fr/events/event-test'));assert.ok(!sitemap.html.includes('/events/draft'));
 const robots=await get('/robots.txt');assert.ok(robots.html.includes('Sitemap: '+origin+'/sitemap.xml'));
 const admin=await get('/fr/admin');assert.ok(admin.html.includes('noindex'));
 outage=true;const unavailable=await get('/fr/events/event-test');assert.ok(unavailable.html.includes('noindex'));assert.ok(unavailable.html.includes('momentanément indisponible'));
 const sitemapOutage=await get('/sitemap.xml');assert.equal(sitemapOutage.status,500);
 console.log('HTTP production: actual FR/AR HTML metadata for Facebook/WhatsApp user agents, booking link, 404 unpublished/missing, sitemap, robots, admin noindex, backend outage — PASS (mock Laravel).');
}catch(e){console.error(logs);throw e;}finally{app.kill();api.close();}
