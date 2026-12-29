'use client';
import {useState,useRef,type FormEvent} from 'react';
import {Undo2,ShieldCheck} from 'lucide-react';
import type {AdminData,RefundTarget} from '@/lib/admin';
import {gross,total,refundableTickets,initialRefundSelection} from '@/lib/admin';
import type {Locale} from '@/lib/events';
import {cancellationQuote,cancellationFeeText} from '@/lib/refunds';
import RefundReceiptButton from '@/components/refund-receipt-button';
import type {Mutate} from './gate';

export default function RefundManager({locale,data,mutate,busy,initialTarget,canConfirm=true}:{locale:Locale;data:AdminData;mutate:Mutate;busy:boolean;initialTarget?:RefundTarget|null;canConfirm?:boolean}){
 const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:fr;
 const [initial]=useState(()=>initialRefundSelection(data,initialTarget));
 const [orderId,setOrderId]=useState(initial.orderId),[codes,setCodes]=useState<string[]>(initial.codes),[reason,setReason]=useState(''),[error,setError]=useState(''),[notice,setNotice]=useState(''),[working,setWorking]=useState(false);
 const [fullRefund,setFullRefund]=useState(false);
 const lock=useRef(false);
 const eligible=refundableTickets(data,orderId);
 const order=eligible.length?data.orders.find(o=>o.id===orderId):undefined;
 const selected=codes.filter(c=>eligible.some(t=>t.code===c));
 const archived=Boolean(order&&data.events.find(e=>e.id===order.eventId)?.status!=='published');
 const waive=fullRefund||archived;
 const quote=cancellationQuote(order?.unitPrice??0,selected.length,order??{},waive);
 const records=data.refunds??[],paid=data.orders.filter(o=>o.status==='paid');
 const money=(v:number)=>new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'currency',currency:'MAD'}).format(v);
 const title=(id:string)=>{const o=data.orders.find(o=>o.id===id);return o?o.customer+' · '+(data.events.find(e=>e.id===o.eventId)?.title[locale]??o.eventId):id;};
 async function request(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current||!order||!selected.length||reason.trim().length<3)return;
  if(!window.confirm(l('Annuler les billets sélectionnés ? Les QR codes seront invalidés immédiatement.','إلغاء التذاكر المحددة؟ ستُعطل الرموز فوراً.')))return;
  lock.current=true;setWorking(true);setError('');setNotice('');
  try{await mutate('admin/orders/'+order.id+'/refund','POST',{codes:selected,reason:reason.trim(),fullRefund:waive,expectedRefundCents:quote.refundCents});setOrderId('');setCodes([]);setReason('');setFullRefund(false);setNotice(l('Annulation enregistrée. Remboursement en attente.','تم الإلغاء. الاسترجاع قيد الانتظار.'));}
  catch(e){setError((e as Error).message);}finally{lock.current=false;setWorking(false);}
 }
 async function confirm(id:string,amount:number){
  if(lock.current||!window.confirm(amount===0?l('Confirmer cette annulation sans somme à reverser ?','تأكيد الإلغاء دون مبلغ للاسترجاع؟'):l('Confirmez uniquement après avoir réellement remboursé '+money(amount)+'.','أكد فقط بعد إرجاع '+money(amount)+' فعلياً.')))return;
  lock.current=true;setWorking(true);setError('');setNotice('');
  try{await mutate('admin/refunds/'+id+'/confirm','POST',{receivedConfirmation:true});setNotice(l('Remboursement enregistré.','تم تسجيل الاسترجاع.'));}
  catch(e){setError((e as Error).message);}finally{lock.current=false;setWorking(false);}
 }
 return <div className="promo-admin">
  <div className="promo-metrics">
   <div className="a-panel promo-stat"><small>{l('CA brut encaissé','المداخيل الإجمالية')}</small><strong>{money(paid.reduce((a,o)=>a+gross(o),0))}</strong></div>
   <div className="a-panel promo-stat"><small>{l('Remboursé confirmé','المبالغ المسترجعة')}</small><strong>{money(paid.reduce((a,o)=>a+(o.refundedAmount??0),0))}</strong></div>
   <div className="a-panel promo-stat"><small>{l('Remboursements en attente','استرجاع قيد الانتظار')}</small><strong>{money(paid.reduce((a,o)=>a+(o.refundPendingAmount??0),0))}</strong></div>
   <div className="a-panel promo-stat"><small>{l('Frais d’annulation confirmés (inclus dans le net)','رسوم الإلغاء المؤكدة ضمن الصافي')}</small><strong>{money(records.filter(r=>r.status==='confirmed').reduce((a,r)=>a+(r.feeAmount??0),0))}</strong></div>
   <div className="a-panel promo-stat"><small>{l('Frais d’annulation en attente','رسوم الإلغاء قيد الانتظار')}</small><strong>{money(records.filter(r=>r.status==='pending').reduce((a,r)=>a+(r.feeAmount??0),0))}</strong></div>
   <div className="a-panel promo-stat"><small>{l('CA net encaissé','المداخيل الصافية')}</small><strong>{money(paid.reduce((a,o)=>a+total(o),0))}</strong></div>
  </div>
  <section className="a-panel promo-create">
   <h2>{l('Annuler des billets payés','إلغاء تذاكر مؤداة')}</h2>
   <form className="refund-form" onSubmit={request}>
    <label>{l('Commande','الطلب')}<select value={order?.id??''} onChange={e=>{const selection=initialRefundSelection(data,{orderId:e.target.value});setOrderId(selection.orderId);setCodes(selection.codes);setReason('');setFullRefund(false);}}><option value="">{l('Sélectionner une commande','اختر الطلب')}</option>{paid.filter(o=>refundableTickets(data,o.id).length>0).map(o=><option key={o.id} value={o.id}>{title(o.id)} · {o.id.slice(0,8)}</option>)}</select></label>
    {(initial.unavailable&&!orderId||orderId&&!order)&&<p className="a-muted" role="status">{l('Ce billet ou cette commande n’est plus disponible pour un remboursement.','هذه التذكرة أو الطلب لم يعد متاحاً للاسترجاع.')}</p>}
    {order&&<><div className="a-panel" style={{padding:12,overflowWrap:'anywhere'}}><strong>{order.customer}</strong><p>{data.events.find(e=>e.id===order.eventId)?.title[locale]??order.eventId} · {order.ticketCategory?.[locale]??'Standard'}</p><small className="a-muted">{l('Commande','الطلب')} : <bdi>{order.id}</bdi></small></div><div className="refund-ticket-list"><button type="button" className="a-secondary" onClick={()=>setCodes(eligible.map(t=>t.code))} disabled={!eligible.length}>{l('Sélectionner tous les billets disponibles','تحديد كل التذاكر المتاحة')}</button>
      {data.ticketRecords.filter(t=>t.orderId===order.id).map((t,i)=><label key={t.code} className="refund-ticket"><input type="checkbox" disabled={t.used||Boolean(t.refundId)||working} checked={selected.includes(t.code)} onChange={e=>setCodes(c=>e.target.checked?[...c,t.code]:c.filter(x=>x!==t.code))}/><span>{l('Billet','تذكرة')} {i+1} · {order.ticketCategory?.[locale]??'Standard'}<small className="a-order-category" dir="ltr" title={t.code}>{t.code}</small></span><small>{t.used?l('Utilisé','مستعملة'):t.refundId?l('Annulé','ملغاة'):money(order.unitPrice)}</small></label>)}
    </div><label>{l('Motif (obligatoire)','سبب الإلغاء (إجباري)')}<textarea required minLength={3} maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>
    <p className="a-muted">{cancellationFeeText(order,locale)}</p>
    <label className="a-category-mode"><input type="checkbox" checked={waive} disabled={archived||working} onChange={e=>setFullRefund(e.target.checked)}/>{l('Remboursement intégral (sans frais d’annulation)','استرجاع كامل دون رسوم الإلغاء')}</label>
    {archived&&<p className="a-muted">{l('Événement non publié : aucun frais d’annulation.','فعالية غير منشورة: لا رسوم إلغاء.')}</p>}
    <div className="refund-total"><span>{l('Prix des billets annulés','ثمن التذاكر الملغاة')}</span><strong>{money(quote.grossCents/100)}</strong></div>
    <div className="refund-total"><span>{l('Frais d’annulation','رسوم الإلغاء')}</span><strong>{money(quote.feeCents/100)}</strong></div>
    <div className="refund-total"><span>{l('Montant à rembourser','المبلغ الواجب إرجاعه')}</span><strong>{money(quote.refundCents/100)}</strong></div>
    <p className="a-muted">{l('Les QR codes sélectionnés seront invalidés. Le paiement du remboursement reste manuel. Les billets utilisés ne peuvent pas être annulés.','ستلغى الرموز المحددة. إرجاع الأموال يدوي، ولا يمكن إلغاء التذاكر المستعملة.')}</p>
    <button type="submit" className="a-primary" disabled={busy||working||!selected.length||reason.trim().length<3}><Undo2 size={18}/>{l('Enregistrer l’annulation','تسجيل الإلغاء')}</button></>}
   </form>
   {error&&<p className="a-form-error" role="alert">{error}</p>}{notice&&<p className="promo-success" role="status">{notice}</p>}
  </section>
  <section className="a-panel a-data-panel"><div className="a-panel-head"><h2>{l('Historique des remboursements','سجل الاسترجاع')}</h2></div><div className="a-table-scroll"><table className="a-table"><thead><tr>{[l('Commande','الطلب'),l('Motif','السبب'),l('Billets','التذاكر'),l('Remboursement','الاسترجاع'),l('Frais d’annulation','رسوم الإلغاء'),l('Statut','الحالة'),l('Auteur et date','المسؤول والتاريخ'),l('Action','الإجراء')].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{records.map(r=><tr key={r.id}><td>{title(r.orderId)}<small className="a-order-category">{r.orderId.slice(0,8)}</small></td><td>{r.reason}</td><td>{r.quantity}</td><td>{money(r.amount)}</td><td>{money(r.feeAmount??0)}</td><td><span className={'a-status '+(r.status==='confirmed'?'paid':'pending')}><i/>{r.status==='confirmed'?l('Remboursé','تم الاسترجاع'):l('En attente','قيد الانتظار')}</span></td><td>{r.requestedBy??l('Client','الزبون')}<small className="a-order-category">{r.date}</small>{r.confirmedBy&&<small className="a-order-category">{r.confirmedBy} · {r.confirmedAt}</small>}</td><td>{r.status==='pending'&&canConfirm&&<button className="a-small-action" disabled={busy||working} onClick={()=>void confirm(r.id,r.amount)}><ShieldCheck size={15}/>{l('Confirmer le remboursement','تأكيد الاسترجاع')}</button>}{r.status==='confirmed'&&<RefundReceiptButton record={r} locale={locale} className="a-small-action"/>}{r.status==='pending'&&!canConfirm&&<small className="a-muted">{l('Confirmation par l’administrateur','التأكيد من الإدارة')}</small>}</td></tr>)}{!records.length&&<tr><td colSpan={8} className="a-empty">{l('Aucun remboursement.','لا يوجد استرجاع.')}</td></tr>}</tbody></table></div></section>
 </div>;
}
