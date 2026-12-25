import Link from 'next/link';
import {BadgeCheck,Building2,ChevronRight} from 'lucide-react';
import {organizerImage,organizerSlug,type OrganizerIdentity,type Locale} from '@/lib/events';
export function OrganizerAvatar({profile}:{profile:Pick<OrganizerIdentity,'logo'|'name'>}){
 const logo=organizerImage(profile.logo);
 return <span className="org-avatar">{logo?<img src={logo} alt=""/>:<Building2 size={27} aria-hidden="true"/>}</span>;
}
export function OrganizerName({profile,locale}:{profile:OrganizerIdentity;locale:Locale}){
 return <span className="org-name">{profile.name}{profile.verified&&<BadgeCheck size={20} aria-label={locale==='ar'?'منظم موثّق':'Organisateur vérifié'} className="org-verified"/>}</span>;
}
export default function OrganizerLink({profile,locale}:{profile:OrganizerIdentity;locale:Locale}){
 if(!organizerSlug(profile.slug))return null;
 return <Link className="org-event-link" href={'/'+locale+'/organisateurs/'+profile.slug}><OrganizerAvatar profile={profile}/><span><small>{locale==='ar'?'تنظيم':'Organisé par'}</small><OrganizerName profile={profile} locale={locale}/></span><ChevronRight size={20} className="org-chevron"/></Link>;
}
