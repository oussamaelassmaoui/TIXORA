import type {Metadata, MetadataRoute} from 'next';
import {isEventId} from './event-favorites';
import {eventStart} from './event-calendar';
import {formatDate,parseOrganizerIdentity,organizerImage,type OrganizerIdentity,type Locale,type Localized} from './events';

export type SeoEvent={id:string;organizerProfile?:OrganizerIdentity|null;title:Localized;description:Localized;city:Localized;venue:Localized;date:string;time?:string;address?:string;image:string;cancelHours?:number;allowPartial?:boolean;cancelFeeType?:'percent'|'fixed';cancelFeeValue?:number;price:number;remaining:number;category?:Localized;rates:{name:Localized;price:number;remaining:number}[]};
export function siteOrigin(value=process.env.TIXORA_SITE_URL||process.env.EVENTORA_PUBLIC_ORIGIN):string|null{
 if(!value)return null;
 try{const u=new URL(value);return /^(http|https):$/.test(u.protocol)&&!u.username&&!u.password&&u.pathname==='/'&&!u.search&&!u.hash?u.origin:null;}catch{return null;}
}
export function indexable(origin:string|null){
 if(!origin)return false;const u=new URL(origin),h=u.hostname.toLowerCase();
 return u.protocol==='https:'&&h.includes('.')&&!/^[\d.]+$/.test(h)&&!h.includes(':')&&!/(^|\.)(localhost|local|test|example|invalid|trycloudflare\.com|example\.com|example\.net|example\.org)$/.test(h);
}
export function eventPagePath(locale:Locale,id:string){return '/'+locale+'/events/'+encodeURIComponent(id);}
export function bookingHref(locale:Locale,id:string,language?:string){
 const params=new URLSearchParams({event:id});
 if(locale==='fr'&&language&&language!=='fr'&&language!=='ar'&&/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,2}$/.test(language))params.set('lang',language);
 return '/'+locale+'?'+params;
}
const safeImage=(image:unknown)=>organizerImage(image)??(typeof image==='string'&&/^\/images\/(music|festival|conference|art|hero)\.jpg$/.test(image)?image:'/images/hero.jpg');
const shareImage=(image?:string)=>image?.startsWith('/')?image:'/images/hero.jpg';
const string=(value:unknown)=>typeof value==='string'?value.trim():'';
const localized=(value:unknown):Localized=>{const v=value as Partial<Localized>|null;return {fr:string(v?.fr)||string(v?.ar),ar:string(v?.ar)||string(v?.fr)};};
const amount=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)&&v>=0;
const stock=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
/** Whitelist public fields. API errors must not be mistaken for deleted events. */
export function parsePublicEvents(data:unknown):SeoEvent[]{
 if(!Array.isArray(data))throw new Error('Invalid public events response');
 return data.flatMap((raw):SeoEvent[]=>{
  if(!raw||typeof raw!=='object'||raw.status!=='published'||!isEventId(raw.id)||!amount(raw.price)||!stock(raw.remaining))return [];
  const date=string(raw.date);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return [];
  const title=localized(raw.title);if(!title.fr||!title.ar)return [];
  const rateRows=Array.isArray(raw.ticket_categories)?raw.ticket_categories:[];
  const rates:SeoEvent['rates']=rateRows.flatMap((c:{price:number;remaining?:number;fr?:string;ar?:string})=>{
   if(!c||!amount(c.price))return [];
   const remaining=raw.category_mode==='independent'?(stock(c.remaining)?Math.min(c.remaining,raw.remaining):null):raw.remaining;
   return remaining===null?[]:[{name:localized(c),price:c.price,remaining}];
  });
  return [{id:raw.id,organizerProfile:parseOrganizerIdentity(raw.organizerProfile),title,description:localized(raw.description),city:localized(raw.city),venue:localized(raw.venue),date,time:string(raw.ticket_details?.time)||undefined,address:string(raw.ticket_details?.address)||undefined,image:safeImage(raw.image),cancelHours:typeof raw.cancel_hours==='number'&&Number.isInteger(raw.cancel_hours)?raw.cancel_hours:undefined,allowPartial:typeof raw.allow_partial_refunds==='boolean'?raw.allow_partial_refunds:undefined,cancelFeeType:raw.cancel_fee_type==='fixed'||raw.cancel_fee_type==='percent'?raw.cancel_fee_type:undefined,cancelFeeValue:stock(raw.cancel_fee_value)?raw.cancel_fee_value:undefined,price:rates.length?Math.min(...rates.map(r=>r.price)):raw.price,remaining:raw.remaining,category:localized(raw.category_label),rates}];
 });
}
const homeCopy={fr:{title:'TIXORA — Billetterie officielle',description:'Découvrez les événements et réservez vos billets sur TIXORA.'},ar:{title:'تيكسورا — التذاكر الرسمية',description:'اكتشف الفعاليات واحجز تذاكرك عبر تيكسورا.'}};
const ogLocale=(locale:Locale)=>locale==='ar'?'ar_MA':'fr_MA';
const clean=(value:string)=>value.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
export function eventDescription(event:SeoEvent,locale:Locale){
 return [event.title[locale],formatDate(event.date,locale),event.city[locale],clean(event.description[locale])].filter(Boolean).join(' · ').slice(0,250);
}
export function publicMetadata(locale:Locale,origin:string|null,event?:SeoEvent):Metadata{
 const path=event?eventPagePath(locale,event.id):'/'+locale;
 const title=event?event.title[locale]+' | TIXORA':homeCopy[locale].title;
 const description=event?eventDescription(event,locale):homeCopy[locale].description;
 const image=origin?new URL(shareImage(event?.image),origin).href:undefined;
 const canonical=origin?origin+path:undefined;
 const languagePath=(lang:Locale)=>origin+(event?eventPagePath(lang,event.id):'/'+lang);
 return {title,description,robots:{index:indexable(origin),follow:indexable(origin)},
  ...(origin?{alternates:{canonical,languages:{fr:languagePath('fr'),ar:languagePath('ar'),'x-default':languagePath('fr')}}}:{}),
  openGraph:{type:'website',siteName:'TIXORA',title,description,locale:ogLocale(locale),alternateLocale:[ogLocale(locale==='fr'?'ar':'fr')],...(canonical?{url:canonical}:{}),...(image?{images:[{url:image,alt:event?.title[locale]||'TIXORA'}]}:{})},
  twitter:{card:'summary_large_image',title,description,...(image?{images:[image]}:{})}};
}
export function eventStructuredData(event:SeoEvent,locale:Locale,origin:string){
 const url=origin+eventPagePath(locale,event.id),start=eventStart(event.date,event.time);
 const offers=event.rates.length?event.rates:[{name:{fr:'Billet',ar:'تذكرة'},price:event.price,remaining:event.remaining}];
 return {'@context':'https://schema.org','@type':'Event',name:event.title[locale],description:clean(event.description[locale])||eventDescription(event,locale),startDate:start?.toISOString()||event.date,url,image:[origin+shareImage(event.image)],
  location:{'@type':'Place',name:event.venue[locale]||event.city[locale],address:{'@type':'PostalAddress',addressLocality:event.city[locale],...(event.address?{streetAddress:event.address}:{})}},
  offers:offers.map(r=>({'@type':'Offer',name:r.name[locale],url,price:r.price,priceCurrency:'MAD',availability:'https://schema.org/'+(r.remaining>0?'InStock':'SoldOut')}))};
}
export function serializeJsonLd(value:unknown){return JSON.stringify(value).replace(/</g,'\\u003c');}
export function sitemapEntries(origin:string|null,events:SeoEvent[]):MetadataRoute.Sitemap{
 if(!origin||!indexable(origin))return [];
 return [undefined,...events].flatMap(event=>(['fr','ar'] as const).map(locale=>{
  const path=(lang:Locale)=>origin+(event?eventPagePath(lang,event.id):'/'+lang);
  return {url:path(locale),alternates:{languages:{fr:path('fr'),ar:path('ar'),'x-default':path('fr')}}};
 }));
}
