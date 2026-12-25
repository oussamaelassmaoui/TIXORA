import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {spawnSync} from 'node:child_process';
const source=readFileSync(new URL('../src/lib/events.ts',import.meta.url),'utf8');
const js=ts.transpile(source,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
const {categoryLabel,activeCategories,effectiveCategory,editableCategories}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const a={id:'music',fr:'Concerts',ar:'حفلات موسيقية',active:true,position:3};
const b={id:'c_1234567812345678',fr:'Cinéma',ar:'سينما',active:true,position:1};
const c={id:'sport',fr:'Sport',ar:'رياضة',active:false,position:2};
const catalog=[a,b,c];
assert.deepEqual(activeCategories(catalog).map(x=>x.id),[b.id,a.id]);
assert.deepEqual(catalog,[a,b,c]); // no mutation
assert.equal(effectiveCategory(b.id,catalog),b.id);
assert.equal(effectiveCategory(c.id,catalog),'all');
assert.equal(effectiveCategory('missing',catalog),'all');
assert.deepEqual(editableCategories(catalog,c.id).map(x=>x.id),[b.id,c.id,a.id]);
assert.deepEqual(editableCategories(catalog).map(x=>x.id),[b.id,a.id]);
assert.equal(categoryLabel({category:b.id,category_label:b},'fr'),'Cinéma');
assert.equal(categoryLabel({category:b.id,category_label:b},'ar'),'سينما');
assert.equal(categoryLabel({category:'music',category_label:{fr:'Live',ar:'مباشر'}},'fr'),'Live');
assert.equal(categoryLabel({category:'music'},'fr'),'Concerts');
assert.equal(categoryLabel({category:'unknown'},'ar'),'أخرى');
for(const locale of ['fr','ar']){
 const payload={demo:true,locale,order:{id:'test-order',customer:'Test',unitPrice:100,quantity:1,category:'Standard',paidAt:'2026-12-22T10:00:00Z'},event:{title:'Test',category:b.id,categoryLabel:b[locale],date:'2027-01-01',venue:'Test',city:'Rabat'},tickets:[{code:'A'.repeat(48),number:1}]};
 const r=spawnSync(process.execPath,['scripts/render-ticket.mjs'],{input:JSON.stringify(payload),maxBuffer:12*1024*1024});
 assert.equal(r.status,0,r.stderr.toString());
 assert.ok(r.stdout.subarray(0,5).toString()==='%PDF-');
}
console.log('V15: 12 catalog assertions, 2 dynamic-category PDF renders (FR/AR) — PASS');
