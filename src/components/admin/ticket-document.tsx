'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowDownToLine} from 'lucide-react';
import {formatDate,type Locale} from '@/lib/events';
import type {AdminEvent,AdminOrder} from '@/lib/admin';

export type TicketDocumentData={code:string;order:AdminOrder;used:boolean;seatLabel?:string|null};
export default function TicketDocument({ticket,event,locale}:{ticket:TicketDocumentData;event:AdminEvent;locale:Locale}){
 const ar=locale==='ar';
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const qr=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  let active=true;
  import('qrcode').then(({default:QRCode})=>{if(active&&qr.current)return QRCode.toCanvas(qr.current,ticket.code,{width:400,margin:4,errorCorrectionLevel:'M'});}).catch(()=>{if(active)setError(ar?'تعذر إنشاء الرمز.':'Impossible de générer le QR code.');});
  return()=>{active=false;};
 },[ticket.code,ar]);
 async function download(){
  setBusy(true);setError('');
  try{
   const response=await fetch('/api/admin/tickets/'+encodeURIComponent(ticket.code)+'/pdf',{credentials:'same-origin',cache:'no-store'});
   if(!response.ok||!response.headers.get('content-type')?.startsWith('application/pdf'))throw new Error('PDF unavailable');
   const url=URL.createObjectURL(await response.blob());
   const link=document.createElement('a');link.href=url;link.download='TIXORA-billet-'+ticket.code.slice(0,12)+'.pdf';
   document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }catch(error){console.error('TIXORA PDF export failed',error);setError(ar?'تعذر تحميل التذكرة.':'Impossible de télécharger le billet.');}finally{setBusy(false);}
 }
 return <div className="a-ticket-doc">
  <div><h3>{event.title[locale]}</h3><p>{formatDate(event.date,locale)} · {event.venue[locale]} · {event.city[locale]}</p><p>{ticket.order.customer}</p>{ticket.seatLabel&&<p>{ar?'المقعد':'Place'} : <bdi>{ticket.seatLabel}</bdi></p>}<span className={'a-status '+(ticket.used?'archived':'paid')}><i/>{ticket.used?(ar?'مستعملة':'Utilisé'):(ar?'متاحة':'Disponible')}</span></div>
  <canvas ref={qr} className="a-ticket-qr" aria-label={ar?'رمز التذكرة':'QR code du billet'}/>
  <code dir="ltr">{ticket.code}</code>
  <button type="button" className="a-primary" onClick={()=>void download()} disabled={busy}><ArrowDownToLine size={18}/>{ar?'تحميل PDF':'Télécharger le billet PDF'}</button>
  <a className="a-secondary" href={'/api/admin/tickets/'+encodeURIComponent(ticket.code)+'/pdf'} target="_blank" rel="noopener noreferrer">{ar?'معاينة PDF':'Aperçu PDF'}</a>
  {error&&<p role="alert" className="a-form-error">{error}</p>}
 </div>;
}
