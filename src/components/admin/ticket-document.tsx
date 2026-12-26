'use client';
import {useEffect,useRef,useState} from 'react';
import {fetchTicketPdf,pdfErrorText,saveTicketPdf} from '@/lib/ticket-pdf';
import {ArrowDownToLine} from 'lucide-react';
import {formatDate,type Locale} from '@/lib/events';
import type {AdminEvent,AdminOrder} from '@/lib/admin';

export type TicketDocumentData={code:string;order:AdminOrder;used:boolean;seatLabel?:string|null};
export default function TicketDocument({ticket,event,locale}:{ticket:TicketDocumentData;event:AdminEvent;locale:Locale}){
 const ar=locale==='ar';
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [savedPdf,setSavedPdf]=useState<{code:string;url:string}|null>(null);
 useEffect(()=>()=>{if(savedPdf)URL.revokeObjectURL(savedPdf.url);},[savedPdf]);
 const qr=useRef<HTMLCanvasElement>(null);
 const path='/api/admin/tickets/'+encodeURIComponent(ticket.code)+'/pdf';
 useEffect(()=>{
  let active=true;
  import('qrcode').then(({default:QRCode})=>{if(active&&qr.current)return QRCode.toCanvas(qr.current,ticket.code,{width:400,margin:4,errorCorrectionLevel:'M'});}).catch(()=>{if(active)setError(ar?'تعذر إنشاء الرمز.':'Impossible de générer le QR code.');});
  return()=>{active=false;};
 },[ticket.code,ar]);
 async function download(){
  setBusy(true);setError('');
  try{
   const blob=await fetchTicketPdf(path);
   const url=saveTicketPdf(blob,'TIXORA-billet-'+ticket.code.slice(0,12)+'.pdf');
   setSavedPdf({code:ticket.code,url});
  }catch(error){setError(pdfErrorText(error,locale));}finally{setBusy(false);}
 }
 return <div className="a-ticket-doc">
  <div><h3>{event.title[locale]}</h3><p>{formatDate(event.date,locale)} · {event.venue[locale]} · {event.city[locale]}</p><p>{ticket.order.customer}</p>{ticket.seatLabel&&<p>{ar?'المقعد':'Place'} : <bdi>{ticket.seatLabel}</bdi></p>}<span className={'a-status '+(ticket.used?'archived':'paid')}><i/>{ticket.used?(ar?'مستعملة':'Utilisé'):(ar?'متاحة':'Disponible')}</span></div>
  <canvas ref={qr} className="a-ticket-qr" aria-label={ar?'رمز التذكرة':'QR code du billet'}/>
  <code dir="ltr">{ticket.code}</code>
  <button type="button" className="a-primary" onClick={()=>void download()} disabled={busy}><ArrowDownToLine size={18}/>{ar?'تحميل PDF':'Télécharger le billet PDF'}</button>
  <a className="a-secondary" href={path+'?view=inline'} target="_blank" rel="noopener noreferrer">{ar?'معاينة PDF':'Aperçu PDF'}</a>
  {savedPdf?.code===ticket.code&&<a className="a-secondary" href={savedPdf.url} target="_blank" rel="noopener noreferrer">{ar?'فتح الملف المحمّل':'Ouvrir le PDF téléchargé'}</a>}
  {error&&<p role="alert" className="a-form-error">{error}</p>}
 </div>;
}
