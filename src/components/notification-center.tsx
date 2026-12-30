'use client';
import Link from 'next/link';
import {Bell,BellOff,Check,CheckCheck,CalendarDays,Ticket,RefreshCw,Wallet,Info,Trash2} from 'lucide-react';
import {useCallback,useEffect,useRef,useState} from 'react';
import {api,ApiError} from '@/lib/api';
import type {Locale} from '@/lib/events';

type Notice={id:string;kind:string;orderId:string;title:Record<Locale,string>;createdAt:string;readAt:string|null};
type Notices={items:Notice[];unread:number;hasMore:boolean};
type PushConfig={publicKey:string|null;active:boolean};
const labels:Record<string,[string,string]> = {
 reservation_created:['Réservation enregistrée','تم تسجيل الحجز'],
 payment_confirmed:['Paiement confirmé · billets disponibles','تم تأكيد الدفع والتذاكر متاحة'],
 reservation_cancelled:['Réservation annulée','تم إلغاء الحجز'],
 reservation_expired:['Réservation expirée','انتهت مهلة الحجز'],
 refund_requested:['Remboursement en attente','طلب الاسترجاع قيد الانتظار'],
 refund_confirmed:['Remboursement confirmé','تم تأكيد الاسترجاع'],
 event_changed:['Date, horaire ou lieu modifié','تم تعديل التاريخ أو الوقت أو المكان'],
 event_unavailable:['Événement retiré du catalogue','الفعالية لم تعد متاحة في القائمة'],
 event_available:['Événement de nouveau publié','تم نشر الفعالية مجدداً'],
 event_reminder:['Votre événement commence dans moins de 24 h','تبدأ فعاليتك خلال أقل من 24 ساعة'],
};
const msg=(kind:string,locale:Locale)=>labels[kind]?.[locale==='ar'?1:0]??(locale==='ar'?'تحديث الحجز':'Mise à jour de votre réservation');
const keyBytes=(key:string)=>Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-key.length%4)%4)),c=>c.charCodeAt(0));
const supported=()=>typeof window!=='undefined'&&window.isSecureContext&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;

export function NotificationBell({locale}:{locale:Locale}){
 const [count,setCount]=useState<number|null>(null);
 useEffect(()=>{
  let live=true,busy=false,authenticated=true;
  const refresh=async(force=false)=>{
   if(busy||!live||document.visibilityState!=='visible'||(!authenticated&&!force))return;
   busy=true;try{const r=await api<{unread:number}>('customer/notifications/count');if(live)setCount(Number.isSafeInteger(r.unread)&&r.unread>=0?r.unread:null);authenticated=true;}
   catch(e){if(live)setCount(null);if(e instanceof ApiError&&e.status===401)authenticated=false;}
   finally{busy=false;}
  };
  const focus=()=>void refresh(true);const timer=window.setInterval(()=>void refresh(),45000);
  void refresh();document.addEventListener('visibilitychange',focus);window.addEventListener('focus',focus);
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',focus);window.removeEventListener('focus',focus);};
 },[]);
 const name=locale==='ar'?'الإشعارات':'Notifications';
 return <Link href={'/'+locale+'/account#activite'} className="premium-bell notification-bell" aria-label={name+(count?': '+count:'')}><Bell size={19}/>{count!==null&&count>0&&<span className="notification-dot" aria-hidden="true">{count>99?'99+':count}</span>}</Link>;
}

