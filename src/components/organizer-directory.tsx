'use client';
import {useState} from 'react';
import Link from 'next/link';
import {Search,MapPin,ArrowUpRight} from 'lucide-react';
import {OrganizerAvatar,OrganizerName} from './organizer-identity';
import {organizerPath,type OrganizerSummary} from '@/lib/organizers';
import type {Locale} from '@/lib/events';
export default function OrganizerDirectory({profiles,locale}:{profiles:OrganizerSummary[];locale:Locale}){
 const [query,setQuery]=useState(''),ar=locale==='ar',tr=(fr:string,a:string)=>ar?a:fr;
 const results=profiles.filter(p=>[p.name,p.city,p.country].join(' ').toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
 return <><label className="org-search"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={tr('Rechercher un organisateur ou une ville','ابحث عن منظم أو مدينة')} aria-label={tr('Rechercher un organisateur','البحث عن منظم')}/></label>
 {results.length?<div className="org-grid">{results.map(p=><Link href={organizerPath(locale,p.slug)} className="org-card" key={p.slug}><div className="org-card-cover" style={p.cover?{backgroundImage:'url("'+p.cover+'")'}:undefined}/><div className="org-card-content"><OrganizerAvatar profile={p}/><OrganizerName profile={p} locale={locale}/>{(p.city||p.country)&&<span className="org-location"><MapPin size={15}/>{[p.city,p.country].filter(Boolean).join(', ')}</span>}{p.description&&<p className="org-card-desc">{p.description}</p>}<div className="org-card-footer"><span>{p.upcoming} {tr('à venir','قادمة')} · {p.total} {tr('événements','فعاليات')}</span><ArrowUpRight size={20}/></div></div></Link>)}</div>:<p className="org-empty">{tr('Aucun organisateur trouvé.','لم يتم العثور على أي منظم.')}</p>}</>;
}
