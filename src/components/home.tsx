'use client';
import Image from 'next/image';
import Link from 'next/link';
import {PwaInstall} from './pwa';
import SeatPicker from './seat-map';
import OrganizerLink from './organizer-identity';
import BrandLogo from '@/components/brand-logo';
import EventAvailability from '@/components/event-availability';
import FeaturedHero from '@/components/featured-hero';
import EventShare from '@/components/event-share';
import EventCalendar from '@/components/event-calendar';
import {parseFavorites,readFavoritesSnapshot,serverFavoritesSnapshot,subscribeFavorites,toggleFavorite} from '@/lib/event-favorites';
import {sharedEventId} from '@/lib/event-share';
import { availability, categoryAvailability } from '@/lib/availability';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import { ArrowUpRight, CalendarDays, Check, Heart, Share2, House, ChevronDown, Globe2, MapPin, Menu, Music2, Mic2, BriefcaseBusiness, Palette, BookOpen, Image as ImageIcon, Search, Ticket, X, ShieldCheck, Smartphone } from 'lucide-react';
import { categoryLabel, activeCategories, effectiveCategory, formatDate, type Category, type EventCategory, type PublicEvent, type Locale } from '@/lib/events';

import {usePublicTranslation,rtlLanguage} from '@/lib/public-translation';
import {fetchTicketPdf,pdfErrorText,saveTicketPdf} from '@/lib/ticket-pdf';
import { api } from '@/lib/api';
import {useCurrency} from '@/lib/use-currency';
import {isCurrency} from '@/lib/currency';
import {cancellationText} from '@/lib/refunds';
import {normalizePromo,promoKey,type PromoQuote} from '@/lib/promo';

