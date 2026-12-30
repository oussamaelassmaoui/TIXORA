import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import vm from 'node:vm';
import sharp from 'sharp';
import ts from 'typescript';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const origin='https://tixora.test';
const files=['/pwa/pro-offline-fr.html','/pwa/pro-offline-ar.html','/branding/pro-icon-192.png','/pro/offline-scanner.html','/pro/offline-scanner-v51.js','/pro/offline-scanner-v51.css'];
const key='tixora-pro-offline-v51-1';

test('PRO uses a distinct identity, in-scope start URL and actual distinct icon files; V32 identity preserved',async()=>{
  const pro=JSON.parse(read('public/branding/tixora-pro.webmanifest'));
  const client=JSON.parse(read('public/branding/tixora.webmanifest'));
  assert.equal(client.id,'/');assert.equal(client.start_url,'/fr');assert.equal(client.scope,'/');
  assert.equal(pro.id,'/pro/');assert.equal(pro.start_url,'/pro/fr');assert.equal(pro.scope,'/pro/');
  assert.equal(pro.short_name,'TIXORA PRO');assert.equal(pro.display,'standalone');
  for(const icon of [...pro.icons,{src:'/branding/pro-icon-180.png',sizes:'180x180'}]){
    const png=readFileSync(new URL('../public'+icon.src,import.meta.url));
    const {width,height}=await sharp(png).metadata();assert.equal(width+'x'+height,icon.sizes);
    assert.ok(!png.equals(readFileSync(new URL('../public/branding/icon-192.png',import.meta.url))));
  }
  assert.ok(pro.icons.some(i=>i.purpose==='maskable'));
  const layout=read('src/app/pro/[locale]/layout.tsx');
  assert.ok(layout.includes("manifest:'/branding/tixora-pro.webmanifest'")&&layout.includes('robots:{index:false,follow:false}'));
  assert.ok(read('src/app/pro/[locale]/page.tsx').includes('<AdminGate locale={locale} pro/>'));
});

function worker(){
 const handlers=new Map(),stored=new Map(),requests=[],precached=[];
 let offline=false,claimed=0,skipped=0,status=200;
 const self={location:{origin},addEventListener:(name,fn)=>handlers.set(name,fn),skipWaiting:async()=>{skipped++},clients:{claim:async()=>{claimed++}}};
 const caches={async keys(){return [...stored.keys()]},async delete(k){return stored.delete(k)},async open(k){
   if(!stored.has(k))stored.set(k,new Map());const map=stored.get(k);
   return {async addAll(reqs){for(const req of reqs){
     assert.equal(req.credentials,'omit');assert.equal(req.redirect,'error');assert.equal(req.cache,'reload');
     const url=new URL(req.url);assert.equal(url.origin,origin);precached.push(url.pathname);map.set(url.pathname,new Response(url.pathname));
   }},async match(path){return map.get(path)?.clone()}};
 }};
 vm.runInNewContext(read('public/pro-sw.js'),{self,caches,URL,Request,Response,fetch:async(request,init)=>{
   requests.push({request,init});if(offline)throw Error('offline');return new Response('live',{status});
 }});
 return {stored,requests,precached,offline:v=>{offline=v},status:v=>{status=v},counts:()=>({claimed,skipped}),
 async lifecycle(name){let pending;handlers.get(name)({waitUntil:p=>{pending=p}});await pending;},
 request(path,{method='GET',mode='navigate',destination='document'}={}){let result;handlers.get('fetch')({request:{url:new URL(path,origin).href,method,mode,destination},respondWith:response=>{result=response}});return result;}};
}

