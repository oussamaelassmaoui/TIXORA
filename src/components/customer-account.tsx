'use client';
import {walletSearch} from '@/lib/customer';
import Image from 'next/image';
import Link from 'next/link';
import QRCode from 'qrcode';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,CalendarDays,CheckCircle2,Download,Globe2,LockKeyhole,LogOut,Mail,MapPin,RefreshCw,ShieldCheck,Ticket,X} from 'lucide-react';
import RefundReceiptButton from './refund-receipt-button';
import CustomerRefund from './customer-refund';
import EventCalendar from './event-calendar';
import NotificationCenter from './notification-center';
import {activeQuantity,refundLabel} from '@/lib/refunds';
import BrandLogo from '@/components/brand-logo';
import {fetchTicketPdf,pdfErrorText,saveTicketPdf,TicketPdfError} from '@/lib/ticket-pdf';
import {api,ApiError} from '@/lib/api';
import {formatDate,type Locale} from '@/lib/events';
import {filterCustomerOrders,ticketState,walletOrders,type WalletView,type CustomerData,type CustomerOrder,type CustomerOrderStatus,type CustomerTicket} from '@/lib/customer';

const strings={
 fr:{back:'Voir les événements',title:'Mes billets',intro:'Toutes vos réservations et vos billets, au même endroit.',login:'Accédez à vos billets',loginText:'Connectez-vous avec l’adresse e-mail utilisée lors de votre réservation. Aucun mot de passe nécessaire.',email:'Adresse e-mail',send:'Recevoir un code',code:'Code à 6 chiffres',codeText:'Saisissez le code envoyé à votre adresse e-mail. Il est valable 10 minutes.',verify:'Se connecter',resend:'Renvoyer le code',change:'Modifier l’adresse',logout:'Déconnexion',all:'Toutes',pending:'En attente de paiement',paid:'Payé',cancelled:'Annulé',empty:'Aucune réservation à afficher.',emptyText:'Utilisez le même e-mail que celui saisi lors de votre réservation.',browse:'Découvrir les événements',refresh:'Actualiser',reference:'Référence',quantity:'Billets',total:'Total',downloadAll:'Télécharger tous les billets',download:'PDF',show:'Afficher le QR',used:'Déjà utilisé',expired:'Événement indisponible',valid:'Billet disponible',pendingText:'Vos billets PDF seront disponibles après confirmation du paiement.',cancelText:'Cette réservation a été annulée.',close:'Fermer',invalid:'Code incorrect ou expiré.',network:'Service indisponible. Réessayez.',rate:'Veuillez attendre avant de demander un nouveau code.',sent:'Code envoyé à',loading:'Chargement…',qrText:'Présentez ce QR code à l’entrée.'},
 ar:{back:'عرض الفعاليات',title:'تذاكري',intro:'جميع حجوزاتك وتذاكرك في مكان واحد.',login:'الوصول إلى تذاكرك',loginText:'سجل الدخول بالبريد الإلكتروني الذي استخدمته للحجز. لا تحتاج إلى كلمة مرور.',email:'البريد الإلكتروني',send:'إرسال رمز الدخول',code:'رمز من 6 أرقام',codeText:'أدخل الرمز المرسل إلى بريدك. صالح لمدة 10 دقائق.',verify:'تسجيل الدخول',resend:'إعادة إرسال الرمز',change:'تغيير البريد',logout:'تسجيل الخروج',all:'الكل',pending:'في انتظار الأداء',paid:'تم الأداء',cancelled:'ملغى',empty:'لا توجد حجوزات لعرضها.',emptyText:'استخدم نفس البريد الإلكتروني الذي أدخلته عند الحجز.',browse:'اكتشف الفعاليات',refresh:'تحديث',reference:'المرجع',quantity:'التذاكر',total:'المجموع',downloadAll:'تحميل جميع التذاكر',download:'PDF',show:'عرض رمز QR',used:'مستعملة',expired:'الفعالية غير متاحة',valid:'تذكرة متاحة',pendingText:'ستتوفر تذاكرك بعد تأكيد الأداء.',cancelText:'تم إلغاء هذا الحجز.',close:'إغلاق',invalid:'الرمز غير صحيح أو منتهي الصلاحية.',network:'الخدمة غير متاحة. حاول مجدداً.',rate:'انتظر قبل طلب رمز جديد.',sent:'أُرسل الرمز إلى',loading:'جاري التحميل…',qrText:'قدّم هذا الرمز عند الدخول.'}
};

