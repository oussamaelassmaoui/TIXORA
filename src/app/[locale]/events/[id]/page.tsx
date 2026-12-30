import type {Metadata} from 'next';
import Link from 'next/link';
import Image from 'next/image';
import EventDetailActions from '@/components/event-detail-actions';
import EventCalendar from '@/components/event-calendar';
import {cancellationText,cancellationFeeText} from '@/lib/refunds';
import OrganizerLink from '@/components/organizer-identity';
import BrandLogo from '@/components/brand-logo';
import {notFound} from 'next/navigation';
import {CalendarDays,MapPin,Ticket,ArrowLeft,Clock} from 'lucide-react';
import {isEventId} from '@/lib/event-favorites';
import {formatDate} from '@/lib/events';
import {bookingHref,eventStructuredData,publicMetadata,serializeJsonLd,siteOrigin} from '@/lib/event-seo';
import {loadPublicSeoEvents} from '@/lib/public-seo-data';
import './event.css';

type Props={params:Promise<{locale:string;id:string}>;searchParams:Promise<{lang?:string|string[]}>};
export const dynamic='force-dynamic';
async function getEvent(params:Props['params']){
 const {locale,id}=await params;
 if((locale!=='fr'&&locale!=='ar')||!isEventId(id))notFound();
 const data=await loadPublicSeoEvents();
 if(!data.ok)return {locale,id,event:null} as const;
 const event=data.events.find(e=>e.id===id);
 if(!event)notFound();
 return {locale,id,event} as const;
}
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {locale,event}=await getEvent(params);
 return event?publicMetadata(locale,siteOrigin(),event):{title:'TIXORA',robots:{index:false,follow:false}};
}
export default async function EventPage({params,searchParams}:Props){
 const {locale,id,event}=await getEvent(params);
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const {lang}=await searchParams;
 const booking=bookingHref(locale,id,typeof lang==='string'?lang:undefined);
 const origin=siteOrigin();
 const money=(price:number)=>new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{style:'currency',currency:'MAD'}).format(price);
 return <main className="seo-event">
  <header className="seo-event-nav"><Link href={'/'+locale} aria-label="TIXORA"><BrandLogo/></Link><Link href={'/'+locale+'#events'} className="seo-back"><ArrowLeft size={18}/>{tr('Tous les événements','جميع الفعاليات')}</Link></header>
  {!event?<section className="seo-content"><h1>{tr('Événement momentanément indisponible','الفعالية غير متاحة مؤقتًا')}</h1><p>{tr('Réessayez dans quelques instants.','حاول مرة أخرى بعد قليل.')}</p><Link href={booking} className="btn">{tr('Retour à la billetterie','العودة إلى التذاكر')}</Link></section>:<>
   {origin&&<script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(eventStructuredData(event,locale,origin))}}/>}
   <article className="seo-event-card premium-detail">
    <div className="seo-detail-hero"><div className="seo-detail-image"><Image src={event.image} alt="" fill sizes="(max-width:760px) 100vw, 55vw" className="cover"/></div><div className="seo-detail-title">
     {event.category?.[locale]&&<p className="seo-category">{event.category[locale]}</p>}
     <h1>{event.title[locale]}</h1>
     <div className="seo-facts"><span><CalendarDays size={20}/>{formatDate(event.date,locale)}</span>{event.time&&<span><Clock size={20}/><bdi>{event.time}</bdi></span>}<span><MapPin size={20}/>{[event.venue[locale],event.city[locale],event.address].filter(Boolean).join(' · ')}</span></div>
     <span className={event.remaining===0?'seo-sold':'seo-stock'}>{event.remaining===0?tr('Complet','نفدت التذاكر'):tr(event.remaining+' places restantes',event.remaining+' مقاعد متبقية')}</span>
     <EventDetailActions id={id} title={event.title[locale]} description={event.description[locale]} locale={locale} language={typeof lang==='string'?lang:locale}/>
    </div></div>
    <div className="seo-detail-layout"><div className="seo-detail-main">
     {event.description[locale]&&<section className="seo-detail-panel"><h2>{tr('À propos de l’événement','حول الفعالية')}</h2><p className="seo-description">{event.description[locale]}</p></section>}
     <section id="event-calendar" className="seo-detail-panel"><h2>{tr('Date et lieu','التاريخ والمكان')}</h2><div className="seo-facts"><span><CalendarDays size={18}/>{formatDate(event.date,locale)}{event.time?' · '+event.time:''}</span><span><MapPin size={18}/>{[event.venue[locale],event.city[locale],event.address].filter(Boolean).join(' · ')}</span></div><EventCalendar locale={locale} event={{id,title:event.title[locale],date:event.date,time:event.time,location:[event.venue[locale],event.city[locale],event.address].filter(Boolean).join(' · ')}}/></section>
     {event.organizerProfile&&<section className="seo-detail-panel"><h2>{tr('Organisé par','المنظم')}</h2><OrganizerLink profile={event.organizerProfile} locale={locale}/></section>}

     <section className="seo-detail-panel"><h2>{tr('Conditions d’annulation','شروط الإلغاء')}</h2>{event.cancelHours!==undefined?<p>{cancellationText(event.cancelHours,event.allowPartial??false,locale)}{event.cancelHours>=0&&event.cancelFeeValue!==undefined&&<> {cancellationFeeText({cancelFeeType:event.cancelFeeType,cancelFeeValue:event.cancelFeeValue},locale)}</>}</p>:<p>{tr('Les conditions applicables sont présentées avant la confirmation de réservation.','تظهر الشروط قبل تأكيد الحجز.')}</p>}</section>
    </div><aside className="seo-detail-panel seo-reserve-panel"><h2>{tr('Réservez votre place','احجز مكانك')}</h2>
      <div className="seo-booking"><div><small>{tr('À partir de','ابتداءً من')}</small><strong><bdi>{money(event.price)}</bdi></strong></div></div>
      {event.rates.length>0&&<ul className="seo-rates">{event.rates.map((r,i)=><li key={i}><span>{r.name[locale]}</span><bdi>{money(r.price)}</bdi><small>{r.remaining===0?tr('Complet','نفدت التذاكر'):tr('Disponible','متاح')}</small></li>)}</ul>}
      <Link href={booking} className="btn"><Ticket size={20}/>{event.remaining>0?tr('Réserver mon billet','احجز تذكرتك'):tr('Voir les détails','عرض التفاصيل')}</Link>
      <small>{tr('Paiement en espèces à confirmer.','الأداء نقداً مع التأكيد.')}</small>
    </aside></div>
   </article>
   <footer className="seo-footer">TIXORA · <Link href={'/'+(ar?'fr':'ar')+'/events/'+encodeURIComponent(id)} hrefLang={ar?'fr':'ar'}>{ar?'Français':'العربية'}</Link></footer>
  </>}
 </main>;
}
