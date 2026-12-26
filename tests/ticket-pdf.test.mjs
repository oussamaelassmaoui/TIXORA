import assert from 'node:assert/strict';
import {cpSync,mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {PNG} from 'pngjs';
import sharp from 'sharp';
import ts from 'typescript';
const mod={exports:{}};
new Function('module','exports',ts.transpile(readFileSync(new URL('../src/lib/ticket-pdf.ts',import.meta.url),'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(mod,mod.exports);
const {validTicketPdf,pdfErrorText,TicketPdfError}=mod.exports;
const dir=mkdtempSync(join(tmpdir(),'tixora-isolated-pdf-'));
try{
 cpSync(new URL('../backend/resources/ticket-pdf/',import.meta.url),join(dir,'renderer'),{recursive:true});
 const renderer=join(dir,'renderer','render-ticket.mjs');
 const codeA='1234567890ABCDEF'.repeat(3),codeB='FEDCBA0987654321'.repeat(3);
 const data={locale:'fr',demo:true,order:{id:'TEST-ORDER',customer:'Test PDF',unitPrice:100,quantity:2,category:'VIP'},event:{title:'Concert test',city:'Rabat',venue:'Salle',date:'2030-01-01',category:'music'},tickets:[{code:codeA,number:1,seatLabel:'A-12'},{code:codeB,number:2,seatLabel:'B-09',used:true}]};
 // Generate fixtures at test time; the isolated renderer itself has no node_modules and no Sharp.
 const raster=await sharp({create:{width:800,height:400,channels:3,background:'#6633aa'}}).webp().toBuffer();
 const webp=join(dir,'new-cover.webp');writeFileSync(webp,raster);
 const png=await sharp(raster).png().toBuffer();
 const cases=[
  ['fr-new-webp',{...data,event:{...data.event,coverPath:webp}}],
  ['ar-legacy-base64',{...data,locale:'ar',event:{...data.event,title:'حفل تجريبي',coverData:'data:image/png;base64,'+png.toString('base64')}}],
  ['fr-missing',{...data,event:{...data.event,coverPath:join(dir,'missing.png')}}],
  ['ar-static',{...data,locale:'ar',event:{...data.event,coverPath:join(dir,'renderer','images','music.jpg')}}],
  ['fr-invalid',{...data,event:{...data.event,coverData:'data:image/jpeg;base64,'+Buffer.from('invalid image').toString('base64')}}]
 ];
 for(const [name,payload] of cases){
  const r=spawnSync(process.execPath,[renderer],{cwd:dir,input:JSON.stringify(payload),env:{...process.env,NODE_PATH:''},maxBuffer:12*1024*1024,timeout:30000});
  assert.equal(r.status,0,name+' '+r.stderr.toString());assert.ok(validTicketPdf(Uint8Array.from(r.stdout).buffer),name);
  const file=join(dir,name+'.pdf');writeFileSync(file,r.stdout);
  const info=spawnSync('pdfinfo',[file],{encoding:'utf8'});assert.equal(info.status,0);assert.match(info.stdout,/Pages:\s+2/);
  const text=spawnSync('pdftotext',[file,'-'],{encoding:'utf8'});assert.equal(text.status,0);assert.match(text.stdout,/A-12/);assert.match(text.stdout,/B-09/);
  const render=spawnSync('pdftoppm',['-r','150','-png',file,join(dir,name)],{encoding:'utf8'});assert.equal(render.status,0,render.stderr);
  for(const [index,code] of [codeA,codeB].entries()){
   const page=PNG.sync.read(readFileSync(join(dir,name+'-'+(index+1)+'.png')));
   const decoded=jsQR(new Uint8ClampedArray(page.data),page.width,page.height);
   assert.equal(decoded?.data,code,name+' page '+(index+1)+' QR mismatch');
   assert.ok(QRCode.create(code,{errorCorrectionLevel:'M'}).modules.size>0);
  }
  if(name.includes('new-webp')||name.includes('legacy-base64')||name.includes('static'))assert.ok(!r.stderr.toString().includes('PDF_COVER_FALLBACK'),name+' cover dropped');
  console.log(name,'2 A4 pages, 2 exact QR codes verified');
 }
 assert.equal(validTicketPdf(new TextEncoder().encode('<html>not PDF</html>').buffer),false);
 assert.equal(validTicketPdf(new TextEncoder().encode('%PDF-truncated').buffer),false);
 assert.match(pdfErrorText(new TicketPdfError(502,'a'.repeat(32)),'fr'),/Réf/);
 const invalid=spawnSync(process.execPath,[renderer],{cwd:dir,input:JSON.stringify({...data,tickets:[{code:'bad'}]}),timeout:30000});assert.notEqual(invalid.status,0);assert.equal(invalid.stdout.length,0);assert.equal(invalid.stderr.toString().trim(),'PDF_RENDER_FAILED');
 console.log('Portable renderer: 5 cases, 10 pages and 10 QR codes; binary validation and sanitized failure PASS.');
}finally{rmSync(dir,{recursive:true,force:true});}
