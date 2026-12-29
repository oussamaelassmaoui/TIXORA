import {loadTicketPdf} from './load-ticket-pdf.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url),read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
function load(p,imports={}){const m={exports:{}};new Function('require','module','exports',ts.transpile(read(p),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(k=>imports[k]??require(k),m,m.exports);return m.exports;}
const ev=load('../src/lib/events.ts'),org=load('../src/lib/organizers.ts',{'./events':ev});
for(const no of ['','../admin','-bad','BAD','a/b','a'.repeat(65)])assert.equal(ev.organizerSlug(no),false);
assert.equal(ev.organizerSlug('quiet-place-1'),true);
const p=org.parseProfile({slug:'studio-test',name:'Studio',verified:true,logo:'https://evil.test/a',cover:'/api/covers/0123456789abcdef0123456789abcdef.png',website:'javascript:alert(1)',instagram:'https://instagram.com.evil.test/x',facebook:'https://facebook.com/foo',contactEmail:'public@example.test',email:'private@example.test',user_id:42});
assert.equal(p.logo,null);assert.equal(p.website,'');assert.equal(p.instagram,'');assert.equal(p.facebook,'https://facebook.com/foo');assert.equal(p.user_id,undefined);assert.equal(p.email,undefined);assert.ok(p.cover);
assert.equal(org.parseProfile({slug:'../admin',name:'bad'}),null);
assert.equal(org.parseDirectory([{slug:'studio-test',name:'Studio',total:3,upcoming:2}])[0].upcoming,2);
assert.equal(org.parsePast([{id:'a',title:{fr:'Test'},city:{},date:'2026-12-24',image:'https://evil.test/a'}])[0].image,'/images/eventora-fallback.svg');
const route=load('../src/app/api/[...path]/route.ts',{'@/lib/ticket-pdf':loadTicketPdf().exports}),{NextRequest}=require('next/server');
const oldFetch=globalThis.fetch,oldOrigin=process.env.EVENTORA_PUBLIC_ORIGIN;
try{
 process.env.EVENTORA_PUBLIC_ORIGIN='https://tixora.test';
 const path=['admin','organizer-profiles','5'];const context={params:Promise.resolve({path})};
 const make=(auth,origin='https://tixora.test')=>new NextRequest('https://tixora.test/api/'+path.join('/'),{method:'PUT',headers:{host:'tixora.test',origin,...(auth?{cookie:'eventora_session=staff-fixture'}:{})},body:JSON.stringify({name:'Fixture',published:true})});
 globalThis.fetch=async()=>{throw Error('should not call upstream');};
 assert.equal((await route.PUT(make(false),context)).status,401);
 assert.equal((await route.PUT(make(true,'https://evil.test'),context)).status,403);
 globalThis.fetch=async(url,opts)=>{assert.ok(url.endsWith('/admin/organizer-profiles/5'));assert.equal(opts.headers.Authorization,'Bearer staff-fixture');return Response.json({message:'not owner'},{status:404});};
 assert.equal((await route.PUT(make(true),context)).status,404);
}finally{globalThis.fetch=oldFetch;if(oldOrigin===undefined)delete process.env.EVENTORA_PUBLIC_ORIGIN;else process.env.EVENTORA_PUBLIC_ORIGIN=oldOrigin;}
const php=read('../backend/app/Http/Controllers/OrganizerProfileController.php');
assert.ok(php.includes("->where('u.active',true)->where('p.published',true)->where('p.admin_hidden',false)"));
assert.ok(php.includes("(int)$r->user()->id===$id"));assert.ok(php.includes("abort_if(array_key_exists('verified',$v)||array_key_exists('adminHidden',$v),403)"));
assert.ok(php.includes("->where('organizer_id',$p->user_id)->where('status','published')"));
const ui=read('../src/components/admin/organizer-profile-manager.tsx');assert.ok(ui.includes('...(admin?{verified:'));assert.ok(ui.includes('p?.published??false'));assert.ok(ui.includes('readOnly={Boolean(p)}'));
console.log('V31: safe profile parsing, private field exclusion, slug validation, proxy access/origin, visibility and owner/moderation source contracts — PASS.');
