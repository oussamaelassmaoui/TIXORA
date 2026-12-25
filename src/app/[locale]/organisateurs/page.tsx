import type {Metadata} from 'next';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import BrandLogo from '@/components/brand-logo';
import OrganizerDirectory from '@/components/organizer-directory';
import {loadOrganizers} from '@/lib/public-organizers';
import {indexable,siteOrigin} from '@/lib/event-seo';
import {organizerPath} from '@/lib/organizers';
import './organizers.css';
export const dynamic='force-dynamic';
export async function generateMetadata({params}:{params:Promise<{locale:string}>}):Promise<Metadata>{
 const {locale}=await params;if(locale!=='fr'&&locale!=='ar')notFound();const origin=siteOrigin(),data=await loadOrganizers();
 return {title:locale==='ar'?'المنظمون · TIXORA':'Organisateurs · TIXORA',robots:{index:data.ok&&indexable(origin),follow:data.ok&&indexable(origin)},...(origin?{alternates:{canonical:origin+organizerPath(locale),languages:{fr:origin+organizerPath('fr'),ar:origin+organizerPath('ar')}}}:{})};
}
export default async function Page({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;if(locale!=='fr'&&locale!=='ar')notFound();const ar=locale==='ar',data=await loadOrganizers();
 return <main className="org-page"><header className="org-nav"><Link href={'/'+locale} aria-label="TIXORA"><BrandLogo/></Link><nav><Link href={'/'+locale}>{ar?'الفعاليات':'Événements'}</Link><Link href={organizerPath(ar?'fr':'ar')}>{ar?'FR':'العربية'}</Link></nav></header>
 <section className="org-directory-head"><h1>{ar?'اكتشف المنظمين':'Découvrez les organisateurs'}</h1><p>{ar?'تصفح صفحات المنظمين وفعالياتهم القادمة.':'Retrouvez les organisateurs et leurs prochains événements sur TIXORA.'}</p></section>
 {data.ok?<OrganizerDirectory profiles={data.profiles} locale={locale}/>:<p className="org-empty">{ar?'الخدمة غير متاحة مؤقتاً':'Annuaire momentanément indisponible. Réessayez.'}</p>}
 </main>;
}
