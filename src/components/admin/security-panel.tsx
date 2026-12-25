'use client';
import {useEffect,useState} from 'react';
import {ShieldCheck,RefreshCw,Search,ChevronDown} from 'lucide-react';
import {api} from '@/lib/api';
import type {Locale} from '@/lib/events';
import {auditAction,auditOutcome,type AuditEntry,type AuditOutcome} from '@/lib/audit';

type Overview={logs:AuditEntry[]};
const statusClass:Record<AuditOutcome,string>={success:'paid',warning:'pending',error:'cancelled',unknown:'archived'};

export default function SecurityPanel({locale}:{locale:Locale}){
 const ar=locale==='ar',l=(fr:string,arText:string)=>ar?arText:fr;
 const [data,setData]=useState<Overview|null>(null),[revision,setRevision]=useState(0),[failed,setFailed]=useState(false),[loading,setLoading]=useState(true);
 const [query,setQuery]=useState(''),[filter,setFilter]=useState<AuditOutcome|'all'>('all');
 useEffect(()=>{
  let active=true;
  void api<Overview>('admin/security').then(value=>{if(active){setData(value);setFailed(false);}})
   .catch(()=>{if(active){setData(null);setFailed(true);}})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false};
 },[revision]);
 const logs=data?.logs??[];
 const rows=logs.map(log=>({log,action:auditAction(log.action,locale),outcome:auditOutcome(log,locale)}))
  .filter(({log,action,outcome})=>(filter==='all'||outcome.kind===filter)&&[log.actor??'',log.target_id??'',log.created_at,log.action,action,outcome.label].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <section className="a-panel a-data-panel a-audit-panel" aria-busy={loading}>
  <div className="a-panel-head"><div><h2><ShieldCheck size={19}/>{l('Dernières activités','آخر العمليات')}</h2><p>{l('100 dernières entrées enregistrées','آخر 100 عملية مسجلة')}</p></div><button className="a-secondary" type="button" disabled={loading} onClick={()=>{setLoading(true);setRevision(n=>n+1)}}><RefreshCw size={16}/>{l('Actualiser','تحديث')}</button></div>
  <div className="a-toolbar"><label className="a-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={l('Rechercher une activité…','بحث عن عملية…')} aria-label={l('Rechercher une activité','بحث عن عملية')}/></label><label className="a-select-wrap"><select value={filter} onChange={e=>setFilter(e.target.value as AuditOutcome|'all')} aria-label={l('Filtrer par résultat','تصفية حسب النتيجة')}><option value="all">{l('Tous les résultats','كل النتائج')}</option><option value="success">{l('Réussies','ناجحة')}</option><option value="warning">{l('Avertissements','تحذيرات')}</option><option value="error">{l('Échecs et refus','فشل ورفض')}</option><option value="unknown">{l('À vérifier','تحتاج للتحقق')}</option></select><ChevronDown size={15}/></label>{data&&<span className="a-muted" role="status">{l(`${rows.length} / ${logs.length} activités`,`${rows.length} / ${logs.length} عملية`)}</span>}</div>
  {failed&&<p className="a-form-error a-audit-message" role="alert">{l('Journal indisponible. Actualisez pour réessayer.','السجل غير متاح. حدّث للمحاولة مجدداً.')}</p>}
  {!data&&loading&&<p className="a-empty" role="status">{l('Chargement…','جاري التحميل…')}</p>}
  {data&&<div className="a-table-scroll" tabIndex={0} role="region" aria-label={l('Historique des activités','سجل العمليات')}><table className="a-table a-audit-table"><thead><tr>{[l('Date (serveur)','تاريخ الخادم'),l('Opérateur','المشغل'),l('Action','العملية'),l('Résultat','النتيجة')].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead><tbody>
   {rows.map(({log,action,outcome})=><tr key={log.id}><td dir="ltr" className="a-nowrap">{log.created_at}</td><td><strong className="a-strong">{log.actor??l('Non identifié','غير محدد')}</strong></td><td><span className="a-audit-action" title={log.action}>{action}</span>{log.target_id&&<small className="a-muted a-audit-reference" dir="ltr">{log.target_id}</small>}{action===l('Autre opération','عملية أخرى')&&<small className="a-muted a-audit-reference" dir="ltr">{log.action}</small>}</td><td><span className={'a-status '+statusClass[outcome.kind]} title={'HTTP '+log.status}><i/>{outcome.label}</span></td></tr>)}
   {!rows.length&&<tr><td colSpan={4} className="a-empty">{logs.length?l('Aucune activité ne correspond à votre recherche.','لا توجد عمليات تطابق البحث.'):l('Aucune activité enregistrée.','لم يتم تسجيل أي عملية.')}</td></tr>}
  </tbody></table></div>}
 </section>
}
