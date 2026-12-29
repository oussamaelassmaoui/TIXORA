'use client';
import {useState,useSyncExternalStore} from 'react';
import {Heart,Share2} from 'lucide-react';
import {parseFavorites,readFavoritesSnapshot,serverFavoritesSnapshot,subscribeFavorites,toggleFavorite} from '@/lib/event-favorites';
import EventShare from './event-share';
import type {Locale} from '@/lib/events';
export default function EventDetailActions({id,title,description,locale,language}:{id:string;title:string;description:string;locale:Locale;language:string}){
 const ar=locale==='ar',tr=(fr:string,a:string)=>ar?a:fr;
 const snapshot=useSyncExternalStore(subscribeFavorites,readFavoritesSnapshot,serverFavoritesSnapshot);
 const liked=parseFavorites(snapshot).includes(id);
 const [share,setShare]=useState(false);
 return <div className="seo-detail-actions"><div><button className="event-share-action" aria-pressed={liked} type="button" onClick={()=>toggleFavorite(id)}><Heart size={18} fill={liked?'currentColor':'none'}/>{liked?tr('Dans vos favoris','في مفضلتك'):tr('Ajouter aux favoris','أضف للمفضلة')}</button><button className="event-share-action" aria-expanded={share} type="button" onClick={()=>setShare(v=>!v)}><Share2 size={18}/>{tr('Partager','مشاركة')}</button></div>{share&&<EventShare eventId={id} locale={locale} language={language} title={title} description={description} translate={tr}/>}</div>;
}
