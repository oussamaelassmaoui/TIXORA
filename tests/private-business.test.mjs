import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
import jsQR from 'jsqr';
const renderer='backend/resources/ticket-pdf/render-private-invitation.mjs';
function render(data){const r=spawnSync(process.execPath,[renderer],{input:JSON.stringify(data),maxBuffer:9*1024*1024});assert.equal(r.status,0,r.stderr.toString());assert.ok(r.stdout.subarray(0,5).equals(Buffer.from('%PDF-')));return r.stdout;}
for(const kind of ['quote','invoice','receipt','report']) test('Commercial '+kind+' PDF snapshot',()=>{
 const dir=mkdtempSync(join(tmpdir(),'tixora-commercial-'));try{
 const file=join(dir,'doc.pdf');writeFileSync(file,render({commercial:{kind,number:'TIX-TEST-001',date:'2026-12-29',identity:{issuer:'Entreprise test'},event:{title:'Mariage test',client:'Client fictif',date:'2027-01-01',venue:'Salle'},price_cents:500000,paid_cents:300000,payment:kind==='receipt'?{amount_cents:300000,method:'cash',reference:'R-001'}:null,voided:kind==='receipt',report:kind==='report'?{places:50,entered:42,expenses_cents:120000,spent_cents:120000}:null}}));
 const text=spawnSync('pdftotext',[file,'-'],{encoding:'utf8'});assert.equal(text.status,0);assert.match(text.stdout,/2000\.00 MAD/);
 if(kind==='invoice')assert.match(text.stdout,/non fiscal/);
 if(kind==='receipt')assert.match(text.stdout,/REÇU ANNULÉ/);
 if(kind==='report')assert.match(text.stdout,/3800\.00 MAD/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('Custom invitation positions and client logo preserve QR',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tixora-design-'));try{
 const logo=join(dir,'logo.png');await sharp({create:{width:120,height:60,channels:3,background:'#8750b0'}}).png().toFile(logo);
 const file=join(dir,'inv.pdf'),code='P-'+'A1'.repeat(24);
 writeFileSync(file,render({event:{title:'Mariage',date:'2027-01-01',time:'19:00',venue:'Salle'},logo,design:{locale:'fr',theme:'classic',format:'a5',orientation:'portrait',accent:'#946e35',font:'helvetica',layout:{title:{x:50,y:20},name:{x:55,y:43},qr:{x:70,y:71},logo:{x:80,y:8}},show_brand:true},guests:[{name:'Client fictif',places:2,code}]}));
 const r=spawnSync('pdftoppm',['-r','200','-png',file,join(dir,'p')]);assert.equal(r.status,0,r.stderr.toString());
 const {data,info}=await sharp(readFileSync(join(dir,'p-1.png'))).ensureAlpha().raw().toBuffer({resolveWithObject:true});assert.equal(jsQR(new Uint8ClampedArray(data),info.width,info.height)?.data,code);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
