import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {spawnSync} from 'node:child_process';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url),read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
function load(f,imports={}){const m={exports:{}};new Function('require','module','exports',ts.transpile(read(f),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}))(x=>imports[x]??require(x),m,m.exports);return m.exports;}
const lib=load('../src/lib/seating.ts');
const sample=[
 {id:'a',categoryId:'vip',zone:1,row:1,number:1,label:'Z1-R1-S1',state:'available'},
 {id:'b',categoryId:'vip',zone:1,row:1,number:2,label:'Z1-R1-S2',state:'reserved'},
 {id:'c',categoryId:'vip',zone:1,row:1,number:3,label:'Z1-R1-S3',state:'blocked'},
 {id:'d',categoryId:'std',zone:2,row:1,number:1,label:'Z2-R1-S1',state:'available'}];
assert.deepEqual(lib.validSelection(['a','a','b','c','d'],sample,'vip',3),['a']);
assert.deepEqual(lib.validSelection(['a'],sample,'vip',0),[]);
assert.deepEqual(lib.toggleSeat(['a'],'a',1),[]);
assert.deepEqual(lib.toggleSeat(['a'],'d',1),['a']);
const Grid=load('../src/components/seat-map.tsx',{'@/lib/seating':lib,'@/lib/api':{api:()=>{}}}).SeatGrid;
for(const locale of ['fr','ar']){
 const html=renderToStaticMarkup(React.createElement(Grid,{seats:sample,selected:['a'],locale,onSeat:()=>{}}));
 assert.ok(html.includes('seat-cell available selected'));assert.ok(html.includes('seat-cell reserved'));assert.ok(html.includes('seat-cell blocked'));assert.ok(html.includes('aria-pressed="true"'));assert.ok(html.includes(locale==='fr'?'Scène / devant':'المنصة / الأمام'));
}
const routes=read('../backend/routes/api.php'),ctrl=read('../backend/app/Http/Controllers/EventoraController.php'),refund=read('../backend/app/Http/Controllers/RefundController.php'),service=read('../backend/app/Services/SeatInventory.php');
assert.ok(routes.includes("'/events/{id}/seats'")&&routes.includes("'/admin/events/{id}/seating'"));
assert.ok(ctrl.includes('SeatInventory::choose(')&&ctrl.includes('SeatInventory::claim($seats,$id)')&&ctrl.includes('SeatInventory::expireOrder($o)'));
assert.ok(refund.includes('SeatInventory::releaseRefunded($id,$selected)')&&refund.includes('SeatInventory::releaseOrder($id)'));
assert.ok(service.includes('whereNull(\'order_id\')')&&service.includes('Selected seats are no longer available.')&&service.includes('lockForUpdate()'));
const dir=mkdtempSync(join(tmpdir(),'seat-v28-'));
try{
 for(const locale of ['fr','ar']){
  const payload={demo:true,locale,order:{id:'test-order',customer:'Test',unitPrice:100,quantity:2,category:'Standard',paidAt:'2026-12-22T10:00:00Z'},event:{title:'Test places',category:'music',date:'2027-01-01',venue:'Test',city:'Rabat'},tickets:[{code:'A'.repeat(48),number:1,seatLabel:'Z1-R1-S1'},{code:'B'.repeat(48),number:2,seatLabel:'Z1-R1-S2'}]};
  const r=spawnSync(process.execPath,['scripts/render-ticket.mjs'],{input:JSON.stringify(payload),maxBuffer:12*1024*1024});assert.equal(r.status,0,r.stderr.toString());assert.ok(r.stdout.subarray(0,5).toString()==='%PDF-');
  const pdf=join(dir,locale+'.pdf');writeFileSync(pdf,r.stdout);
  const extract=spawnSync('pdftotext',[pdf,'-'],{encoding:'utf8'});
  if(!extract.error){assert.equal(extract.status,0);assert.ok(extract.stdout.includes('Z1-R1-S1'));assert.ok(extract.stdout.includes('Z1-R1-S2'));}
 }
}finally{rmSync(dir,{recursive:true,force:true});}
console.log('V28 selection safety, FR/AR rendered seat grid, PHP source contracts, 2 FR/AR PDFs with two distinct seat labels — PASS.');
