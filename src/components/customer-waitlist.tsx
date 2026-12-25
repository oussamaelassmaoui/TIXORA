'use client';
import {useEffect,useState,useCallback,type FormEvent} from 'react';
import Link from 'next/link';
import {Clock,Mail,RefreshCw} from 'lucide-react';
import {api,ApiError} from '@/lib/api';
import type {Locale,PublicEvent} from '@/lib/events';
import {durationLabel,offerSeconds,waitlistLabel,type WaitlistEntry} from '@/lib/waitlist';
import {categoryAvailability} from '@/lib/availability';

export default function CustomerWaitlist({locale,refreshOrders}:{locale:Locale;refreshOrders:()=>Promise<void>}){
 const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:fr;
 const [items,setItems]=useState<WaitlistEntry[]>([]),[events,setEvents]=useState<PublicEvent[]>([]),[selection,setSelection]=useState<{eventId:string;categoryId:string}|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[now,setNow]=useState(0),[loaded,setLoaded]=useState(false);
 const refresh=useCallback(async()=>{
  try{const list=await api<WaitlistEntry[]>('customer/waitlist');setItems(list);setLoaded(true);}
  catch{setError(ar?'تعذر تحميل قائمة الانتظار.':'Liste d’attente indisponible.');}
 },[ar]);
 useEffect(()=>{
  const initial=window.setTimeout(()=>{void refresh();setNow(Date.now());const q=new URLSearchParams(window.location.search),eventId=q.get('waitEvent');
   if(eventId){setSelection({eventId,categoryId:q.get('waitCategory')??''});void api<PublicEvent[]>('events').then(setEvents).catch(()=>setError(ar?'تعذر تحميل الفعالية.':'Événement indisponible.'));}
  },0);
  const clock=window.setInterval(()=>setNow(Date.now()),1000),poll=window.setInterval(()=>{if(document.visibilityState==='visible')void refresh();},15000);
  return()=>{clearTimeout(initial);clearInterval(clock);clearInterval(poll);};
 },[refresh,ar]);
 const event=events.find(e=>e.id===selection?.eventId);
 const category=event?.ticket_categories?.find(c=>c.id===selection?.categoryId);
 const valid=!!event?.waitlist_enabled&&categoryAvailability(event,selection?.categoryId??'').status==='sold-out';
 async function join(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!selection||busy||!valid)return;
  const name=String(new FormData(e.currentTarget).get('customer')??'').trim();setBusy(true);setError('');setNotice('');
  try{await api('customer/waitlist','POST',{...selection,customer:name,locale});setSelection(null);window.history.replaceState(null,'',window.location.pathname);await refresh();setNotice(l('Inscription enregistrée. Nous vous préviendrons par e-mail.','تم التسجيل. سنخبرك عبر البريد الإلكتروني.'));}
  catch(err){setError(err instanceof ApiError&&err.message==='PLACES_AVAILABLE'?l('Des places sont disponibles. Réservez directement sur le site.','توجد أماكن متاحة. احجز مباشرة من الموقع.'):l('Inscription impossible. Actualisez puis réessayez.','تعذر التسجيل. حدّث الصفحة وحاول مجدداً.'));}
  finally{setBusy(false);}
 }
 async function change(id:number,action:'claim'|'cancel'){
  if(busy||!window.confirm(action==='claim'?l('Confirmer la réservation d’une place, à payer en espèces ?','تأكيد حجز مكان واحد للأداء نقداً؟'):l('Quitter cette liste d’attente ?','مغادرة قائمة الانتظار؟')))return;
  setBusy(true);setError('');setNotice('');
  try{await api('customer/waitlist/'+id+'/'+action,'POST',{});await refresh();if(action==='claim'){await refreshOrders();setNotice(l('Réservation enregistrée dans Mes billets. Paiement en espèces.','تم تسجيل الحجز في تذاكري. الأداء نقداً.'));}}
  catch{setError(l('Action impossible. L’offre a peut-être expiré.','تعذر تنفيذ العملية. ربما انتهت المهلة.'));await refresh();}
  finally{setBusy(false);}
 }
 if(loaded&&!items.length&&!selection&&!notice&&!error)return null;
 return <section className="customer-waitlist" aria-label={l('Mes listes d’attente','قوائم الانتظار الخاصة بي')}>
  <div className="waitlist-title"><h2><Clock size={21}/>{l('Mes listes d’attente','قوائم الانتظار الخاصة بي')}</h2><button type="button" className="customer-secondary" onClick={()=>void refresh()}><RefreshCw size={16}/>{l('Actualiser','تحديث')}</button></div>
  {selection&&<div className="waitlist-card"><h3>{event?.title[locale]??l('Inscription à la liste d’attente','التسجيل في قائمة الانتظار')}</h3>
   {event&&valid?<form className="customer-form" onSubmit={join}><p>{category?.[locale]??l('Standard','عادي')} · {l('Une place par inscription. Inscription gratuite, e-mail lorsque votre tour arrive.','مكان واحد لكل تسجيل. التسجيل مجاني وإشعار بالبريد عند حلول دورك.')}</p><label>{l('Nom complet','الاسم الكامل')}<input name="customer" required maxLength={100} autoComplete="name"/></label><button className="btn" disabled={busy}><Mail size={17}/>{l('Rejoindre la liste d’attente','الانضمام لقائمة الانتظار')}</button></form>:<p>{l('Vérification de la disponibilité. Si des places sont disponibles, réservez directement.','جاري التحقق من التوفر. إن توفرت أماكن احجز مباشرة.')}</p>}
   <Link className="customer-secondary" href={'/'+locale+'#events'}>{l('Retour aux événements','العودة إلى الفعاليات')}</Link>
  </div>}
  {error&&<p className="customer-error" role="alert">{error}</p>}{notice&&<p role="status">{notice}</p>}
  {items.map(w=>{const seconds=offerSeconds(w.expiresAt,now);const status=w.status==='offered'&&now>0&&!seconds?'expired':w.status;return <article className="waitlist-card" key={w.id}><div className="waitlist-title"><div><h3>{w.title[locale]}</h3><p>{w.category?.[locale]??l('Tarif indisponible','نوع غير متاح')}</p></div><span className={'waitlist-badge '+status}>{waitlistLabel(status,locale)}</span></div>
   {status==='waiting'&&<p>{l('Position dans ce tarif','الترتيب في هذا النوع')} : <strong>{w.position}</strong></p>}
   {status==='offered'&&<div className="waitlist-offer"><strong dir="ltr">{now?durationLabel(seconds):'–:–'}</strong><p>{l('Temps restant pour réserver · 1 billet','الوقت المتبقي لحجز تذكرة واحدة')} · {w.price} MAD</p><button className="btn" disabled={busy||!now||!seconds} onClick={()=>void change(w.id,'claim')}>{l('Confirmer ma réservation (espèces)','تأكيد الحجز (نقداً)')}</button></div>}
   {(status==='waiting'||status==='offered')&&<button className="customer-secondary" disabled={busy} onClick={()=>void change(w.id,'cancel')}>{l('Quitter la liste','مغادرة القائمة')}</button>}
   {status==='claimed'&&<small>{l('Référence','المرجع')} : <bdi>{w.orderId}</bdi></small>}
  </article>;})}
 </section>;
}
