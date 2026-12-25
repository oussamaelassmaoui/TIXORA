'use client';
import {useState} from 'react';
import {CalendarPlus,ChevronDown,Download,ExternalLink} from 'lucide-react';
import {buildCalendar,calendarSlot,type CalendarEvent} from '@/lib/event-calendar';
import {eventShareUrl} from '@/lib/event-share';
import type {Locale} from '@/lib/events';

export default function EventCalendar({event,locale,language=locale,translate}:{event:CalendarEvent;locale:Locale;language?:string;translate?:(fr:string,ar:string)=>string}){
 const [open,setOpen]=useState(false);
 const tr=translate??((fr:string,ar:string)=>locale==='ar'?ar:fr);
 const slot=calendarSlot(event);
 if(!slot)return null;
 const note=slot.allDay?tr('Heure non disponible ici : événement ajouté à la journée, à préciser dans votre calendrier.','الوقت غير متاح هنا: تُضاف الفعالية لليوم كاملاً ويمكن تعديلها في التقويم.'):tr('Heure du Maroc. Heure de fin non renseignée : durée indicative d’une heure, modifiable.','بتوقيت المغرب. وقت النهاية غير محدد: مدة تقديرية ساعة واحدة قابلة للتعديل.');
 const update=tr('Vérifiez les éventuels changements sur TIXORA : votre calendrier ne se met pas à jour automatiquement.','تحقق من التغييرات على تيكسورا؛ لا يتحدث التقويم تلقائياً.');
 // This branch is reached only after explicit user interaction.
 const link=open&&typeof window!=='undefined'?(event.id?eventShareUrl(window.location.origin,locale,event.id,language):new URL('/'+locale,window.location.origin).href):'';
 const result=open?buildCalendar(event,link,note+' '+update):null;
 function download(){
  if(!result)return;
  const url=URL.createObjectURL(new Blob([result.ics],{type:'text/calendar;charset=utf-8'}));
  const anchor=document.createElement('a');anchor.href=url;anchor.download='TIXORA-'+event.date+'.ics';anchor.click();
  window.setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 return <div className="event-calendar">
  <button type="button" className="calendar-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><CalendarPlus size={18} aria-hidden="true"/><span>{tr('Ajouter au calendrier','أضف إلى التقويم')}</span><ChevronDown size={16} aria-hidden="true"/></button>
  {open&&result&&<div className="calendar-options">
   <a className="calendar-action" href={result.google} target="_blank" rel="noopener noreferrer"><ExternalLink size={17} aria-hidden="true"/>Google Agenda</a>
   <button type="button" className="calendar-action" onClick={download}><Download size={17} aria-hidden="true"/>{tr('Apple / Outlook · Fichier .ics','Apple / Outlook · ملف .ics')}</button>
   <small>{note} {update}</small>
  </div>}
 </div>;
}
