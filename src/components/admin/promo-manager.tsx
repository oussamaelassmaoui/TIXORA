'use client';
import {useState,useRef,type FormEvent} from 'react';
import {Tag,Plus,CheckCircle2} from 'lucide-react';
import type {AdminData} from '@/lib/admin';
import type {Locale} from '@/lib/events';
import type {Mutate} from './gate';
import {normalizePromo,promoStatus} from '@/lib/promo';

export default function PromoManager({locale,data,mutate,busy,eventRequired=false}:{locale:Locale;data:AdminData;mutate:Mutate;busy:boolean;eventRequired?:boolean}){
 const ar=locale==='ar';
 const l=(fr:string,arabic:string)=>ar?arabic:fr;
 const [eventId,setEventId]=useState('');
 const [type,setType]=useState<'percent'|'fixed'>('percent');
 const [message,setMessage]=useState('');
 const [error,setError]=useState('');
 const [working,setWorking]=useState(false);
 const lock=useRef(false);
 const event=data.events.find(e=>e.id===eventId);
 const promos=data.promos??[];
 const money=(n:number)=>new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'currency',currency:'MAD'}).format(n);
 const states={active:l('Actif','نشط'),inactive:l('Désactivé','معطل'),expired:l('Expiré','منتهي'),exhausted:l('Épuisé','نفد')};
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;const form=e.currentTarget;const f=new FormData(form);
  lock.current=true;setWorking(true);setMessage('');setError('');
  try{
   await mutate('admin/promos','POST',{code:normalizePromo(String(f.get('code'))),type,value:Number(f.get('value')),eventId:eventId||null,categoryId:f.get('categoryId')||null,expiresOn:f.get('expiresOn')||null,maxUses:f.get('maxUses')?Number(f.get('maxUses')):null});
   form.reset();setEventId('');setType('percent');setMessage(l('Code créé.','تم إنشاء الرمز.'));
  }catch(e){setError((e as Error).message);}
  finally{lock.current=false;setWorking(false);}
 }
 async function toggle(id:string,active:boolean){
  if(lock.current)return;lock.current=true;setWorking(true);setMessage('');setError('');
  try{await mutate('admin/promos/'+id,'PATCH',{active});setMessage(l('Statut mis à jour.','تم تحديث الحالة.'));}
  catch(e){setError((e as Error).message);}finally{lock.current=false;setWorking(false);}
 }
 return <div className="promo-admin">
  <div className="promo-metrics">
   <section className="a-panel promo-stat"><Tag size={22}/><small>{l('Codes disponibles','الرموز المتاحة')}</small><strong>{promos.filter(p=>promoStatus(p,data.today)==='active').length}</strong></section>
   <section className="a-panel promo-stat"><small>{l('Réservations payées avec promo','الحجوزات المؤداة بالخصم')}</small><strong>{promos.reduce((n,p)=>n+p.paidCount,0)}</strong></section>
   <section className="a-panel promo-stat"><small>{l('Réductions accordées (payées)','التخفيضات المؤداة')}</small><strong>{money(promos.reduce((n,p)=>n+p.discount,0))}</strong></section>
   <section className="a-panel promo-stat"><small>{l('CA net avec promo','المداخيل بعد الخصم')}</small><strong>{money(promos.reduce((n,p)=>n+p.revenue,0))}</strong></section>
  </div>
  <section className="a-panel promo-create">
   <h2>{l('Créer un code promotionnel','إنشاء رمز تخفيض')}</h2>
   <form onSubmit={save} className="promo-form">
    <label>{l('Code','الرمز')}<input name="code" dir="ltr" required minLength={3} maxLength={32} pattern={'[A-Za-z0-9][A-Za-z0-9_\\-]{2,31}'} placeholder="TIXORA20" style={{textTransform:'uppercase'}}/></label>
    <label>{l('Type de réduction','نوع التخفيض')}<select value={type} onChange={e=>setType(e.target.value as typeof type)}><option value="percent">{l('Pourcentage (%)','النسبة المئوية')}</option><option value="fixed">{l('Montant par billet (MAD)','مبلغ لكل تذكرة')}</option></select></label>
    <label>{type==='percent'?l('Pourcentage (1–100)','النسبة (1–100)'):l('Montant par billet (MAD)','المبلغ لكل تذكرة (درهم)')}<input key={type} type="number" name="value" required min={type==='percent'?1:.01} max={type==='percent'?100:1000000} step={type==='percent'?1:.01}/></label>
    <label>{l('Événement','الفعالية')}<select value={eventId} required={eventRequired} onChange={e=>setEventId(e.target.value)}><option value="">{eventRequired?l('Sélectionner un événement','اختر فعالية'):l('Tous les événements','جميع الفعاليات')}</option>{data.events.map(e=><option key={e.id} value={e.id}>{e.title[locale]}</option>)}</select></label>
    <label>{l('Tarif','نوع التذكرة')}<select key={eventId} name="categoryId" disabled={!event?.ticket_categories?.length}><option value="">{l('Tous les tarifs','جميع الأنواع')}</option>{event?.ticket_categories?.map(c=><option key={c.id} value={c.id}>{c[locale]}</option>)}</select></label>
    <label>{l('Expiration (facultatif)','تاريخ الانتهاء (اختياري)')}<input type="date" name="expiresOn" min={data.today}/></label>
    <label>{l('Nombre de commandes maximum (facultatif)','الحد الأقصى للطلبات (اختياري)')}<input type="number" name="maxUses" min={1} max={1000000} placeholder={l('Illimité','غير محدود')}/></label>
    <div className="promo-submit"><button type="submit" className="a-primary" disabled={busy||working}><Plus size={19}/>{l('Créer le code','إنشاء الرمز')}</button></div>
   </form>
   <p className="a-muted">{l('Un code compte une utilisation par commande, même non payée. Une annulation libère son utilisation. Le prix d’une commande existante ne change pas.','يُحسب استعمال واحد لكل طلب حتى لو لم يتم أداؤه. الإلغاء يحرر الاستعمال. سعر الطلب الموجود لا يتغير.')}</p>
   {message&&<p role="status" className="promo-success"><CheckCircle2 size={17}/>{message}</p>}{error&&<p className="a-form-error" role="alert">{error}</p>}
  </section>
  <section className="a-panel a-data-panel"><div className="a-panel-head"><h2>{l('Codes promotionnels','رموز التخفيض')}</h2></div>
   <div className="a-table-scroll"><table className="a-table"><thead><tr>{[l('Code','الرمز'),l('Réduction','التخفيض'),l('Événement / tarif','الفعالية / النوع'),l('Expiration','الانتهاء'),l('Utilisations','الاستعمالات'),l('CA net payé','المداخيل المؤداة'),l('Statut','الحالة'),l('Action','الإجراء')].map(h=><th key={h} scope="col">{h}</th>)}</tr></thead><tbody>
    {promos.map(p=>{const pe=data.events.find(e=>e.id===p.eventId);const cat=pe?.ticket_categories?.find(c=>c.id===p.categoryId);const status=promoStatus(p,data.today);return <tr key={p.id}><td className="a-id" dir="ltr">{p.code}</td><td>{p.type==='percent'?p.value+'%':money(p.value)+' / '+l('billet','تذكرة')}</td><td>{pe?.title[locale]??(p.eventId?l('Événement indisponible','فعالية غير متوفرة'):l('Tous','الكل'))}{p.categoryId&&<small className="a-order-category">{cat?.[locale]??l('Tarif supprimé','نوع محذوف')}</small>}</td><td>{p.expiresOn??'—'}</td><td dir="ltr">{p.uses} / {p.maxUses??'∞'}<small className="a-order-category">{p.paidCount} {l('payée(s)','مؤداة')}</small></td><td>{money(p.revenue)}</td><td><span className={'a-status '+(status==='active'?'paid':'archived')}><i/>{states[status]}</span></td><td><button className="a-small-action" disabled={busy||working} onClick={()=>void toggle(p.id,!p.active)}>{p.active?l('Désactiver','تعطيل'):l('Activer','تفعيل')}</button></td></tr>;})}
    {!promos.length&&<tr><td colSpan={8} className="a-empty">{l('Aucun code promotionnel.','لا توجد رموز تخفيض.')}</td></tr>}
   </tbody></table></div>
  </section>
 </div>;
}
