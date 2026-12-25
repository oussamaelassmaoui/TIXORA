import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {MapPin,CalendarDays,Globe2,Instagram,Facebook,Music2,Mail,Phone} from 'lucide-react';
import BrandLogo from '@/components/brand-logo';
import {OrganizerAvatar,OrganizerName} from '@/components/organizer-identity';
import OrganizerShare from '@/components/organizer-share';
import {loadOrganizer} from '@/lib/public-organizers';
import {loadPublicSeoEvents} from '@/lib/public-seo-data';
import {indexable,siteOrigin,eventPagePath} from '@/lib/event-seo';
import {organizerPath,validOrganizerSlug} from '@/lib/organizers';
import {formatDate} from '@/lib/events';
import '../organizers.css';
type Props={params:Promise<{locale:string;slug:string}>};
export const dynamic='force-dynamic';
async function resolve(params:Props['params']){
 const {locale,slug}=await params;if((locale!=='fr'&&locale!=='ar')||!validOrganizerSlug(slug))notFound();
 const data=await loadOrganizer(slug);if(data.kind==='missing')notFound();return {locale,slug,data} as const;
}
export async function generateMetadata({params}:Props):Promise<Metadata>{
 const {locale,slug,data}=await resolve(params),origin=siteOrigin();if(data.kind!=='ok')return {title:'TIXORA',robots:{index:false,follow:false}};
 const p=data.profile,path=organizerPath(locale,slug),title=p.name+' · TIXORA',description=p.description.slice(0,250)||p.name;
 return {title,description,robots:{index:indexable(origin),follow:indexable(origin)},...(origin?{alternates:{canonical:origin+path,languages:{fr:origin+organizerPath('fr',slug),ar:origin+organizerPath('ar',slug)}},openGraph:{type:'website',title,description,url:origin+path,images:[origin+(p.cover||p.logo||'/images/hero.jpg')]}}:{})};
}
export default async function Page({params}:Props){
 const {locale,slug,data}=await resolve(params),ar=locale==='ar',tr=(fr:string,a:string)=>ar?a:fr;
 const catalog=data.kind==='ok'?await loadPublicSeoEvents():{ok:false as const};
 return <main className="org-page"><header className="org-nav"><Link href={'/'+locale} aria-label="TIXORA"><BrandLogo/></Link><nav><Link href={organizerPath(locale)}>{tr('Organisateurs','المنظمون')}</Link><Link href={organizerPath(ar?'fr':'ar',slug)}>{ar?'FR':'العربية'}</Link></nav></header>
 {data.kind!=='ok'?<p className="org-empty">{tr('Profil momentanément indisponible. Réessayez.','الملف غير متاح مؤقتاً.')}</p>:(()=>{
 const p=data.profile,upcoming=catalog.ok?catalog.events.filter(e=>e.organizerProfile?.slug===slug).sort((a,b)=>a.date.localeCompare(b.date)):[];
 const socials=[{href:p.website,label:tr('Site web','الموقع'),Icon:Globe2},{href:p.instagram,label:'Instagram',Icon:Instagram},{href:p.facebook,label:'Facebook',Icon:Facebook},{href:p.tiktok,label:'TikTok',Icon:Music2}];
 return <><article className="org-profile"><div className="org-banner" style={p.cover?{backgroundImage:'url("'+p.cover+'")'}:undefined}/><div className="org-profile-body"><div className="org-profile-top"><OrganizerAvatar profile={p}/><OrganizerShare name={p.name} ar={ar}/></div><h1><OrganizerName profile={p} locale={locale}/></h1>{(p.city||p.country)&&<p className="org-location"><MapPin size={17}/>{[p.city,p.country].filter(Boolean).join(', ')}</p>}{p.description&&<p className="org-description">{p.description}</p>}
 <div className="org-socials">{socials.filter(s=>s.href).map(({href,label,Icon})=><a key={label} href={href} target="_blank" rel="noopener noreferrer"><Icon size={17}/>{label}</a>)}{p.contactEmail&&<span><Mail size={17}/><bdi>{p.contactEmail}</bdi></span>}{p.phone&&<span><Phone size={17}/><bdi>{p.phone}</bdi></span>}</div>
 <div className="org-stats">{catalog.ok&&<><div><strong>{upcoming.length+data.past.length}</strong><span>{tr('Événements','فعاليات')}</span></div><div><strong>{upcoming.length}</strong><span>{tr('À venir','قادمة')}</span></div></>}<div><strong>{data.past.length}</strong><span>{tr('Passés','سابقة')}</span></div></div></div></article>
 <section className="org-section"><h2>{tr('Événements à venir','الفعاليات القادمة')}</h2>{!catalog.ok?<p className="org-empty">{tr('Billetterie momentanément indisponible.','التذاكر غير متاحة مؤقتاً.')}</p>:upcoming.length?<div className="org-grid">{upcoming.map(e=><Link className="org-event-card" key={e.id} href={eventPagePath(locale,e.id)}><img src={e.image} alt=""/><div><span className="org-location"><CalendarDays size={15}/>{formatDate(e.date,locale)}</span><h3>{e.title[locale]}</h3><p>{e.city[locale]}</p><footer><span className={e.remaining?'org-available':'org-sold'}>{e.remaining?e.remaining+' '+tr('places restantes','مقاعد متبقية'):tr('Complet','نفدت التذاكر')}</span><strong>{e.price.toLocaleString('fr-MA')} MAD</strong></footer></div></Link>)}</div>:<p className="org-empty">{tr('Aucun événement à venir.','لا توجد فعاليات قادمة.')}</p>}</section>
 <section className="org-section"><h2>{tr('Événements passés','الفعاليات السابقة')}</h2>{data.past.length?<div className="org-grid">{data.past.map(e=><article className="org-event-card org-past" key={e.id}><img src={e.image} alt=""/><div><span className="org-location"><CalendarDays size={15}/>{formatDate(e.date,locale)}</span><h3>{e.title[locale]}</h3><p>{e.city[locale]}</p><small>{tr('Terminé','انتهت')}</small></div></article>)}</div>:<p className="org-empty">{tr('Aucun événement passé.','لا توجد فعاليات سابقة.')}</p>}</section></>;
 })()}
 </main>;
}
