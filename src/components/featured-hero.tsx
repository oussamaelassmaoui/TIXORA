'use client';
import Image from 'next/image';
import {useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {ArrowRight,CalendarDays,MapPin,ChevronLeft,ChevronRight,Pause,Play,Ticket} from 'lucide-react';
import {categoryLabel,formatDate,type Locale,type PublicEvent} from '@/lib/events';
import {featuredEvents,featuredPrice,nextSlide,slideIndex} from '@/lib/featured';
import {availability} from '@/lib/availability';

const subscribeMotion=(listener:()=>void)=>{
  const query=window.matchMedia('(prefers-reduced-motion: reduce)');
  query.addEventListener('change',listener);
  return ()=>query.removeEventListener('change',listener);
};
const reducedMotion=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const serverMotion=()=>true;

export default function FeaturedHero({events,locale,fresh,loading,error,bookingOpen,onOpen,translate=(s:string)=>s,language=locale,formatPrice}:{events:PublicEvent[];locale:Locale;fresh:boolean;loading:boolean;error:string;bookingOpen:boolean;onOpen:(event:PublicEvent)=>void;translate?:(s:string)=>string;language?:string;formatPrice?:(cents:number)=>string}){
  const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:translate(fr);
  const slides=useMemo(()=>featuredEvents(events),[events]);
  const ids=useMemo(()=>slides.map(e=>e.id),[slides]);
  const [activeId,setActiveId]=useState<string|null>(null);
  const [failedImage,setFailedImage]=useState<string|null>(null);
  const [paused,setPaused]=useState(false);
  const [hover,setHover]=useState(false);
  const [focused,setFocused]=useState(false);
  const reduceMotion=useSyncExternalStore(subscribeMotion,reducedMotion,serverMotion);
  const index=slideIndex(ids,activeId),event=slides[index];
  useEffect(()=>{
    if(ids.length<2||paused||hover||focused||reduceMotion||bookingOpen)return;
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible')setActiveId(id=>nextSlide(ids,id,1));},6000);
    return ()=>window.clearInterval(timer);
  },[ids,paused,hover,focused,reduceMotion,bookingOpen]);
  const stock=availability(event,fresh);
  const price=event?featuredPrice(event,fresh):null;
  const number=new Intl.NumberFormat(language===locale?(ar?'ar-MA':'fr-MA'):language);
  const remaining=stock.remaining===null?'':number.format(stock.remaining);
  const stockLabel=stock.status==='unknown'?l('Disponibilité à vérifier','التوفر غير مؤكد'):stock.status==='sold-out'?l('Complet','نفدت التذاكر'):stock.status==='last'?l('Dernières places :','آخر الأماكن:')+' '+remaining:stock.status==='limited'?l('Plus que','لم يتبق سوى')+' '+remaining+' '+l('places','مكان'):remaining+' '+l('places restantes','مكان متبقٍ');
  const Prev=ar?ChevronRight:ChevronLeft,Next=ar?ChevronLeft:ChevronRight;
  const move=(direction:1|-1)=>setActiveId(id=>nextSlide(ids,id,direction));
  return <section className="featured-hero" aria-label={l('Événements à la une','الفعاليات المميزة')}
    onPointerEnter={e=>{if(e.pointerType==='mouse')setHover(true)}} onPointerLeave={()=>setHover(false)}
    onFocusCapture={()=>setFocused(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocused(false)}}>
    <div className="featured-stage">
      <div className="featured-background" key={event?.id??'fallback'}>
        <Image src={event?.image&&failedImage!==event.image?event.image:'/images/hero.jpg'} onError={()=>{if(event?.image)setFailedImage(event.image)}} alt="" fill sizes="(max-width: 520px) 100vw, (max-width: 1360px) 95vw, 1280px" loading="eager" className="cover"/>
      </div>
      <div className="featured-content">
        {event?<><div className="featured-category"><span className="pulse"/>{event.is_featured?l('À la une','مميز'):l('Prochain événement','الفعالية القادمة')}<span className="featured-dot">·</span>{translate(categoryLabel(event,locale))}</div>
          <h1>{translate(event.title[locale])}</h1>
          <div className="featured-meta"><span><CalendarDays size={18}/>{formatDate(event.date,locale,language)}{event.ticket_details?.time?' · '+event.ticket_details.time:''}</span><span><MapPin size={18}/>{event.city[locale]}</span></div>
          <div className="featured-offer">{price!==null&&<div className="featured-price"><small>{l('À partir de','ابتداءً من')}</small><strong>{formatPrice?<bdi>{formatPrice(Math.round(price*100))}</bdi>:<>{number.format(price)} <span>MAD</span></>}</strong></div>}<span className={'featured-stock availability-'+stock.status}><Ticket size={17}/>{stockLabel}</span></div>
          <div className="featured-actions"><button className="btn featured-cta" type="button" onClick={()=>onOpen(event)}>{price!==null?l('Réserver mon billet','احجز تذكرتك'):l('Voir les détails','عرض التفاصيل')}<ArrowRight size={19} className="directional"/></button><a href="#events" className="featured-all">{l('Tous les événements','جميع الفعاليات')}</a></div>
        </>:<><h1>{l('Vos événements, en un clic.','فعالياتك بنقرة واحدة.')}</h1><p className="featured-fallback">{loading?l('Chargement des événements…','جاري تحميل الفعاليات…'):error?l('Programmation momentanément indisponible.','البرنامج غير متاح حاليا.'):l('Découvrez bientôt notre programmation.','اكتشف برنامجنا قريباً.')}</p><a className="btn featured-cta" href="#events">{l('Découvrir les événements','اكتشف الفعاليات')}<ArrowRight size={19} className="directional"/></a></>}
      </div>
    </div>
    {slides.length>1&&<div className="featured-controls">
      <div className="featured-pagination" aria-label={l('Choisir un événement','اختر فعالية')}>{slides.map((slide,i)=><button key={slide.id} type="button" aria-label={translate(slide.title[locale])} aria-current={i===index?'true':undefined} className={i===index?'current':''} onClick={()=>setActiveId(slide.id)}><span/></button>)}</div>
      <div className="featured-nav"><span className="featured-index" dir="ltr">{String(index+1).padStart(2,'0')} / {String(slides.length).padStart(2,'0')}</span>
      {!reduceMotion&&<button type="button" className="featured-control" aria-label={paused?l('Reprendre le défilement','استئناف العرض'):l('Mettre en pause','إيقاف العرض مؤقتاً')} onClick={()=>setPaused(p=>!p)}>{paused?<Play size={18}/>:<Pause size={18}/>}</button>}
      <button type="button" className="featured-control" aria-label={l('Événement précédent','الفعالية السابقة')} onClick={()=>move(-1)}><Prev size={21}/></button>
      <button type="button" className="featured-control" aria-label={l('Événement suivant','الفعالية التالية')} onClick={()=>move(1)}><Next size={21}/></button></div>
    </div>}
  </section>
}
