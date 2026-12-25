'use client';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {api} from './api';
import {currencies,estimatedPrice,formatMad,isCurrency,normalizeSnapshot,requestedCurrency,type CurrencyPreference,type RateSnapshot} from './currency';
import {readPreference,writePreference,subscribePreference} from './currency-preference';

const serverPreference=():CurrencyPreference=>'auto';
const countryKey='tixora:country:v1';
type CountrySnapshot={country:string|null;expires:number};
function readCountry():CountrySnapshot|null{
 try{
  const value=JSON.parse(sessionStorage.getItem(countryKey)??'null') as CountrySnapshot|null;
  return value&&typeof value.expires==='number'&&value.expires>Date.now()&&(value.country===null||typeof value.country==='string'&&/^[A-Z]{2}$/.test(value.country))?value:null;
 }catch{return null;}
}
function rememberCountry(country:string|null):CountrySnapshot{
 const value={country,expires:Date.now()+(country?30*60000:5*60000)};
 try{sessionStorage.setItem(countryKey,JSON.stringify(value));}catch{}
 return value;
}

export function useCurrency(language:string){
 const preference=useSyncExternalStore(subscribePreference,readPreference,serverPreference);
 const [country,setCountry]=useState<string|null>(null);
 useEffect(()=>{
  if(preference!=='auto')return;
  let active=true,inFlight=false,timer:ReturnType<typeof setTimeout>|undefined;
  const schedule=(expires:number)=>{clearTimeout(timer);if(active)timer=setTimeout(()=>void refresh(),Math.max(1000,expires-Date.now()))};
  const refresh=async()=>{
   if(!active||inFlight||readPreference()!=='auto')return;
   if(document.visibilityState!=='visible'){schedule(Date.now()+60000);return;}
   inFlight=true;
   try{
    let current=readCountry();
    if(!current){
     let code:string|null=null;
     try{
      const data=await api<{country:unknown}>('visitor-country');
      if(typeof data.country==='string'&&/^[A-Z]{2}$/.test(data.country))code=data.country;
     }catch{}
     if(!active)return;
     current=rememberCountry(code);
    }
    if(active){setCountry(current.country);schedule(current.expires);}
   }finally{inFlight=false;}
  };
  // Defer browser state updates until after hydration; manual preferences skip geolocation.
  const initial=setTimeout(()=>void refresh(),0);
  window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);
  return()=>{active=false;clearTimeout(initial);clearTimeout(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
 },[preference]);
 const [snapshot,setSnapshot]=useState<RateSnapshot|null>(null);
 const [loading,setLoading]=useState(true);
 const [clientNow,setClientNow]=useState(0);
 useEffect(()=>{
  let active=true,inFlight=false,lastAttempt=0,timer:ReturnType<typeof setTimeout>|undefined;
  const schedule=(delay:number)=>{clearTimeout(timer);if(active)timer=setTimeout(()=>{if(document.visibilityState==='visible')void load();else schedule(120000)},delay)};
  const load=async()=>{
   if(!active||inFlight)return;
   inFlight=true;lastAttempt=Date.now();
   let delay=120000;
   try{
    const response=await api<unknown>('currency-rates');
    if(active){const now=Date.now(),value=normalizeSnapshot(response,now);setClientNow(now);setSnapshot(value);if(value&&Object.keys(value.rates).length)delay=3600000;}
   }
   catch{if(active)setClientNow(Date.now());}
   finally{if(active){setLoading(false);schedule(delay)}inFlight=false;}
  };
  void load();
  const focus=()=>{setClientNow(Date.now());if(Date.now()-lastAttempt>60000)void load()};
  window.addEventListener('focus',focus);
  return()=>{active=false;clearTimeout(timer);window.removeEventListener('focus',focus);};
 },[]);
 const requested=requestedCurrency(preference,country);
 const current=clientNow&&snapshot?normalizeSnapshot(snapshot,clientNow):null;
 const options=currencies.filter(code=>code==='MAD'||Boolean(current?.rates[code]));
 const active=options.includes(requested)?requested:'MAD';
 const rate=current?.rates[active];
 const select=(value:CurrencyPreference)=>{if(value==='auto'||isCurrency(value)&&options.includes(value))writePreference(value)};
 const format=(cents:number)=>estimatedPrice(cents,active,rate,language);
 const original=(cents:number)=>formatMad(cents,language);
 return {active,requested,options,rate,preference,country,stale:current?.stale??true,loading,select,format,original};
}
