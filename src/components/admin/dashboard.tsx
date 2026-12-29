'use client';
import Image from 'next/image';
import Link from 'next/link';
import BrandLogo from '@/components/brand-logo';
import { useState, useRef, type FormEvent, type ReactNode } from 'react';
import { ArrowDownToLine, ArrowRight, Banknote, CalendarDays, Check, ChevronDown, CircleAlert, CreditCard, ExternalLink, Globe2, LayoutDashboard, Menu, Plus, QrCode, Search, ShoppingBag, Ticket, Users, UserRoundCog, Wallet, X, ChartNoAxesCombined, Pencil, Archive, LogOut, RotateCcw, ShieldCheck, ScanLine, Camera, Tag, Undo2 } from 'lucide-react';
import { categoryLabel, editableCategories, formatDate, type Category, type Locale } from '@/lib/events';
import {workspaceCapabilities,eventStatusChoices,newestEvents, type AdminData, type AdminEvent, type AdminOrder, type EventStatus, type Staff, type StaffUser, type RefundTarget, refundableTickets, stats, total, gross, sold, paidOrders, tickets } from '@/lib/admin';
import type {Mutate} from './gate';
import { copy } from './copy';
import {activeQuantity,refundLabel} from '@/lib/refunds';
import RefundManager from './refund-manager';
import PromoManager from './promo-manager';
import TranslationUsage from './translation-usage';
import SecurityPanel from './security-panel';
import FinancePanel from './finance-panel';
import OrganizerProfileManager from './organizer-profile-manager';
import SeatingPanel from './seating-panel';
import PrivateEvents from './private-events';
import {financeAccess} from '@/lib/finance';
import {prepareCover,imageForm} from '@/lib/prepare-cover';
import ImageUploadField,{UploadProgress} from './image-upload-field';
import EventCategoryManager from './event-category-manager';
import QrCamera from './qr-camera';
import TicketDocument, {type TicketDocumentData} from './ticket-document';

