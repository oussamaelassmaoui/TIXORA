'use client';
import {useState,useRef,type FormEvent} from 'react';
import {Undo2} from 'lucide-react';
import {api,ApiError} from '@/lib/api';
import type {CustomerOrder} from '@/lib/customer';
import type {Locale} from '@/lib/events';
import {activeQuantity,cancellationText,cancellationQuote,cancellationFeeText} from '@/lib/refunds';

export default function CustomerRefund({order:o,locale,refresh}:{order:CustomerOrder;locale:Locale;refresh:()=>Promise<void>}){
 const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:fr;
 const [open,setOpen]=useState(false),[codes,setCodes]=useState<string[]>([]),[reason,setReason]=useState(''),[working,setWorking]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),eligible=o.tickets.filter(t=>!t.used&&!t.refundId),selected=o.allowPartial?codes.filter(c=>eligible.some(t=>t.code===c)):eligible.map(t=>t.code);
 const quote=cancellationQuote(o.amount/o.quantity,selected.length,o);
 const canRefund=Boolean(o.canCancel)&&eligible.length>0&&(o.allowPartial||eligible.length===activeQuantity(o));
 const money=(n:number)=>new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'currency',currency:'MAD'}).format(n);
 async function submit(e?:FormEvent<HTMLFormElement>){
  e?.preventDefault();if(lock.current||!o.canCancel)return;
  if(o.status==='paid'&&(!canRefund||!selected.length||reason.trim().length<3))return;
  if(!window.confirm(l('Confirmer l’annulation ? Les billets concernés ne seront plus valables.','تأكيد الإلغاء؟ التذاكر المعنية لن تبقى صالحة.')))return;
  lock.current=true;setWorking(true);setError('');
  try{await api('customer/orders/'+o.id+(o.status==='pending'?'/cancel':'/refund'),'POST',o.status==='pending'?{}:{codes:selected,reason:reason.trim(),expectedRefundCents:quote.refundCents});setOpen(false);setCodes([]);setReason('');await refresh();}
  catch(e){setError(e instanceof ApiError&&e.status===409?l('Annulation impossible : conditions ou disponibilité modifiées.','الإلغاء غير ممكن: تغيرت الشروط أو حالة التذاكر.'):l('Impossible de traiter la demande.','تعذر معالجة الطلب.'));await refresh();}
  finally{lock.current=false;setWorking(false);}
 }
 if(o.status==='cancelled'||activeQuantity(o)===0)return null;
 return <div className="customer-refund">
  {o.status==='paid'&&<small>{cancellationText(o.cancelHours??48,o.allowPartial??true,locale)} {(o.cancelHours??48)>=0&&cancellationFeeText(o,locale)}</small>}
  {o.status==='pending'&&o.canCancel&&<button className="customer-secondary" disabled={working} onClick={()=>void submit()}><Undo2 size={16}/>{l('Annuler ma réservation','إلغاء حجزي')}</button>}
  {o.status==='paid'&&canRefund&&<button className="customer-secondary" onClick={()=>setOpen(!open)} disabled={working}><Undo2 size={16}/>{open?l('Fermer','إغلاق'):l('Annuler des billets','إلغاء تذاكر')}</button>}
  {o.status==='paid'&&!canRefund&&<small>{l('Annulation en ligne non disponible.','الإلغاء الإلكتروني غير متاح.')}</small>}
  {open&&canRefund&&<form className="refund-form" onSubmit={submit}>
   {eligible.map(t=><label className="refund-ticket" key={t.code}><input type="checkbox" checked={selected.includes(t.code)} disabled={!o.allowPartial||working} onChange={e=>setCodes(c=>e.target.checked?[...c,t.code]:c.filter(x=>x!==t.code))}/><span>{l('Billet','تذكرة')} {o.tickets.indexOf(t)+1}</span></label>)}
   <label>{l('Motif','السبب')}<textarea value={reason} onChange={e=>setReason(e.target.value)} required minLength={3} maxLength={500}/></label>
   <div className="refund-total"><span>{l('Prix des billets annulés','ثمن التذاكر الملغاة')}</span><strong>{money(quote.grossCents/100)}</strong></div>
   <div className="refund-total"><span>{l('Frais d’annulation','رسوم الإلغاء')}</span><strong>{money(quote.feeCents/100)}</strong></div>
   <div className="refund-total"><span>{l('Montant à rembourser','المبلغ الواجب استرجاعه')}</span><strong>{money(quote.refundCents/100)}</strong></div>
   <small>{l('Le remboursement sera confirmé après traitement manuel. Cette annulation est définitive.','يتم تأكيد الاسترجاع بعد المعالجة اليدوية. الإلغاء نهائي.')}</small>
   <button className="btn" type="submit" disabled={working||!selected.length||reason.trim().length<3}>{l('Confirmer l’annulation','تأكيد الإلغاء')}</button>
  </form>}
  {error&&<p className="customer-error" role="alert">{error}</p>}
 </div>;
}
