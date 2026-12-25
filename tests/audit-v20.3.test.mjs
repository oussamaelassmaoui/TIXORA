import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const compiledModule={exports:{}};
new Function('module','exports',ts.transpile(read('../src/lib/audit.ts'),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(compiledModule,compiledModule.exports);
const {auditAction,auditOutcome}=compiledModule.exports;
const routes=read('../backend/routes/api.php');
// Every audited mutation of the existing admin API has a readable label in both languages.
const mutations=[...routes.matchAll(/Route::(post|put|patch|delete)\('(\/admin\/[^']+)'/g)].map(([,method,path])=>method.toUpperCase()+' api'+path);
assert.ok(mutations.length>=15);
for(const action of [...mutations,'login.success','login.failed','login.otp_failed','logout']){
 assert.notEqual(auditAction(action,'fr'),'Autre opération',action);
 assert.notEqual(auditAction(action,'ar'),'عملية أخرى',action);
}
assert.equal(auditAction('POST api/admin/events','fr'),'Création d’un événement');
assert.equal(auditAction('POST api/admin/refunds/{id}/confirm','fr'),'Confirmation du remboursement');
assert.equal(auditAction('toString','fr'),'Autre opération');
assert.equal(auditAction('unknown','ar'),'عملية أخرى');
for(const [action,status,kind,label] of [
 ['POST api/admin/events',201,'success','Réussi'],
 ['PATCH api/admin/events/{id}/status',403,'error','Refusé'],
 ['login.failed',401,'error','Refusé'],
 ['POST api/admin/orders/{id}/cash',422,'error','Échec'],
 ['POST api/admin/orders/{id}/cash',500,'error','Échec'],
 ['POST api/admin/check-in valid',200,'success','Billet accepté'],
 ['POST api/admin/check-in used',200,'warning','Déjà utilisé'],
 ['POST api/admin/check-in invalid',200,'error','Billet refusé'],
 ['POST api/admin/check-in',200,'unknown','Résultat non enregistré'],
 ['POST api/admin/check-in valid',500,'error','Échec'],
 ['unknown',302,'unknown','À vérifier'],
]){
 assert.deepEqual(auditOutcome({action,status},'fr'),{kind,label});
 assert.equal(auditOutcome({action,status},'ar').kind,kind);
}
const dashboard=read('../src/components/admin/dashboard.tsx');
assert.equal((dashboard.match(/<SecurityPanel /g)||[]).length,1);
assert.ok(dashboard.includes("section==='security'&&user.role==='admin'&&<SecurityPanel"));
assert.match(dashboard,/user\.role==='admin'&&<>.*?go\('security'\)/);
assert.match(dashboard,/const \[section,setSection\]=useState<Section>\('overview'\)/);
assert.match(routes,/Route::middleware\('can:eventora-admin'\)->group\(function \(\) \{\s*Route::get\('\/admin\/security'/);
assert.match(read('../backend/app/Providers/AppServiceProvider.php'),/Gate::define\('eventora-admin', fn\(\$user\) => \$user->role === 'admin' && EventAccess::active\(\$user\)\)/);
console.log('V20.3: audit action coverage FR/AR, HTTP and scan outcomes, separate admin-only section and existing backend gate source checks — PASS');
