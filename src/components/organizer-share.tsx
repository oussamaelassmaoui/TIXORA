'use client';
import {useState} from 'react';
import {Share2} from 'lucide-react';
export default function OrganizerShare({name,ar}:{name:string;ar:boolean}){
 const [status,setStatus]=useState('');
 async function share(){try{if(navigator.share){await navigator.share({title:name+' · TIXORA',url:location.href});return;}await navigator.clipboard.writeText(location.href);setStatus(ar?'تم نسخ الرابط':'Lien copié');}catch(e){if((e as Error).name!=='AbortError')setStatus(ar?'انسخ الرابط من المتصفح':'Copiez le lien depuis la barre d’adresse');}}
 return <div className="org-share"><button className="btn" type="button" onClick={()=>void share()}><Share2 size={18}/>{ar?'مشاركة':'Partager'}</button>{status&&<small role="status">{status}</small>}</div>;
}
