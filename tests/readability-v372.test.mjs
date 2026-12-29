import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const moduleUrl=(path,replacements={})=>{
 let js=ts.transpile(read(path),{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
 for (const [from,to] of Object.entries(replacements)) js=js.replace(from,to);
 return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
};
const {newestTicketRecords,newestCheckIns,tickets}=await import(moduleUrl('../src/lib/admin.ts',{'./refunds':moduleUrl('../src/lib/refunds.ts')}));
const record=(code,id,createdAt,extra={})=>({code,id,createdAt,orderId:'paid',used:false,...extra});
const records=Object.freeze([
 record('old',1,'2026-12-28T12:00:00Z',{used:true,checkedAt:'2026-12-29T18:00:00Z'}),
 record('newer',3,'2026-12-29T12:00:00Z',{used:true,checkedAt:'2026-12-29T14:00:00Z'}),
 record('same-time',4,'2026-12-29T12:00:00Z'),
 record('other',2,'2026-12-29T09:00:00Z'),
 record('refunded',5,'2026-12-29T13:00:00Z',{refundId:'refund'}),
 record('pending',6,'2026-12-29T15:00:00Z',{orderId:'pending'}),
]);
assert.deepEqual(newestTicketRecords(records).map(t=>t.code),['pending','refunded','same-time','newer','other','old']);
assert.equal(records[0].code,'old');
assert.deepEqual(tickets({orders:[{id:'paid',status:'paid'},{id:'pending',status:'pending'}],ticketRecords:records}).map(t=>t.code),['same-time','newer','other','old']);
assert.deepEqual(newestCheckIns(records.filter(t=>t.used)).map(t=>t.code),['old','newer']);
assert.deepEqual(newestTicketRecords([record('old'),record('new')]).map(t=>t.code),['new','old']);
assert.deepEqual(newestTicketRecords([record('new',7),record('old',3)]).map(t=>t.code),['new','old']);
assert.deepEqual(newestTicketRecords([]),[]);
const css=read('../src/app/[locale]/admin/admin.css');
assert.match(css,/\.a-table \.a-status,\.a-table \.a-method,\.a-table \.a-nowrap,\.a-table \.a-small-action\{white-space:nowrap;overflow-wrap:normal;word-break:normal\}/);
assert.match(css,/\.a-table-scroll\{[^}]*overflow:auto/);
assert.match(css,/\.a-table \.a-id,\.a-table \.a-reference\{[^}]*min-inline-size:22ch/);
assert.match(css,/\.a-table \.a-small-action\{display:inline-flex/);
assert.match(css,/\.a-table \.a-row-actions--stack\{flex-direction:column/);
assert.match(read('../src/app/globals.css'),/body\{word-break:normal;overflow-wrap:break-word\}/);
assert.match(read('../src/components/admin/dashboard.tsx'),/ticketTable\(newestCheckIns\(currentTickets\.filter\(x=>x.used\)\),true\)/);
assert.match(read('../backend/app/Http/Controllers/EventoraController.php'),/EventAccess::tickets\(\$actor\)->orderByDesc\('created_at'\)->orderByDesc\('id'\)/);
console.log('V37.2: ticket order, legacy API, refunds, check-in history, natural wrapping and local scrolling contracts PASS');