const translations = {
  fr: {
    navEvents:'Événements', navCategories:'Catégories', discover:'Découvrir les événements',
    heroLabel:'LA BILLETTERIE TIXORA', heroFirst:'Des moments.', heroSecond:'Des émotions.', heroThird:'Des souvenirs.',
    heroText:'Concerts, festivals, conférences et découvertes culturelles. Retrouvez ici les événements que nous organisons, et réservez votre place.',
    next:'À découvrir', heroEvent:'La musique nous rassemble.', heroLocation:'Casablanca, Maroc',
    search:'Rechercher un événement', city:'Toutes les villes', category:'Tous les événements', button:'Rechercher', featured:'À ne pas manquer',
    featuredDesc:'Découvrez notre programmation et choisissez votre prochaine expérience.', results:'événement(s)', noEvents:'Aucun événement ne correspond à votre recherche.',
    clear:'Réinitialiser les filtres', from:'À partir de', details:'Voir les détails', date:'Date', location:'Lieu', price:'Prix indicatif', close:'Fermer',
    demo:'Programme de démonstration · Les événements, prix et lieux sont fictifs.', demoBooking:'La billetterie sera disponible après la connexion à notre API. Aucun achat n’est effectué.',
    categoryHeading:'Trouvez votre univers', all:'Tout voir', howTitle:'Votre prochaine sortie en 3 étapes', steps:['Choisissez votre événement','Réservez votre billet','Présentez votre billet'], stepsText:['Explorez notre programmation et trouvez votre moment.','Réservation en espèces à l’entrée. Le paiement en ligne sera ajouté ultérieurement.','Votre billet numérique sera vérifié à l’entrée.'],
    official:'Billetterie officielle', footer:'Des expériences à vivre, des souvenirs à garder.', currency:'MAD', lang:'Changer de langue', menu:'Ouvrir le menu', imageAlt:'Public lors d’un concert en plein air',
  },
  ar: {
    navEvents:'الفعاليات', navCategories:'التصنيفات', discover:'اكتشف الفعاليات',
    heroLabel:'منصة تذاكر تيكسورا', heroFirst:'لحظات.', heroSecond:'مشاعر.', heroThird:'ذكريات.',
    heroText:'حفلات موسيقية ومهرجانات ومؤتمرات وتجارب ثقافية. اكتشف الفعاليات التي ننظمها واحجز مكانك.',
    next:'اكتشف المزيد', heroEvent:'الموسيقى تجمعنا.', heroLocation:'الدار البيضاء، المغرب',
    search:'ابحث عن فعالية', city:'جميع المدن', category:'جميع الفعاليات', button:'بحث', featured:'فعاليات لا تفوّت',
    featuredDesc:'اكتشف برنامجنا واختر تجربتك القادمة.', results:'فعالية', noEvents:'لا توجد فعاليات تطابق بحثك.',
    clear:'إعادة ضبط البحث', from:'ابتداءً من', details:'عرض التفاصيل', date:'التاريخ', location:'المكان', price:'السعر التقريبي', close:'إغلاق',
    demo:'برنامج تجريبي · الفعاليات والأسعار والأماكن افتراضية.', demoBooking:'سيتم تفعيل الحجز بعد ربط المنصة بالخادم. لا تتم أي عملية شراء حالياً.',
    categoryHeading:'اختر ما يناسب شغفك', all:'عرض الكل', howTitle:'تجربتك القادمة في ثلاث خطوات', steps:['اختر فعاليتك','احجز تذكرتك','قدّم تذكرتك'], stepsText:['تصفح برنامجنا واختر اللحظة التي تناسبك.','الحجز نقداً عند الدخول. الأداء الإلكتروني غير مفعل حالياً.','سيتم التحقق من تذكرتك الرقمية عند الدخول.'],
    official:'منصة التذاكر الرسمية', footer:'تجارب نعيشها وذكريات نحتفظ بها.', currency:'درهم', lang:'تغيير اللغة', menu:'فتح القائمة', imageAlt:'جمهور حفل موسيقي في الهواء الطلق',
  }
};
const categoryIcons = {music:Music2,festival:Mic2,business:BriefcaseBusiness,art:Palette,sport:Ticket,workshop:BookOpen,exhibition:ImageIcon,other:CalendarDays};
const stepsIcons = [Search,Ticket,Smartphone];
const norm = (s:string) => s.toLocaleLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'');
export default function Home({locale}:{locale:Locale}) {
  const {languages,target,extra,tx,selectLanguage,pending,failed}=usePublicTranslation(locale);
  const ar=locale==='ar';
  const currency=useCurrency(target);
  const t=useMemo(()=>Object.fromEntries(Object.entries(translations[locale]).map(([k,v])=>[k,k==='currency'?v: Array.isArray(v)?v.map(tx):tx(v)])) as typeof translations.fr,[locale,tx]);
  const tr=(fr:string,a:string)=>ar?a:tx(fr);
  const [events,setEvents]=useState<PublicEvent[]>([]);
  const favoritesSnapshot=useSyncExternalStore(subscribeFavorites,readFavoritesSnapshot,serverFavoritesSnapshot);
  const favorites=useMemo(()=>new Set(parseFavorites(favoritesSnapshot)),[favoritesSnapshot]);
  const [favoritesOnly,setFavoritesOnly]=useState(false);
  const [sharedUnavailable,setSharedUnavailable]=useState(false);
  const [shareOpen,setShareOpen]=useState(false);
  const sharedHandled=useRef(false);
  const [catalog,setCatalog]=useState<EventCategory[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [booking,setBooking]=useState<{reference:string;amount:number;status?:string;downloadToken?:string;promoCode?:string|null;discount?:number;seatLabels?:string[]|null;seatHoldExpiresAt?:string|null}|null>(null);
  const [bookingError,setBookingError]=useState('');
  const [guestPdf,setGuestPdf]=useState<{reference:string;url:string}|null>(null);
  const [guestPdfBusy,setGuestPdfBusy]=useState(false);
  const guestPdfLock=useRef(false);
  useEffect(()=>()=>{if(guestPdf)URL.revokeObjectURL(guestPdf.url);},[guestPdf]);
  const [bookingBusy,setBookingBusy]=useState(false);
  const requestVersion=useRef(0);
  const [fresh,setFresh]=useState(false);
  const [quantity,setQuantity]=useState('1');
  const [seatIds,setSeatIds]=useState<string[]>([]);
  const [selectedCategory,setSelectedCategory]=useState('');
  const bookingLock=useRef(false);
  const [promoCode,setPromoCode]=useState('');
  const [promoQuote,setPromoQuote]=useState<{key:string;quote:PromoQuote}|null>(null);
  const [promoError,setPromoError]=useState('');
  const [promoBusy,setPromoBusy]=useState(false);
  const promoSequence=useRef(0);
  const resetPromo=useCallback((clearCode=false)=>{
    promoSequence.current++;setPromoQuote(null);setPromoError('');setPromoBusy(false);if(clearCode)setPromoCode('');
  },[]);
  async function applyPromo(){
    if(!selected||!canReserve||!normalizePromo(promoCode)||promoBusy||bookingLock.current)return;
    const sequence=++promoSequence.current;setPromoBusy(true);setPromoQuote(null);setPromoError('');
    try{
      const quote=await api<PromoQuote>('promo/quote','POST',{eventId:selected.id,categoryId:selectedCategory||null,quantity:qty,promoCode:normalizePromo(promoCode)});
      if(sequence!==promoSequence.current)return;
      setPromoQuote({key:currentPromoKey,quote});
    }catch(e){
      if(sequence!==promoSequence.current)return;
      setPromoError((e as Error & {status?:number}).status===422?(tr('Code non valide ou indisponible pour cette réservation.','الرمز غير صالح أو غير متاح لهذا الحجز.')):(tr('Vérification impossible. Réessayez.','تعذر التحقق من الرمز. حاول مجدداً.')));
    }finally{if(sequence===promoSequence.current)setPromoBusy(false);}
  }
  const load=useCallback(async (initial=false)=>{
    const version=++requestVersion.current;
    if(initial)setLoading(true);
    try{
      const [data,categoryData]=await Promise.all([api<PublicEvent[]>('events'),api<EventCategory[]>('event-categories')]);
      if(version!==requestVersion.current)return;
      if(!Array.isArray(data)||!Array.isArray(categoryData))throw Error('Invalid events response');
      setCatalog(categoryData);setEvents(data);setFresh(true);setError('');
    }catch(e){
      if(version!==requestVersion.current)return;
      setFresh(false);setError((e as Error).message);
    }finally{if(version===requestVersion.current)setLoading(false);}
  },[]);
  useEffect(()=>{
    const initial=window.setTimeout(()=>void load(),0);
    const requests=requestVersion;
    const refresh=()=>{if(document.visibilityState==='visible')void load();};
    const interval=window.setInterval(refresh,15000);
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('focus',refresh);
    return()=>{requests.current++;window.clearTimeout(initial);window.clearInterval(interval);document.removeEventListener('visibilitychange',refresh);window.removeEventListener('focus',refresh);};
  },[load]);
  async function sendReservation(payload:Record<string,unknown>){
    if(bookingLock.current)return;
    bookingLock.current=true;setBookingBusy(true);setBookingError('');
    try{
      setBooking(await api<{reference:string;amount:number;status?:string;downloadToken?:string;promoCode?:string|null;discount?:number;seatLabels?:string[]|null;seatHoldExpiresAt?:string|null}>('orders','POST',payload));
    }catch(e){
      const err=e as Error & {status?:number};
      // An interrupted response may have committed an order. Inform without blocking a later booking.
      if(!err.status||err.status>=500||err.status===429){
        setBookingError(tr('Confirmation indisponible. Consultez Mes billets pour vérifier si votre réservation a été enregistrée.','تعذر التأكيد. تحقق من تذاكري لمعرفة ما إذا تم تسجيل حجزك.'));
      }else{
        if(normalizePromo(promoCode)&&(err.message==='PROMO_UNAVAILABLE'||err.message==='PROMO_PRICE_CHANGED')){
          resetPromo();setPromoError(tr('La réduction a changé ou n’est plus disponible. Vérifiez à nouveau le code.','تغير التخفيض. تحقق من الرمز مرة أخرى.'));
        }else setBookingError(err.status===409?(tr('La disponibilité a changé. Vérifiez le nombre de places et réessayez.','تغير توفر الأماكن. تحقق من العدد المتاح وحاول مجدداً.')):err.message);
      }
    }finally{
      setFresh(false);void load();
      bookingLock.current=false;setBookingBusy(false);
    }
  }
  async function reserve(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!selected||bookingLock.current||!canReserve||!seatsReady||promoBusy||(normalizePromo(promoCode)&&!appliedQuote))return;
    const f=new FormData(e.currentTarget);
    const requestId=Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
    const payload={eventId:selected.id,customer:f.get('customer'),email:f.get('email'),quantity:Number(quantity),locale,categoryId:selectedCategory||null,...(selected.seating_mode==='choice'?{seatIds}:{}),...(appliedQuote?{promoCode:appliedQuote.code,expectedTotalCents:appliedQuote.totalCents}:{}),requestId};
    await sendReservation(payload);
  }

  async function downloadReservation(){if(!booking?.downloadToken||guestPdfLock.current)return;guestPdfLock.current=true;setGuestPdfBusy(true);setBookingError('');try{const blob=await fetchTicketPdf('/api/orders/'+booking.reference+'/pdf',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:booking.downloadToken})});const url=saveTicketPdf(blob,'TIXORA-billets.pdf');setGuestPdf({reference:booking.reference,url});}catch(e){setBookingError(pdfErrorText(e,locale));}finally{guestPdfLock.current=false;setGuestPdfBusy(false);}}

  const [query,setQuery] = useState('');
  const [city,setCity] = useState('');
  const [category,setCategory] = useState<Category|'all'>('all');
  const [menu,setMenu] = useState(false);
  const [selectedSnapshot,setSelected] = useState<PublicEvent|null>(null);
  const currentEvent=events.find(e=>e.id===selectedSnapshot?.id);
  const selected=currentEvent??selectedSnapshot;
  const selectedFresh=fresh&&Boolean(currentEvent);
  const selectedAvailability=categoryAvailability(currentEvent,selectedCategory,selectedFresh);
  const qty=Number(quantity);
  const seatsReady=selected?.seating_mode!=='choice'||seatIds.length===qty;
  const canReserve=selectedAvailability.max>0&&Number.isInteger(qty)&&qty>=1&&qty<=selectedAvailability.max;
  const unitPrice=selected?.ticket_categories?.find(c=>c.id===selectedCategory)?.price??selected?.price??0;
  const currentPromoKey=promoKey(selected?.id??'',selectedCategory,qty,promoCode,unitPrice);
  const appliedQuote=promoQuote?.key===currentPromoKey?promoQuote.quote:null;
  const displayMoney=currency.original;
  const displayEstimate=currency.format;
  const converted=currency.active!=='MAD';
  const minPrice=(event:PublicEvent)=>Math.round((event.ticket_categories?.length?Math.min(...event.ticket_categories.map(c=>c.price)):event.price)*100);
  const subtotal=Number.isInteger(qty)&&qty>0&&qty<=5?Math.round(unitPrice*100)*qty:0;
  const dialog = useRef<HTMLDialogElement>(null);
  const publicCategories=useMemo(()=>activeCategories(catalog),[catalog]);
  const currentCategory=effectiveCategory(category,catalog);
  const visible = useMemo(() => events.filter(e => (!favoritesOnly||favorites.has(e.id)) && (!city || e.city.fr===city) && (currentCategory==='all'||e.category===currentCategory) && norm([e.title.fr,e.title.ar,e.city.fr,e.city.ar,categoryLabel(e,'fr'),categoryLabel(e,'ar'),tx(e.title.fr),tx(categoryLabel(e,'fr'))].join(' ')).includes(norm(query.trim()))), [events,query,city,currentCategory,tx,favoritesOnly,favorites]);
  const reset = () => {setQuery('');setCity('');setCategory('all');};
  const favoriteCount=events.filter(e=>favorites.has(e.id)).length;
  const jump = () => document.getElementById('events')?.scrollIntoView({behavior:'smooth'});
  const choose = (c:Category|'all') => {setFavoritesOnly(false);setCategory(c);jump();};
  const showFavorites=()=>{reset();setFavoritesOnly(true);setMenu(false);jump();};
  const open = useCallback((e:PublicEvent) => { if(bookingLock.current)return;setShareOpen(false);setBooking(null);setGuestPdf(null);resetPromo(true);setBookingError('');setQuantity('1');setSeatIds([]);setSelectedCategory(e.ticket_categories?.find(c=>categoryAvailability(e,c.id,fresh).max>0)?.id??e.ticket_categories?.[0]?.id??'');setSelected(e);dialog.current?.showModal();},[fresh,resetPromo]);
  // A shared link may open only a currently public event, once, after a successful load.
  // Polling and closing the dialog cannot reopen it or reset an in-progress reservation.
  useEffect(()=>{
    if(!fresh||sharedHandled.current)return;
    const timer=window.setTimeout(()=>{
      if(sharedHandled.current)return;
      sharedHandled.current=true;
      const id=sharedEventId(window.location.search);
      if(!id||dialog.current?.open||bookingLock.current)return;
      const event=events.find(e=>e.id===id);
      if(event)open(event);else {setSharedUnavailable(true);document.getElementById('events')?.scrollIntoView({behavior:'auto'});}
    },0);
    return()=>window.clearTimeout(timer);
  },[fresh,events,open]);
  return (
    <div className="public-home" lang={target} dir={rtlLanguage(target)?'rtl':'ltr'}>
      <header className="site-header">
        <div className="container nav">
          <Link href={'/'+locale} className="brand" aria-label="TIXORA"><BrandLogo/></Link>
          <nav className="desktop-nav" aria-label={tr('Navigation','التنقل')}><a href="#events" onClick={()=>setFavoritesOnly(false)}><span>{t.navEvents}</span></a><a href="#categories"><span>{t.navCategories}</span></a><Link href={'/'+locale+'/organisateurs'}><span>{tr('Organisateurs','المنظمون')}</span></Link><button type="button" className="nav-favorites" onClick={showFavorites} aria-label={tr('Mes favoris','مفضلتي')}><Heart size={17}/><span>{tr('Mes favoris','مفضلتي')}</span></button></nav>
          <div className="nav-actions">
            <Link href={'/'+locale+'/account'} className="account-nav-link" aria-label={tr('Mes billets','تذاكري')}><Ticket size={19}/><span>{tr('Mes billets','تذاكري')}</span></Link>
            <label className="language tixora-language"><Globe2 size={17}/><select aria-label={t.lang} value={target} onChange={e=>selectLanguage(e.target.value)}>{languages.map(l=><option key={l.code} value={l.code}>{l.name}</option>)}</select></label>
            <label className="tixora-currency"><span className="sr-only">{tr('Devise d’affichage','عملة العرض')}</span><select aria-label={tr('Devise d’affichage','عملة العرض')} value={currency.preference} onChange={e=>{const value=e.target.value;if(value==='auto'||isCurrency(value))currency.select(value)}}><option value="auto">{tr('Auto','تلقائي')} · {currency.preference==='auto'?currency.active:tr('Pays','البلد')}</option>{currency.preference!=='auto'&&!currency.options.includes(currency.preference)&&<option value={currency.preference} disabled>{currency.preference} → MAD</option>}{currency.options.map(code=><option key={code} value={code}>{code}</option>)}</select></label>
          </div>
          <button type="button" className="icon-button mobile-toggle" aria-expanded={menu} aria-controls={menu?'public-mobile-nav':undefined} aria-label={menu?t.close:t.menu} onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
        </div>
        {menu&&<nav id="public-mobile-nav" className="mobile-nav container" aria-label={tr('Navigation','التنقل')}>{[['events',t.navEvents],['categories',t.navCategories]].map(([id,label])=><a key={id} href={'#'+id} onClick={()=>{setMenu(false);if(id==='events')setFavoritesOnly(false);}}>{label}</a>)}<Link href={'/'+locale+'/organisateurs'}>{tr('Organisateurs','المنظمون')}</Link><button type="button" className="nav-favorites" onClick={showFavorites}><Heart size={17}/>{tr('Mes favoris','مفضلتي')}</button></nav>}
      </header>
      {extra&&<p className="container translation-notice" role="status">{tx("Traduction automatique · Les conditions de réservation restent en français.")}{pending&&<span> · {failed?"Traduction indisponible — français":"Traduction en cours — français si nécessaire"}</span>}</p>}
      <div className="container currency-notice" role="status">{converted?<><span>{tr('Conversion indicative. Paiement en MAD.','تحويل تقريبي. الأداء بالدرهم المغربي.')}</span><span>{tr('Taux du','سعر الصرف بتاريخ')} <bdi>{currency.rate?.date}</bdi>{currency.stale?' · '+tr('Dernier taux disponible','آخر سعر متاح'):''}</span></>:currency.requested!=='MAD'?<span>{currency.loading?tr('Chargement des taux de change…','جاري تحميل أسعار الصرف…'):tr('Devise indisponible. Prix affichés en MAD.','العملة غير متاحة. الأسعار بالدرهم المغربي.')}</span>:null}</div>
      <main id="home-top">
        <section className="home-intro container">
          <FeaturedHero events={events} locale={locale} fresh={fresh} loading={loading} error={error} bookingOpen={Boolean(selected)} onOpen={open} translate={tx} language={target} formatPrice={displayEstimate}/>
          <form id="event-search" className="search-panel" onSubmit={e=>{e.preventDefault();setFavoritesOnly(false);jump();}}>
            <label className="search-field"><Search size={22}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t.search} aria-label={t.search}/></label>
            <label className="search-field select-field"><MapPin size={21}/><select value={city} aria-label={t.city} onChange={e=>setCity(e.target.value)}><option value="">{t.city}</option>{[...new Set(events.map(e=>e.city.fr))].map(c=><option key={c} value={c}>{events.find(e=>e.city.fr===c)?.city[locale]}</option>)}</select><ChevronDown size={15}/></label>
            <label className="search-field select-field"><CalendarDays size={21}/><select value={currentCategory} aria-label={t.category} onChange={e=>setCategory(e.target.value as Category|'all')}><option value="all">{t.category}</option>{publicCategories.map(c=><option key={c.id} value={c.id}>{tx(c[locale])}</option>)}</select><ChevronDown size={15}/></label>
            <button type="submit" className="btn search-btn">{t.button}<Search size={18}/></button>
          </form>
        </section>
        <div className="container"><PwaInstall locale={locale} translate={tx}/></div>
        <section className="container section" id="categories" hidden={!publicCategories.length}>
          <div className="section-heading"><h2>{t.categoryHeading}</h2><button className="text-link" onClick={()=>{reset();setFavoritesOnly(false);jump();}}>{t.all}<ArrowUpRight size={16} className="directional"/></button></div>
          <div className="category-grid">
            {publicCategories.map(c=>{const Icon=categoryIcons[c.icon]??CalendarDays;return <button key={c.id} onClick={()=>choose(c.id)} className={'category '+(currentCategory===c.id?'active':'')} aria-pressed={currentCategory===c.id}><span className={'category-icon '+c.color}><Icon size={24}/></span><span>{tx(c[locale])}</span><ArrowUpRight size={16} className="category-arrow directional"/></button>;})}
          </div>
        </section>
        <section className="container section events-section" id="events">
          <div className="section-heading event-heading"><div><h2>{favoritesOnly?tr('Mes favoris','مفضلتي'):t.featured}</h2><p>{favoritesOnly?tr('Enregistrés sur cet appareil.','محفوظة على هذا الجهاز.'):t.featuredDesc}</p></div><span className="result-count" role="status">{visible.length} {t.results}</span></div>
          <div className="event-view-tabs" aria-label={tr('Afficher les événements','عرض الفعاليات')}>
            <button type="button" className={'filter '+(!favoritesOnly?'selected':'')} aria-pressed={!favoritesOnly} onClick={()=>{reset();setFavoritesOnly(false);}}>{tr('Tous les événements','جميع الفعاليات')}</button>
            <button type="button" className={'filter '+(favoritesOnly?'selected':'')} aria-pressed={favoritesOnly} onClick={()=>{reset();setFavoritesOnly(true);}}><Heart size={16} fill={favoritesOnly?'currentColor':'none'}/>{tr('Mes favoris','مفضلتي')} <span className="favorite-count">{favoriteCount}</span></button>
          </div>
          {sharedUnavailable&&<div className="shared-event-notice" role="status"><span>{tr("Cet événement n’est plus disponible.","هذه الفعالية لم تعد متاحة.")}</span><button type="button" className="icon-button" aria-label={t.close} onClick={()=>setSharedUnavailable(false)}><X size={17}/></button></div>}
          <div className="filter-row">
            <button className={'filter '+(currentCategory==='all'?'selected':'')} aria-pressed={currentCategory==='all'} onClick={()=>setCategory('all')}>{t.category}</button>
            {publicCategories.map(c=><button key={c.id} className={'filter '+(currentCategory===c.id?'selected':'')} aria-pressed={currentCategory===c.id} onClick={()=>setCategory(c.id)}>{tx(c[locale])}</button>)}
            {(query||city||currentCategory!=='all')&&<button className="text-link reset" onClick={reset}><X size={14}/>{t.clear}</button>}
          </div>
          <div className="event-grid">
            {visible.map(e=><article className="event-card" key={e.id}>
              <button className="event-image" aria-label={tx(e.title[locale])} onClick={()=>open(e)}><Image src={e.image} alt="" fill sizes="(max-width: 520px) calc(100vw - 32px), (max-width: 850px) calc((100vw - 64px) / 2), (max-width: 1100px) calc((100vw - 92px) / 3), (max-width: 1360px) calc((100vw - 124px) / 3), 412px" className="cover"/><span className="event-tag">{tx(categoryLabel(e,locale))}</span></button>
              <div className="event-social-tools">
                <button type="button" className={'event-tool favorite-tool '+(favorites.has(e.id)?'is-favorite':'')} aria-pressed={favorites.has(e.id)} aria-label={(favorites.has(e.id)?tr('Retirer des favoris','إزالة من المفضلة'):tr('Ajouter aux favoris','إضافة إلى المفضلة'))+' — '+tx(e.title[locale])} title={favorites.has(e.id)?tr('Retirer des favoris','إزالة من المفضلة'):tr('Ajouter aux favoris','إضافة إلى المفضلة')} onClick={()=>toggleFavorite(e.id)}><Heart size={19} fill={favorites.has(e.id)?'currentColor':'none'}/></button>
                <button type="button" className="event-tool" onClick={()=>{if(!bookingLock.current){open(e);setShareOpen(true);}}} aria-label={tr('Partager cet événement','شارك هذه الفعالية')+' — '+tx(e.title[locale])} title={tr('Partager cet événement','شارك هذه الفعالية')}><Share2 size={18}/></button>
              </div>
              <div className="event-body"><div className="event-card-info"><span className="event-date"><CalendarDays size={15}/>{formatDate(e.date,locale,target)}</span><h3><Link href={'/'+locale+'/events/'+encodeURIComponent(e.id)+(locale==='fr'&&target!=='fr'&&target!=='ar'?'?lang='+encodeURIComponent(target):'')}>{tx(e.title[locale])}</Link></h3><span className="event-location"><MapPin size={15}/>{e.city[locale]}</span><EventAvailability event={e} locale={locale} fresh={fresh} translate={tx} language={target}/>{e.category_mode==='independent'&&<div className="category-stock-summary">{e.ticket_categories?.map(c=>{const a=categoryAvailability(e,c.id,fresh);return <div className={'category-stock-row availability-'+a.status} key={c.id}><span>{tx(c[locale])}</span><strong>{a.status==='unknown'?'—':a.remaining===0?(tr('Complet','نفدت')):`${a.remaining} ${tr('restantes','متبقية')}`}</strong></div>;})}</div>}</div><div className="event-bottom"><div><small>{t.from}</small><strong className="currency-amount"><bdi>{displayEstimate(minPrice(e))}</bdi></strong></div><button className={'card-arrow '+(availability(e,fresh).status==='sold-out'?'card-arrow-sold-out':'')} onClick={()=>open(e)} aria-label={t.details+' — '+tx(e.title[locale])}><ArrowUpRight size={21} className="directional"/></button></div><button className="btn event-reserve-cta" onClick={()=>open(e)} disabled={availability(e,fresh).max===0}>{availability(e,fresh).status==='sold-out'?(tr('Complet','نفدت التذاكر')):availability(e,fresh).status==='unknown'?(tr('Disponibilité à vérifier','التحقق من التوفر')):(tr('Réserver mon billet','احجز تذكرتك'))}</button></div>
            </article>)}
          </div>
          {loading?<div className="empty" role="status">{tr('Chargement…','جاري التحميل…')}</div>:error?<div className="empty" role="alert"><p>{error}</p><button className="btn" onClick={()=>void load(true)}>{tr('Réessayer','إعادة المحاولة')}</button></div>:visible.length===0&&<div className="empty">{favoritesOnly?<Heart size={32}/>:<Search size={32}/>}<p>{favoritesOnly&&favoriteCount===0?tr('Aucun favori disponible. Ajoutez des événements avec le cœur.','لا توجد مفضلات متاحة. أضف الفعاليات باستخدام القلب.'):t.noEvents}</p><button className="btn" onClick={()=>{reset();if(favoritesOnly&&favoriteCount===0)setFavoritesOnly(false);}}>{favoritesOnly&&favoriteCount===0?tr('Découvrir les événements','اكتشف الفعاليات'):t.clear}</button></div>}
        </section>
        <section id="how" className="container section how">
          <div className="how-inner"><h2>{t.howTitle}</h2><div className="steps">{t.steps.map((step,i)=>{const Icon=stepsIcons[i];return <div className="step" key={step}><span className="step-icon"><Icon size={24}/></span><h3>{step}</h3><p>{t.stepsText[i]}</p></div>;})}</div></div>
        </section>
      </main>
      <footer className="footer"><div className="container footer-inner"><div><Link href={'/'+locale} className="brand"><BrandLogo full/></Link><p>{t.footer}</p></div><span className="official"><ShieldCheck size={18}/>{t.official}</span><span>© {new Date().getFullYear()} TIXORA</span><Link href={'/'+locale+'/organisateurs'}>{tr('Organisateurs','المنظمون')}</Link><a className="currency-source" href="https://frankfurter.dev/" target="_blank" rel="noopener noreferrer">{tr('Taux de change : Frankfurter','أسعار الصرف: Frankfurter')}</a><a className="currency-source" href="https://ipinfo.io/" target="_blank" rel="noopener noreferrer">{tr('Détection du pays : IPinfo','تحديد البلد: IPinfo')}</a></div></footer>
      <nav className="public-bottom-nav" aria-label={tr('Navigation rapide','التنقل السريع')}>
        <a href="#home-top" onClick={()=>{reset();setFavoritesOnly(false);setMenu(false);}}><House size={21}/><span>{tr('Accueil','الرئيسية')}</span></a>
        <a href="#event-search" onClick={()=>{setFavoritesOnly(false);setMenu(false);}}><Search size={21}/><span>{tr('Explorer','اكتشف')}</span></a>
        <button type="button" aria-pressed={favoritesOnly} onClick={showFavorites}><Heart size={21} fill={favoritesOnly?'currentColor':'none'}/><span>{tr('Favoris','المفضلة')}</span></button>
        <Link href={'/'+locale+'/account'}><Ticket size={21}/><span>{tr('Mes billets','تذاكري')}</span></Link>
      </nav>
      <dialog ref={dialog} onClose={()=>setSelected(null)} className="event-dialog" onClick={e=>{if(e.target===dialog.current)dialog.current?.close();}}>
        {selected&&<div className="dialog-content"><div className="dialog-image"><Image src={selected.image} alt="" fill sizes="520px" className="cover"/><button autoFocus className="dialog-close icon-button" aria-label={t.close} onClick={()=>dialog.current?.close()}><X size={22}/></button></div><div className="dialog-body"><span className="event-date">{tx(categoryLabel(selected,locale))}</span><h2>{tx(selected.title[locale])}</h2><p>{tx(selected.description[locale])}</p>{selected.organizerProfile&&<OrganizerLink profile={selected.organizerProfile} locale={locale}/>}<div className="event-dialog-favorite"><button type="button" className={'event-share-action '+(favorites.has(selected.id)?'is-favorite':'')} aria-pressed={favorites.has(selected.id)} onClick={()=>toggleFavorite(selected.id)}><Heart size={18} fill={favorites.has(selected.id)?'currentColor':'none'}/>{favorites.has(selected.id)?tr('Retirer des favoris','إزالة من المفضلة'):tr('Ajouter aux favoris','إضافة إلى المفضلة')}</button><button type="button" className="event-share-action" aria-expanded={shareOpen} onClick={()=>setShareOpen(value=>!value)}><Share2 size={18}/>{tr('Partager','مشاركة')}</button></div>{shareOpen&&<EventShare key={selected.id} eventId={selected.id} locale={locale} language={target} title={tx(selected.title[locale])} description={tx(selected.description[locale])} translate={tr}/>}<dl><div><dt>{t.date}</dt><dd>{formatDate(selected.date,locale,target)}</dd></div><div><dt>{t.location}</dt><dd>{selected.city[locale]} · {selected.venue[locale]}</dd></div><div><dt>{t.price}</dt><dd><bdi>{displayEstimate(minPrice(selected))}</bdi>{converted&&<small className="currency-original"><bdi>{displayMoney(minPrice(selected))}</bdi></small>}</dd></div></dl>{selectedFresh&&<EventCalendar key={'calendar-'+selected.id} locale={locale} language={target} translate={tr} event={{id:selected.id,title:tx(selected.title[locale]),description:tx(selected.description[locale]),date:selected.date,time:selected.ticket_details?.time,location:[selected.venue[locale],selected.city[locale],selected.ticket_details?.address].filter(Boolean).join(' · ')}}/>}<EventAvailability event={selected} locale={locale} fresh={selectedFresh} translate={tx} language={target}/>{selected.category_mode!=='independent'&&Boolean(selected.ticket_categories?.length)&&<small className="availability-shared">{tr('Places restantes toutes catégories confondues.','العدد يشمل جميع أنواع التذاكر.')}</small>}{booking?<div className="booking-note booking-confirmed"><Check size={18}/><div><strong>{booking.status==='paid'?(ar?'تم تأكيد الدفع':'Paiement confirmé'):booking.status==='cancelled'?(ar?'الحجز ملغى':'Réservation annulée'):(ar?'تم تسجيل الحجز غير المؤدى':'Réservation non payée enregistrée')}</strong>{(!booking.status||booking.status==='pending')&&<p>{ar?'احتفظ بالمرجع لتأكيد الأداء عند الدخول.':'Conservez la référence pour le paiement à l’entrée.'}</p>}<code dir="ltr">{booking.reference}</code>{Boolean(booking.seatLabels?.length)&&<p>{tr('Places','المقاعد')}: <bdi>{booking.seatLabels?.join(', ')}</bdi></p>}{booking.seatHoldExpiresAt&&booking.status==='pending'&&<p>{tr('À confirmer avant','التأكيد قبل')}: {new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{dateStyle:'short',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(booking.seatHoldExpiresAt))}</p>}<p><bdi>{displayMoney(Math.round(booking.amount*100))}</bdi></p>{booking.promoCode&&<p className="promo-success">{booking.promoCode} · −{displayMoney(Math.round((booking.discount??0)*100))}</p>}<Link className="btn" href={'/'+locale+'/account'}><Ticket size={17}/>{tr('Mes billets','تذاكري')}</Link>{booking.downloadToken&&booking.status!=='cancelled'&&<button className="btn" disabled={guestPdfBusy} onClick={()=>void downloadReservation()}>{tr('Télécharger après paiement','تحميل بعد الأداء')}</button>}{guestPdf?.reference===booking.reference&&<a className="btn" href={guestPdf.url} target="_blank" rel="noopener noreferrer">{tr('Ouvrir le PDF','فتح PDF')}</a>}{bookingError&&<p role="alert">{bookingError}</p>}</div></div>:<form className="booking-form" onSubmit={reserve}><p lang={locale}>{ar?'الحجز نقداً عند الدخول فقط. لا يتم إصدار تذكرة حتى تأكيد الأداء.':'Réservation en espèces à l’entrée uniquement. Billet émis après confirmation du paiement.'}</p>{extra&&<p>{tx('Réservation en espèces à l’entrée uniquement. Billet émis après confirmation du paiement.')}</p>}<label>{tr('Nom','الاسم')}<input required name="customer" maxLength={100} autoComplete="name"/></label><label>{tr('E-mail','البريد الإلكتروني')}<input required name="email" type="email" autoComplete="email"/></label>{Boolean(selected.ticket_categories?.length)&&<fieldset className="ticket-choice"><legend>{tr('Choisissez votre billet','اختر نوع التذكرة')}</legend>{selected.ticket_categories?.map(c=>{
 const stock=categoryAvailability(currentEvent,c.id,selectedFresh);
 return <div key={c.id} className={'ticket-option '+(selectedCategory===c.id?'is-selected ':'')+(stock.max===0?'is-disabled':'')}>
   <label className="ticket-option-heading"><input type="radio" name="categoryId" value={c.id} checked={selectedCategory===c.id} disabled={stock.max===0||bookingBusy} onChange={()=>{setSelectedCategory(c.id);setQuantity('1');setSeatIds([]);resetPromo();setBookingError('');}} required/><strong>{tx(c[locale])}</strong><b className="currency-ticket-price"><bdi>{displayEstimate(Math.round(c.price*100))}</bdi>{converted&&<small className="currency-original"><bdi>{displayMoney(Math.round(c.price*100))}</bdi></small>}</b></label>
   {selected.category_mode==='independent'&&<EventAvailability event={c} locale={locale} fresh={selectedFresh} translate={tx} language={target}/>}
 </div>;
})}</fieldset>}<label>{tr('Quantité','عدد التذاكر')}<input name="quantity" required type="number" min="1" max={Math.max(1,selectedAvailability.max)} value={quantity} disabled={selectedAvailability.max===0||bookingBusy} onChange={e=>{setQuantity(e.target.value);setSeatIds([]);resetPromo();}}/></label>{selectedAvailability.status==='sold-out'?<p role="status">{tr('Ce tarif est complet. Choisissez un autre tarif si disponible.','نفدت الأماكن لهذا النوع. اختر نوعاً آخر إن توفر.')}</p>:selectedAvailability.status==='unknown'?<p role="status">{tr('Choisissez un tarif disponible ou attendez l’actualisation.','اختر نوعاً متاحاً أو انتظر تحديث التوفر.')}</p>:!canReserve&&<p role="status">{ar?`اختر من 1 إلى ${selectedAvailability.max} تذكرة.`:`Choisissez de 1 à ${selectedAvailability.max} billet(s).`}</p>} {selected.seating_mode==='choice'&&<SeatPicker key={selected.id+'-'+selectedCategory} eventId={selected.id} category={selectedCategory} qty={qty} ids={seatIds} onChange={setSeatIds} locale={locale} disabled={bookingBusy}/>}
 {selected.seating_mode==='auto'&&<p>{tr('Les sièges sont attribués automatiquement lors de la réservation.','تحدد المقاعد تلقائياً عند الحجز.')}</p>}
 {selected.seating_mode&&selected.seating_mode!=='free'&&<small>{tr('Paiement à confirmer sous '+(selected.seat_hold_minutes??1440)/60+' h après réservation.','مهلة تأكيد الأداء '+(selected.seat_hold_minutes??1440)/60+' ساعة بعد الحجز.')}</small>}
 <section className="promo-checkout">
 <label htmlFor="promo-code">{tr('Code promotionnel (facultatif)','رمز التخفيض (اختياري)')}</label>
 <div className="promo-code-row"><input id="promo-code" value={promoCode} dir="ltr" maxLength={32} placeholder={tr('Saisir le code','أدخل الرمز')} disabled={bookingBusy} onChange={e=>{setPromoCode(e.target.value);resetPromo();}}/><button type="button" className="btn promo-apply" disabled={bookingBusy||promoBusy||!canReserve||!normalizePromo(promoCode)||Boolean(appliedQuote)} onClick={()=>void applyPromo()}>{promoBusy?'…':appliedQuote?(tr('Appliqué','مطبق')):(tr('Appliquer','تطبيق'))}</button></div>
 {promoCode&&<button className="promo-remove" type="button" disabled={bookingBusy} onClick={()=>resetPromo(true)}>{tr('Retirer le code','إزالة الرمز')}</button>}
 {promoError&&<p role="alert" className="promo-error">{promoError}</p>}
 {normalizePromo(promoCode)&&!appliedQuote&&!promoError&&!promoBusy&&<small>{tr('Appliquez le code avant de réserver.','تحقق من الرمز قبل الحجز.')}</small>}
 <div className="promo-cost"><div><span>{tr('Sous-total','المجموع قبل التخفيض')}</span><strong>{displayMoney(appliedQuote?.subtotalCents??subtotal)}</strong></div>
 {appliedQuote&&<div className="promo-success"><span>{tr('Réduction','التخفيض')} · {appliedQuote.code}</span><strong>−{displayMoney(appliedQuote.discountCents)}</strong></div>}
 <div className="promo-total"><strong>{tr('Total à payer','المبلغ الواجب أداؤه')}</strong><strong><bdi>{displayMoney(appliedQuote?.totalCents??subtotal)}</bdi></strong></div>
 {converted&&<div className="currency-checkout-estimate"><span>{tr('Équivalent indicatif','القيمة التقريبية')}</span><strong><bdi>{displayEstimate(appliedQuote?.totalCents??subtotal)}</bdi></strong></div>}</div>
 {converted&&<p className="currency-checkout-note">{tr('Le paiement et le remboursement restent en MAD.','الأداء والاسترجاع بالدرهم المغربي.')}</p>}
 </section><p className="availability-shared" lang={locale}>{cancellationText(selected.cancel_hours??48,selected.allow_partial_refunds??true,locale)}</p>{bookingError&&<p role="alert">{bookingError}</p>}<button className="btn" type="submit"  disabled={bookingBusy||!canReserve||!seatsReady||promoBusy||Boolean(normalizePromo(promoCode)&&!appliedQuote)}>{selectedAvailability.status==='sold-out'?(tr('Complet','نفدت التذاكر')):(ar?'تسجيل الحجز':'Réserver (espèces)')}</button></form>}<button className="btn" onClick={()=>dialog.current?.close()}>{t.close}</button></div></div>}
      </dialog>
    </div>
  );
}
