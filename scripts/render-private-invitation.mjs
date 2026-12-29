import {readFileSync,statSync} from 'node:fs';
import {jsPDF} from 'jspdf';
import QRCode from 'qrcode';

export function renderPrivate(data){
 if(data.commercial)return renderCommercial(data.commercial);
 const {event,design:d,guests,preview,archive}=data;
 if(!Array.isArray(guests)||guests.length<1||guests.length>20||!['a4','a5','a6'].includes(d.format)||!['portrait','landscape'].includes(d.orientation)||!/^#[0-9a-f]{6}$/i.test(d.accent)||guests.some(g=>!preview&&!archive&&!/^P-[A-F0-9]{48}$/.test(g.code)))throw Error('Invalid invitation payload');
 const ar=d.locale==='ar';
 const pdf=new jsPDF({orientation:d.orientation,format:d.format,unit:'mm',compress:true,putOnlyUsedFonts:true});
 for(const [file,style] of [['DejaVuSans.ttf','normal'],['DejaVuSans-Bold.ttf','bold']]){
  pdf.addFileToVFS(file,readFileSync(new URL('./fonts/'+file,import.meta.url)).toString('base64'));pdf.addFont(file,'Tixora',style);
 }
 const w=pdf.internal.pageSize.getWidth(),h=pdf.internal.pageSize.getHeight(),s=Math.min(w/148,h/210),cx=w/2;
 const dark=d.theme==='dark',paper=dark?'#18141d':d.theme==='modern'?'#e9eef4':'#fff9ed',ink=dark?'#ffffff':'#211e23';
 const accent=d.accent;
 const rect=(x,y,width,height,color)=>{pdf.setFillColor(color);pdf.rect(x,y,width,height,'F');};
 const pos=(key,x,y)=>{const p=d.layout?.[key];return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)?[Math.max(.15,Math.min(.85,p.x/100))*w,Math.max(.08,Math.min(.90,p.y/100))*h]:[x,y];};
 function text(value,y,size,colour=ink,bold=false,maxJ=2,key){
  const [tx,ty]=pos(key,cx,y);
  pdf.setFont(!ar&&d.font==='helvetica'?'helvetica':'Tixora',bold?'bold':'normal');pdf.setTextColor(colour);let font=size*s;
  const str=String(value??'').replace(/[\t\r\n]+/g,' ').trim();let lines;
  do{pdf.setFontSize(font);lines=pdf.splitTextToSize(str,Math.max(24*s,Math.min(w-22*s,2*Math.min(tx,w-tx)-12*s)));if(lines.length<=maxJ)break;font-=.5;}while(font>5*s);
  if(lines.length>maxJ){lines=lines.slice(0,maxJ);lines[maxJ-1]+='…';}
  pdf.text(lines,tx,ty,{align:'center',lineHeightFactor:1.1});
 }
 let bg,info;
 if(data.background){if(statSync(data.background).size>400*1024)throw Error('Background too large');bg=new Uint8Array(readFileSync(data.background));info=pdf.getImageProperties(bg);if(info.width*info.height>1920*1920)throw Error('Background too large');}
 pdf.setProperties({title:ar?'دعوة خاصة':'Invitation privée',author:'TIXORA'});
 for(const [i,g] of guests.entries()){
  if(i)pdf.addPage(d.format,d.orientation);
  rect(0,0,w,h,paper);
  if(bg){const scale=Math.max(w/info.width,h/info.height),bw=info.width*scale,bh=info.height*scale;
   pdf.addImage(bg,info.fileType,(w-bw)/2,(h-bh)/2,bw,bh,'private-bg');
   pdf.saveGraphicsState();pdf.setGState(new pdf.GState({opacity:.86}));rect(5*s,5*s,w-10*s,h-10*s,paper);pdf.restoreGraphicsState();
  }
  pdf.setDrawColor(accent);pdf.setLineWidth(.45*s);pdf.rect(6*s,6*s,w-12*s,h-12*s);
  text(archive?(ar?'أرشيف - غير صالح':'ARCHIVE — NON VALABLE'):(ar?'دعوة خاصة':'INVITATION PRIVÉE'),h*.10,11,ink,true,1);
  text(event.title,h*.19,25,ink,true,2,'title');
  pdf.setDrawColor(accent);pdf.line(cx-18*s,h*.28,cx+18*s,h*.28);
  text(d.message??'',h*.32,10,ink,false,3,'message');
  text(g.name,h*.43,17,ink,true,2,'name');
  text([event.date,event.time].join('  ·  '),h*.53,11,ink,true,1,'date');
  text(event.venue,h*.59,10,ink,false,2,'venue');
  const parts=[d.show_places?(ar?'عدد الأشخاص: ':'Personnes : ')+g.places:null,d.show_table&&g.table?(ar?'الطاولة: ':'Table : ')+g.table:null].filter(Boolean);
  if(parts.length)text(parts.join('   ·   '),h*.67,10,ink,true,1,'details');
  const qrSize=Math.min(h*.20,43*s),[qrCx,qrY]=pos('qr',cx,h*.71),qy=Math.min(qrY,h-qrSize-9*s),qx=Math.max(8*s,Math.min(w-qrSize-8*s,qrCx-qrSize/2));
  if(data.logo){if(statSync(data.logo).size>400*1024)throw Error('Logo too large');const b=new Uint8Array(readFileSync(data.logo)),im=pdf.getImageProperties(b);if(im.width*im.height>1024*1024)throw Error('Logo dimensions');const scale=Math.min(w*.18/im.width,h*.08/im.height),lw=im.width*scale,lh=im.height*scale,[lx,ly]=pos('logo',w*.78,h*.07);pdf.addImage(b,im.fileType,Math.max(6*s,Math.min(w-lw-6*s,lx-lw/2)),Math.max(6*s,Math.min(h-lh-6*s,ly)),lw,lh,'private-logo');}
  rect(qx,qy,qrSize,qrSize,'#ffffff');
  if(preview||archive){pdf.setFont('Tixora','bold');pdf.setFontSize(9*s);pdf.setTextColor('#792138');pdf.text(pdf.splitTextToSize(archive?(ar?'أرشيف - غير صالح للدخول':'ARCHIVE — NON VALABLE'):(ar?'نموذج غير صالح':'APERÇU NON VALABLE'),qrSize-3*s),qx+qrSize/2,qy+qrSize/2,{align:'center'});}
  else{
   const qr=QRCode.create(g.code,{errorCorrectionLevel:'M'}),n=qr.modules.size,cell=qrSize/(n+8);
   pdf.setFillColor('#000000');for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.modules.get(y,x))pdf.rect(qx+(x+4)*cell,qy+(y+4)*cell,cell+.01,cell+.01,'F');
  }
  if(d.show_brand)text('TIXORA',h*.955,10,ink,true,1);
 }
 return Buffer.from(pdf.output('arraybuffer'));
}
export function renderCommercial(d){
 if(!['quote','invoice','receipt','report'].includes(d.kind)||!d.event||!d.number)throw Error('Document invalide');
 const pdf=new jsPDF({format:'a4',unit:'mm',compress:true});pdf.addFileToVFS('DejaVuSans.ttf',readFileSync(new URL('./fonts/DejaVuSans.ttf',import.meta.url)).toString('base64'));pdf.addFont('DejaVuSans.ttf','Tixora','normal');pdf.setFont('Tixora');
 const title={quote:'DEVIS',invoice:'PROJET DE FACTURE — À VALIDER',receipt:'REÇU DE PAIEMENT',report:'RAPPORT FINAL'}[d.kind];
 const mad=n=>(Number(n)/100).toFixed(2)+' MAD';
 pdf.setTextColor('#30234D');pdf.setFontSize(20);pdf.text(title,15,23);pdf.setFontSize(10);pdf.text(d.number+' · '+d.date,15,34);
 let y=48;const line=(key,value)=>{pdf.setFontSize(11);pdf.setTextColor('#20202A');const lines=pdf.splitTextToSize(key+' : '+String(value??'—'),180);if(y+lines.length*6>275){pdf.addPage();y=18;}pdf.text(lines,15,y);y+=lines.length*6+3;};
 line('Émetteur',d.identity?.issuer||'TIXORA (identité à compléter)');line('Adresse',d.identity?.address);line('Identifiant déclaré',d.identity?.identifier);line('Client',d.event.client);line('Événement',d.event.title);line('Date / lieu',d.event.date+' · '+d.event.venue);
 line('Prestation',mad(d.price_cents));line('Reçu à la date du document',mad(d.paid_cents));line('Solde',mad(d.price_cents-d.paid_cents));
 if(d.payment){line('Paiement',mad(d.payment.amount_cents));line('Mode / référence',d.payment.method+' · '+d.payment.reference);if(d.voided)line('STATUT','REÇU ANNULÉ / NON VALABLE');}
 if(d.report){line('Places réservées / entrées',d.report.places+' / '+d.report.entered);line('Dépenses prévues',mad(d.report.expenses_cents));line('Dépenses payées',mad(d.report.spent_cents));line('Marge prévisionnelle avant autres charges',mad(d.price_cents-d.report.expenses_cents));line('Trésorerie nette',mad(d.paid_cents-d.report.spent_cents));}
 if(d.kind==='invoice')line('Important','Projet commercial non fiscal. À valider et compléter avant facturation officielle.');
 if(d.kind==='quote')line('Important','Offre indicative à faire accepter par le client.');
 return Buffer.from(pdf.output('arraybuffer'));
}
if(process.argv[1]&&new URL(import.meta.url).pathname===process.argv[1] || process.env.TIXORA_PRIVATE_BUNDLE==='1'){
 try{const data=JSON.parse(readFileSync(0,'utf8'));process.stdout.write(renderPrivate(data));}catch{process.stderr.write('PRIVATE_PDF_FAILED\n');process.exitCode=1;}
}