export default function CustomerAccount({locale}:{locale:Locale}){
 const t=strings[locale],ar=locale==='ar';
 const [wallet,setWallet]=useState<WalletView>('all');
 const [data,setData]=useState<CustomerData|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [remember,setRemember]=useState(false),[loadFailed,setLoadFailed]=useState(false);
 const [email,setEmail]=useState(''),[code,setCode]=useState(''),[challenge,setChallenge]=useState(''),[error,setError]=useState('');
 const [seconds,setSeconds]=useState(0),[filter,setFilter]=useState<'all'|'refunds'|CustomerOrderStatus>('all');
 const [downloadBusy,setDownloadBusy]=useState(''),[qr,setQr]=useState<{orderId:string;code:string;number:number}|null>(null);
 const [qrSrc,setQrSrc]=useState('');
 const [savedPdf,setSavedPdf]=useState<{orderId:string;code?:string;url:string}|null>(null);
 useEffect(()=>()=>{if(savedPdf)URL.revokeObjectURL(savedPdf.url);},[savedPdf]);
 const requestVersion=useRef(0),lock=useRef(false),loggingOut=useRef(false),downloadLock=useRef(false),dialog=useRef<HTMLDialogElement>(null);
 const refresh=useCallback(async ()=>{
  if(loggingOut.current)return;
  const version=++requestVersion.current;
  try{
   const result=await api<CustomerData>('customer/orders');
   if(version!==requestVersion.current)return;
   if(!Array.isArray(result.orders)||typeof result.email!=='string')throw Error('Invalid response');
   setData(result);setLoadFailed(false);setError('');
  }catch(e){
   if(version!==requestVersion.current)return;
   if(e instanceof ApiError&&e.status===401){setData(null);setSavedPdf(null);setLoadFailed(false);setError('');}
   else {setLoadFailed(true);setError(strings[locale].network);}
  }finally{if(version===requestVersion.current)setLoading(false);}
 },[locale]);
 useEffect(()=>{
  const initial=window.setTimeout(()=>void refresh(),0);
  const requests=requestVersion;
  return()=>{requests.current++;window.clearTimeout(initial);};
 },[refresh]);
 const signedIn=Boolean(data);
 useEffect(()=>{if(signedIn&&window.location.hash==='#activite'){const el=document.getElementById('activite');if(el instanceof HTMLDetailsElement){el.open=true;el.scrollIntoView({block:'start'});}}},[signedIn]);
 useEffect(()=>{
  if(!signedIn)return;
  const tick=()=>{if(document.visibilityState==='visible')void refresh();};
  const interval=window.setInterval(tick,15000);
  document.addEventListener('visibilitychange',tick);
  return()=>{window.clearInterval(interval);document.removeEventListener('visibilitychange',tick);};
 },[signedIn,refresh]);
 useEffect(()=>{
  if(seconds<=0)return;
  const timer=window.setTimeout(()=>setSeconds(s=>Math.max(0,s-1)),1000);
  return()=>window.clearTimeout(timer);
 },[seconds]);
 const selectedOrder=data?.orders.find(o=>o.id===qr?.orderId);
 const selectedTicket=selectedOrder?.tickets.find(ticket=>ticket.code===qr?.code);
 const selectedState=selectedOrder&&selectedTicket&&data?ticketState(selectedOrder,selectedTicket,data.today):'unavailable';
 useEffect(()=>{
  let active=true;
  if(qr&&selectedState==='valid')QRCode.toDataURL(qr.code,{width:320,margin:4,errorCorrectionLevel:'M'}).then(src=>{if(active)setQrSrc(src);}).catch(()=>{if(active)setQrSrc('');});
  return()=>{active=false;};
 },[qr,selectedState]);
 function message(e:unknown,verify=false){
  return e instanceof ApiError&&e.status===429?t.rate:verify&&e instanceof ApiError&&e.status===422?t.invalid:t.network;
 }
 async function sendCode(e?:FormEvent<HTMLFormElement>){
  e?.preventDefault();if(lock.current||seconds>0)return;
  lock.current=true;setBusy(true);setError('');
  try{
   const result=await api<{challenge:string;retryAfter:number}>('customer/request-code','POST',{email:email.trim(),locale});
   if(typeof result.challenge!=='string')throw Error('Invalid response');
   setChallenge(result.challenge);setCode('');setSeconds(60);
  }catch(e){setError(message(e));}finally{lock.current=false;setBusy(false);}
 }
 async function verifyCode(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  lock.current=true;setBusy(true);setError('');
  try{await api('customer/verify-code','POST',{email:email.trim(),challenge,code,remember});setCode('');setChallenge('');setSeconds(0);await refresh();}
  catch(e){setError(message(e,true));}finally{lock.current=false;setBusy(false);}
 }
 async function logout(){
  if(lock.current)return;lock.current=true;loggingOut.current=true;setBusy(true);requestVersion.current++;
  try{
   await api('customer/logout','POST');
   requestVersion.current++;dialog.current?.close();setQr(null);setSavedPdf(null);setData(null);setWallet('all');setWalletQuery('');setEmail('');setCode('');setChallenge('');setRemember(false);setSeconds(0);setLoading(false);setLoadFailed(false);setError('');
  }catch{setError(ar?'تعذر تسجيل الخروج. حاول مجدداً.':'Déconnexion non confirmée. Réessayez.');}
  finally{loggingOut.current=false;setBusy(false);lock.current=false;}
 }
 async function download(o:CustomerOrder,ticket?:CustomerTicket){
  if(downloadLock.current)return;downloadLock.current=true;setDownloadBusy(ticket?.code??o.id);setError('');
  try{
   const path='/api/customer/orders/'+encodeURIComponent(o.id)+(ticket?'/tickets/'+encodeURIComponent(ticket.code):'')+'/pdf';
   const blob=await fetchTicketPdf(path);
   const url=saveTicketPdf(blob,'TIXORA-'+(ticket?'billet-'+ticket.code.slice(0,12):'billets-'+o.id.slice(0,8))+'.pdf');
   setSavedPdf({orderId:o.id,code:ticket?.code,url});
  }catch(e){if(e instanceof TicketPdfError&&e.status===401){setSavedPdf(null);setData(null);}setError(pdfErrorText(e,locale));}finally{downloadLock.current=false;setDownloadBusy('');}
 }
 const money=(n:number)=>new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'currency',currency:'MAD'}).format(n);
 const statusText=(s:CustomerOrderStatus)=>t[s];
 function openQr(order:CustomerOrder,ticket:CustomerTicket,i:number){
  setQrSrc('');setQr({orderId:order.id,code:ticket.code,number:i+1});dialog.current?.showModal();
 }
 const [walletQuery,setWalletQuery]=useState('');
 const [period,setPeriod]=useState<'all'|'future'|'past'>('all');
 const orders=data?filterCustomerOrders(walletOrders(data.orders,wallet,data.today),filter).filter(o=>period==='all'||(period==='future'?o.event.date>=data.today:o.event.date<data.today)).filter(o=>walletSearch(o,walletQuery)):[];
 const rememberOption=<label className="customer-remember"><input type="checkbox" checked={remember} disabled={busy} onChange={e=>setRemember(e.target.checked)}/><span>{ar?'تذكرني لمدة 30 يوماً':'Se souvenir de moi pendant 30 jours'}<small>{ar?'على جهازك الشخصي فقط.':'Sur votre appareil personnel uniquement.'}</small></span></label>;
 return <>
  <header className="customer-header"><div className="container customer-nav">
   <Link href={'/'+locale} aria-label="TIXORA"><BrandLogo/></Link>
   <nav><Link className="customer-back" href={'/'+locale}>{ar?<ArrowRight size={17}/>:<ArrowLeft size={17}/>}<span>{t.back}</span></Link><Link className="language" href={ar?'/fr/account':'/ar/account'}><Globe2 size={17}/>{ar?'FR':'العربية'}</Link></nav>
  </div></header>
  <main className="container customer-main premium-wallet">
   {loading?<section className="customer-auth" role="status">{t.loading}</section>:!data&&loadFailed?<section className="customer-auth">
    <div className="customer-auth-icon"><RefreshCw size={30}/></div><h1>{ar?'تعذر التحقق من الجلسة':'Vérification de la session indisponible'}</h1><p>{ar?'أعد المحاولة قبل طلب رمز جديد.':'Réessayez avant de demander un nouveau code.'}</p><button className="btn" onClick={()=>{setLoading(true);void refresh();}}><RefreshCw size={17}/>{t.refresh}</button>
   </section>:!data?<section className="customer-auth">
    <div className="customer-auth-icon">{challenge?<LockKeyhole size={30}/>:<Ticket size={30}/>}</div>
    <h1>{t.login}</h1><p>{challenge?t.codeText:t.loginText}</p>
    {!challenge?<form onSubmit={sendCode} className="customer-form"><label>{t.email}<input dir="ltr" type="email" required maxLength={255} autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>{rememberOption}<button className="btn" disabled={busy}><Mail size={18}/>{busy?t.loading:t.send}</button>{seconds>0&&<small>{t.rate} ({seconds}s)</small>}</form>:
    <form onSubmit={verifyCode} className="customer-form"><div className="customer-email"><Mail size={16}/><span>{t.sent} <b dir="ltr">{email}</b></span></div><label>{t.code}<input className="customer-code" dir="ltr" type="text" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>{rememberOption}<button className="btn" disabled={busy||code.length!==6}>{busy?t.loading:t.verify}</button><div className="customer-auth-actions"><button type="button" disabled={busy||seconds>0} onClick={()=>void sendCode()}>{t.resend}{seconds>0?' ('+seconds+'s)':''}</button><button type="button" disabled={busy} onClick={()=>{setChallenge('');setCode('');setError('');setSeconds(0);}}>{t.change}</button></div></form>}
    {error&&<p className="customer-error" role="alert">{error}</p>}
    <span className="customer-protection"><ShieldCheck size={17}/>{ar?'دخول آمن عبر البريد الإلكتروني':'Accès sécurisé par e-mail'}</span>
   </section>:<>
    <div className="customer-heading"><div><span className="customer-email"><ShieldCheck size={16}/><b dir="ltr">{data.email}</b></span><h1>{t.title}</h1><p>{t.intro}</p></div><div className="customer-actions"><button className="customer-secondary" onClick={()=>void refresh()}><RefreshCw size={17}/>{t.refresh}</button><button className="customer-secondary" disabled={busy} onClick={()=>void logout()}><LogOut size={17}/>{t.logout}</button></div></div>
    <div className="wallet-tabs" aria-label={ar?'حالة التذاكر':'Portefeuille de billets'}>{([['all',ar?'الكل':'Toutes'],['upcoming',ar?'القادمة':'À venir'],['used',ar?'مستعملة':'Utilisés'],['cancelled',ar?'ملغاة':'Annulés']] as const).map(([v,label])=><button type="button" key={v} aria-pressed={wallet===v} className={'wallet-tab '+(wallet===v?'selected':'')} onClick={()=>{setWallet(v);setFilter('all');setPeriod('all');}}><small>{label}</small><strong>{walletOrders(data.orders,v,data.today).length}</strong></button>)}</div>
    <NotificationCenter key={data.email} locale={locale} onUnauthorized={()=>{requestVersion.current++;setData(null);setSavedPdf(null);setLoadFailed(false);}} onOrder={id=>{setWallet('all');setFilter('all');setPeriod('all');setWalletQuery('');void refresh().then(()=>requestAnimationFrame(()=>document.getElementById('order-'+id)?.scrollIntoView({behavior:'smooth',block:'start'})));}}/>
    <div className="customer-filters">{([["all",ar?"كل التواريخ":"Toutes les dates"],["future",ar?"القادمة":"À venir"],["past",ar?"الماضية":"Passés"]] as const).map(([v,label])=><button className={"filter "+(period===v?"selected":"")} key={v} aria-pressed={period===v} onClick={()=>setPeriod(v)}>{label}</button>)}</div><div className="customer-filters">{(['all','paid','pending','cancelled','refunds'] as const).map(s=><button key={s} className={'filter '+(filter===s?'selected':'')} aria-pressed={filter===s} onClick={()=>setFilter(s)}>{s==='all'?t.all:s==='refunds'?(ar?'الاسترجاع':'Remboursements'):t[s]} <span>{s==='all'?data.orders.length:filterCustomerOrders(data.orders,s).length}</span></button>)}</div>
    <div className="v50-wallet-search"><label>{ar?"البحث في تذاكري":"Rechercher mes billets"}<input type="search" value={walletQuery} onChange={e=>setWalletQuery(e.target.value)} placeholder={ar?"فعالية، مدينة، مرجع":"Événement, ville, référence"}/></label><span role="status">{orders.length} {ar?"حجز":"réservation(s)"}</span></div>
    {error&&<p className="customer-error" role="alert">{error}</p>}
    {!orders.length?<section className="customer-empty"><Ticket size={42}/><h2>{walletQuery.trim()?(ar?"لا توجد نتائج":"Aucun résultat"):t.empty}</h2><p>{walletQuery.trim()?(ar?"جرّب بحثاً آخر":"Essayez un autre terme."):t.emptyText}</p><Link href={'/'+locale+'#events'} className="btn">{t.browse}</Link></section>:
    <div className="customer-orders">{orders.map(o=><article className="customer-order" id={'order-'+o.id} key={o.id}>
     <div className="customer-order-cover"><Image src={o.event.image} alt="" fill sizes="(max-width:700px) 100vw, 220px" className="cover"/><span className={'customer-status '+o.status}>{o.refundStatus?refundLabel(o.refundStatus,locale):statusText(o.status)}</span></div>
     <div className="customer-order-content"><h2>{o.event.title[locale]}</h2>{o.status!=='cancelled'&&o.event.status==='published'&&o.event.date>=data.today&&<span className="wallet-countdown">{o.event.date===data.today?(ar?'اليوم':'Aujourd’hui'):(ar?'بعد ':'Dans ')+Math.round((Date.parse(o.event.date)-Date.parse(data.today))/86400000)+(ar?' يوم':' j')}</span>}<div className="customer-event-meta"><span><CalendarDays size={15}/>{formatDate(o.event.date,locale)}</span><span><MapPin size={15}/>{o.event.city[locale]} · {o.event.venue[locale]}</span></div><div className="customer-order-info"><div><small>{t.reference}</small><code dir="ltr">{o.id}</code></div><div><small>{t.quantity}</small><strong>{activeQuantity(o)} / {o.quantity} · {o.category?.[locale]??'Standard'}</strong></div><div><small>{t.total}</small><strong>{money(o.amount)}</strong>{o.refundedAmount? <small>{ar?'تم الاسترجاع':'Remboursé'} : {money(o.refundedAmount)}</small>:null}{o.refundPendingAmount? <small>{ar?'استرجاع قيد الانتظار':'À rembourser'} : {money(o.refundPendingAmount)}</small>:null}{o.promoCode&&<small>{o.promoCode} · −{money(o.discount??0)}</small>}</div></div>
     {o.status!=='cancelled'&&activeQuantity(o)>0&&o.event.status==='published'&&o.event.date>=data.today&&<EventCalendar locale={locale} event={{title:o.event.title[locale],date:o.event.date,location:[o.event.venue[locale],o.event.city[locale]].filter(Boolean).join(' · ')}}/>}
     {o.status==='pending'&&Boolean(o.seatLabels?.length)&&<p>{ar?'المقاعد':'Places'} : <bdi>{o.seatLabels?.join(', ')}</bdi>{o.seatHoldExpiresAt&&<> · {ar?'التأكيد قبل':'À confirmer avant'} {new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{dateStyle:'short',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(o.seatHoldExpiresAt))}</>}</p>}{o.status==='paid'?<>{activeQuantity(o)>0&&<button className="btn customer-download-all" disabled={Boolean(downloadBusy)} onClick={()=>void download(o)}><Download size={17}/>{downloadBusy===o.id?t.loading:t.downloadAll}</button>}{savedPdf?.orderId===o.id&&!savedPdf.code&&<a className="customer-secondary" href={savedPdf.url} target="_blank" rel="noopener noreferrer">{ar?'فتح الملف':'Ouvrir le PDF'}</a>}{activeQuantity(o)>0&&<a className="customer-secondary" href={'/api/customer/orders/'+encodeURIComponent(o.id)+'/pdf?view=inline'} target="_blank" rel="noopener noreferrer">{ar?'معاينة PDF':'Aperçu PDF'}</a>}<div className="customer-tickets">{o.tickets.map((ticket,i)=>{const state=ticketState(o,ticket,data.today);return <div className="customer-ticket" key={ticket.code}><Ticket size={20}/><div><strong>{ar?'تذكرة':'Billet'} {i+1}{ticket.seatLabel&&<> · <bdi>{ticket.seatLabel}</bdi></>}</strong><small className={'ticket-state '+state}>{state==='valid'?t.valid:state==='used'?t.used:state==='cancelled'?(ar?'ملغاة':'Annulé'):t.expired}</small></div><div className="customer-ticket-actions">{state==='valid'&&<button className="customer-secondary" onClick={()=>openQr(o,ticket,i)}>{t.show}</button>}{!ticket.refundId&&<button className="customer-secondary" disabled={Boolean(downloadBusy)} onClick={()=>void download(o,ticket)}><Download size={15}/>{t.download}</button>}{savedPdf?.orderId===o.id&&savedPdf.code===ticket.code&&!ticket.refundId&&<a className="customer-secondary" href={savedPdf.url} target="_blank" rel="noopener noreferrer">{ar?'فتح الملف':'Ouvrir le PDF'}</a>}{!ticket.refundId&&<a className="customer-secondary" href={'/api/customer/orders/'+encodeURIComponent(o.id)+'/tickets/'+encodeURIComponent(ticket.code)+'/pdf?view=inline'} target="_blank" rel="noopener noreferrer">{ar?'معاينة':'Aperçu'}</a>}</div></div>;})}</div></>:<p className="customer-order-note">{o.status==='pending'?t.pendingText:t.cancelText}</p>}{Boolean(o.refunds?.length)&&<div className="customer-order-info">{o.refunds?.map(r=><div key={r.id}><small>{r.status==='confirmed'?(ar?'تم تأكيد الاسترجاع':'Remboursement confirmé'):(ar?'استرجاع قيد الانتظار':'Remboursement en attente')}</small><strong>{money(r.amount)}</strong><small>{ar?'رسوم الإلغاء':'Frais d’annulation'} : {money(r.feeAmount??0)}</small>{r.status==='confirmed'&&<RefundReceiptButton record={r} locale={locale} className="customer-secondary"/>}</div>)}</div>}
     <CustomerRefund order={o} locale={locale} refresh={refresh}/>
     </div>
    </article>)}</div>}
   </>}
  </main>
  <dialog ref={dialog} className="customer-qr-dialog tix-full-qr" onClose={()=>{setQr(null);setQrSrc('');}}><div className="customer-qr-body"><button className="icon-button customer-qr-close" onClick={()=>dialog.current?.close()} aria-label={t.close}><X size={20}/></button><Ticket size={32}/><h2>{selectedOrder?.event.title[locale]}</h2>{selectedState==='valid'?<><p>{t.qrText}</p>{qrSrc&&<Image src={qrSrc} alt="QR" width={320} height={320} unoptimized/>}<small>{selectedOrder?.category?.[locale]??'Standard'} · {ar?'تذكرة':'Billet'} {qr?.number}</small></>:<p>{selectedState==='used'?t.used:selectedState==='cancelled'?(ar?'ملغاة':'Annulé'):t.expired}</p>}<button className="btn" onClick={()=>dialog.current?.close()}><CheckCircle2 size={18}/>{t.close}</button></div></dialog>
 </>;
}
