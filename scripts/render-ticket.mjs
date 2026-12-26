// Server-side, vector A4 tickets. Only the event cover is rasterized.
import {readFileSync,existsSync,statSync} from 'node:fs';
import {jsPDF} from 'jspdf';
import QRCode from 'qrcode';
// Sharp is optional at runtime on hosts without a supported native binary.

const labels={
 fr:{electronic:'Billet électronique',ticket:'VOTRE BILLET',date:'Date',time:'Heure',venue:'Lieu',customer:'Participant / réservation',category:'Type de billet',price:'Prix / place',order:'Référence de réservation / commande',purchase:'Achat confirmé',ref:'Code unique du billet',important:'Informations importantes',present:'Présentez ce QR code, sur votre téléphone ou imprimé, à l’entrée.',one:'Billet valable pour une admission.',used:'BILLET UTILISÉ — NON VALABLE',inactive:'ÉVÉNEMENT NON DISPONIBLE',demo:'EXEMPLE — NON VALABLE',organizer:'Organisateur',paid:'Paiement confirmé',categories:{music:'Concert',festival:'Festival',business:'Conférence',art:'Arts & culture',sport:'Sport',workshop:'Atelier',exhibition:'Exposition',other:'Événement'}},
 ar:{electronic:'تذكرة إلكترونية',ticket:'تذكرتك',date:'التاريخ',time:'الوقت',venue:'المكان',customer:'المشارك / الحجز',category:'نوع التذكرة',price:'السعر',order:'مرجع الحجز / الطلب',purchase:'تاريخ تأكيد الأداء',ref:'رمز التذكرة',important:'معلومات مهمة',present:'يرجى تقديم رمز التذكرة عند الدخول على الهاتف أو على الورق.',one:'التذكرة صالحة لدخول شخص واحد.',used:'تذكرة مستعملة — غير صالحة',inactive:'الفعالية غير متاحة',demo:'نموذج — غير صالح',organizer:'المنظم',paid:'تم تأكيد الأداء',categories:{music:'حفل موسيقي',festival:'مهرجان',business:'مؤتمر',art:'فن وثقافة',sport:'رياضة',workshop:'ورشة',exhibition:'معرض',other:'فعالية'}}
};
async function render(data){
 const {order,event,tickets}=data,ar=data.locale==='ar',l=labels[ar?'ar':'fr'],locale=ar?'ar-MA':'fr-MA';
 if(!Array.isArray(tickets)||tickets.length<1||tickets.length>5||tickets.some(t=>!/^[A-F0-9]{48}$/.test(t.code)))throw Error('Invalid ticket data');
 const pdf=new jsPDF({orientation:'portrait',unit:'mm',format:'a4',compress:true,putOnlyUsedFonts:true});
 for(const [name,style] of [['DejaVuSans.ttf','normal'],['DejaVuSans-Bold.ttf','bold']]){
  try{pdf.addFileToVFS(name,readFileSync(new URL('./fonts/'+name,import.meta.url)).toString('base64'));pdf.addFont(name,'Tixora',style);}catch{process.stderr.write('PDF_FONT_FAILED\n');throw Error('Font unavailable');}
 }
 pdf.setProperties({title:'TIXORA - '+l.electronic,author:'TIXORA'});
 const ink='#1c1330',purple='#651bc4',muted='#675e78',light='#f5f0fc';
 const box=(x,y,w,h,c,r=0)=>{pdf.setFillColor(c);if(r)pdf.roundedRect(x,y,w,h,r,r,'F');else pdf.rect(x,y,w,h,'F');};
 const line=(x,y,x2,y2,c='#d9cce9',w=.3)=>{pdf.setDrawColor(c);pdf.setLineWidth(w);pdf.line(x,y,x2,y2);};
 const circle=(x,y,r,c)=>{pdf.setFillColor(c);pdf.circle(x,y,r,'F');};
 const tick=(x,y)=>{circle(x,y,2.1,'#e8d8fc');line(x-1,y,x-.2,y+.8,purple,.5);line(x-.2,y+.8,x+1.1,y-.8,purple,.5);};
 const txt=(value,x,y,{size=10,bold=false,fill=ink,align='left'}={})=>{
  pdf.setFont('Tixora',bold?'bold':'normal');pdf.setFontSize(size);pdf.setTextColor(fill);pdf.setR2L(false);
  pdf.text(String(value??'').replace(/[\r\n\t]+/g,' ').trim(),x,y,{align});
 };
 function fit(value,x,y,w,size,rows=2,fill=ink,bold=false,align=ar?'right':'left',min=6){
  const s=String(value??'').replace(/[\r\n\t]+/g,' ').trim();
  pdf.setFont('Tixora',bold?'bold':'normal');let n=size;
  while(n>min){pdf.setFontSize(n);if(pdf.splitTextToSize(s,w).length<=rows)break;n-=.5;}
  pdf.setFontSize(n);const lines=pdf.splitTextToSize(s,w);
  if(lines.length>rows){lines.length=rows;lines[rows-1]=lines[rows-1].slice(0,-1)+'…';}
  lines.forEach((v,i)=>txt(v,x,y+i*n*.43,{size:n,bold,fill,align}));
 }
 const field=(label,value,x,y,w,size=11,rows=2,bold=true)=>{
  const tx=ar?x+w-3:x+3;
  fit(label,tx,y+5,w-6,8,1,muted,false);
  fit(value,tx,y+13,w-6,size,rows,ink,bold);
 };
 const date=new Intl.DateTimeFormat(locale,{dateStyle:'full',timeZone:'UTC'}).format(new Date(event.date+'T12:00:00Z'));
 const price=new Intl.NumberFormat('fr-MA',{minimumFractionDigits:2,maximumFractionDigits:2}).format(order.unitPrice)+' MAD';
 const purchase=order.paidAt?new Intl.DateTimeFormat(ar?'en-GB':locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Casablanca',hourCycle:'h23'}).format(new Date(order.paidAt)):'';
 let sharp;if(process.env.TIXORA_PDF_PURE_JS!=='1')try{sharp=(await import('sharp')).default;}catch{}
 let brand,footerBrand;
 try {
  // The brand kit supplies a dark wordmark for white paper and white for the dark footer.
  const localBrand=new URL('./branding/',import.meta.url),brandRoot=existsSync(localBrand)?localBrand:new URL('../public/branding/',import.meta.url);
  brand=readFileSync(new URL('logo-full-light.png',brandRoot));if(sharp)brand=await sharp(brand).resize({width:1200,withoutEnlargement:true}).png().toBuffer();
  footerBrand=readFileSync(new URL('logo-navbar-white.png',brandRoot));if(sharp)footerBrand=await sharp(footerBrand).resize({width:600,withoutEnlargement:true}).png().toBuffer();
 } catch{process.stderr.write('PDF_BRAND_FALLBACK\n');}
 let cover,rawCover;
 if(event.coverPath||event.coverData)try{
  if(event.coverPath&&statSync(event.coverPath).size>2*1024*1024)throw Error('Cover too large');
  rawCover=event.coverPath?readFileSync(event.coverPath):Buffer.from(event.coverData.split(',')[1],'base64');
  if(rawCover.length>2*1024*1024){rawCover=undefined;throw Error('Cover too large');}
  if(!sharp)throw Error('Native image processing unavailable');
  const overlay=Buffer.from('<svg width="1600" height="550"><defs><linearGradient id="g" '+(ar?'x1="100%" x2="0%"':'')+'><stop stop-color="#170b32" stop-opacity=".96"/><stop offset="1" stop-color="#170b32" stop-opacity=".12"/></linearGradient></defs><rect width="1600" height="550" fill="url(#g)"/></svg>');
  const mask=Buffer.from('<svg width="1600" height="550"><rect width="1600" height="550" rx="42" fill="white"/></svg>');
  const base=await sharp(rawCover,{limitInputPixels:25000000}).rotate().resize(1600,550,{fit:'cover'}).composite([{input:overlay}]).png().toBuffer();
  cover=await sharp(base).ensureAlpha().composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
 }catch{if(!rawCover||sharp)process.stderr.write('PDF_COVER_FALLBACK\n');}
 for(const [i,t] of tickets.entries()){
  if(i)pdf.addPage('a4','portrait');
  box(0,0,210,297,'#ffffff');box(0,0,210,2,purple);
  for(let r=0;r<4;r++)for(let c=0;c<7;c++)circle(3+c*3,4+r*3,.38,'#dfcef8');
  // Full colour, light-background lockup, preserving its original aspect ratio.
  if(brand)pdf.addImage(brand,'PNG',8,5,100,100*450/1685,'tixora-brand');
  else txt('TIXORA',8,23,{size:25,bold:true,fill:purple});
  box(138,14,64,11,light,5);txt(l.electronic,170,21.2,{size:11,bold:true,fill:purple,align:'center'});
  box(7,34,196,67,'#21113d',5);
  if(cover)pdf.addImage(cover,'PNG',7,34,196,67,'event-cover');
  else if(rawCover){
   // Portable PDF-native crop and gradient; no native decoder or image server required.
   let drawn=false;
   try{
    const bytes=new Uint8Array(rawCover),info=pdf.getImageProperties(bytes);
    if(info.width<1||info.height<1||info.width*info.height>25000000)throw Error('Invalid image dimensions');
    const scale=Math.max(196/info.width,67/info.height),w=info.width*scale,h=info.height*scale;
    pdf.saveGraphicsState();
    try{
     pdf.roundedRect(7,34,196,67,5,5,null);pdf.clip();pdf.discardPath();
     pdf.addImage(bytes,info.fileType,7+(196-w)/2,34+(67-h)/2,w,h,'raw-event-cover');
     for(let j=0;j<32;j++){
      const opacity=.96-.84*(ar?31-j:j)/31;
      pdf.setGState(new pdf.GState({opacity}));box(7+j*196/32,34,196/32+.04,67,'#170b32');
     }
     drawn=true;
    }finally{pdf.restoreGraphicsState();}
   }catch{process.stderr.write('PDF_COVER_FALLBACK\n');}
   if(!drawn){box(7,34,196,67,'#21113d',5);circle(179,64,24,'#42246d');circle(187,64,13,'#593198');}
  }else{circle(179,64,24,'#42246d');circle(187,64,13,'#593198');}
  const titleX=ar?194:15;
  fit(event.categoryLabel??l.categories[event.category]??'',titleX,46,116,12,1,'#d9bcff',true);
  box(ar?180:15,51,14,1.2,'#bd87ff',.6);
  fit(event.title,titleX,63,ar?155:132,27,3,'#ffffff',true,ar?'right':'left',13);
  if(event.organizer||event.subtitle)fit([event.organizer?l.organizer+' : '+event.organizer:'',event.subtitle].filter(Boolean).join(' · '),titleX,95,170,9,1,'#f0e7ff');
  const bx=ar?73:7,qx=ar?7:139,bw=130,qw=64;
  box(bx,108,bw,28,light,4);
  const parts=event.time?[[l.date,date,46],[l.time,event.time,28],[l.venue,[event.venue,event.address,event.city].filter(Boolean).join(' · '),56]]:[[l.date,date,49],[l.venue,[event.venue,event.address,event.city].filter(Boolean).join(' · '),81]];
  let cursor=ar?bx+bw:bx;
  for(const [label,value,w] of parts){const x=ar?cursor-w:cursor;field(label,value,x,109,w,10,3);cursor+=ar?-w:w;if(cursor>bx&&cursor<bx+bw)line(cursor,113,cursor,131);}
  box(bx,140,bw,30,light,4);
  const groups=[[l.customer,t.participant??order.customer,57],[l.category,order.category??(ar?'عادي':'Standard'),35],[l.price,price,38]];
  cursor=ar?bx+bw:bx;for(const [label,value,w] of groups){const x=ar?cursor-w:cursor;field(label,value,x,141,w,11,3);cursor+=ar?-w:w;if(cursor>bx&&cursor<bx+bw)line(cursor,145,cursor,165);}
  box(bx,174,bw,37,light,4);field(l.order,order.id,bx,175,bw,9,1,false);line(bx+4,192,bx+bw-4,192);if(t.seatLabel){
   const purchaseX=ar?bx+52:bx,seatX=ar?bx:bx+78;field(l.purchase,purchase,purchaseX,192,78,9,1);line(bx+(ar?52:78),196,bx+(ar?52:78),208);field(ar?'المقعد':'PLACE',t.seatLabel,seatX,192,52,12,1);
  }else field(l.purchase,purchase,bx,192,bw,10,1);
  // Perforated stub, QR quiet zone and full unique reference.
  const sep=ar?71:138;pdf.setLineDashPattern([1.4,1.2],0);line(sep,105,sep,213,'#b8a4d9',.4);pdf.setLineDashPattern([],0);circle(sep,104,2.2,'#ffffff');circle(sep,213,2.2,'#ffffff');
  pdf.setDrawColor('#e1d6f0');pdf.setLineWidth(.35);pdf.roundedRect(qx,105,qw,108,4,4,'S');
  box(qx+4,109,qw-8,11,purple,3);txt(l.ticket,qx+qw/2,116.5,{size:12,bold:true,fill:'#ffffff',align:'center'});
  const q=QRCode.create(t.code,{errorCorrectionLevel:'M'}).modules,side=53,cell=side/(q.size+8),sx=qx+(qw-side)/2,sy=122;
  box(sx,sy,side,side,'#fff');pdf.setFillColor('#000000');
  for(let r=0;r<q.size;r++)for(let c=0;c<q.size;c++)if(q.get(r,c))pdf.rect(sx+(c+4)*cell,sy+(r+4)*cell,cell+.005,cell+.005,'F');
  txt(l.ref,qx+qw/2,179,{size:8,fill:muted,align:'center'});
  txt(t.code.slice(0,24),qx+qw/2,185,{size:8,bold:true,align:'center'});txt(t.code.slice(24),qx+qw/2,190,{size:8,bold:true,align:'center'});
  txt((t.number??i+1)+' / '+order.quantity,qx+qw/2,196,{size:10,bold:true,fill:purple,align:'center'});
  fit(data.demo?l.demo:t.used?l.used:t.inactive?l.inactive:l.paid,qx+qw/2,203,qw-6,8,2,data.demo||t.used||t.inactive?'#a34114':'#186543',true,'center');
  box(7,218,196,57,light,4);const ix=ar?195:15;
  fit(l.important,ix,228,180,15,1,ink,true);
  tick(ar?195:15,235.8);tick(ar?195:15,245.8);
  fit(l.present,ar?190:20,237,170,10,2,ink);
  fit(l.one,ar?190:20,247,170,10,1,purple,true);
  if(event.instructions)fit(event.instructions,ix,255,178,9.5,4,ink,false,ar?'right':'left',8);
  box(0,280,210,17,'#25113f');
  if(footerBrand)pdf.addImage(footerBrand,'PNG',8,283,42,42*412/1658,'tixora-footer');
  else txt('TIXORA',8,290.5,{size:16,bold:true,fill:'#ffffff'});
  const contacts=[data.contact?.website,data.contact?.email,data.contact?.phone].filter(Boolean).join('  ·  ');
  if(contacts)fit(contacts,202,287,145,8,2,'#ffffff',false,'right');
 }
 return Buffer.from(pdf.output('arraybuffer'));
}
try{process.stdout.write(await render(JSON.parse(readFileSync(0,'utf8'))));}
catch{process.stderr.write('PDF_RENDER_FAILED\n');process.exitCode=1;}
