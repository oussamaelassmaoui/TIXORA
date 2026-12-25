import {cache} from 'react';
import {parsePublicEvents,type SeoEvent} from './event-seo';

export const loadPublicSeoEvents=cache(async():Promise<{ok:true;events:SeoEvent[]}|{ok:false}>=>{
 try{
  const base=(process.env.LARAVEL_API_URL||'http://127.0.0.1:8000/api').replace(/\/+$/,'');
  const response=await fetch(base+'/events',{cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000)});
  if(!response.ok)return {ok:false};
  return {ok:true,events:parsePublicEvents(await response.json())};
 }catch{return {ok:false};}
});
