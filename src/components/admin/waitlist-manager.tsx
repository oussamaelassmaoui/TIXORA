'use client';
import {useEffect,useState,useCallback} from 'react';
import {RefreshCw,Clock} from 'lucide-react';
import {api} from '@/lib/api';
import {waitlistLabel,type WaitlistEntry} from '@/lib/waitlist';
import type {Locale} from '@/lib/events';
import type {AdminEvent} from '@/lib/admin';
export default function WaitlistManager({locale,events}:{locale:Locale;events:AdminEvent[]}){
 const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:fr;
 const [rows,setRows]=useState<WaitlistEntry[]>([]),[filter,setFilter]=useState(''),[status,setStatus]=useState('all'),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=useCallback(async()=>{try{setRows(await api<WaitlistEntry[]>('admin/waitlist'));setError('');}catch{setError(ar?'تعذر التحميل.':'Impossible de charger les listes.');}},[ar]);
 useEffect(()=>{const t=window.setTimeout(()=>void load(),0),p=window.setInterval(()=>void load(),15000);return()=>{clearTimeout(t);clearInterval(p);};},[load]);
 const scoped=rows.filter(w=>!filter||w.eventId===filter),filtered=scoped.filter(w=>status==='all'||w.status===status);
 async function change(w:WaitlistEntry,action:'cancel'|'resend'){
  if(busy||!window.confirm(action==='cancel'?l('Annuler cette inscription ?','إلغاء هذا التسجيل؟'):l('Renvoyer l’e-mail de disponibilité ?','إعادة إرسال إشعار التوفر؟')))return;
  setBusy(true);setError('');try{await api('admin/waitlist/'+w.id,'POST',{action});await load();}catch{setError(l('Action refusée ou indisponible.','العملية مرفوضة أو غير متاحة.'));}finally{setBusy(false);}
 }
 return <section className="a-panel a-data-panel"><div className="a-panel-head"><div><h2><Clock size={18}/> {l('Suivi des listes d’attente','متابعة قوائم الانتظار')}</h2><p>{l('Activez la liste dans les paramètres de chaque événement. Jusqu’à 250 inscriptions (actives en priorité).','فعّل القائمة في إعدادات كل فعالية. حتى 250 تسجيلاً (الأولوية للنشطة).')}</p></div><button className="a-secondary" onClick={()=>void load()}><RefreshCw size={17}/>{l('Actualiser','تحديث')}</button></div>
 <div className="a-toolbar"><label className="a-select-wrap"><select aria-label={l('Événement','الفعالية')} value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{l('Tous les événements','كل الفعاليات')}</option>{events.map(e=><option key={e.id} value={e.id}>{e.title[locale]}</option>)}</select></label><label className="a-select-wrap"><select aria-label={l('Statut','الحالة')} value={status} onChange={e=>setStatus(e.target.value)}><option value="all">{l('Tous les statuts','كل الحالات')}</option>{(['waiting','offered','claimed','expired','cancelled'] as const).map(s=><option key={s} value={s}>{waitlistLabel(s,locale)}</option>)}</select></label></div>
 <div className="waitlist-admin-metrics">{(['waiting','offered','claimed'] as const).map(s=><div key={s}><small>{waitlistLabel(s,locale)}</small><strong>{scoped.filter(w=>w.status===s).length}</strong></div>)}</div>
 {error&&<p className="a-form-error" role="alert">{error}</p>}
 <div className="a-table-scroll"><table className="a-table"><thead><tr>{[l('Client','الزبون'),l('Événement / tarif','الفعالية / النوع'),l('Statut','الحالة'),l('Position','الترتيب'),l('Expiration','انتهاء المهلة'),l('E-mail','البريد'),l('Actions','الإجراءات')].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{filtered.map(w=><tr key={w.id}><td><strong>{w.customer}</strong><small className="a-order-category" dir="ltr">{w.email}</small></td><td>{w.title[locale]}<small className="a-order-category">{w.category?.[locale]??'—'}</small></td><td><span className={'a-status '+(w.status==='claimed'||w.status==='offered'?'paid':w.status==='waiting'?'pending':'archived')}><i/>{waitlistLabel(w.status,locale)}</span></td><td>{w.position??'—'}</td><td>{w.expiresAt?new Date(w.expiresAt).toLocaleString(ar?'ar-MA':'fr-MA',{timeZone:'Africa/Casablanca'}):'—'}</td><td>{({pending:l('En file','قيد الانتظار'),sending:l('En cours','جاري الإرسال'),sent:l('Envoyé','تم الإرسال'),failed:l('Échec','فشل')})[w.mailStatus??'']??'—'}</td><td><div className="a-row-actions">{w.status==='offered'&&<button className="a-small-action" disabled={busy} onClick={()=>void change(w,'resend')}>{l('Renvoyer','إعادة الإرسال')}</button>}{(w.status==='waiting'||w.status==='offered')&&<button className="a-small-action" disabled={busy} onClick={()=>void change(w,'cancel')}>{l('Annuler','إلغاء')}</button>}</div></td></tr>)}
 {!filtered.length&&<tr><td colSpan={7} className="a-empty">{l('Aucune inscription.','لا توجد تسجيلات.')}</td></tr>}</tbody></table></div></section>;
}