export default function NotificationCenter({locale,onOrder,onUnauthorized}:{locale:Locale;onOrder:(id:string)=>void;onUnauthorized:()=>void}){
 const ar=locale==='ar',tr=(fr:string,a:string)=>ar?a:fr;
 const [data,setData]=useState<Notices|null>(null),[page,setPage]=useState(1),[error,setError]=useState(false),[busy,setBusy]=useState(false);
 const [confirmClear,setConfirmClear]=useState(false);
 const [push,setPush]=useState<PushConfig|null>(null),[pushAvailable,setPushAvailable]=useState(false),[enabled,setEnabled]=useState(false),[pushMessage,setPushMessage]=useState(''),[pushBusy,setPushBusy]=useState(false);
 const alive=useRef(true),version=useRef(0),mutation=useRef(false);
 const unauthorized=useRef(onUnauthorized);
 useEffect(()=>{unauthorized.current=onUnauthorized;},[onUnauthorized]);
 useEffect(()=>{alive.current=true;const requests=version;return()=>{alive.current=false;requests.current++;};},[]);
 const load=useCallback(async(p:number)=>{
  const current=++version.current;
  try{const r=await api<Notices>('customer/notifications?page='+p);if(!Array.isArray(r.items)||!Number.isSafeInteger(r.unread))throw Error('Invalid notice response');
   if(alive.current&&current===version.current){setData(r);setError(false);}
  }catch(e){if(alive.current&&current===version.current){setData(null);setError(true);if(e instanceof ApiError&&e.status===401)unauthorized.current();}}
 },[]);
 useEffect(()=>{
  const tick=()=>{if(document.visibilityState==='visible'&&!mutation.current)void load(page);};
  const requests=version;const first=window.setTimeout(tick,0),timer=window.setInterval(tick,20000);
  document.addEventListener('visibilitychange',tick);
  return()=>{clearTimeout(first);clearInterval(timer);document.removeEventListener('visibilitychange',tick);requests.current++;};
 },[page,load]);
 useEffect(()=>{
  let live=true;
  void (async()=>{
   const available=supported();if(live)setPushAvailable(available);
   try{const config=await api<PushConfig>('customer/notifications/push');if(!live)return;setPush(config);
    if(available){const registration=await navigator.serviceWorker.getRegistration('/');const sub=await registration?.pushManager.getSubscription();if(live)setEnabled(Boolean(config.active&&sub));}
   }catch{/* inbox remains usable independently */}
  })();
  return()=>{live=false;};
 },[]);
 async function mark(id?:string){
  if(mutation.current)return false;mutation.current=true;setBusy(true);version.current++;
  try{await api('customer/notifications/'+(id?'read':'read-all'),'POST',id?{id}:{});if(alive.current)await load(page);return true;}
  catch(e){if(alive.current){setError(true);if(e instanceof ApiError&&e.status===401)unauthorized.current();}return false;}
  finally{mutation.current=false;if(alive.current)setBusy(false);}
 }
 async function dismiss(id?:string){
  if(mutation.current)return;mutation.current=true;setBusy(true);version.current++;
  try{
   await api('customer/notifications/'+(id?'dismiss':'dismiss-all'),'POST',id?{id}:{});
   if(alive.current){setConfirmClear(false);setPage(1);await load(1);}
  }catch(e){if(alive.current){setError(true);if(e instanceof ApiError&&e.status===401)unauthorized.current();}}
  finally{mutation.current=false;if(alive.current)setBusy(false);}
 }
 async function togglePush(){
  if(pushBusy||!push?.publicKey||!supported())return;
  setPushBusy(true);setPushMessage('');
  try{
   if(!enabled&&await Notification.requestPermission()!=='granted'){setPushMessage(tr('Permission refusée. Autorisez les notifications dans les réglages du navigateur.','تم رفض الإذن. فعّل الإشعارات من إعدادات المتصفح.'));return;}
   const registration=await navigator.serviceWorker.getRegistration('/');
   if(!registration?.active)throw Error('Service worker unavailable');
   let sub=await registration.pushManager.getSubscription();
   if(enabled){
    if(sub){await api('customer/notifications/push/unsubscribe','POST',{endpoint:sub.endpoint});await sub.unsubscribe();}
    if(alive.current)setEnabled(false);
   }else{
    const key=keyBytes(push.publicKey);
    if(sub&&(!sub.options.applicationServerKey||sub.options.applicationServerKey.byteLength!==key.byteLength||Array.from(new Uint8Array(sub.options.applicationServerKey)).some((n,i)=>n!==key[i]))){await sub.unsubscribe();sub=null;}
    sub??=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key});
    try{await api('customer/notifications/push/subscribe','POST',{endpoint:sub.endpoint});}
    catch(e){await sub.unsubscribe().catch(()=>false);throw e;}
    if(alive.current){setEnabled(true);setPushMessage(tr('Alertes de cet appareil activées.','تم تفعيل التنبيهات على هذا الجهاز.'));}
   }
  }catch(e){if(alive.current){if(e instanceof ApiError&&e.status===401)unauthorized.current();setPushMessage(tr('Configuration des alertes indisponible. Réessayez.','تعذر إعداد التنبيهات. حاول مجدداً.'));}}
  finally{if(alive.current)setPushBusy(false);}
 }
 return <details className="wallet-activity notification-center" id="activite">
  <summary><Bell size={20}/><strong>{tr('Centre de notifications','مركز الإشعارات')}</strong>{data&&<span className={data.unread?'notice-count active':'notice-count'}>{data.unread} {tr('non lues','غير مقروءة')}</span>}</summary>
  <div className="wallet-activity-content">
   <div className="notification-toolbar"><button type="button" className="customer-secondary" onClick={()=>void load(page)} disabled={busy}><RefreshCw size={16}/>{tr('Actualiser','تحديث')}</button><button type="button" className="customer-secondary" disabled={busy||!data?.unread} onClick={()=>void mark()}><CheckCheck size={17}/>{tr('Tout marquer comme lu','تحديد الكل كمقروء')}</button><button type="button" className="customer-secondary notice-delete" disabled={busy||!data?.items.length} onClick={()=>setConfirmClear(true)}><Trash2 size={16}/>{tr('Tout supprimer','حذف الكل')}</button></div>
   {confirmClear&&<div className="notification-clear-confirm" role="group" aria-label={tr('Confirmer la suppression','تأكيد الحذف')}><strong>{tr('Supprimer toutes les notifications ?','حذف جميع الإشعارات؟')}</strong><p>{tr('Les notifications seront retirées de votre compte. Vos réservations et vos billets restent inchangés.','ستزال الإشعارات من حسابك. لن تتغير الحجوزات والتذاكر.')}</p><div className="notification-toolbar"><button type="button" className="customer-secondary" disabled={busy} onClick={()=>setConfirmClear(false)}>{tr('Annuler','إلغاء')}</button><button type="button" className="customer-secondary notice-delete" disabled={busy} onClick={()=>void dismiss()}><Trash2 size={16}/>{tr('Confirmer la suppression','تأكيد الحذف')}</button></div></div>}
   {error?<p role="alert">{tr('Notifications indisponibles. Réessayez.','الإشعارات غير متاحة. حاول مجدداً.')}</p>:!data?<p role="status">{tr('Chargement…','جاري التحميل…')}</p>:data.items.length===0?<div className="notification-empty"><BellOff size={24}/><p>{tr('Aucune notification pour le moment.','لا توجد إشعارات حالياً.')}</p></div>:data.items.map(n=>{
    const Icon=n.kind.startsWith('event_')?CalendarDays:n.kind.startsWith('refund_')?Wallet:Ticket;
    return <article key={n.id} className={'wallet-notice '+(!n.readAt?'unread':'')}><span className="notice-icon"><Icon size={20}/></span><div className="notice-copy"><strong>{msg(n.kind,locale)}</strong><span>{n.title?.[locale]}</span><time dateTime={n.createdAt}>{new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(n.createdAt))}</time></div><div className="notice-actions">{!n.readAt&&<button type="button" className="customer-secondary" disabled={busy} onClick={()=>void mark(n.id)} aria-label={tr('Marquer comme lu','تحديد كمقروء')}><Check size={15}/></button>}<button type="button" className="customer-secondary" disabled={busy} onClick={async()=>{if(n.readAt||await mark(n.id))onOrder(n.orderId);}}>{tr('Voir','عرض')}</button><button type="button" className="customer-secondary notice-delete" disabled={busy} onClick={()=>void dismiss(n.id)} aria-label={tr('Supprimer cette notification','حذف هذا الإشعار')} title={tr('Supprimer','حذف')}><Trash2 size={16}/></button></div></article>;
   })}
   {data&&(page>1||data.hasMore)&&<div className="notification-toolbar"><button type="button" className="customer-secondary" disabled={page===1||busy} onClick={()=>setPage(p=>p-1)}>{tr('Précédent','السابق')}</button><span>{page}</span><button type="button" className="customer-secondary" disabled={!data.hasMore||busy} onClick={()=>setPage(p=>p+1)}>{tr('Suivant','التالي')}</button></div>}
   <div className="notification-push"><Info size={18}/><div><strong>{tr('Alertes sur cet appareil','تنبيهات على هذا الجهاز')}</strong><small>{!pushAvailable?tr('Navigateur non compatible. Sur iOS, installez la PWA sur l’écran d’accueil.','المتصفح غير متوافق. على iOS ثبّت التطبيق على الشاشة الرئيسية.'):!push?.publicKey?tr('Les alertes push ne sont pas encore configurées sur le serveur.','لم يتم إعداد التنبيهات الفورية على الخادم بعد.'):tr('Optionnel · aucune donnée de billet dans les alertes.','اختياري · لا تظهر بيانات التذاكر في التنبيهات.')}</small></div>{pushAvailable&&push?.publicKey&&<button type="button" className="customer-secondary" disabled={pushBusy} onClick={()=>void togglePush()}>{enabled?tr('Désactiver','إيقاف'):tr('Activer','تفعيل')}</button>}</div>
   {pushMessage&&<p role="status">{pushMessage}</p>}
  </div>
 </details>;
}
