import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import jsQR from 'jsqr';
const renderer='backend/resources/ticket-pdf/render-private-invitation.mjs';
const code='P-'+'A1'.repeat(24);
const data={preview:false,event:{title:'Mariage Youssef & Sara',date:'2027-03-20',time:'19:00',venue:'Salle de réception'},design:{theme:'classic',accent:'#946e35',message:'Bienvenue à notre mariage.',format:'a5',orientation:'portrait',locale:'fr',show_table:true,show_places:true,show_brand:true},guests:[{name:'Famille Amine',places:4,table:'T01',code}]};
function generate(input){const r=spawnSync(process.execPath,[renderer],{input:JSON.stringify(input),maxBuffer:10*1024*1024});assert.equal(r.status,0,r.stderr.toString());assert.ok(r.stdout.subarray(0,5).equals(Buffer.from('%PDF-')));assert.ok(r.stdout.toString('latin1').trimEnd().endsWith('%%EOF'));return r.stdout;}
for(const [format,orientation,locale] of [['a4','portrait','fr'],['a5','landscape','fr'],['a6','portrait','ar']]){
 test('Private PDF QR '+[format,orientation,locale].join(' '),async()=>{
  const dir=mkdtempSync(join(tmpdir(),'tixora-private-'));
  try{const path=join(dir,'inv.pdf');writeFileSync(path,generate({...data,design:{...data.design,format,orientation,locale},guests:[{...data.guests[0],name:locale==='ar'?'عائلة أمين':'Famille Amine'}]}));
   const r=spawnSync('pdftoppm',['-r','200','-f','1','-l','1','-png',path,join(dir,'page')]);assert.equal(r.status,0,r.stderr.toString());
   const {data:px,info}=await sharp(readFileSync(join(dir,'page-1.png'))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
   assert.equal(jsQR(new Uint8ClampedArray(px),info.width,info.height)?.data,code);
  }finally{rmSync(dir,{recursive:true,force:true});}
 });
}
test('Preview contains no scannable QR',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tixora-preview-'));try{
 const path=join(dir,'p.pdf');writeFileSync(path,generate({...data,preview:true,guests:[{...data.guests[0],code:null}]}));
 assert.equal(spawnSync('pdftoppm',['-r','160','-png',path,join(dir,'p')]).status,0);
 const {data:px,info}=await sharp(readFileSync(join(dir,'p-1.png'))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 assert.equal(jsQR(new Uint8ClampedArray(px),info.width,info.height),null);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('PDF group 20 invitations',()=>{const bytes=generate({...data,guests:Array.from({length:20},(_,i)=>({...data.guests[0],name:'Invité '+i,code:'P-'+String(i).padStart(48,'0')}))});assert.ok(bytes.length<8*1024*1024);});
test('Reject public ticket code in private renderer',()=>{const r=spawnSync(process.execPath,[renderer],{input:JSON.stringify({...data,guests:[{...data.guests[0],code:code.slice(2)}]})});assert.notEqual(r.status,0);});
test('Portable WebP background PDF without native runtime dependency',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tixora-bg-'));try{
 const background=join(dir,'bg.webp');await sharp({create:{width:300,height:400,channels:3,background:'#ddc7ac'}}).webp().toFile(background);
 const bytes=generate({...data,background});assert.ok(bytes.length>10000);
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('Archived invitations visibly non-valid, no QR even with old code',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tixora-archive-'));try{
  const path=join(dir,'archive.pdf');
  writeFileSync(path,generate({...data,archive:true}));
  assert.equal(spawnSync('pdftoppm',['-r','160','-png',path,join(dir,'p')]).status,0);
  const {data:px,info}=await sharp(readFileSync(join(dir,'p-1.png'))).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  assert.equal(jsQR(new Uint8ClampedArray(px),info.width,info.height),null);
  const txt=spawnSync('pdftotext',[path,'-'],{encoding:'utf8'});
  assert.equal(txt.status,0);assert.match(txt.stdout,/ARCHIVE[\s\S]*NON VALABLE/);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
