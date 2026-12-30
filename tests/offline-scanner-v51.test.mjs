import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {validatePack,localScan,applyResults,CODE} from '../scripts/offline-scanner-core.mjs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const sessionId=randomUUID(), eventId=randomUUID(),now=Date.parse('2026-12-30T10:00:00Z');
const hash=createHash('sha256').update('A'.repeat(48)).digest('hex');
const proof='b'.repeat(64);
const pack={sessionId,eventId,title:{fr:'Test',ar:'اختبار'},serverNow:new Date(now).toISOString(),expiresAt:new Date(now+7200000).toISOString(),tickets:[{id:'1',hash,proof}]};
const state=()=>({kind:'ready',pack,entries:[],offset:0,lastSeen:now});
test('V51 validates exact event/session roster and refuses malformed/duplicate/oversized rows',()=>{
 assert.equal(validatePack(pack,sessionId,eventId),true);
 assert.equal(validatePack(pack,randomUUID(),eventId),false);
 assert.equal(validatePack({...pack,tickets:[...pack.tickets,...pack.tickets]},sessionId,eventId),false);
 assert.equal(validatePack({...pack,tickets:[{id:'1',hash,proof:'bad'}]},sessionId,eventId),false);
 assert.equal(validatePack({...pack,expiresAt:new Date(now+7200001).toISOString()},sessionId,eventId),false);
 assert.equal(validatePack({...pack,tickets:[]},sessionId,eventId),false);
 assert.equal(CODE.test('a'.repeat(48).toUpperCase()),true);
 assert.equal(CODE.test('P-'+'A'.repeat(48)),false);
});
test('V51 offline scan only admits after local commit; duplicates and expiry rejected',()=>{
 const original=state(),id=randomUUID();const first=localScan(original,hash,now+100,id);
 assert.equal(first.result,'pending');assert.equal(original.entries.length,0);
 assert.equal(first.state.entries[0].clientId,id);
 assert.equal(first.state.entries[0].ticketId,'1');
 assert.equal(localScan(first.state,hash,now+200,randomUUID()).result,'used');
 assert.equal(localScan(first.state,'c'.repeat(64),now+200,randomUUID()).result,'invalid');
 assert.equal(localScan(first.state,hash,now+7200000,randomUUID()).result,'expired');
 assert.equal(localScan(first.state,hash,now-100,randomUUID()).result,'expired');
 assert.equal(localScan({...first.state,closing:true},hash,now+200,randomUUID()).result,'expired');
});
test('V51 sync refuses partial, malformed, unrelated replies, retains queue and applies server outcomes',()=>{
 const first=localScan(state(),hash,now+1,randomUUID()).state,batch=first.entries;
 for(const response of [{},{results:[]},{results:[{clientId:randomUUID(),result:'valid'}]},{results:[{clientId:batch[0].clientId,result:'fake'}]}])assert.equal(applyResults(first,batch,response),null);
 assert.equal(first.entries[0].status,'pending');
 for(const result of ['valid','used','invalid']){
  const next=applyResults(first,batch,{results:[{clientId:batch[0].clientId,result}]});assert.equal(next.entries[0].status,result);assert.equal(localScan(next,hash,now+2,randomUUID()).result,'used');
 }
});
test('V51 static contract: no raw QR in local roster, receipt retry, permission lock, no service worker API queue',()=>{
 const php=read('backend/app/Http/Controllers/OfflineScannerController.php'),routes=read('backend/routes/api.php'),normal=read('backend/app/Http/Controllers/EventoraController.php'),browser=read('scripts/offline-scanner.mjs');
 assert.match(php,/EventAccess::requireEvent/);assert.match(php,/EventAccess::active/);assert.match(php,/hash_hmac\('sha256'/);assert.match(php,/hash_equals\(\$this->proof/);
 assert.match(php,/offline_scan_receipts/);assert.match(php,/whereNull\('checked_at'\)->whereNull\('refund_id'\)/);assert.match(normal,/offline_scan_sessions.*whereNull\('closed_at'\)/);
 assert.match(routes,/can:eventora-operate[\s\S]*offline-scan\/prepare/);assert.match(browser,/indexedDB\.open/);assert.match(browser,/transaction\('station','readwrite'\)/);
 assert.match(browser,/crypto\.subtle\.digest/);assert.match(browser,/mediaDevices\.getUserMedia/);
 assert.match(read('public/pro/offline-scanner.html'),/Content-Security-Policy/);
 assert.match(read('public/pro/offline-scanner-v51.js'),/jsQR Apache-2.0/);
});
