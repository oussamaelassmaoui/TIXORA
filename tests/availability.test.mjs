import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const source=readFileSync(new URL('../src/lib/availability.ts',import.meta.url),'utf8');
const js=ts.transpile(source,{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
const {availability,categoryAvailability}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
for(const [remaining,expected,max] of [
  [500,'available',5],[350,'available',5],[151,'available',5],
  [150,'limited',5],[85,'limited',5],[50,'limited',5],
  [49,'last',5],[12,'last',5],[2,'last',2],[1,'last',1],[0,'sold-out',0],
]){
  const actual=availability({capacity:500,remaining});
  assert.equal(actual.status,expected);
  assert.equal(actual.max,max);
  assert.equal(actual.ratio,remaining/500);
}
for(const bad of [undefined,{capacity:0,remaining:0},{capacity:5,remaining:6},{capacity:5,remaining:-1},{capacity:5,remaining:1.5},{capacity:5}]){
  assert.equal(availability(bad).status,'unknown');assert.equal(availability(bad).max,0);
}
assert.equal(availability({capacity:500,remaining:350},false).status,'unknown');
assert.equal(availability({capacity:500,remaining:350},false).max,0);
console.log('Availability: 11 threshold/quantity cases, 6 invalid inputs, stale data — PASS');

// Render the React component without requiring a browser or a running Laravel API.
const {createRequire}=await import('node:module');
const require=createRequire(import.meta.url);
const {renderToStaticMarkup}=require('react-dom/server');
const {createElement}=require('react');
const componentSource=readFileSync(new URL('../src/components/event-availability.tsx',import.meta.url),'utf8');
const componentJs=ts.transpile(componentSource,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX});
const compiledModule={exports:{}};
new Function('require','module','exports',componentJs)(name=>name==='@/lib/availability'?{availability}:require(name),compiledModule,compiledModule.exports);
const Component=compiledModule.exports.default;
for(const [remaining,status,label] of [[350,'available','350 places restantes'],[85,'limited','Plus que 85 places'],[12,'last','Dernières places : 12'],[0,'sold-out','Complet']]){
 const html=renderToStaticMarkup(createElement(Component,{event:{capacity:500,remaining},locale:'fr'}));
 assert.ok(html.includes('availability-'+status));
 assert.ok(html.includes(label));
 assert.ok(html.includes('aria-valuenow="'+remaining+'"'));
}
const unknown=renderToStaticMarkup(createElement(Component,{event:{capacity:500,remaining:12},locale:'fr',fresh:false}));
assert.ok(unknown.includes('Disponibilité à vérifier'));assert.ok(!unknown.includes('progressbar'));
const arabic=renderToStaticMarkup(createElement(Component,{event:{capacity:500,remaining:0},locale:'ar'}));
assert.ok(arabic.includes('نفدت التذاكر'));
console.log('EventAvailability: 4 French states, stale availability and Arabic rendering — PASS');

const event={capacity:5,remaining:3,category_mode:'independent',ticket_categories:[{id:'standard',capacity:3,remaining:3},{id:'vip',capacity:2,remaining:0}]};
assert.equal(categoryAvailability(event,'vip').status,'sold-out');
assert.equal(categoryAvailability(event,'vip').max,0);
assert.equal(categoryAvailability(event,'standard').max,3);
assert.equal(categoryAvailability(event,'missing').status,'unknown');
assert.equal(categoryAvailability(event,'standard',false).max,0);
assert.equal(categoryAvailability({...event,category_mode:'shared'},'vip').max,3);
assert.equal(categoryAvailability({...event,remaining:1},'standard').max,1);
assert.equal(categoryAvailability({...event,ticket_categories:[{id:'vip',capacity:2}]},'vip').status,'unknown');
assert.equal(categoryAvailability({capacity:5,remaining:2},'').max,2);
console.log('V10: 9 category inventory cases — PASS');