type Section='overview'|'events'|'orders'|'tickets'|'customers'|'staff'|'scanner'|'reports'|'promos'|'refunds'|'eventCategories'|'security'|'finance'|'seating'|'organizerProfiles'|'privateEvents';
type Copy=typeof copy.fr;
const navigation=[{key:'overview',icon:LayoutDashboard},{key:'events',icon:CalendarDays},{key:'eventCategories',icon:Tag},{key:'orders',icon:ShoppingBag},{key:'tickets',icon:Ticket},{key:'customers',icon:Users},{key:'reports',icon:ChartNoAxesCombined},{key:'promos',icon:Tag},{key:'refunds',icon:Undo2},{key:'scanner',icon:ScanLine},{key:'staff',icon:UserRoundCog}] as const;
const categoriesImages:Record<string,string>={music:'/images/music.jpg',festival:'/images/festival.jpg',business:'/images/conference.jpg',art:'/images/art.jpg',sport:'/images/eventora-fallback.svg',workshop:'/images/eventora-fallback.svg',exhibition:'/images/eventora-fallback.svg',other:'/images/eventora-fallback.svg'};
const matches=(q:string,...a:(string|number)[])=>a.join(' ').toLowerCase().includes(q.trim().toLowerCase());
const number=(n:number,locale:Locale)=>new Intl.NumberFormat(locale==='ar'?'ar-MA':'fr-MA').format(n);
const money=(n:number,locale:Locale)=>number(n,locale)+' MAD';
type Status=AdminOrder['status']|EventStatus;
function StatusPill({status,t}:{status:Status;t:Copy}){return <span className={'a-status '+status}><i/>{t[status]}</span>;}
function Table({headers,children}:{headers:string[];children:ReactNode}){return <div className="a-table-scroll"><table className="a-table"><thead><tr>{headers.map((h,i)=><th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>;}
function Empty({t,cols}:{t:Copy;cols:number}){return <tr><td colSpan={cols} className="a-empty">{t.empty}</td></tr>;}
function exportCSV(data:AdminData,locale:Locale,t:Copy){
 const escape=(v:string|number)=>{let s=String(v);if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const rows=[[t.order,t.customer,t.event,t.date,t.qty,t.amount,t.method,t.status,t.promos,locale==='ar'?'التخفيض':'Réduction (MAD)','Brut (MAD)','Remboursé (MAD)','À rembourser (MAD)','Billets actifs'],...data.orders.map(o=>[o.id,o.customer,data.events.find(e=>e.id===o.eventId)?.title[locale]??o.eventId,o.date,o.quantity,total(o),t[o.method],o.refundStatus?refundLabel(o.refundStatus,locale):t[o.status],o.promoCode??'',o.discount??0,gross(o),o.refundedAmount??0,o.refundPendingAmount??0,activeQuantity(o)])];
 const url=URL.createObjectURL(new Blob(['\ufeff'+rows.map(r=>r.map(escape).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
 const link=document.createElement('a');link.href=url;link.download='TIXORA-commandes.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export default function AdminDashboard({user,locale,data,mutate,logout,refresh,busy,pro=false}:{user:StaffUser;locale:Locale;data:AdminData;mutate:Mutate;logout:()=>Promise<void>;refresh:()=>Promise<void>;busy:boolean;pro?:boolean}){
 const t={...copy[locale],privateEvents:locale==='ar'?'الفعاليات الخاصة':'Événements privés',organizerProfiles:locale==='ar'?(user.role==='admin'?'ملفات المنظمين':'ملفي العام'):(user.role==='admin'?'Profils organisateurs':'Mon profil public')};
 const [section,setSection]=useState<Section>('overview');
 const [seatingEvent,setSeatingEvent]=useState('');
 const [mobile,setMobile]=useState(false);
 const [query,setQuery]=useState('');
 const [filter,setFilter]=useState('all');
 const [eventEdit,setEventEdit]=useState<AdminEvent|null>(null);
 const [categoryRows,setCategoryRows]=useState<{id:string;fr:string;ar:string;price:string;capacity:string}[]>([]);
 const [independent,setIndependent]=useState(true);
 const [eventCapacity,setEventCapacity]=useState('100');
 const categorySequence=useRef(0);

 const [modal,setModal]=useState<'event'|'staff'|'ticket'|'password'|null>(null);
 const [staffRole,setStaffRole]=useState<Staff['role']>('scanner');
 const [staffEdit,setStaffEdit]=useState<Staff|null>(null);
 const [formError,setFormError]=useState('');
 const [imageProgress,setImageProgress]=useState<number|null>(null);
 const eventSaveLock=useRef(false);
 const [scanCode,setScanCode]=useState('');
 const [scanResult,setScanResult]=useState<'valid'|'used'|'invalid'|null>(null);
 const [camera,setCamera]=useState(false);
 const [scanCustomer,setScanCustomer]=useState('');
 const [scanTime,setScanTime]=useState('');
 const [scanSeat,setScanSeat]=useState('');
 const [refundTarget,setRefundTarget]=useState<RefundTarget|null>(null);
 const [ticketDoc,setTicketDoc]=useState<TicketDocumentData|null>(null);
 const scanLock=useRef(false);
 const ar=locale==='ar';
 const {organizer,manageExtras:canManageExtras}=workspaceCapabilities(user.role);
 const roleLabel=(role:Staff['role'])=>role==='organizer'?(ar?'منظم شريك':'Collaborateur / Organisateur'):role==='manager'?t.manager:t.scannerRole;
 const statusChoices=eventStatusChoices(user.role,eventEdit);
 const emailLabel=(status:AdminOrder['ticketEmailStatus'])=>({queued:ar?'في قائمة الانتظار':'En file d’attente',sending:ar?'جاري الإرسال':'En cours d’envoi',sent:ar?'تم الإرسال':'Envoyé',failed:ar?'تعذر الإرسال':'Échec',none:ar?'لم يرسل':'Non envoyé'})[status??'none'];
 const dateTime=(value:string)=>new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{dateStyle:'short',timeStyle:'medium',timeZone:'Africa/Casablanca'}).format(new Date(value));
 const [notice,setNotice]=useState('');
 const dialog=useRef<HTMLDialogElement>(null);
 const s=stats(data);
 const eventTitle=(id:string)=>data.events.find(e=>e.id===id)?.title[locale]??id;
 const go=(key:Section)=>{setRefundTarget(null);setCamera(false);setSection(key);setQuery('');setFilter('all');setMobile(false);setNotice('');window.scrollTo({top:0,behavior:'auto'});};
 const openEvent=(e:AdminEvent|null)=>{setEventEdit(e);setFormError('');
  setCategoryRows((e?.ticket_categories??[]).map(c=>({id:c.id,fr:c.fr,ar:c.ar,price:String(c.price),capacity:c.capacity===undefined?'':String(c.capacity)})));
  setIndependent(e?e.category_mode==='independent':true);setEventCapacity(String(e?.capacity??100));
  setModal('event');dialog.current?.showModal();};
 const openStaff=()=>{setStaffRole('scanner');setFormError('');setModal('staff');dialog.current?.showModal();};
 const openTicket=(ticket:TicketDocumentData)=>{setTicketDoc(ticket);setModal('ticket');dialog.current?.showModal();};
 const closeModal=()=>{dialog.current?.close();setModal(null);};
 const openRefund=(orderId:string,code?:string)=>{if(!canManageExtras)return;const eligible=refundableTickets(data,orderId);if(!eligible.length||(code!==undefined&&!eligible.some(t=>t.code===code)))return;closeModal();go('refunds');setRefundTarget({orderId,code});};
 async function saveEvent(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(eventSaveLock.current||busy)return;
  const form=new FormData(e.currentTarget); const val=(key:string)=>String(form.get(key)??'').trim();
  const category=val('category') as Category; const cap=Number(val('capacity'));const price=Number(val('price'));
  if(eventEdit&&cap<data.orders.filter(o=>o.eventId===eventEdit.id&&o.status!=='cancelled').reduce((n,o)=>n+activeQuantity(o),0)){setFormError(t.invalidCapacity);return;}
  const source=val('sourceLocale')==='ar'?'Ar':'Fr';
  if(!val('title'+source)||!val('city'+source)||!val('venue'+source)){setFormError(ar?'أدخل الاسم والمدينة والمكان باللغة الأصلية.':'Renseignez le titre, la ville et le lieu dans la langue source.');return;}
  if(!val('date')||!Number.isFinite(cap)||cap<1||!Number.isFinite(price)||price<0)return;
  const record:AdminEvent={id:eventEdit?.id??'new',title:{fr:val('titleFr'),ar:val('titleAr')},description:{fr:val('descFr'),ar:val('descAr')},city:{fr:val('cityFr'),ar:val('cityAr')},venue:{fr:val('venueFr'),ar:val('venueAr')},category,date:val('date'),price,capacity:cap,status:val('status') as EventStatus,image:categoriesImages[category]??"/images/eventora-fallback.svg"};
  eventSaveLock.current=true;setImageProgress(-1);setFormError('');
  try{
   record.ticket_details={time:val('time')||undefined,address:val('address'),organizer:val('organizer'),instructions:{fr:val('rulesFr'),ar:val('rulesAr')}};
   record.ticket_categories=categoryRows.map(c=>{
    const price=Number(c.price),capacity=Number(c.capacity);
    if(!(source==='Ar'?c.ar:c.fr).trim()||!c.price.trim()||!Number.isFinite(price)||price<0||price>1000000)throw Error(ar?'تحقق من اسم وسعر كل نوع.':'Vérifiez les noms et le prix de chaque tarif.');
    if(independent&&(!Number.isInteger(capacity)||capacity<1||capacity>1000000))throw Error(ar?'حدد سعة صحيحة لكل نوع.':'Indiquez une capacité positive pour chaque tarif.');
    return {id:c.id,fr:c.fr.trim(),ar:c.ar.trim(),price,...(independent?{capacity}:{})};
   });
   if(independent&&record.ticket_categories.length&&record.ticket_categories.reduce((n,c)=>n+(c.capacity??0),0)!==cap)throw Error(ar?'مجموع سعات الأنواع يجب أن يساوي سعة الفعالية.':'La somme des capacités des tarifs doit être égale à la capacité totale.');

   const file=form.get('cover');
   const cover=file instanceof File&&file.size?await prepareCover(file):undefined;
   const metadata={...record,source_locale:val('sourceLocale'),...(organizer?{}:{is_featured:form.get('featured')==='on'}),cancel_hours:Number(val('cancelHours')),allow_partial_refunds:form.get('allowPartial')==='on'};
   if(cover){
    setImageProgress(0);
    await mutate(eventEdit?'admin/events/'+eventEdit.id+'/multipart':'admin/events','POST',imageForm(metadata,{cover}),setImageProgress);
   }else{
    setImageProgress(null);
    await mutate(eventEdit?'admin/events/'+eventEdit.id:'admin/events',eventEdit?'PUT':'POST',metadata);
   }
   closeModal();go('events');setNotice(t.saved);
  }catch(err){setFormError((err as Error).message);}finally{eventSaveLock.current=false;setImageProgress(null);}
 }
 async function saveStaff(e:FormEvent<HTMLFormElement>){
  e.preventDefault();const f=new FormData(e.currentTarget);const staff={name:String(f.get('name')).trim(),email:String(f.get('email')).trim(),role:staffRole,eventId:staffRole==='scanner'?String(f.get('eventId')??'')||null:null,password:String(f.get('password'))};
  if(!staff.name||!staff.email)return;
  try{await mutate('admin/staff','POST',staff);closeModal();setNotice(t.saved);}catch(err){setFormError((err as Error).message);}
 }
 async function savePassword(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!staffEdit)return;const password=String(new FormData(e.currentTarget).get('password')??'');
  try{await mutate('admin/staff/'+staffEdit.id+'/password','POST',{password});closeModal();setNotice(t.saved);}catch(err){setFormError((err as Error).message);}
 }
 async function action(path:string,method:string,body?:unknown){try{await mutate(path,method,body);setNotice(t.saved);}catch(err){setNotice((err as Error).message);}}
 async function archiveEvent(e:AdminEvent){
  if(e.status!=='archived'&&!window.confirm(t.archiveConfirm+' '+t.archiveText))return;
  await action('admin/events/'+e.id+'/status','PATCH',{status:e.status==='archived'?'draft':'archived'});
 }
 async function markPaid(o:AdminOrder){
  if(!window.confirm(t.cashOnly))return;
  try{const result=await mutate('admin/orders/'+o.id+'/cash','POST') as {ticketEmailStatus?:AdminOrder['ticketEmailStatus']};setNotice(ar?'تم تأكيد الأداء. '+emailLabel(result.ticketEmailStatus):'Paiement confirmé. E-mail : '+emailLabel(result.ticketEmailStatus));}catch(err){setNotice((err as Error).message);}
 }
 async function sendTicketMail(o:AdminOrder){
  if(!window.confirm(ar?'إرسال التذاكر إلى '+o.email+'؟':'Envoyer les billets à '+o.email+' ?'))return;
  if(o.ticketEmailStatus==='failed'&&!window.confirm(ar?'تحقق من البريد السابق قبل إعادة الإرسال.':'Vérifiez que le client n’a pas déjà reçu le message avant de réessayer.'))return;
  try{const result=await mutate('admin/orders/'+o.id+'/ticket-email','POST') as {ticketEmailStatus?:AdminOrder['ticketEmailStatus']};setNotice((ar?'البريد: ':'E-mail : ')+emailLabel(result.ticketEmailStatus));}catch(err){setNotice((err as Error).message);}
 }
 async function cancelOrder(o:AdminOrder){if(window.confirm(locale==='ar'?'إلغاء الحجز غير المؤدى؟':'Annuler la réservation non payée ?'))await action('admin/orders/'+o.id+'/cancel','POST');}
 async function verifyCode(code:string){
  if(scanLock.current||busy)return;
  scanLock.current=true;setCamera(false);setScanCode(code);setScanResult(null);setScanCustomer('');setScanTime('');setScanSeat('');setNotice('');
  try{
   const result=await mutate('admin/check-in','POST',{code:code.trim()}) as {result:'valid'|'used'|'invalid';customer?:string;checkedAt?:string;seatLabel?:string|null};
   setScanResult(result.result);setScanCustomer(result.customer??'');setScanTime(result.checkedAt??'');setScanSeat(result.seatLabel??'');
   try{const audio=new AudioContext();const oscillator=audio.createOscillator();const gain=audio.createGain();oscillator.connect(gain);gain.connect(audio.destination);oscillator.frequency.value=result.result==='valid'?880:240;gain.gain.value=.08;oscillator.start();oscillator.stop(audio.currentTime+.18);oscillator.onended=()=>void audio.close();}catch{/* Audio is optional. */}
  }catch(err){setNotice((err as Error).message);}finally{scanLock.current=false;}
 }
 function runScan(e:FormEvent){e.preventDefault();void verifyCode(scanCode);}
 const chart=Array.from({length:7},(_,i)=>{const d=new Date(data.today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()-6+i);const date=d.toISOString().slice(0,10);return {date,label:String(d.getUTCDate()),amount:paidOrders(data).filter(o=>o.paidDate===date).reduce((sum,o)=>sum+total(o),0)};});
 const scale=Math.max(1000,Math.ceil(Math.max(...chart.map(x=>x.amount))/1000)*1000);
 const online=paidOrders(data).filter(o=>o.method==='online').reduce((a,o)=>a+total(o),0);
 const cash=s.revenue-online; const share=s.revenue?Math.round(online/s.revenue*100):0;
 const recent=[...data.orders].reverse();
 const currentTickets=tickets(data);
 const filteredEvents=newestEvents(data.events.filter(e=>(filter==='all'||e.status===filter)&&matches(query,e.title.fr,e.title.ar,e.city.fr,e.city.ar,e.organizer_name??'')));
 const filteredOrders=recent.filter(o=>(filter==='all'||(filter==='refunds'?Boolean(o.refundStatus):o.status===filter))&&matches(query,o.id,o.customer,o.email,eventTitle(o.eventId)));
 const filteredTickets=currentTickets.filter(x=>(filter==='all'||(filter==='used'?x.used:!x.used))&&matches(query,x.code,x.order.customer,eventTitle(x.order.eventId)));
 const clients=[...new Map(data.orders.map(o=>[o.email,{name:o.customer,email:o.email}])).values()].map(c=>({...c,orders:data.orders.filter(o=>o.email===c.email&&o.status!=='cancelled').length,paid:paidOrders(data).filter(o=>o.email===c.email).reduce((a,o)=>a+total(o),0)})).filter(c=>matches(query,c.name,c.email));
 const metricCards=[{label:ar?'المداخيل الصافية':'Chiffre d’affaires net',value:money(s.revenue,locale),caption:ar?'بعد المبالغ المسترجعة المؤكدة':'Après remboursements confirmés',icon:Wallet,color:'violet'},{label:t.sold,value:number(s.sold,locale),caption:t.paidOnly,icon:Ticket,color:'blue'},{label:t.ordersCount,value:number(s.orders,locale),caption:t.activeOnly,icon:ShoppingBag,color:'amber'},{label:t.checkins,value:number(s.checkins,locale),caption:t.checkedOnly,icon:ShieldCheck,color:'green'}];
 function ordersTable(rows:AdminOrder[],actions=false){return <Table headers={[t.order,t.customer,t.event,t.date,t.amount,t.method,t.status,...(actions?[ar?'إرسال التذاكر':'E-mail billets',t.action]:[])]}>{rows.map(o=><tr key={o.id}><td className="a-id">{o.id}</td><td><div className="a-person"><span className="a-avatar small">{o.customer[0]}</span><span>{o.customer}</span></div></td><td>{eventTitle(o.eventId)}{o.ticketCategory&&<small className="a-order-category">{o.ticketCategory[locale]}</small>}{Boolean(o.seatLabels?.length)&&<small className="a-order-category">{ar?'المقاعد':'Places'}: <bdi>{o.seatLabels?.join(', ')}</bdi></small>}{o.status==='pending'&&o.seatHoldExpiresAt&&<small className="a-order-category">{ar?'التأكيد قبل':'À confirmer avant'} : {dateTime(o.seatHoldExpiresAt)}</small>}</td><td className="a-muted a-nowrap">{formatDate(o.date,locale)}</td><td className="a-strong a-nowrap">{money(total(o),locale)}{o.refundedAmount? <small className="a-order-category">−{money(o.refundedAmount,locale)} {ar?'مسترجع':'remboursé'}</small>:null}{o.promoCode&&<small className="a-order-category">{o.promoCode} · −{money(o.discount??0,locale)}</small>}</td><td><span className="a-method">{o.method==='online'?<CreditCard size={15}/>:<Banknote size={15}/>} {t[o.method]}</span></td><td>{o.refundStatus?<span className={'a-status '+(o.refundStatus.includes('pending')?'pending':'archived')}><i/>{refundLabel(o.refundStatus,locale)}</span>:<StatusPill status={o.status} t={t}/>} </td>{actions&&<td>{o.status==='paid'?<div className="a-mail-status"><span className={'a-status '+(o.ticketEmailStatus==='sent'?'paid':o.ticketEmailStatus==='failed'?'cancelled':'pending')}><i/>{emailLabel(o.ticketEmailStatus)}</span>{o.ticketEmailSentAt&&<small>{dateTime(o.ticketEmailSentAt)}</small>}<small>{o.email}</small></div>:<span className="a-muted">—</span>}</td>}{actions&&<td>{canManageExtras&&o.status==='paid'&&<button className="a-small-action" disabled={busy||!refundableTickets(data,o.id).length} onClick={()=>openRefund(o.id)}>{t.refunds}</button>}{o.status==='paid'&&activeQuantity(o)>0&&<a className="a-small-action" href={'/api/admin/orders/'+o.id+'/pdf'}>{ar?'جميع التذاكر PDF':'Tous les billets PDF'}</a>}{o.status==='pending'&&o.method==='cash'?<div className="a-row-actions"><button disabled={busy} className="a-small-action" onClick={()=>markPaid(o)}>{t.markPaid}</button><button disabled={busy} className="a-small-action" onClick={()=>cancelOrder(o)}>{t.cancel}</button></div>:o.status==='paid'&&activeQuantity(o)>0&&(!o.ticketEmailStatus||o.ticketEmailStatus==='failed'||o.ticketEmailStatus==='queued'||o.ticketEmailStatus==='sent')?<button type="button" className="a-small-action" disabled={busy} onClick={()=>void sendTicketMail(o)}>{o.ticketEmailStatus==='sent'?(ar?'إعادة الإرسال':'Renvoyer les billets'):o.ticketEmailStatus==='failed'?(ar?'إعادة المحاولة':'Réessayer l’envoi'):o.ticketEmailStatus==='queued'?(ar?'إعادة إدراج البريد':'Relancer la file'):(ar?'إرسال التذاكر':'Envoyer les billets')}</button>:<span className="a-muted">—</span>}</td>}</tr>)}{!rows.length&&<Empty t={t} cols={actions?9:7}/>}</Table>;}
 function ticketTable(rows:typeof currentTickets,history=false){return <Table headers={[t.code,t.event,t.customer,t.order,t.status,...(history?[ar?'تاريخ ووقت الدخول':'Date et heure d’entrée',ar?'المراقب':'Validé par']:[t.action])]}>{rows.map(x=><tr key={x.code}><td className="a-id" dir="ltr">{x.code}</td><td>{eventTitle(x.order.eventId)}</td><td>{x.order.customer}</td><td>{x.order.id}</td><td><span className={'a-status '+(x.used?'archived':'paid')}><i/>{x.used?t.ticketUsed:t.ticketReady}</span></td><td>{history?(x.checkedAt?dateTime(x.checkedAt):'—'):<div className="a-row-actions"><button type="button" className="a-small-action" onClick={()=>openTicket(x)}><QrCode size={15}/>{ar?'عرض التذكرة':'Voir le billet'}</button>{canManageExtras&&refundableTickets(data,x.order.id).some(t=>t.code===x.code)&&<button type="button" className="a-small-action" disabled={busy} onClick={()=>openRefund(x.order.id,x.code)}><Undo2 size={15}/>{t.refunds}</button>}</div>}</td>{history&&<td>{x.checkedBy??'—'}</td>}</tr>)}{!rows.length&&<Empty t={t} cols={history?7:6}/>}</Table>}
 function toolbar(options?:{value:string;label:string}[]){return <div className="a-toolbar"><label className="a-search"><Search size={18}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.search} aria-label={t.search}/></label>{options&&<label className="a-select-wrap"><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label={t.filter}><option value="all">{t.all}</option>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select><ChevronDown size={15}/></label>}</div>}
 function charts(){return <div className="a-analytics">
  <section className="a-panel a-sales-panel"><div className="a-panel-head"><div><h2>{t.revenueChart}</h2><p>{ar?'المداخيل الصافية حسب تاريخ البيع':'CA net par date de vente (remboursements confirmés déduits).'}</p></div><span className="a-date"><CalendarDays size={15}/>{formatDate(chart[0].date,locale)} – {formatDate(chart[6].date,locale)}</span></div><div className="a-chart-figure"><div className="a-chart-values">{[4,3,2,1,0].map(k=><span key={k}>{number(Math.round(scale*k/4),locale)}</span>)}</div><div className="a-chart-content"><div className="a-chart-grid">{[0,1,2,3,4].map(i=><i key={i}/>)}</div><div className="a-bars">{chart.map(day=><div className="a-bar-item" key={day.date}><div className="a-bar-track"><div title={money(day.amount,locale)} aria-label={day.date+' '+money(day.amount,locale)} className="a-bar" style={{height:Math.max(day.amount?2:0,day.amount/scale*100)+'%',visibility:day.amount?'visible':'hidden'}}/></div><span>{day.label}</span></div>)}</div></div></div><div className="a-chart-key"><i/>{t.revenue} (MAD)</div></section>
  <section className="a-panel a-payment-panel"><div className="a-panel-head"><div><h2>{t.paymentSplit}</h2><p>{t.paidOnly}</p></div><span className="a-metric-icon violet"><CreditCard size={19}/></span></div><div className="a-donut" style={{background:'conic-gradient(#a78bfa 0% '+share+'%, #46cba5 '+share+'% 100%)'}}><div><strong className="a-donut-total">{number(s.revenue,locale)}</strong><span>MAD</span></div></div><div className="a-legend"><div><span><i className="purple-dot"/>{t.online}</span><strong>{money(online,locale)}</strong></div><div><span><i className="green-dot"/>{t.cash}</span><strong>{money(cash,locale)}</strong></div></div></section>
 </div>}
 return <div className="admin-app" aria-busy={busy}>
  {mobile&&<button className="a-overlay" aria-label={t.close} onClick={()=>setMobile(false)}/>}
  <aside className={'a-sidebar '+(mobile?'open':'')}>
   <Link href={pro?'/pro/'+locale:'/'+locale+'/admin'} className="a-brand"><BrandLogo/></Link>
   <div className="a-workspace"><div className="a-workspace-mark">T</div><div><strong>{pro?'TIXORA PRO':'TIXORA'}</strong><small>{organizer?(ar?'فضاء المنظم':'Espace organisateur'):t.admin}</small></div></div>
   <nav aria-label={t.menu}>
    <span className="a-nav-label">{t.main}</span>
    {navigation.slice(0,9).filter(x=>x.key==='eventCategories'?user.role==='admin':!['promos','refunds'].includes(x.key)||canManageExtras).map(({key,icon:Icon})=><button key={key} className={'a-nav-item '+(section===key?'selected':'')} aria-current={section===key?'page':undefined} onClick={()=>go(key)}><Icon size={19}/><span>{t[key]}</span>{section===key&&<i/>}</button>)}
    {canManageExtras&&<button type="button" className={'a-nav-item '+(section==='seating'?'selected':'')} onClick={()=>{setSeatingEvent('');go('seating');}}><Ticket size={19}/><span>{t.seating}</span></button>}
    {financeAccess(user.role)&&<button type="button" className={'a-nav-item '+(section==='finance'?'selected':'')} aria-current={section==='finance'?'page':undefined} onClick={()=>go('finance')}><Wallet size={19}/><span>{t.finance}</span>{section==='finance'&&<i/>}</button>}
    {canManageExtras&&<button type="button" className={'a-nav-item '+(section==='organizerProfiles'?'selected':'')} aria-current={section==='organizerProfiles'?'page':undefined} onClick={()=>go('organizerProfiles')}><Globe2 size={19}/><span>{t.organizerProfiles}</span></button>}
    {(user.role==='admin'||user.role==='manager')&&<button type="button" className={'a-nav-item '+(section==='privateEvents'?'selected':'')} onClick={()=>go('privateEvents')} aria-current={section==='privateEvents'?'page':undefined}><CalendarDays size={19}/><span>{t.privateEvents}</span></button>}
    <span className="a-nav-label">{t.operation}</span>
    {navigation.slice(9).filter(x=>x.key!=='staff'||canManageExtras).map(({key,icon:Icon})=><button key={key} className={'a-nav-item '+(section===key?'selected':'')} aria-current={section===key?'page':undefined} onClick={()=>go(key)}><Icon size={19}/><span>{t[key]}</span>{section===key&&<i/>}</button>)}
    {user.role==='admin'&&<><span className="a-nav-label">{ar?'الإدارة':'ADMINISTRATION'}</span><button type="button" className={'a-nav-item a-nav-security '+(section==='security'?'selected':'')} aria-current={section==='security'?'page':undefined} onClick={()=>go('security')}><ShieldCheck size={19}/><span>{t.security}</span>{section==='security'&&<i/>}</button></>}
   </nav>
   <div className="a-sidebar-bottom">{!pro&&<Link href={'/pro/'+locale} className="a-nav-item"><ExternalLink size={18}/><span>TIXORA PRO</span></Link>}<Link href={'/'+locale} className="a-nav-item"><ExternalLink size={18}/>{t.site}</Link><button className="a-nav-item" onClick={()=>void logout()}><LogOut size={18}/>{locale==='ar'?'تسجيل الخروج':'Déconnexion'}</button><div className="a-profile"><span className="a-avatar">TX</span><div><strong>{user.name}</strong><small>{user.role==='admin'?(ar?'مدير':'Administrateur'):organizer?roleLabel('organizer'):t.manager}</small></div></div></div>
  </aside>
  <div className="a-main">
   <header className="a-header"><div className="a-breadcrumb"><button className="a-icon-button a-menu" onClick={()=>setMobile(!mobile)} aria-label={t.menu} aria-expanded={mobile}><Menu size={23}/></button><span>{organizer?(ar?'فضاء المنظم':'Espace organisateur'):t.admin}</span><span className="a-slash">/</span><strong>{t[section]}</strong></div><div className="a-top-actions">{section!=='security'&&section!=='finance'&&section!=='seating'&&section!=='organizerProfiles'&&<button className="a-icon-button" aria-label={locale==='ar'?'تحديث':'Actualiser'} onClick={()=>void refresh()} disabled={busy}><RotateCcw size={16}/></button>}<span className="a-demo-label"><i/>{t.demo}</span><Link className="a-language" href={pro?(locale==='fr'?'/pro/ar':'/pro/fr'):(locale==='fr'?'/ar/admin':'/fr/admin')} aria-label={t.langLabel}><Globe2 size={18}/>{t.language}</Link><span className="a-avatar header-avatar">TX</span></div></header>
   <main className="a-content">
    <div className="a-page-heading"><div><h1>{section==='overview'?t.welcome:t[section]}</h1><p>{section==='overview'?t.subtitle:section==='security'?t.securityDescription:t.demoText}</p></div><div className="a-heading-actions">{section==='overview'&&<button className="a-secondary" onClick={()=>exportCSV(data,locale,t)}><ArrowDownToLine size={17}/>{t.export}</button>}{(section==='overview'||section==='events')&&<button className="a-primary" onClick={()=>openEvent(null)}><Plus size={19}/>{t.newEvent}</button>}{section==='orders'&&<button className="a-secondary" onClick={()=>exportCSV(data,locale,t)}><ArrowDownToLine size={17}/>{t.export}</button>}{section==='staff'&&canManageExtras&&<button className="a-primary" onClick={openStaff}><Plus size={19}/>{t.addStaff}</button>}</div></div>
    <div className="a-demo-note"><CircleAlert size={17}/><span>{organizer?(ar?'تدير فعالياتك فقط، ويمكنك نشرها وتأكيد استرجاع مبالغ تذاكرها.':'Vous gérez uniquement vos événements, avec publication et confirmation de leurs remboursements.'):t.demoText+' '+t.localOnly}</span></div>
    {notice&&<div role="status" className="a-notice"><span>{notice}</span><button className="a-icon-button" aria-label={t.close} onClick={()=>setNotice('')}><X size={16}/></button></div>}
    {section==='overview'&&<>
     {user.role==='admin'&&<TranslationUsage locale={locale}/>}
     <div className="a-metrics">{metricCards.map(({label,value,caption,icon:Icon,color})=><article className="a-metric" key={label}><div className="a-metric-top"><span>{label}</span><span className={'a-metric-icon '+color}><Icon size={21}/></span></div><strong>{value}</strong><small>{caption}</small></article>)}</div>
     {charts()}
     <section className="a-panel a-upcoming"><div className="a-panel-head"><h2>{t.upcoming}</h2><button className="a-text-button" onClick={()=>go('events')}>{t.seeAll}<ArrowRight size={16} className="a-direction"/></button></div><div className="a-event-grid">{data.events.filter(e=>e.status==='published'&&e.date>=data.today).slice(0,3).map(e=><article className="a-event-card" key={e.id}><div className="a-event-image"><Image src={e.image} alt="" fill sizes="(max-width: 750px) 90vw, 28vw" style={{objectFit:'cover'}}/><span>{categoryLabel(e,locale)}</span></div><div className="a-event-info"><span className="a-event-date">{formatDate(e.date,locale)}</span><h3>{e.title[locale]}</h3><div className="a-progress-label"><span>{t.sold}</span><strong dir="ltr">{sold(data,e.id)} / {e.capacity}</strong></div><div className="a-progress"><i style={{width:Math.min(100,sold(data,e.id)/e.capacity*100)+'%'}}/></div><button className="a-text-button" onClick={()=>openEvent(e)}><Pencil size={14}/>{t.edit}</button></div></article>)}</div>{!data.events.some(e=>e.status==='published'&&e.date>=data.today)&&<p className="a-empty">{t.empty}</p>}</section>
     <section className="a-panel a-data-panel"><div className="a-panel-head"><h2>{t.recent}</h2><button className="a-text-button" onClick={()=>go('orders')}>{t.seeAll}<ArrowRight size={16} className="a-direction"/></button></div>{ordersTable(recent.slice(0,5))}</section>
    </>}
    {section==='privateEvents'&&(user.role==='admin'||user.role==='manager')&&<PrivateEvents locale={locale}/>}
    {section==='organizerProfiles'&&canManageExtras&&<OrganizerProfileManager locale={locale} admin={user.role==='admin'}/>}
    {section==='seating'&&canManageExtras&&<SeatingPanel key={seatingEvent} events={data.events} today={data.today} initialId={seatingEvent} locale={locale} refresh={refresh} onEditEvent={openEvent}/>}
    {section==='finance'&&financeAccess(user.role)&&<FinancePanel locale={locale} admin={user.role==='admin'}/>}
    {section==='security'&&user.role==='admin'&&<SecurityPanel locale={locale}/>}
    {section==='refunds'&&canManageExtras&&<RefundManager key={refundTarget?JSON.stringify(refundTarget):'refunds-menu'} initialTarget={refundTarget} canConfirm={canManageExtras} locale={locale} data={data} mutate={mutate} busy={busy}/>}
    {section==='eventCategories'&&user.role==='admin'&&<EventCategoryManager locale={locale} catalog={data.eventCategories??[]} events={data.events} mutate={mutate} busy={busy}/>}
    {section==='promos'&&canManageExtras&&<PromoManager eventRequired={organizer} locale={locale} data={data} mutate={mutate} busy={busy}/>}
    {section==='events'&&<section className="a-panel a-data-panel">{toolbar(['published','draft','archived'].map(value=>({value,label:t[value as EventStatus]})))}<Table headers={[t.event,t.date,t.city,t.price,t.sold,t.status,t.action]}>{filteredEvents.map(e=><tr key={e.id}><td><div className="a-event-row"><div className="a-thumb"><Image src={e.image} fill alt="" sizes="52px" style={{objectFit:'cover'}}/></div><div><strong>{e.title[locale]}</strong><small>{categoryLabel(e,locale)}{e.organizer_name&&' · '+e.organizer_name}{e.is_featured&&(ar?" · مميزة":" · À la une")}</small></div></div></td><td>{formatDate(e.date,locale)}</td><td>{e.city[locale]}</td><td>{money(e.price,locale)}</td><td>{sold(data,e.id)} / {e.capacity}</td><td><StatusPill status={e.status} t={t}/></td><td><div className="a-row-actions">{canManageExtras&&e.status!=='published'&&<button type="button" disabled={busy} className="a-small-action" onClick={()=>{if(window.confirm(ar?'نشر هذه الفعالية؟':'Publier cet événement ?'))void action('admin/events/'+e.id+'/status','PATCH',{status:'published'});}}>{ar?'نشر':'Publier'}</button>}{canManageExtras&&e.date>=data.today&&<button className="a-small-action" onClick={()=>{setSeatingEvent(e.id);go('seating');}}>{ar?'المقاعد':'Places'}</button>}<button className="a-icon-button" title={t.edit} aria-label={t.edit+' '+e.title[locale]} onClick={()=>openEvent(e)}><Pencil size={16}/></button><button className="a-icon-button" title={e.status==='archived'?t.restore:t.archive} aria-label={(e.status==='archived'?t.restore:t.archive)+' '+e.title[locale]} onClick={()=>archiveEvent(e)}>{e.status==='archived'?<RotateCcw size={16}/>:<Archive size={16}/>}</button></div></td></tr>)}{!filteredEvents.length&&<Empty t={t} cols={7}/>}</Table></section>}
    {section==='orders'&&<section className="a-panel a-data-panel">{toolbar([...['paid','pending','cancelled'].map(value=>({value,label:t[value as AdminOrder['status']]})),{value:'refunds',label:t.refunds}])}{ordersTable(filteredOrders,true)}</section>}
    {section==='tickets'&&<section className="a-panel a-data-panel">{toolbar([{value:'ready',label:t.ticketReady},{value:'used',label:t.ticketUsed}])}{ticketTable(filteredTickets)}</section>}
    {section==='customers'&&<section className="a-panel a-data-panel">{toolbar()}<Table headers={[t.name,t.email,t.orders,t.totalPaid]}>{clients.map(c=><tr key={c.email}><td><div className="a-person"><span className="a-avatar small">{c.name[0]}</span>{c.name}</div></td><td>{c.email}</td><td>{c.orders}</td><td className="a-strong">{money(c.paid,locale)}</td></tr>)}{!clients.length&&<Empty t={t} cols={4}/>}</Table></section>}
    {section==='staff'&&canManageExtras&&<section className="a-panel a-data-panel">{toolbar()}<Table headers={[t.name,t.email,t.role,t.status,t.action]}>{data.staff.filter(x=>matches(query,x.name,x.email,roleLabel(x.role))).map(x=><tr key={x.id}><td><div className="a-person"><span className="a-avatar small">{x.name[0]}</span>{x.name}</div></td><td>{x.email}</td><td>{roleLabel(x.role)}{x.eventId&&<small className="a-order-category">{eventTitle(x.eventId)}</small>}</td><td><span className={'a-status '+(x.active?'paid':'archived')}><i/>{x.active?t.active:t.inactive}</span>{!x.accountReady&&<small className="a-muted"> {ar?'بدون حساب':'Compte à configurer'}</small>}</td><td><div className="a-row-actions"><button className="a-small-action" disabled={busy} onClick={()=>{setStaffEdit(x);setFormError('');setModal('password');dialog.current?.showModal();}}>{x.accountReady?(ar?'كلمة مرور جديدة':'Réinitialiser le mot de passe'):(ar?'إنشاء حساب':'Créer le compte')}</button><button className="a-small-action" disabled={busy} onClick={()=>void action('admin/staff/'+x.id,'PATCH',{active:!x.active})}>{x.active?t.deactivate:t.activate}</button></div></td></tr>)}{!data.staff.filter(x=>matches(query,x.name,x.email,roleLabel(x.role))).length&&<Empty t={t} cols={5}/>}</Table></section>}
    {section==='scanner'&&<><section className="a-panel a-scanner"><span className="a-scan-icon"><QrCode size={58}/></span><h2>{t.scanTitle}</h2><p>{t.scanText}</p><form className="a-scan-form" onSubmit={runScan}><label>{t.code}<input required placeholder="Code / رمز" dir="ltr" value={scanCode} onChange={e=>{setScanCode(e.target.value);setScanResult(null);setScanCustomer('');setScanTime('');}}/></label><button className="a-primary" type="submit" disabled={busy}><ScanLine size={20}/>{t.scan}</button></form>{!camera&&<button type="button" className="a-secondary" disabled={busy} onClick={()=>{setScanResult(null);setCamera(true);}}><Camera size={19}/>{ar?'مسح رمز QR بالكاميرا':'Scanner un QR code'}</button>}{camera&&<QrCamera locale={locale} onClose={()=>setCamera(false)} onCode={code=>void verifyCode(code)}/>}<div aria-live="polite">{scanResult&&<div role="status" className={'a-scan-result '+scanResult}>{scanResult==='valid'?<Check size={24}/>:<CircleAlert size={24}/>}<div><strong>{t[scanResult]}</strong>{scanResult==='valid'&&scanSeat&&<p>{ar?'المقعد':'Place'} : <bdi>{scanSeat}</bdi></p>}{scanCustomer&&<p>{scanCustomer}{scanTime?' · '+dateTime(scanTime):''}</p>}</div></div>}</div></section><section className="a-panel a-data-panel"><div className="a-panel-head"><h2>{t.checkinHistory}</h2></div>{ticketTable(currentTickets.filter(x=>x.used),true)}</section></>}
    {section==='reports'&&<>{charts()}<section className="a-panel a-data-panel"><div className="a-panel-head"><div><h2>{t.eventSales}</h2><p>{t.salesDesc}</p></div><button className="a-secondary" onClick={()=>exportCSV(data,locale,t)}><ArrowDownToLine size={17}/>{t.export}</button></div><Table headers={[t.event,t.sold,t.capacity,t.revenue]}>{data.events.map(e=><tr key={e.id}><td>{e.title[locale]}</td><td>{sold(data,e.id)}</td><td>{e.capacity}</td><td>{money(paidOrders(data).filter(o=>o.eventId===e.id).reduce((a,o)=>a+total(o),0),locale)}</td></tr>)}</Table></section></>}
   </main>
   <footer className="a-footer">TIXORA · {t.demo}</footer>
  </div>
  <dialog ref={dialog} className="a-dialog" onClose={()=>setModal(null)} onCancel={e=>{if(eventSaveLock.current)e.preventDefault();}} onClick={e=>{if(e.target===dialog.current&&!eventSaveLock.current)closeModal();}}>
   {modal==='event'&&<form key={eventEdit?.id??'new'} onSubmit={saveEvent} className="a-dialog-body"><div className="a-dialog-head"><h2>{eventEdit?t.editEvent:t.newEvent}</h2><button type="button" className="a-icon-button" aria-label={t.close} disabled={imageProgress!==null||busy} onClick={closeModal}><X size={21}/></button></div><div className="a-form-grid">
    <label>{ar?"اللغة الأصلية":"Langue source"}<select name="sourceLocale" defaultValue={locale}><option value="fr">Français</option><option value="ar">العربية</option></select><small>{ar?"يمكن ترك ترجمة الاسم والوصف فارغة.":"Laissez la traduction vide pour la générer automatiquement."}</small></label><label>{t.titleFr}<input name="titleFr" maxLength={100} defaultValue={eventEdit?.title.fr}/></label><label>{t.titleAr}<input name="titleAr" dir="rtl" maxLength={100} defaultValue={eventEdit?.title.ar}/></label>
    <label>{t.cityFr}<input name="cityFr" defaultValue={eventEdit?.city.fr}/></label><label>{t.cityAr}<input name="cityAr" dir="rtl" defaultValue={eventEdit?.city.ar}/></label>
    <label>{t.venueFr}<input name="venueFr" defaultValue={eventEdit?.venue.fr}/></label><label>{t.venueAr}<input name="venueAr" dir="rtl" defaultValue={eventEdit?.venue.ar}/></label>
    <label>{t.date}<input name="date" required type="date" defaultValue={eventEdit?.date}/></label><label>{t.category}<select name="category" required defaultValue={eventEdit?.category??''}><option value="" disabled>{ar?'اختر تصنيفاً':'Choisir une catégorie'}</option>{editableCategories(data.eventCategories??[],eventEdit?.category).map(c=><option key={c.id} value={c.id}>{c[locale]}{!c.active?(ar?' (مؤرشف)':' (archivée)'):''}</option>)}</select></label>
    <label>{t.price} (MAD)<input name="price" type="number" min="0" max="1000000" step=".01" required defaultValue={eventEdit?.price??0}/></label><label>{t.capacity}<input name="capacity" type="number" min={eventEdit?Math.max(1,data.orders.filter(o=>o.eventId===eventEdit.id&&o.status!=='cancelled').reduce((n,o)=>n+activeQuantity(o),0)):1} max="1000000" required value={eventCapacity} onChange={e=>setEventCapacity(e.target.value)}/></label>
    <label>{t.descFr}<textarea name="descFr" defaultValue={eventEdit?.description.fr}/></label><label>{t.descAr}<textarea name="descAr" dir="rtl" defaultValue={eventEdit?.description.ar}/></label>
    <ImageUploadField name="cover" label={ar?'صورة الغلاف (JPG / PNG / WebP)':'Couverture JPG / PNG / WebP (8 Mio avant compression)'} current={eventEdit?.image} disabled={busy||imageProgress!==null} locale={locale}/>
    <label>{ar?'الوقت':'Heure de début'}<input name="time" type="time" defaultValue={eventEdit?.ticket_details?.time}/></label>
    <label>{ar?'العنوان':'Adresse'}<input name="address" maxLength={180} defaultValue={eventEdit?.ticket_details?.address}/></label>
    <label>{ar?'المنظم':'Organisateur'}<input name="organizer" maxLength={100} defaultValue={eventEdit?.ticket_details?.organizer}/></label>
    <label>{ar?'تعليمات بالفرنسية':'Consignes (FR)'}<textarea name="rulesFr" maxLength={320} defaultValue={eventEdit?.ticket_details?.instructions?.fr}/></label>
    <label>{ar?'تعليمات بالعربية':'Consignes (AR)'}<textarea name="rulesAr" maxLength={320} dir="rtl" defaultValue={eventEdit?.ticket_details?.instructions?.ar}/></label>
    <section className="a-category-editor">
      <div className="a-category-editor-heading"><div><h3>{ar?'أنواع التذاكر':'Catégories de billets'}</h3><p>{ar?'حدد السعر والسعة لكل نوع.':'Définissez le prix et le nombre de places de chaque tarif.'}</p></div><button type="button" className="a-secondary" disabled={categoryRows.length>=8} onClick={()=>{const id='new-'+String(++categorySequence.current);setCategoryRows(rows=>[...rows,{id,fr:'',ar:'',price:'',capacity:''}]);}}><Plus size={16}/>{ar?'إضافة نوع':'Ajouter un tarif'}</button></div>
      <label className="a-category-mode"><input type="checkbox" checked={independent} onChange={e=>setIndependent(e.target.checked)}/>{ar?'سعة مستقلة لكل نوع':'Capacité indépendante par tarif'}</label>
      {!independent&&<p>{ar?'جميع الأنواع تتشارك السعة الإجمالية.':'Tous les tarifs partagent la capacité totale (mode historique).'}</p>}
      {categoryRows.map((c,i)=>{
        const allocated=eventEdit?data.orders.filter(o=>o.eventId===eventEdit.id&&o.status!=='cancelled'&&o.ticketCategory?.id===c.id).reduce((n,o)=>n+activeQuantity(o),0):0;
        const update=(key:'fr'|'ar'|'price'|'capacity',value:string)=>setCategoryRows(rows=>rows.map(row=>row.id===c.id?{...row,[key]:value}:row));
        return <div className="a-category-row" key={c.id}><div className="a-category-row-heading"><strong>{c.fr|| (ar?'نوع '+(i+1):'Tarif '+(i+1))}</strong><small>{allocated} {ar?'محجوز':'réservées'}</small><button type="button" className="a-icon-button" aria-label={ar?'حذف النوع':'Supprimer le tarif'} disabled={allocated>0} onClick={()=>setCategoryRows(rows=>rows.filter(row=>row.id!==c.id))}><X size={16}/></button></div>
          <div className="a-category-fields"><label>FR<input maxLength={40} value={c.fr} onChange={e=>update('fr',e.target.value)} placeholder="Standard"/></label><label>AR<input dir="rtl" maxLength={40} value={c.ar} onChange={e=>update('ar',e.target.value)} placeholder="عادي"/></label><label>{ar?'السعر':'Prix (MAD)'}<input required type="number" min="0" max="1000000" step=".01" value={c.price} onChange={e=>update('price',e.target.value)}/></label>{independent&&<label>{ar?'السعة':'Capacité'}<input required type="number" min={Math.max(1,allocated)} max="1000000" step="1" value={c.capacity} onChange={e=>update('capacity',e.target.value)}/></label>}</div></div>;
      })}
      {independent&&categoryRows.length>0&&<div className="a-category-total"><span>{ar?'مجموع سعات الأنواع':'Total des capacités'}</span><strong className={categoryRows.reduce((n,c)=>n+Number(c.capacity),0)===Number(eventCapacity)?'a-category-ok':'a-category-warning'}>{categoryRows.reduce((n,c)=>n+Number(c.capacity),0)} / {eventCapacity}</strong></div>}
      {!categoryRows.length&&<p>{ar?'بدون أنواع، يتم استخدام سعر وسعة الفعالية.':'Sans tarifs personnalisés, le prix et la capacité de l’événement sont utilisés.'}</p>}
    </section>
    <label>{ar?'مهلة الإلغاء':'Délai d’annulation client'}<select name="cancelHours" defaultValue={eventEdit?.cancel_hours??48}>{[24,48,72,168,-1].map(h=><option key={h} value={h}>{h===-1?(ar?'غير قابل للاسترجاع الاختياري':'Non remboursable (annulation volontaire)'):h+' h'}</option>)}</select></label>
   <label className="a-category-mode"><input type="checkbox" name="allowPartial" defaultChecked={eventEdit?.allow_partial_refunds??true}/>{ar?'السماح بالإلغاء الجزئي':'Autoriser l’annulation partielle'}</label>
   {!organizer&&<label className="a-category-mode"><input type="checkbox" name="featured" defaultChecked={eventEdit?.is_featured??false}/>{ar?'إبراز الفعالية في الصفحة الرئيسية':'Mettre à la une sur la page d’accueil'}</label>}
   <p className="a-muted">{ar?'تظهر أول 6 فعاليات مختارة ومنشورة حسب التاريخ.':'Les 6 premiers événements sélectionnés, publiés et à venir apparaissent dans le carousel (par date).'}</p>
   <label>{t.status}<select name="status" defaultValue={eventEdit?.status??'draft'}>{statusChoices.map(x=><option key={x} value={x}>{t[x]}</option>)}</select></label>
   </div><UploadProgress value={imageProgress} locale={locale}/>{formError&&<p role="alert" className="a-form-error">{formError}</p>}<div className="a-dialog-actions"><button type="button" className="a-secondary" disabled={imageProgress!==null||busy} onClick={closeModal}>{t.cancel}</button><button className="a-primary" type="submit" disabled={busy||imageProgress!==null}><Check size={17}/>{t.save}</button></div></form>}
   {modal==='ticket'&&ticketDoc&&<div className="a-dialog-body"><div className="a-dialog-head"><h2>{ar?'التذكرة':'Votre billet'}</h2><button type="button" className="a-icon-button" aria-label={t.close} onClick={closeModal}><X size={21}/></button></div>{data.events.find(e=>e.id===ticketDoc.order.eventId)&&<TicketDocument key={ticketDoc.code} ticket={ticketDoc} event={data.events.find(e=>e.id===ticketDoc.order.eventId)!} locale={locale}/>}{canManageExtras&&refundableTickets(data,ticketDoc.order.id).some(t=>t.code===ticketDoc.code)&&<button type="button" className="a-secondary" disabled={busy} onClick={()=>openRefund(ticketDoc.order.id,ticketDoc.code)}><Undo2 size={18}/>{t.refunds}</button>}</div>}
   {modal==='staff'&&<form onSubmit={saveStaff} className="a-dialog-body"><div className="a-dialog-head"><h2>{t.addStaff}</h2><button className="a-icon-button" type="button" onClick={closeModal} aria-label={t.close}><X size={21}/></button></div><div className="a-form-grid"><label>{t.name}<input name="name" required/></label><label>{t.email}<input name="email" type="email" required/></label><label>{t.role}<select name="role" value={staffRole} onChange={e=>setStaffRole(e.target.value as Staff['role'])}><option value="scanner">{t.scannerRole}</option>{!organizer&&<><option value="manager">{t.manager}</option><option value="organizer">{roleLabel('organizer')}</option></>}</select></label>{staffRole==='scanner'&&<label>{ar?'الفعالية المخصصة':'Événement autorisé'}<select name="eventId" required={organizer} defaultValue=""><option value="">{organizer?(ar?'اختر فعالية':'Sélectionner un événement'):(ar?'جميع الفعاليات':'Tous les événements')}</option>{data.events.map(e=><option key={e.id} value={e.id}>{e.title[locale]}</option>)}</select></label>}<label>{ar?'كلمة المرور (12 حرفاً على الأقل)':'Mot de passe (12 caractères minimum)'}<input name="password" type="password" minLength={12} maxLength={72} autoComplete="new-password" required/></label></div>{formError&&<p role="alert" className="a-form-error">{formError}</p>}<div className="a-dialog-actions"><button className="a-secondary" type="button" onClick={closeModal}>{t.cancel}</button><button className="a-primary" type="submit" disabled={busy}>{t.save}</button></div></form>}
   {modal==='password'&&staffEdit&&<form onSubmit={savePassword} className="a-dialog-body"><div className="a-dialog-head"><h2>{staffEdit.accountReady?(ar?'كلمة مرور جديدة':'Nouveau mot de passe'):(ar?'إنشاء حساب':'Créer le compte')}</h2><button type="button" className="a-icon-button" onClick={closeModal} aria-label={t.close}><X size={21}/></button></div><p>{staffEdit.name} · {staffEdit.email}</p><div className="a-form-grid"><label>{ar?'كلمة المرور (12 حرفاً على الأقل)':'Mot de passe (12 caractères minimum)'}<input type="password" name="password" required minLength={12} maxLength={72} autoComplete="new-password"/></label></div>{formError&&<p role="alert" className="a-form-error">{formError}</p>}<div className="a-dialog-actions"><button type="button" className="a-secondary" onClick={closeModal}>{t.cancel}</button><button className="a-primary" disabled={busy}>{t.save}</button></div></form>}
  </dialog>
 </div>
}