test('PRO worker caches only six public static assets; preserves client and unrelated caches',async()=>{
 const w=worker();for(const name of ['tixora-offline-v32-1','external','tixora-pro-offline-old'])w.stored.set(name,new Map());
 await w.lifecycle('install');await w.lifecycle('activate');
 assert.deepEqual(w.precached,files);assert.deepEqual(w.counts(),{claimed:1,skipped:1});
 assert.deepEqual([...w.stored.keys()],['tixora-offline-v32-1','external',key]);
});
test('PRO network-first and offline FR/AR; API/private content never cached or queued',async()=>{
 const w=worker();await w.lifecycle('install');
 for(const path of ['/pro/fr','/pro/ar','/pro/fr?secret=fixture']){
   assert.equal(await (await w.request(path)).text(),'live');assert.equal(w.requests.at(-1).init.cache,'no-store');
 }
 w.status(503);assert.equal((await w.request('/pro/fr')).status,503);
 w.offline(true);assert.equal(await (await w.request('/pro/fr')).text(),files[0]);
 assert.equal(await (await w.request('/pro/ar')).text(),files[1]);
 assert.equal(await (await w.request(files[2],{mode:'no-cors',destination:'image'})).text(),files[2]);
 assert.equal(await (await w.request('/pro/offline-scanner.html?lang=ar')).text(),files[3]);
 assert.equal(await (await w.request(files[4],{mode:'cors',destination:'script'})).text(),files[4]);
 assert.equal(await (await w.request(files[5],{mode:'cors',destination:'style'})).text(),files[5]);
 assert.equal(w.request('/api/admin/offline-scan/events'),undefined);
 assert.equal(w.request('/api/admin/offline-scan/prepare',{method:'POST'}),undefined);
 for(const path of ['/api/admin/check-in','/api/admin/data','/api/admin/tickets/private/pdf','/api/logout','/fr','/ar/admin','/pro/fr/private.pdf','https://other.test/pro/fr'])
   assert.equal(w.request(path),undefined,path);
 for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal(w.request('/pro/fr',{method}),undefined);
 assert.equal(w.request('/pro/fr?_rsc=x',{mode:'cors',destination:''}),undefined);
 assert.equal(w.request('/_next/static/fixture.js',{mode:'cors',destination:'script'}),undefined);
 assert.deepEqual([...w.stored.get(key).keys()],files);
 for(const locale of ['fr','ar']){
   const page=read('public/pwa/pro-offline-'+locale+'.html');assert.match(page,new RegExp('href="/pro/'+locale+'"'));
   assert.doesNotMatch(page,/<script|\/api\/|https?:\/\//i);assert.ok(page.includes('noindex, nofollow'));
 }
});

function gateFixture(role,{unauthorized=false}={}){
 let effects=[],states=[],i=0;const requests=[];
 const hooks={useState:initial=>{const n=i++;if(!(n in states))states[n]=initial;return [states[n],v=>{states[n]=typeof v==='function'?v(states[n]):v}]},useEffect:fn=>effects.push(fn)};
 const scanner=()=>null,dashboard=()=>null;
 class ApiError extends Error{constructor(status){super('fixture');this.status=status}}
 const api=async(path,method)=>{requests.push({path,method});if(unauthorized)throw new ApiError(401);
   if(path==='admin/me')return {id:1,name:'Fixture',role};
   if(path==='admin/check-ins')return [];
   if(path==='admin/data')return {};
   throw Error('unexpected '+path);
 };
 const out={exports:{}};
 const modules={'react':hooks,'@/lib/api':{api,ApiError},'./dashboard':{default:dashboard},'./scanner-workspace':{default:scanner},'@/components/brand-logo':{default:()=>null}};
 new Function('require','module','exports',ts.transpile(read('src/components/admin/gate.tsx'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}))(name=>modules[name]??require(name),out,out.exports);
 function render(pro=true){i=0;effects=[];return out.exports.default({locale:'fr',pro})}
 return {render,requests,scanner,dashboard,async initialize(){render();effects[0]();await new Promise(resolve=>setImmediate(resolve));}};
}
test('exact same AdminGate dispatch: scanner limited to control history; admin, manager, organizer use dashboard',async()=>{
 for(const role of ['scanner','admin','manager','organizer']){
   const f=gateFixture(role);await f.initialize();
   assert.deepEqual(f.requests.map(r=>r.path),['admin/me',role==='scanner'?'admin/check-ins':'admin/data']);
   const element=f.render();assert.equal(element.type,role==='scanner'?f.scanner:f.dashboard);assert.equal(element.props.pro,true);assert.equal(element.props.user.role,role);
   assert.equal(f.render(false).props.pro,false);
 }
});
test('no authenticated session: gate renders login, no admin data or scan history fetched',async()=>{
 const f=gateFixture('scanner',{unauthorized:true});await f.initialize();
 assert.deepEqual(f.requests.map(r=>r.path),['admin/me']);
 const collect=node=>Array.isArray(node)?node.flatMap(collect):typeof node==='string'?[node]:node?.props?[...(node.props.type?[node.props.type]:[]),...collect(node.props.children)]:[];
 const output=collect(f.render());assert.ok(output.includes('Connexion équipe'));assert.ok(output.includes('password'));assert.ok(!output.includes('Fixture'));
});
test('PRO navigation stays in its scope when changing language, legacy links allow opening PRO',()=>{
 for(const file of ['dashboard.tsx','scanner-workspace.tsx','gate.tsx']){
   const src=read('src/components/admin/'+file);
   assert.ok(src.includes('/pro/fr')&&src.includes('/pro/ar'),file);
   assert.ok(src.includes('/pro/'),file);
 }
 const provider=read('src/components/pwa.tsx');assert.ok(provider.includes("pro?'/pro-sw.js':'/sw.js'"));assert.ok(provider.includes("scope:pro?'/pro/':'/'"));
});
