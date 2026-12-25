import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const require=createRequire(import.meta.url);
function compile(p){const compiledModule={exports:{}};new Function('require','module','exports',ts.transpile(read(p),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(require,compiledModule,compiledModule.exports);return compiledModule.exports;}
const {offerSeconds,durationLabel,waitlistLabel}=compile('../src/lib/waitlist.ts');
assert.equal(offerSeconds('2026-12-24T12:30:00Z',Date.parse('2026-12-24T12:00:00Z')),1800);
assert.equal(offerSeconds('2026-12-24T12:30:00Z',Date.parse('2026-12-24T12:30:01Z')),0);
assert.equal(durationLabel(1799),'29:59');assert.equal(durationLabel(0),'0:00');
assert.equal(waitlistLabel('offered','fr'),'Place disponible');assert.equal(waitlistLabel('expired','ar'),'انتهت المهلة');
const proxy=compile('../src/app/api/[...path]/route.ts'),{NextRequest}=require('next/server');
const prior=globalThis.fetch,orig=process.env.EVENTORA_PUBLIC_ORIGIN;process.env.EVENTORA_PUBLIC_ORIGIN='https://test.example';
const request=(path,method,cookie='',origin='https://test.example')=>new NextRequest('https://test.example/api/'+path,{method,headers:{host:'test.example',origin,cookie},...(method==='POST'?{body:'{}'}:{})});
const context=path=>({params:Promise.resolve({path:path.split('/')})});
try{
 let forwarded=[];globalThis.fetch=async(url,options)=>{forwarded.push([url,options.headers.Authorization]);return Response.json({ok:true});};
 for(const [path,method,cookie,wanted] of [['customer/waitlist','GET','eventora_session=staff',401],['customer/waitlist/1/claim','POST','eventora_session=staff',401],['admin/waitlist','GET','tixora_customer_session=client',401],['customer/waitlist','POST','tixora_customer_session=client',200],['customer/waitlist/1/claim','POST','tixora_customer_session=client',200],['admin/waitlist/1','POST','eventora_session=staff',200]]){
  const response=await proxy[method](request(path,method,cookie),context(path));assert.equal(response.status,wanted,path);
 }
 assert.equal(forwarded.length,3);assert.equal(forwarded[0][1],'Bearer client');assert.equal(forwarded[2][1],'Bearer staff');
 assert.equal((await proxy.POST(request('customer/waitlist/1/claim','POST','tixora_customer_session=client','https://evil.example'),context('customer/waitlist/1/claim'))).status,403);
 assert.equal((await proxy.POST(request('customer/waitlist/abc/claim','POST','tixora_customer_session=client'),context('customer/waitlist/abc/claim'))).status,404);
}finally{globalThis.fetch=prior;if(orig===undefined)delete process.env.EVENTORA_PUBLIC_ORIGIN;else process.env.EVENTORA_PUBLIC_ORIGIN=orig;}
console.log('V22: expiry countdown, localized status labels, actual proxy access separation, origin and endpoint checks — PASS (mock upstream)');
