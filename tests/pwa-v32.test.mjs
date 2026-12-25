import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {test} from 'node:test';
import sharp from 'sharp';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const origin='https://tixora.test';
const files=['/pwa/offline-fr.html','/pwa/offline-ar.html','/branding/icon-192.png'];
const offlineKey='tixora-offline-v32-1';
function worker(){
  const handlers=new Map(),storage=new Map(),network=[],installed=[];
  let claimed=0,skipped=0,offline=false,serverStatus=200;
  const caches={
    async keys(){return [...storage.keys()]},
    async delete(key){return storage.delete(key)},
    async open(key){
      if(!storage.has(key))storage.set(key,new Map());
      const entries=storage.get(key);
      return {
        async addAll(requests){
          for(const req of requests){
            assert.equal(req.credentials,'omit');assert.equal(req.redirect,'error');assert.equal(req.cache,'reload');
            const url=new URL(req.url);assert.equal(url.origin,origin);
            installed.push(url.pathname);
            entries.set(url.pathname,new Response(url.pathname));
          }
        },
        async match(path){return entries.get(path)?.clone()},
      };
    },
  };
  const self={location:{origin},addEventListener:(name,fn)=>handlers.set(name,fn),skipWaiting:async()=>{skipped++},clients:{claim:async()=>{claimed++}}};
  vm.runInNewContext(read('public/sw.js'),{self,caches,URL,Request,Response,
    fetch:async(request,init)=>{network.push({request,init});if(offline)throw Error('offline');return new Response('live-server',{status:serverStatus});}});
  async function lifecycle(name){
    let pending;handlers.get(name)({waitUntil:p=>{pending=p}});assert.ok(pending);await pending;
  }
  function request(path,{method='GET',mode='navigate',destination='document'}={}){
    let response;
    handlers.get('fetch')({request:{url:new URL(path,origin).href,method,mode,destination},respondWith:value=>{response=value}});
    return response;
  }
  return {storage,network,installed,lifecycle,request,setOffline:value=>{offline=value},setStatus:value=>{serverStatus=value},counts:()=>({claimed,skipped})};
}

test('manifest retains app identity, scope and real brand icons',async()=>{
  const m=JSON.parse(read('public/branding/tixora.webmanifest'));
  assert.equal(m.id,'/');assert.equal(m.start_url,'/fr');assert.equal(m.scope,'/');assert.equal(m.display,'standalone');
  assert.equal(m.short_name,'TIXORA');assert.equal(m.lang,'fr');
  assert.ok(m.shortcuts.some(s=>s.url==='/fr/account'));
  for(const icon of m.icons){
    const meta=await sharp(readFileSync(new URL('../public'+icon.src,import.meta.url))).metadata();
    assert.equal(meta.width+'x'+meta.height,icon.sizes);
  }
});

