// Actual Next route with mock Laravel, plus source integration checks. No real credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const route=read('../src/app/api/[...path]/route.ts');
const require=createRequire(import.meta.url),{NextRequest}=require('next/server'),mod={exports:{}};
const pdfMod={exports:{}};new Function('module','exports',ts.transpile(read('../src/lib/ticket-pdf.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(pdfMod,pdfMod.exports);
new Function('require','module','exports',ts.transpile(route,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(key=>key==='@/lib/ticket-pdf'?pdfMod.exports:require(key),mod,mod.exports);
const token='a'.repeat(64),cookie='tixora_customer_session',email='test@example.test';
const oldFetch=globalThis.fetch,oldOrigin=process.env.EVENTORA_PUBLIC_ORIGIN,oldSecure=process.env.EVENTORA_SECURE_COOKIE;
const endpoint=(path)=>({params:Promise.resolve({path:path.split('/')})});
function req(path,{base='http://127.0.0.1:3000',method='POST',body={},auth=false,origin=base}={}){
 const headers={host:new URL(base).host,origin};
 if(auth)headers.cookie=cookie+'='+token;
 return new NextRequest(base+'/api/'+path,{method,headers,...(method==='GET'?{}:{body:JSON.stringify(body)})});
}
let calls=0;
try{
 delete process.env.EVENTORA_PUBLIC_ORIGIN;process.env.EVENTORA_SECURE_COOKIE='false';
 for(const remember of [false,true]){
  const ttl=remember?2592000:28800;
  globalThis.fetch=async(_url,options)=>{
   calls++;assert.equal(JSON.parse(options.body).remember,remember);
   return Response.json({token,email,expiresIn:ttl});
  };
  const r=await mod.exports.POST(req('customer/verify-code',{body:{email,challenge:'b'.repeat(32),code:'123456',remember}}),endpoint('customer/verify-code'));
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{email});
  const c=r.cookies.get(cookie);assert.equal(c.value,token);assert.equal(c.maxAge,ttl);
  assert.equal(c.httpOnly,true);assert.equal(c.sameSite,'strict');assert.equal(c.secure,false);assert.equal(c.path,'/');
  assert.equal(r.headers.get('cache-control'),'no-store');
 }
 let before=calls;
 const disallowed=await mod.exports.POST(req('customer/verify-code',{origin:'https://other.test'}),endpoint('customer/verify-code'));
 assert.equal(disallowed.status,403);assert.equal(calls,before);
 process.env.EVENTORA_PUBLIC_ORIGIN='https://tixora.test';
 const https=await mod.exports.POST(req('customer/verify-code',{base:'https://tixora.test',body:{remember:true}}),endpoint('customer/verify-code'));
 assert.equal(https.cookies.get(cookie).secure,true);
 delete process.env.EVENTORA_PUBLIC_ORIGIN;
 for(const expiresIn of [1,999999999,undefined]){
  globalThis.fetch=async()=>Response.json({token,email,expiresIn});
  const r=await mod.exports.POST(req('customer/verify-code'),endpoint('customer/verify-code'));
  assert.equal(r.status,502);assert.equal(r.cookies.get(cookie),undefined);
 }
 globalThis.fetch=async(_url,options)=>{assert.equal(options.headers.Authorization,'Bearer '+token);return Response.json({email,orders:[],today:'2026-12-25'});};
 let orders=await mod.exports.GET(req('customer/orders',{method:'GET',auth:true}),endpoint('customer/orders'));
 assert.equal(orders.status,200);
 assert.equal((await mod.exports.GET(req('customer/orders',{method:'GET'}),endpoint('customer/orders'))).status,401);
 globalThis.fetch=async()=>Response.json({message:'expired'},{status:401});
 orders=await mod.exports.GET(req('customer/orders',{method:'GET',auth:true}),endpoint('customer/orders'));
 assert.equal(orders.status,401);assert.equal(orders.cookies.get(cookie).value,'');
 globalThis.fetch=async()=>{throw Error('unavailable');};
 let logout=await mod.exports.POST(req('customer/logout',{auth:true}),endpoint('customer/logout'));
 assert.equal(logout.status,503);assert.equal(logout.cookies.get(cookie),undefined);
 globalThis.fetch=async()=>Response.json({ok:true});
 logout=await mod.exports.POST(req('customer/logout',{auth:true}),endpoint('customer/logout'));
 assert.equal(logout.status,200);assert.equal(logout.cookies.get(cookie).value,'');
 // Admin remains on its original 8-hour cookie, separated from customer identity.
 globalThis.fetch=async()=>Response.json({token:'staff-token',name:'Staff'});
 const admin=await mod.exports.POST(req('login'),endpoint('login'));
 assert.equal(admin.cookies.get('eventora_session').maxAge,28800);
 assert.equal(admin.cookies.get(cookie),undefined);
}finally{
 globalThis.fetch=oldFetch;
 for(const [key,value] of [['EVENTORA_PUBLIC_ORIGIN',oldOrigin],['EVENTORA_SECURE_COOKIE',oldSecure]]){if(value===undefined)delete process.env[key];else process.env[key]=value;}
}
const ui=read('../src/components/customer-account.tsx'),php=read('../backend/app/Http/Controllers/CustomerController.php');
assert.ok(ui.includes('challenge,code,remember'));
assert.ok(ui.includes('!data&&loadFailed'));assert.ok(ui.includes('Déconnexion non confirmée'));
assert.ok(php.includes("DB::table('customer_sessions')->insert"));
assert.ok(php.includes("hash('sha256',$token)"));assert.ok(php.includes('REMEMBER_SECONDS=2592000'));
assert.ok(php.includes("Cache::forget($this->sessionKey($token))"));
console.log('V30: actual proxy 8h/30d cookies, HTTPS, CSRF, server TTL validation, private orders, expiry, logout outage/success, admin isolation and UI/backend source integration — PASS.');
