// Build on a supported development machine, not on the hosting server.
import {build} from 'esbuild';
import {mkdir,copyFile,readdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
const dir=root+'backend/resources/ticket-pdf/';
for(const folder of ['','fonts/','branding/','images/','licenses/'])await mkdir(dir+folder,{recursive:true});
const result=await build({metafile:true,absWorkingDir:root,entryPoints:['scripts/render-ticket.mjs'],outfile:dir+'render-ticket.mjs',platform:'node',format:'esm',target:'node20',bundle:true,minifySyntax:true,define:{'process.env.TIXORA_PDF_PURE_JS':JSON.stringify('1')},external:['sharp'],banner:{js:"import {createRequire as __tixoraRequire} from 'node:module'; const require=__tixoraRequire(import.meta.url);"},legalComments:'eof'});
for(const file of ['DejaVuSans.ttf','DejaVuSans-Bold.ttf','LICENSE.txt'])await copyFile(root+'scripts/fonts/'+file,dir+'fonts/'+file);
for(const file of ['logo-full-light.png','logo-navbar-white.png'])await copyFile(root+'public/branding/'+file,dir+'branding/'+file);
for(const file of ['music.jpg','festival.jpg','conference.jpg','art.jpg'])await copyFile(root+'public/images/'+file,dir+'images/'+file);
const packages=new Set(Object.keys(result.metafile.inputs).flatMap(file=>{
 const segments=file.split('node_modules/').at(-1).split('/');
 return file.includes('node_modules/')?[segments[0].startsWith('@')?segments.slice(0,2).join('/'):segments[0]]:[];
}));
for(const pkg of packages){
 const packageDir=root+'node_modules/'+pkg+'/';
 try {
  const names=await readdir(packageDir);
  for(const file of names.filter(n=>/^licen[sc]e(?:\.|$)/i.test(n))){
   await writeFile(dir+'licenses/'+pkg.replaceAll('/','-')+'-'+file,await readFile(packageDir+file));
  }
 }catch{/* license notices for bundled code also remain in the generated JS */}
}
console.log('Portable PDF renderer generated in backend/resources/ticket-pdf (no host npm install).');
