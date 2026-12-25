'use client';
import {useState} from 'react';
import {Check,Copy,Facebook,MessageCircle,Share2} from 'lucide-react';
import {eventShareUrl,socialLinks} from '@/lib/event-share';
import type {Locale} from '@/lib/events';

type Props={eventId:string;locale:Locale;language:string;title:string;description:string;translate:(fr:string,ar:string)=>string};
export default function EventShare({eventId,locale,language,title,description,translate:tr}:Props){
 const [feedback,setFeedback]=useState<'copied'|'manual'|null>(null);
 // This component is mounted only after the public event dialog opens.
 const url=eventShareUrl(typeof window==='undefined'?'':window.location.origin,locale,eventId,language);
 const text=[title,description.trim().slice(0,240)].filter(Boolean).join(' — ');
 const links=socialLinks(url,text);
 const native=typeof navigator!=='undefined'&&typeof navigator.share==='function';
 async function copy(){
  if(!url)return;
  try{await navigator.clipboard.writeText(url);setFeedback('copied');}
  catch{setFeedback('manual');}
 }
 async function share(){
  if(!url||!native)return;
  try{await navigator.share({title,text,url});}
  catch(e){if(!(e instanceof Error&&e.name==='AbortError'))setFeedback('manual');}
 }
 if(!url)return null;
 return <section className="event-share-panel" aria-label={tr('Partager cet événement','شارك هذه الفعالية')}>
  <h3><Share2 size={17}/>{tr('Partager cet événement','شارك هذه الفعالية')}</h3>
  <div className="event-share-buttons">
   <a className="event-share-action" href={links.whatsapp} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} aria-hidden="true"/>WhatsApp</a>
   <a className="event-share-action" href={links.facebook} target="_blank" rel="noopener noreferrer"><Facebook size={17} aria-hidden="true"/>Facebook</a>
   {native&&<button className="event-share-action" type="button" onClick={()=>void share()}><Share2 size={17} aria-hidden="true"/>{tr('Autres applications','تطبيقات أخرى')}</button>}
   <button className="event-share-action" type="button" onClick={()=>void copy()}>{feedback==='copied'?<Check size={17} aria-hidden="true"/>:<Copy size={17} aria-hidden="true"/>}{feedback==='copied'?tr('Lien copié','تم نسخ الرابط'):tr('Copier le lien','نسخ الرابط')}</button>
  </div>
  <input className="event-share-url" dir="ltr" aria-label={tr('Lien public de l’événement','الرابط العام للفعالية')} value={url} readOnly onFocus={e=>e.currentTarget.select()}/>
  <small>{tr('Pour Instagram, utilisez le partage de votre téléphone ou copiez le lien dans un message.','لإنستغرام، استخدم مشاركة هاتفك أو انسخ الرابط في رسالة.')}</small>
  {feedback&&<span className="event-share-feedback" role="status">{feedback==='copied'?tr('Lien copié.','تم نسخ الرابط.'):tr('Sélectionnez et copiez le lien ci-dessus.','حدد الرابط أعلاه وانسخه.')}</span>}
 </section>;
}
