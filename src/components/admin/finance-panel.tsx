'use client';
import {downloadCsv} from '@/lib/pro-report';
import {useState,useEffect,useRef,type FormEvent} from 'react';
import {Wallet,RefreshCw,AlertTriangle,ArrowDownToLine} from 'lucide-react';
import {api} from '@/lib/api';
import {decimalHundredths,type FinanceEvent,type FinanceReport,type SettlementDirection} from '@/lib/finance';
import type {Locale} from '@/lib/events';

export default function FinancePanel({locale,admin}:{locale:Locale;admin:boolean}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const money=(n:number|null)=>n===null?'—':new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'currency',currency:'MAD',minimumFractionDigits:2}).format(n/100);
 const pct=(n:number|null)=>n===null?'—':new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'percent',maximumFractionDigits:2}).format(n/10000);
 const [events,setEvents]=useState<FinanceEvent[]>([]);
 const [selected,setSelected]=useState('');
 const [report,setReport]=useState<FinanceReport|null>(null);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [version,setVersion]=useState(0);
 const [rate,setRate]=useState('');
 const [direction,setDirection]=useState<SettlementDirection>('to_organizer');
 const [amount,setAmount]=useState('');
 const [reference,setReference]=useState('');
 const [date,setDate]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [voidId,setVoidId]=useState('');
 const [voidReason,setVoidReason]=useState('');
 const lock=useRef(false);
 useEffect(()=>{
  let active=true;
  api<FinanceEvent[]>('admin/finance').then(rows=>{
   if(!active)return;setEvents(rows);setSelected(old=>rows.some(e=>e.id===old)?old:rows[0]?.id??'');if(!rows.length)setLoading(false);
  }).catch(err=>{if(active){setError(err.message);setLoading(false);setEvents([]);setSelected('');setReport(null);}});
  return()=>{active=false;};
 },[version]);
 useEffect(()=>{
  let active=true;
  if(!selected)return;
  api<FinanceReport>('admin/finance/'+selected).then(value=>{
   if(!active)return;setReport(value);setRate(value.rateBps===null?'':String(value.rateBps/100));setLoading(false);
  }).catch(err=>{if(active){setReport(null);setError(err.message);setLoading(false);}});
  return()=>{active=false;};
 },[selected,version]);
 const current=report?.id===selected?report:null;
 const room=direction==='to_platform'?current?.platformRoomCents:current?.organizerRoomCents;
 const parsedRate=decimalHundredths(rate,10000),parsedAmount=decimalHundredths(amount,100000000000000);
 function resetTransfer(){setAmount('');setReference('');setDate('');setConfirmed(false);}
 function choose(id:string){setReport(null);setSelected(id);setError('');setNotice('');setLoading(true);resetTransfer();setVoidId('');setVoidReason('');}
 async function run(path:string,method:string,body:unknown,done?:()=>void){
  if(lock.current||!current||!admin)return;lock.current=true;setSaving(true);setError('');setNotice('');
  try{await api(path,method,body);done?.();setNotice(tr('Écriture enregistrée.','تم تسجيل العملية.'));setReport(null);setLoading(true);setVersion(v=>v+1);}
  catch(err){setError((err as Error).message);}
  finally{lock.current=false;setSaving(false);}
 }
 function saveRate(e:FormEvent){
  e.preventDefault();if(!current||parsedRate===null||current.rateLocked)return;
  if(!window.confirm(tr('Appliquer ce taux à toutes les ventes payées de cet événement, y compris les ventes déjà confirmées ?','تطبيق النسبة على جميع المبيعات المؤداة لهذه الفعالية بما فيها المبيعات السابقة؟')))return;
  void run('admin/finance/'+current.id+'/rate','PATCH',{rateBps:parsedRate,expectedRateBps:current.rateBps,confirmed:true});
 }
 function saveTransfer(e:FormEvent){
  e.preventDefault();if(!current||parsedAmount===null||parsedAmount<=0||room==null||parsedAmount>room||!confirmed||reference.trim().length<3||!date)return;
  void run('admin/finance/'+current.id+'/settlements','POST',{direction,amountCents:parsedAmount,reference:reference.trim(),transferDate:date,confirmed:true},resetTransfer);
 }
 function saveVoid(e:FormEvent){
  e.preventDefault();if(!current||!voidId||voidReason.trim().length<5)return;
  if(!window.confirm(tr('Annuler uniquement cette écriture comptable ? Aucun transfert bancaire ne sera annulé.','إلغاء هذا القيد فقط؟ لن يتم إلغاء أي تحويل بنكي.')))return;
  void run('admin/finance/'+current.id+'/settlements/'+voidId+'/void','POST',{reason:voidReason.trim(),confirmed:true},()=>{setVoidId('');setVoidReason('');});
 }
 const directionLabel=(v:SettlementDirection)=>v==='to_platform'?tr('Vers TIXORA','إلى تيكسورا'):tr('Vers le collaborateur','إلى المنظم');
 function exportHistory(){
  if(!current)return;
  const esc=(v:string|number)=>{const s=String(v);return '"'+(/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';};
  const rows=[['Événement','Direction','Montant MAD','Référence','Date du transfert','Écriture annulée','Motif'],...current.settlements.map(s=>[current.title[locale],directionLabel(s.direction),(s.amountCents/100).toFixed(2),s.reference,s.transferDate,s.voidedAt??'',s.voidReason??''])];
  const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(esc).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
  const link=document.createElement('a');link.href=url;link.download='TIXORA-reglements-'+current.id+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 return <div className="a-finance">
  <section className="a-panel a-finance-select">
   <div><h2><Wallet size={20}/>{tr('Commissions par événement','عمولات الفعاليات')}</h2><p>{tr('Ventes confirmées en MAD, hors réservations non payées.','المبيعات المؤكدة بالدرهم، دون الحجوزات غير المؤداة.')}</p></div>
   <div className="a-finance-controls"><select aria-label={tr('Événement','الفعالية')} value={selected} onChange={e=>choose(e.target.value)} disabled={saving||!events.length}>{events.length?events.map(e=><option key={e.id} value={e.id}>{e.title[locale]}{admin?' · '+e.organizer:''} · {e.date}</option>):<option value="">{tr('Aucun événement collaborateur','لا توجد فعاليات للمنظمين')}</option>}</select><button className="a-secondary" disabled={saving} onClick={()=>{setError('');setReport(null);setLoading(true);setVersion(v=>v+1);}}><RefreshCw size={16}/>{tr('Actualiser','تحديث')}</button></div>
  </section>
  {error&&<p className="a-form-error" role="alert">{error}</p>}{notice&&<p role="status" className="a-finance-notice">{notice}</p>}
  {loading&&!current&&<p role="status">{tr('Chargement…','جاري التحميل…')}</p>}
  {!loading&&!current&&!error&&<p className="a-muted">{tr('Aucun événement de collaborateur disponible.','لا توجد فعالية للمنظمين.')}</p>}
  {current&&<>
   <section className="a-panel"><div className="a-panel-head"><div><h2>{tr('Synthèse financière','ملخص مالي')}</h2><p>{tr('Montants issus du rapport serveur, y compris les plafonds théoriques.','مبالغ التقرير من الخادم، بما فيها السقوف النظرية.')}</p></div><button className="a-secondary" type="button" onClick={()=>downloadCsv('TIXORA-finance-'+current.id+'.csv',[
    ['Événement',current.title[locale]],['Devise','MAD'],['Date',current.date],['Indicateur','Montant MAD'],
    ...([['Ventes encaissées',current.grossCents],['Remboursements confirmés',current.refundedCents],['Remboursements en attente',current.pendingRefundCents],['Frais d’annulation confirmés',current.cancellationFeeCents??0],['Net',current.netCents],['Commission',current.commissionCents],['Part organisateur',current.organizerShareCents],['Enregistré TIXORA',current.platformRecordedCents],['Enregistré organisateur',current.organizerRecordedCents],['Plafond théorique TIXORA',current.platformRoomCents],['Plafond théorique organisateur',current.organizerRoomCents]] as [string,number|null][]).map(([name,cents])=>[name,cents===null?null:cents/100]),
    ['Note','Les plafonds ne constituent ni une dette réelle ni un solde bancaire.']
   ])}><ArrowDownToLine size={16}/>CSV {tr('synthèse','ملخص')}</button></div></section>
   <div className="a-finance-grid">
    {[[tr('Ventes encaissées','المبيعات المحصلة'),current.grossCents],[tr('Remboursements confirmés','المبالغ المسترجعة'),current.refundedCents],[tr('Remboursements en attente','استرجاعات قيد الانتظار'),current.pendingRefundCents],[tr('Frais d’annulation confirmés (inclus dans le net)','رسوم الإلغاء المؤكدة (ضمن الصافي)'),current.cancellationFeeCents??0],[tr('Frais d’annulation en attente','رسوم الإلغاء قيد الانتظار'),current.pendingCancellationFeeCents??0],[tr('Recettes nettes','المداخيل الصافية'),current.netCents],[tr('Commission TIXORA','عمولة تيكسورا'),current.commissionCents],[tr('Part du collaborateur','حصة المنظم'),current.organizerShareCents]].map(([label,value],i)=><div className="a-panel a-finance-metric" key={i}><span>{label}</span><strong><bdi>{money(value as number|null)}</bdi></strong></div>)}
   </div>
   <section className="a-panel a-finance-block"><div className="a-finance-title"><div><h2>{tr('Taux de commission','نسبة العمولة')}</h2><p>{tr('Taux appliqué aux ventes nettes de cet événement.','نسبة مطبقة على صافي مبيعات الفعالية.')}</p></div><strong className="a-finance-rate"><bdi>{pct(current.rateBps)}</bdi></strong></div>
   {current.rateBps===null&&<p className="a-finance-warning">{tr('Taux non configuré : aucune répartition n’est calculée.','لم يتم تحديد النسبة: لم يتم احتساب التوزيع.')}</p>}
   {current.rateLocked?<p>{tr('Taux verrouillé après le premier règlement enregistré.','تم تثبيت النسبة بعد أول تسوية مسجلة.')}</p>:admin&&<form className="a-form-grid a-finance-form" onSubmit={saveRate}><label>{tr('Nouveau taux (%)','النسبة الجديدة (%)')}<input value={rate} onChange={e=>setRate(e.target.value)} inputMode="decimal" placeholder="10" required/></label><button className="a-primary" disabled={saving||parsedRate===null} type="submit">{tr('Enregistrer le taux','حفظ النسبة')}</button><p className="a-finance-full">{tr('Le taux s’applique aussi aux ventes antérieures. Il sera verrouillé dès le premier règlement.','تطبق النسبة على المبيعات السابقة وتثبت عند أول تسوية.')}</p></form>}
   {current.rateHistory.length>0&&<details><summary>{tr('Historique des taux','سجل النسب')}</summary><ul>{current.rateHistory.map((r,i)=><li key={i}><bdi>{pct(r.rateBps)}</bdi> · {r.date}</li>)}</ul></details>}
   </section>
   <section className="a-panel a-finance-block"><h2>{tr('Règlements enregistrés','التسويات المسجلة')}</h2><p>{tr('Suivi manuel uniquement. Les plafonds réservent les remboursements en attente ; ils ne représentent pas un solde bancaire ni une dette réelle. Vérifiez qui a encaissé les espèces avant de régler.','تتبع يدوي فقط. السقوف تستثني الاسترجاعات المعلقة وليست رصيداً بنكياً أو ديناً حقيقياً. تحقق ممن تسلم المبالغ النقدية قبل التسوية.')}</p>
    <div className="a-finance-balances">{(['to_platform','to_organizer'] as const).map(d=>{
      const platform=d==='to_platform',recorded=platform?current.platformRecordedCents:current.organizerRecordedCents,remaining=platform?current.platformRoomCents:current.organizerRoomCents,excess=platform?current.platformExcessCents:current.organizerExcessCents;
      return <div key={d}><h3>{directionLabel(d)}</h3><span>{tr('Déjà enregistré','المسجل')} <bdi>{money(recorded)}</bdi></span><span>{tr('Plafond théorique restant','السقف النظري المتبقي')} <bdi>{money(remaining)}</bdi></span>{excess!==null&&excess>0&&<span className="a-finance-warning"><AlertTriangle size={15}/>{tr('Excédent à rapprocher','فائض يحتاج إلى مطابقة')} <bdi>{money(excess)}</bdi></span>}</div>;
    })}</div>
    {admin&&current.rateBps!==null&&<form className="a-form-grid a-finance-form" onSubmit={saveTransfer}><h3 className="a-finance-full">{tr('Enregistrer un transfert déjà effectué','تسجيل تحويل تم بالفعل')}</h3><label>{tr('Destination','الوجهة')}<select value={direction} onChange={e=>{setDirection(e.target.value as SettlementDirection);setConfirmed(false);}}><option value="to_organizer">{directionLabel('to_organizer')}</option><option value="to_platform">{directionLabel('to_platform')}</option></select></label><label>{tr('Montant (MAD)','المبلغ (درهم)')}<input required inputMode="decimal" value={amount} onChange={e=>{setAmount(e.target.value);setConfirmed(false);}}/></label><label>{tr('Référence du transfert','مرجع التحويل')}<input required minLength={3} maxLength={100} value={reference} onChange={e=>{setReference(e.target.value);setConfirmed(false);}}/></label><label>{tr('Date du transfert','تاريخ التحويل')}<input required type="date" value={date} onChange={e=>{setDate(e.target.value);setConfirmed(false);}}/></label><label className="a-finance-check a-finance-full"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>{tr('Je confirme que ce transfert a réellement été effectué hors TIXORA.','أؤكد أن هذا التحويل تم فعلياً خارج تيكسورا.')}</label><button className="a-primary" type="submit" disabled={saving||!confirmed||parsedAmount===null||parsedAmount<=0||room==null||parsedAmount>room}>{tr('Enregistrer le règlement','تسجيل التسوية')}</button></form>}
   </section>
   <section className="a-panel a-data-panel"><div className="a-panel-head"><h2>{tr('Historique des règlements','سجل التسويات')}</h2><button className="a-secondary" onClick={exportHistory} disabled={!current.settlements.length}><ArrowDownToLine size={16}/>CSV</button></div><div className="a-table-scroll"><table className="a-table"><thead><tr>{[tr('Date','التاريخ'),tr('Destination','الوجهة'),tr('Montant','المبلغ'),tr('Référence','المرجع'),tr('Statut','الحالة'),...(admin?[tr('Action','إجراء')]:[])].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{current.settlements.map(s=><tr key={s.id}><td>{s.transferDate}</td><td>{directionLabel(s.direction)}</td><td><bdi>{money(s.amountCents)}</bdi></td><td>{s.reference}</td><td>{s.voidedAt?<>{tr('Écriture annulée','قيد ملغى')}<small className="a-order-category">{s.voidReason}</small></>:tr('Enregistré','مسجل')}</td>{admin&&<td>{!s.voidedAt&&<button className="a-small-action" disabled={saving} onClick={()=>{setVoidId(s.id);setVoidReason('');}}>{tr('Corriger','تصحيح')}</button>}</td>}</tr>)}{!current.settlements.length&&<tr><td colSpan={admin?6:5} className="a-empty">{tr('Aucun règlement enregistré','لا توجد تسويات مسجلة')}</td></tr>}</tbody></table></div>
   {admin&&voidId&&<form className="a-form-grid a-finance-form a-finance-correction" onSubmit={saveVoid}><label className="a-finance-full">{tr('Motif de correction (écriture uniquement)','سبب التصحيح (القيد فقط)')}<input autoFocus required minLength={5} maxLength={300} value={voidReason} onChange={e=>setVoidReason(e.target.value)}/></label><button className="a-primary" type="submit" disabled={saving||voidReason.trim().length<5}>{tr('Annuler l’écriture','إلغاء القيد')}</button><button className="a-secondary" type="button" onClick={()=>setVoidId('')}>{tr('Fermer','إغلاق')}</button></form>}</section>
  </>}
 </div>;
}
