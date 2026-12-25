import {isEventId} from './event-favorites';
import type {Locale} from './events';

// Generate a fresh URL: never copy the current query string, personal data,
// reservation references, tokens, or tracking parameters to a social network.
export function eventShareUrl(origin:string,locale:Locale,id:string,language:string=locale){
 if(!isEventId(id))return '';
 try{
  const base=new URL(origin);
  if(!['https:','http:'].includes(base.protocol)||base.username||base.password)return '';
  const url=new URL('/'+(locale==='ar'?'ar':'fr')+'/events/'+encodeURIComponent(id),base.origin);
  if(locale==='fr'&&language!=='fr'&&language!=='ar'&&/^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8}){0,2}$/.test(language))url.searchParams.set('lang',language);
  return url.toString();
 }catch{return '';}
}
export function sharedEventId(search:string):string|null{
 const id=new URLSearchParams(search).get('event');
 return isEventId(id)?id:null;
}
export function socialLinks(url:string,text:string){
 if(!url)return {whatsapp:'',facebook:''};
 return {
  whatsapp:'https://wa.me/?text='+encodeURIComponent(text+'\n'+url),
  facebook:'https://www.facebook.com/sharer/sharer.php?u='+encodeURIComponent(url),
 };
}