test('real worker precaches only three public resources, activates safely and purges only old TIXORA caches',async()=>{
  const w=worker();
  w.storage.set('other-app-cache',new Map());w.storage.set('tixora-offline-v31',new Map());
  await w.lifecycle('install');await w.lifecycle('activate');
  assert.deepEqual(w.installed,files);assert.deepEqual(w.counts(),{claimed:1,skipped:1});
  assert.deepEqual([...w.storage.keys()],['other-app-cache',offlineKey]);
  assert.deepEqual([...w.storage.get(offlineKey).keys()],files);
});
test('online pages always use fresh network, keep actual HTTP errors and never enter cache',async()=>{
  const w=worker();await w.lifecycle('install');
  for(const path of ['/','/fr','/ar','/fr/account?ref=private','/fr/admin','/ar/organisateurs/demo']){
    assert.equal(await (await w.request(path)).text(),'live-server');
    assert.equal(w.network.at(-1).init.cache,'no-store');
  }
  w.setStatus(503);assert.equal((await w.request('/fr')).status,503);
  assert.deepEqual([...w.storage.get(offlineKey).keys()],files);
});
test('offline navigation uses local FR/AR page, never replays private or outdated data; fallback if cache was cleared',async()=>{
  const w=worker();await w.lifecycle('install');w.setOffline(true);
  for(const path of ['/','/fr','/fr/account','/fr/admin','/fr/events/secret'])assert.equal(await (await w.request(path)).text(),files[0]);
  for(const path of ['/ar','/ar/account','/ar/organisateurs/secret'])assert.equal(await (await w.request(path)).text(),files[1]);
  assert.equal(await (await w.request(files[2],{destination:'image',mode:'no-cors'})).text(),files[2]);
  w.storage.get(offlineKey).delete(files[0]);const fallback=await w.request('/fr');
  assert.equal(fallback.status,503);assert.match(await fallback.text(),/Hors connexion/);
  assert.deepEqual([...w.storage.get(offlineKey).keys()],files.slice(1));
});
test('worker bypasses API, QR, PDFs, Next scripts and RSC, all writes, other origins, and dynamic assets',async()=>{
  const w=worker();await w.lifecycle('install');w.setOffline(true);
  for(const path of ['/api/orders','/api/admin/tickets/secret/pdf','/api/customer/orders','/api/admin/check-in','/fr/document.pdf','https://other.test/fr']){
    assert.equal(w.request(path),undefined,path);
  }
  for(const method of ['POST','PUT','PATCH','DELETE'])assert.equal(w.request('/fr/account',{method}),undefined);
  for(const path of ['/_next/static/chunks/app.js','/fr?_rsc=fixture','/api/covers/test.png','/branding/icon-192.png?new=1','/images/music.jpg']){
    assert.equal(w.request(path,{mode:'cors',destination:'image'}),undefined,path);
  }
  assert.equal(w.network.length,0);
});
test('FR/AR offline documents contain no scripts, live API calls or tokens, and installation labels are translatable',()=>{
  for(const locale of ['fr','ar']){
    const page=read('public/pwa/offline-'+locale+'.html');
    assert.ok(page.includes('lang="'+locale+'"'));assert.ok(page.includes('dir="'+(locale==='ar'?'rtl':'ltr')+'"'));
    assert.ok(page.includes('href="/'+locale+'"'));assert.ok(page.includes('noindex, nofollow'));
    assert.doesNotMatch(page,/<script|\/api\/|https?:\/\//i);
  }
  const src=read('src/components/pwa.tsx'),catalog=JSON.parse(read('backend/resources/translations/public-fr.json'));
  for(const [,label] of src.matchAll(/tr\('([^']*)',/g))assert.ok(catalog.includes(label),label);
  for(const marker of ['beforeinstallprompt','appinstalled','display-mode: standalone','standalone?:boolean','navigator.serviceWorker.register','isSecureContext','prompt.prompt()','prompt.userChoice'])assert.ok(src.includes(marker),marker);
  assert.ok(read('src/components/home.tsx').includes('<PwaInstall locale={locale} translate={tx}/>'));
});

test('actual install component click requests the browser prompt once, shows fallback instructions and hides in standalone',async()=>{
  const {createRequire}=await import('node:module');
  const {default:ts}=await import('typescript');
  const require=createRequire(import.meta.url);
  const ctx={ready:true,installed:false,online:true,ios:false,prompt:null,clearPrompt:()=>{ctx.prompt=null}};
  let states=[],refs=[],si=0,ri=0;
  const hooks={
    createContext:value=>({value}),
    useContext:()=>ctx,
    useState:initial=>{
      const index=si++;if(!(index in states))states[index]=initial;
      return [states[index],value=>{states[index]=typeof value==='function'?value(states[index]):value}];
    },
    useRef:initial=>{const index=ri++;return refs[index]??(refs[index]={current:initial})},
  };
  const out={exports:{}};
  new Function('require','module','exports',ts.transpile(read('src/components/pwa.tsx'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}))(
    name=>name==='react'?hooks:require(name),out,out.exports);
  function render(locale='fr'){si=0;ri=0;return out.exports.PwaInstall({locale,translate:v=>v});}
  function find(node,predicate){
    if(!node||typeof node!=='object')return undefined;
    if(Array.isArray(node)){for(const child of node){const found=find(child,predicate);if(found)return found;}return undefined;}
    if(predicate(node))return node;return find(node.props?.children,predicate);
  }
  function click(tree){return find(tree,node=>node.type==='button'&&node.props.className==='btn pwa-install-button').props.onClick();}
  assert.ok(render());
  await click(render());assert.ok(find(render(),n=>n.props?.id==='pwa-install-help'));
  ctx.ios=true;assert.ok(JSON.stringify(render('ar')).includes('الشاشة الرئيسية'));
  // Fresh UI state with a real simulated asynchronous native prompt.
  states=[];refs=[];let calls=0,resolveChoice;
  const choice=new Promise(resolve=>{resolveChoice=resolve});
  ctx.prompt={prompt:async()=>{calls++},userChoice:choice};
  const pending=click(render());await click(render());assert.equal(calls,1);
  resolveChoice({outcome:'dismissed'});await pending;assert.equal(ctx.prompt,null);
  assert.equal(find(render(),n=>n.props?.id==='pwa-install-help'),undefined);
  ctx.prompt={prompt:async()=>{throw Error('unavailable')},userChoice:Promise.resolve({outcome:'dismissed'})};
  await click(render());assert.ok(find(render(),n=>n.props?.id==='pwa-install-help'));
  ctx.installed=true;assert.equal(render(),null);
  ctx.installed=false;ctx.online=false;assert.equal(render(),null);
  ctx.online=true;ctx.ready=false;assert.equal(render(),null);
});
