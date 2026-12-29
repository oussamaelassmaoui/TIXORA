import test from 'node:test';
import assert from 'node:assert/strict';
import {retryZipRead,retryAfterSeconds} from '../src/lib/private-zip-retry.ts';
test('retry-after seconds and HTTP date',()=>{
 assert.equal(retryAfterSeconds('17'),17);
 assert.equal(retryAfterSeconds('Wed, 01 Jan 2027 00:00:10 GMT',Date.parse('2027-01-01T00:00:00Z')),10);
 assert.equal(retryAfterSeconds(null),undefined);
 assert.equal(retryAfterSeconds('invalid'),undefined);
});
test('resume only blocked invitation and wait exact retry-after plus one',async()=>{
 const attempts=[],waits=[],results=[];
 for(let i=0;i<3;i++){
  let calls=0;
  results.push(await retryZipRead(async()=>{attempts.push(i);if(i===1&&calls++===0)throw {status:429,retryAfter:2};return 'pdf'+i;},s=>waits.push(s),undefined,async()=>{}));
 }
 assert.deepEqual(results,['pdf0','pdf1','pdf2']);assert.deepEqual(attempts,[0,1,1,2]);assert.deepEqual(waits,[3,2,1]);
});
test('default wait, retry limit and no repeat on other errors',async()=>{
 let reads=0,waits=0;
 await assert.rejects(retryZipRead(async()=>{reads++;throw {status:429};},()=>waits++,undefined,async()=>{}),e=>e.status===429);
 assert.equal(reads,3);assert.equal(waits,130);
 reads=0;
 await assert.rejects(retryZipRead(async()=>{reads++;throw {status:403};},()=>assert.fail(),undefined,async()=>{}),e=>e.status===403);
 assert.equal(reads,1);
 await assert.rejects(retryZipRead(async()=>{throw {status:429,retryAfter:121};},()=>assert.fail(),undefined,async()=>{}),e=>e.status===429);
});
test('cancel during rate-limit wait prevents another request',async()=>{
 const ctl=new AbortController();let calls=0;
 await assert.rejects(retryZipRead(async()=>{calls++;throw {status:429,retryAfter:1};},()=>ctl.abort(),ctl.signal),{name:'AbortError'});
 assert.equal(calls,1);
});
