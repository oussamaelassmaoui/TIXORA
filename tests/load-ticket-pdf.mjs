// Compile the actual TS modules together; no stub for Retry-After parsing.
import {readFileSync} from 'node:fs';
import ts from 'typescript';
function compile(name,imports={}){
 const m={exports:{}};
 const source=readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');
 new Function('require','module','exports',ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(key=>{if(!(key in imports))throw new Error('Unexpected import '+key);return imports[key];},m,m.exports);
 return m;
}
export function loadTicketPdf(){return compile('ticket-pdf',{'./private-zip-retry':compile('private-zip-retry').exports});}
