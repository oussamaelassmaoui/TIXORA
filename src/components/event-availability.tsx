import { Ticket } from 'lucide-react';
import { availability } from '@/lib/availability';
import type { Locale } from '@/lib/events';

export default function EventAvailability({event,locale,fresh=true,translate=(s:string)=>s,language=locale}:{event:{capacity?:number;remaining?:number};locale:Locale;fresh?:boolean;translate?:(s:string)=>string;language?:string}){
  const a=availability(event,fresh);
  const ar=locale==='ar';
  const format=new Intl.NumberFormat(language===locale?(ar?'ar-MA':'fr-MA'):language);
  const n=a.remaining===null?'':format.format(a.remaining);
  const labels={
    available:ar?`${n} مكان متبقٍ`:n+' '+translate('places restantes'),
    limited:ar?`لم يتبقَّ سوى ${n} مكان`:translate('Plus que')+' '+n+' '+translate('places'),
    last:ar?`آخر الأماكن: ${n}`:translate('Dernières places :')+' '+n,
    'sold-out':ar?'نفدت التذاكر':translate('Complet'),
    unknown:ar?'التوفر غير مؤكد':translate('Disponibilité à vérifier'),
  };
  const label=labels[a.status];
  return <div className={`event-availability availability-${a.status}`}>
    <div className="availability-top"><span className="availability-label">{ar?'الأماكن المتاحة':translate('Disponibilité')}</span><strong><Ticket size={15} aria-hidden="true"/>{label}</strong></div>
    {a.capacity!==null&&a.remaining!==null&&<>
      <div className="availability-track" role="progressbar" aria-label={ar?'الأماكن المتبقية':translate('Places restantes')} aria-valuemin={0} aria-valuemax={a.capacity} aria-valuenow={a.remaining} aria-valuetext={label}><span style={{width:`${a.ratio*100}%`}}/></div>
      <small>{format.format(a.capacity-a.remaining)} / {format.format(a.capacity)} {ar?'مكان محجوز':translate('places réservées')}</small>
    </>}
  </div>;
}
