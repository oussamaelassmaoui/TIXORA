'use client';
import {useCallback,useEffect,useState} from 'react';
import {api} from './api';
import type {Locale} from './events';

type Language={code:string;name:string};
type TranslationResult={map:Record<string,string>;pending:boolean;failed?:boolean};
type TranslationMemory=Record<string,TranslationResult>;
const MEMORY_LANGUAGES=5;
export function rememberTranslation(previous:TranslationMemory,language:string,value:TranslationResult):TranslationMemory{
 const next={...previous};
 delete next[language];
 next[language]=value;
 const keys=Object.keys(next);
 for(const key of keys.slice(0,Math.max(0,keys.length-MEMORY_LANGUAGES)))delete next[key];
 return next;
}
const native:Language[]=[{code:'fr',name:'Français'},{code:'ar',name:'العربية'}];
export const rtlLanguage=(code:string)=>/^(ar|fa|he|ur|ps|yi)(-|$)/.test(code);
export function usePublicTranslation(locale:Locale){
 const [languages,setLanguages]=useState(native);
 const [target,setTarget]=useState<string>(locale);
 const [memory,setMemory]=useState<TranslationMemory>({});
 const result=memory[target];
 useEffect(()=>{
   let active=true;
   void api<{languages:Language[]}>('translation-languages').then(data=>{
     if(!active)return;
     const extra=(data.languages??[]).filter(l=>l.code!=='fr'&&l.code!=='ar');
     setLanguages([...native,...extra]);
     const requested=new URLSearchParams(window.location.search).get('lang');
     if(locale==='fr'&&extra.some(l=>l.code===requested))setTarget(requested!);
   }).catch(()=>{});
   return()=>{active=false;};
 },[locale]);
 const extra=target!=='fr'&&target!=='ar';
 useEffect(()=>{
   if(!extra)return;
   let active=true,inFlight=false,previousCount=-1;let timer:ReturnType<typeof setTimeout>|undefined;
   const load=async()=>{
     if(inFlight||!active)return;inFlight=true;let delay=60000;
     try{
       const data=await api<{translations:Record<string,string>;pending:boolean;unavailable?:boolean}>('translations/'+encodeURIComponent(target));
       const count=Object.keys(data.translations).length;
       if(data.pending&&!data.unavailable)delay=count>previousCount?5000:15000;
       previousCount=count;
       if(active)setMemory(old=>rememberTranslation(old,target,{map:data.translations,pending:data.pending,failed:data.unavailable}));
     }catch{
       if(active)setMemory(old=>rememberTranslation(old,target,{map:old[target]?.map??{},pending:true,failed:true}));
     }finally{inFlight=false;if(active)timer=setTimeout(()=>{void load();},delay);}
   };
   void load();
   return()=>{active=false;clearTimeout(timer);};
 },[target,extra]);
 const tx=useCallback((source:string)=>{
   if(!extra||!result)return source;
   return Object.prototype.hasOwnProperty.call(result.map,source)&&typeof result.map[source]==='string'?result.map[source]:source;
 },[extra,result]);
 const selectLanguage=(language:string)=>{
   // Full navigation intentionally resets the native locale layout and its booking state.
   // eslint-disable-next-line @next/next/no-location-assign-relative-destination
   if(language==='fr'||language==='ar'){window.location.assign('/'+language);return;}
   // eslint-disable-next-line @next/next/no-location-assign-relative-destination
   if(locale==='ar'){window.location.assign('/fr?lang='+encodeURIComponent(language));return;}
   const url=new URL(window.location.href);url.searchParams.set('lang',language);window.history.replaceState(null,'',url);setTarget(language);
 };
 return {languages,target,extra,tx,selectLanguage,pending:extra&&(!result||result.pending),failed:extra&&result?.failed};
}
