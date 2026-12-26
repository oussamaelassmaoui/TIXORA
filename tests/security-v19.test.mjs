import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,writeFileSync,chmodSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import ts from 'typescript';
import {createRequire} from 'node:module';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const compiled={exports:{}};
new Function('module','exports',ts.transpile(read('../src/lib/prepare-cover.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(compiled,compiled.exports);
assert.deepEqual(compiled.exports.coverSize(4000,2000),{width:1920,height:960});
assert.deepEqual(compiled.exports.coverSize(1000,500),{width:1000,height:500});
assert.deepEqual(compiled.exports.coverSize(1000,4000),{width:480,height:1920});
assert.throws(()=>compiled.exports.coverSize(0,100));
const proxy=read('../src/app/api/[...path]/route.ts');
assert.ok(!proxy.includes('requiresOtp'));
assert.ok(proxy.includes('httpOnly:true,sameSite:'));
assert.ok(proxy.includes('EVENTORA_PUBLIC_ORIGIN'));
const controller=read('../backend/app/Http/Controllers/EventoraController.php');
assert.ok(!controller.includes('AdminTotp::match'));
assert.ok(!controller.includes('admin_totp_required'));
assert.ok(!read('../backend/app/Providers/AppServiceProvider.php').includes('AdminTotp'));
assert.ok(!read('../backend/routes/console.php').includes('tixora:2fa-enable'));
assert.ok(!read('../src/components/admin/gate.tsx').includes('requiresOtp'));
assert.ok(!read('../src/components/admin/security-panel.tsx').includes('totpEnabled'));
assert.ok(controller.includes("where('reservation_key',\$reservationKey)".replace('\\$','$')));
assert.ok(controller.includes("whereNull('checked_at')->whereNull('refund_id')"));
assert.ok(read('../backend/app/Models/User.php').includes("'admin_totp_secret' => 'encrypted'"));
const home=read('../src/components/home.tsx');
for(const removed of ['pendingReservation','retryEvent','retryReservation','Réessayer la même réservation'])assert.ok(!home.includes(removed));
assert.ok(home.includes('bookingLock.current=false;setBookingBusy(false)'));
assert.ok(home.includes('requestId'));
const backup=fileURLToPath(new URL('../scripts/backup-db.mjs',import.meta.url));
if(process.platform!=='win32'){
 const dir=mkdtempSync(join(tmpdir(),'tixora-backup-test-'));
 try {
  const opt=join(dir,'client.cnf'),fake=join(dir,'mock-dump'),out=join(dir,'out');
  writeFileSync(opt,'[client]\n',{mode:0o600});writeFileSync(fake,'#!/bin/sh\nprintf "%s\\n" "-- dummy SQL fixture"\n',{mode:0o700});
  let result=spawnSync(process.execPath,[backup,opt,'test_db',out],{env:{...process.env,TIXORA_MYSQLDUMP_BINARY:fake},encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const names=readdirSync(out);assert.equal(names.length,1);assert.ok(names[0].endsWith('.sql'));assert.ok(readFileSync(join(out,names[0]),'utf8').includes('dummy SQL'));
  writeFileSync(fake,'#!/bin/sh\nprintf "partial"\nexit 1\n');chmodSync(fake,0o700);
  result=spawnSync(process.execPath,[backup,opt,'test_db',out],{env:{...process.env,TIXORA_MYSQLDUMP_BINARY:fake},encoding:'utf8'});
  assert.notEqual(result.status,0);assert.deepEqual(readdirSync(out),names);
 }finally{rmSync(dir,{recursive:true,force:true});}
}
// Execute the real Next route with a simulated upstream; no credential or network traffic.
const require=createRequire(import.meta.url);
const {NextRequest}=require('next/server');
const proxyModule={exports:{}};
const pdfMod={exports:{}};new Function('module','exports',ts.transpile(read('../src/lib/ticket-pdf.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(pdfMod,pdfMod.exports);
new Function('require','module','exports',ts.transpile(proxy,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(key=>key==='@/lib/ticket-pdf'?pdfMod.exports:require(key),proxyModule,proxyModule.exports);
const originalFetch=globalThis.fetch;
const beforeOrigin=process.env.EVENTORA_PUBLIC_ORIGIN;
process.env.EVENTORA_PUBLIC_ORIGIN='https://example.test';
try{
 const request=()=>new NextRequest('https://example.test/api/login',{method:'POST',headers:{host:'example.test',origin:'https://example.test','content-type':'application/json'},body:JSON.stringify({email:'test@example.test',password:'fixture'})});
 const context={params:Promise.resolve({path:['login']})};
 globalThis.fetch=async()=>Response.json({requiresOtp:true},{status:202});
 let res=await proxyModule.exports.POST(request(),context);
 assert.equal(res.status,502);assert.deepEqual(await res.json(),{message:'Invalid login response'});assert.notEqual(res.cookies.get('eventora_session')?.value,'fixture-token');
 globalThis.fetch=async()=>Response.json({token:'fixture-token',name:'Test'});
 res=await proxyModule.exports.POST(request(),context);
 assert.equal(res.status,200);assert.equal(res.cookies.get('eventora_session')?.value,'fixture-token');assert.ok(res.cookies.get('eventora_session')?.httpOnly);assert.ok(res.cookies.get('eventora_session')?.secure);assert.deepEqual(await res.json(),{name:'Test'});
 const bad=new NextRequest('https://example.test/api/login',{method:'POST',headers:{host:'example.test',origin:'http://example.test'},body:'{}'});
 res=await proxyModule.exports.POST(bad,context);assert.equal(res.status,403);
}finally{globalThis.fetch=originalFetch;if(beforeOrigin===undefined)delete process.env.EVENTORA_PUBLIC_ORIGIN;else process.env.EVENTORA_PUBLIC_ORIGIN=beforeOrigin;}
console.log('V20.2 password-only login and V19 retained security, cover sizing and backup simulation PASS');

// Execute the actual home submission functions (extracted from the TSX AST).
// Simulate failure followed by another valid booking; no browser or API required.
const ast=ts.createSourceFile('home.tsx',home,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
const bookingFns=[];
function visit(node){
 if(ts.isFunctionDeclaration(node)&&['sendReservation','reserve'].includes(node.name?.text))bookingFns.push(node.getText(ast));
 ts.forEachChild(node,visit);
}
visit(ast);assert.equal(bookingFns.length,2);
const bookingFixture=ts.transpile(bookingFns.join('\n'),{target:ts.ScriptTarget.ES2022});
const buildBooking=new Function(`
 const bookingLock={current:false}, selected={id:'event-1'}, canReserve=true,seatsReady=true,promoBusy=false,promoCode='',appliedQuote=null,quantity='1',locale='fr',selectedCategory='';
 let busy=false,message='',booking=null,refreshes=0,requests=[];
 const setBookingBusy=v=>busy=v,setBookingError=v=>message=v,setBooking=v=>booking=v,setFresh=()=>{},load=()=>{refreshes++;};
 const normalizePromo=()=>'',resetPromo=()=>{},setPromoError=()=>{},tr=(fr)=>fr;
 const api=async (endpoint,method,payload)=>{requests.push(payload);if(requests.length===1)throw Object.assign(new Error('Unavailable'),{status:503});return {reference:'ok',amount:100};};
 const FormData=class {get(key){return {customer:'Test',email:'test@example.test'}[key];}};
 ${bookingFixture}
 return { reserve, state:()=>({busy,message,booking,refreshes,requests,locked:bookingLock.current}) };
`);
const fixture=buildBooking();
const submit={preventDefault(){},currentTarget:{}};
await Promise.all([fixture.reserve(submit),fixture.reserve(submit)]);
assert.equal(fixture.state().requests.length,1);assert.equal(fixture.state().busy,false);assert.equal(fixture.state().locked,false);assert.match(fixture.state().message,/Consultez Mes billets/);
await fixture.reserve(submit);
assert.equal(fixture.state().requests.length,2);assert.notEqual(fixture.state().requests[0].requestId,fixture.state().requests[1].requestId);assert.equal(fixture.state().booking.reference,'ok');assert.equal(fixture.state().locked,false);
console.log('V20.2 booking: concurrent submit blocked, failed request released, subsequent new booking accepted — PASS (mock API)');
