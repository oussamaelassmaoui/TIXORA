import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const base={demo:true,locale:'fr',order:{id:'00000000-0000-4000-8000-000000000001',customer:'Participant de démonstration',unitPrice:450,quantity:2,category:'VIP',paidAt:'2026-12-21T15:24:00Z'},event:{title:'Une soirée de musique et de découverte',category:'music',coverPath:resolve('public/images/music.jpg'),date:'2026-12-27',time:'20:00',venue:'Salle de démonstration',city:'Ville de démonstration',instructions:'Consignes de démonstration uniquement. Ce document ne donne accès à aucun événement.'},tickets:[{code:'A'.repeat(48),number:1},{code:'B'.repeat(48),number:2}]};
function render(name,data){const r=spawnSync(process.execPath,['scripts/render-ticket.mjs'],{input:JSON.stringify(data),maxBuffer:12*1024*1024});if(r.status!==0)throw Error(r.stderr.toString());writeFileSync(name,r.stdout);}
const dir=process.argv[2]??'.';
render(dir+'/TIXORA-V8-Exemple-FR.pdf',base);
render(dir+'/TIXORA-V8-Exemple-AR.pdf',{...base,locale:'ar',order:{...base.order,quantity:1,category:'عادي',customer:'محمد بن عبد الله المشارك في الفعالية التجريبية'},event:{...base.event,coverPath:null,category:'business',title:'مؤتمر تجريبي طويل حول الابتكار والتكنولوجيا والثقافة',venue:'مركز المؤتمرات التجريبي',city:'مدينة تجريبية',instructions:'هذه تذكرة تجريبية فقط ولا تمنح الحق في الدخول إلى أي فعالية.'},tickets:[{code:'C'.repeat(48),number:1}]});
