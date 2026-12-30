import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url), read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
function load(file,imports={}){
 const m={exports:{}};
 new Function('require','module','exports',ts.transpile(read(file),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}))(key=>imports[key]??require(key),m,m.exports);
 return m.exports;
}
const finance=load('../src/lib/finance.ts');
const reportHelpers=load('../src/lib/pro-report.ts',{'./admin':{total:()=>{throw Error('not expected in finance render')}}});
for(const [value,result] of [['0',0],['10',1000],['10.25',1025],['10,2',1020],['100',10000],['100.01',null],['1.001',null],['1e1',null],['-1',null],['',null],['Infinity',null]])assert.equal(finance.decimalHundredths(value,10000),result);
assert.equal(finance.decimalHundredths('0.01',100000000000000),1);
assert.equal(finance.decimalHundredths('1000000000000.00',100000000000000),100000000000000);
assert.equal(finance.decimalHundredths('1000000000000.01',100000000000000),null);
for(const role of ['admin','organizer'])assert.equal(finance.financeAccess(role),true);
for(const role of ['manager','scanner','customer',''])assert.equal(finance.financeAccess(role),false);
const r={id:'event1',title:{fr:'Concert',ar:'حفلة'},date:'2026-12-31',organizer:'Partner',rateBps:1000,rateLocked:false,rateHistory:[],settlements:[],grossCents:30000,refundedCents:10000,pendingRefundCents:0,netCents:20000,availableCents:20000,commissionCents:2000,organizerShareCents:18000,commissionAvailableCents:2000,organizerAvailableCents:18000,platformRecordedCents:0,organizerRecordedCents:0,platformRoomCents:2000,organizerRoomCents:18000,platformExcessCents:0,organizerExcessCents:0};
function render(admin,locale,report=r){
 // Inject read-only fixture state for a static render; no network or production data.
 let i=0;const fixture=[[report],report.id,report,false,false,'','',0,'10','to_organizer','','','',false,'',''];
 const mockedReact={...React,useState:()=>[fixture[i++],()=>{}],useEffect:()=>{},useRef:()=>({current:false})};
 const Panel=load('../src/components/admin/finance-panel.tsx',{react:mockedReact,'@/lib/finance':finance,'@/lib/pro-report':reportHelpers,'@/lib/api':{api:()=>{throw Error('not expected')}}}).default;
 return renderToStaticMarkup(React.createElement(Panel,{admin,locale}));
}
const admin=render(true,'fr'),partner=render(false,'fr'),ar=render(false,'ar');
assert.ok(admin.includes('Enregistrer le taux')&&admin.includes('Enregistrer le règlement'));
assert.ok(!partner.includes('Enregistrer le taux')&&!partner.includes('Enregistrer le règlement'));
assert.ok(partner.includes('Synthèse financière'));
assert.ok(partner.includes('Part du collaborateur')&&partner.includes('Plafond théorique restant'));
assert.ok(ar.includes('حصة المنظم'));
assert.ok(!render(true,'fr',{...r,rateLocked:true}).includes('Enregistrer le taux'));
assert.ok(render(true,'fr',{...r,rateBps:null,commissionCents:null,organizerShareCents:null}).includes('Taux non configuré'));
assert.ok(render(false,'fr',{...r,platformExcessCents:100}).includes('Excédent à rapprocher'));
const routes=read('../backend/routes/api.php'),ctrl=read('../backend/app/Http/Controllers/FinanceController.php');
const adminRoutes=routes.split("Route::middleware('can:eventora-admin')")[1].split("Route::middleware('can:eventora-organizer')")[0];
const ownerRoutes=routes.split("Route::middleware('can:eventora-organizer')")[1].split("Route::middleware('can:eventora-manage')")[0];
assert.ok(adminRoutes.includes("'/admin/finance/{id}/rate'")&&adminRoutes.includes("'/admin/finance/{id}/settlements'")&&adminRoutes.includes('/void'));
assert.ok(ownerRoutes.includes("'/admin/finance'")&&ownerRoutes.includes("'/admin/finance/{id}'"));
assert.ok(ctrl.includes('EventAccess::events($r->user())->whereNotNull')&&ctrl.includes("->where('status','paid')")&&ctrl.includes('lockForUpdate()'));
assert.ok(!read('../backend/app/Http/Controllers/EventoraController.php').includes('event_finance_settlements'));
console.log('V27 decimal validation, staff role UI, FR/AR static render, missing/locked rate, excess warning, backend source contracts — PASS (not executed PHP)');
