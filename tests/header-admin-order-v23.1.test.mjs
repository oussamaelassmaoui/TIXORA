import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
const require=createRequire(import.meta.url);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const out={exports:{}};
new Function('require','module','exports',ts.transpile(read('../src/lib/admin.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(name=>name==='./refunds'?{}:require(name),out,out.exports);
const {newestEvents}=out.exports;
const items=Object.freeze([
  {id:'old',date:'2027-12-31',createdAt:'2026-12-20T09:00:00Z'},
  {id:'recent',date:'2027-07-20',createdAt:'2026-12-24T10:00:00Z'},
  {id:'middle',date:'2027-01-01',createdAt:'2026-12-22T10:00:00Z'},
  {id:'tie',date:'2027-01-01',createdAt:'2026-12-24T10:00:00Z'},
  {id:'unknown',date:'2027-01-01'},
  {id:'invalid',date:'2027-01-01',createdAt:'invalid'},
]);
assert.deepEqual(newestEvents(items).map(x=>x.id),['recent','tie','middle','old','unknown','invalid']);
assert.equal(items[0].id,'old');
assert.deepEqual(newestEvents([{id:'a'},{id:'b'}]).map(x=>x.id),['a','b']);
assert.deepEqual(newestEvents([]),[]);
const home=read('../src/components/home.tsx');
const header=home.slice(home.indexOf('<header className="site-header">'),home.indexOf('</header>'));
assert.ok(!header.includes('navHow')&&!header.includes('#how')&&!header.includes('nav-cta'));
assert.ok(header.includes('nav-favorites')&&header.includes('account-nav-link')&&header.includes('tixora-language')&&header.includes('tixora-currency'));
assert.ok(header.includes('mobile-toggle')&&header.includes('aria-expanded={menu}'));
assert.ok(home.includes('<section id="how"')); // explanatory content stays available
const admin=read('../src/components/admin/dashboard.tsx');
assert.ok(admin.includes('filteredEvents=newestEvents(data.events.filter('));
assert.ok(admin.includes("data.events.filter(e=>e.status==='published'&&e.date>=data.today).slice(0,3)"));
const controller=read('../backend/app/Http/Controllers/EventoraController.php');
const publicEvents=controller.slice(controller.indexOf('public function publicEvents()'),controller.indexOf('public function me('));
assert.ok(publicEvents.includes("->orderByDesc('created_at')->orderByDesc('id')")&&!publicEvents.includes('createdAt'));
const adminData=controller.slice(controller.indexOf('public function data('),controller.indexOf('private function validateEvent('));
assert.ok(adminData.includes("EventAccess::events($actor)->orderBy('date')"));
assert.ok(adminData.includes("$creationDates=$rows->pluck('created_at','id')"));
assert.ok(adminData.includes("$e['createdAt']"));
const css=read('../src/app/globals.css').split('/* V23.1')[1];
assert.ok(css.includes('grid-template-columns:auto minmax(0,1fr) auto'));
assert.ok(css.includes('@media(max-width:1100px)')&&css.includes('.site-header .desktop-nav{display:none}'));
assert.ok(css.includes('@media(max-width:640px)')&&css.includes('grid-column:1/-1'));
console.log('V23.1: creation-date sorting, stable ties, missing dates, immutable source, admin-only metadata, scoped responsive header contracts — PASS');
