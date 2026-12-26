// Optional real-browser smoke check: CHROMIUM=/path/to/chromium node tests/image-upload-browser.mjs
import {execFileSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import ts from 'typescript';
const dir=mkdtempSync(join(tmpdir(),'tixora-upload-'));
try{
 const js=ts.transpile(readFileSync(new URL('../src/lib/prepare-cover.ts',import.meta.url),'utf8'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022});
 const file=join(dir,'test.html');
 writeFileSync(file,'<!doctype html><body>RUNNING<script>const exports={};'+js+
 `(async()=>{const input=document.createElement('canvas');input.width=2600;input.height=1300;const ctx=input.getContext('2d');const gradient=ctx.createLinearGradient(0,0,2600,1300);gradient.addColorStop(0,'#002244');gradient.addColorStop(1,'#aa22ff');ctx.fillStyle=gradient;ctx.fillRect(0,0,2600,1300);const blob=await new Promise(r=>input.toBlob(r,'image/png'));const f=new File([blob],'source.png',{type:'image/png'});const cover=await exports.prepareCover(f);const logo=await exports.prepareCover(f,'logo');const b=await createImageBitmap(cover);const l=await createImageBitmap(logo);if(cover.type!=='image/webp'||cover.size>409600||b.width!==1920||b.height!==960||l.width!==1024||l.height!==512)throw Error('incorrect encoding');const url=URL.createObjectURL(cover);const img=new Image();img.src=url;await img.decode();URL.revokeObjectURL(url);const fd=exports.imageForm({published:true},{cover});if(fd.get('cover').size!==cover.size)throw Error('bad form');document.body.textContent='PASS: actual WebP encoding, dimensions, preview and multipart';})().catch(e=>document.body.textContent='FAIL: '+e.message);</script>`);
 const html=execFileSync(process.env.CHROMIUM||'chromium',['--headless','--no-sandbox','--disable-gpu','--disable-dev-shm-usage','--user-data-dir='+join(dir,'profile'),'--virtual-time-budget=15000','--dump-dom',pathToFileURL(file).href],{encoding:'utf8',timeout:45000,stdio:['ignore','pipe','ignore']});
 assert.match(html,/<body>PASS: actual WebP encoding, dimensions, preview and multipart/);console.log('Chromium: actual WebP encode, resize, preview and FormData: PASS');
}finally{rmSync(dir,{recursive:true,force:true});}
