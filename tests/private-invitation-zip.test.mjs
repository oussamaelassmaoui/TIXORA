import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {privateInvitationFilename,createPrivateInvitationZip} from '../src/lib/private-invitation-zip.ts';

test('19 PDF invitations in one ZIP, exact bytes, UTF-8 names, duplicate names safe',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'tixora-zip-'));try{
  const make=(name,i)=>{const r=spawnSync(process.execPath,['backend/resources/ticket-pdf/render-private-invitation.mjs'],{input:JSON.stringify({preview:false,event:{title:'Test',date:'2027-01-01',time:'19:00',venue:'Salle'},design:{theme:'classic',locale:'fr',format:'a5',orientation:'portrait',accent:'#946e35'},guests:[{name,places:1,code:'P-'+String(i).padStart(48,'0')}]}),maxBuffer:10*1024*1024});
  assert.equal(r.status,0);return new Uint8Array(r.stdout).buffer;};
  const entries=Array.from({length:19},(_,i)=>{const name=i<2?'Amine El Mansouri':i===2?'Élise / أمين':'Invité '+(i+1);return{name:privateInvitationFilename(name,i+1),bytes:make(name,i+1)};});
  const blob=createPrivateInvitationZip(entries);assert.equal(blob.type,'application/zip');
  const path=join(dir,'test.zip');writeFileSync(path,Buffer.from(await blob.arrayBuffer()));
  const check=spawnSync('python',['-c',`import zipfile,sys,json
with zipfile.ZipFile(sys.argv[1]) as z:
 assert z.testzip() is None
 expected=json.loads(sys.argv[2])
 assert z.namelist()==expected
 for n in expected:
  b=z.read(n)
  assert b.startswith(b'%PDF-') and b.rstrip().endswith(b'%%EOF')
  assert '/' not in n and '\\\\' not in n
 print(len(expected))`,path,JSON.stringify(entries.map(e=>e.name))],{encoding:'utf8'});
  assert.equal(check.status,0,check.stderr);assert.equal(check.stdout.trim(),'19');
  const bytes=spawnSync('python',['-c','import zipfile,sys;sys.stdout.buffer.write(zipfile.ZipFile(sys.argv[1]).read(sys.argv[2]))',path,entries[2].name]);
  assert.deepEqual(bytes.stdout,Buffer.from(entries[2].bytes));
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('reject traversal, duplicate entries, empty or oversized batches',()=>{
 const bytes=new Uint8Array([1,2,3]).buffer;
 assert.equal(privateInvitationFilename('../CON: \\ /',1),'001 - CON.pdf');
 assert.throws(()=>createPrivateInvitationZip([]));
 assert.throws(()=>createPrivateInvitationZip([{name:'../test.pdf',bytes}]));
 const e={name:'001 - Amine.pdf',bytes};
 assert.throws(()=>createPrivateInvitationZip([e,e]));
 assert.throws(()=>createPrivateInvitationZip(Array.from({length:21},(_,i)=>({name:privateInvitationFilename('Test',i+1),bytes}))));
});
