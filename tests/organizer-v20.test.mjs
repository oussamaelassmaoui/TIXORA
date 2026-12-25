import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
function url(file,replacements={}){
 let js=ts.transpile(readFileSync(new URL(file,import.meta.url),'utf8'),{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022});
 for(const [from,to] of Object.entries(replacements))js=js.replace(from,to);
 return 'data:text/javascript;base64,'+Buffer.from(js).toString('base64');
}
const {workspaceCapabilities,eventStatusChoices,stats}=await import(url('../src/lib/admin.ts',{'./refunds':url('../src/lib/refunds.ts')}));
assert.deepEqual(workspaceCapabilities('organizer'),{organizer:true,globalAdmin:false,manageExtras:true});
assert.deepEqual(workspaceCapabilities('admin'),{organizer:false,globalAdmin:true,manageExtras:true});
assert.equal(workspaceCapabilities('manager').manageExtras,false);
assert.equal(workspaceCapabilities('scanner').manageExtras,false);
assert.deepEqual(eventStatusChoices('organizer',null),['draft','published','archived']);
assert.deepEqual(eventStatusChoices('organizer',{status:'draft',organizer_id:7}),['draft','published','archived']);
assert.deepEqual(eventStatusChoices('organizer',{status:'archived',organizer_id:7}),['draft','published','archived']);
assert.deepEqual(eventStatusChoices('organizer',{status:'published',organizer_id:7}),['draft','published','archived']);
assert.deepEqual(eventStatusChoices('manager',{status:'draft',organizer_id:7}),['draft','archived']);
assert.deepEqual(eventStatusChoices('manager',{status:'draft',organizer_id:null}),['draft','published','archived']);
assert.deepEqual(eventStatusChoices('admin',{status:'draft',organizer_id:7}),['draft','published','archived']);
assert.deepEqual(stats({orders:[],ticketRecords:[]}),{revenue:0,sold:0,orders:0,checkins:0});
console.log('V20: 12 UI capability / publication / empty workspace assertions PASS (not a backend authorization test)');
