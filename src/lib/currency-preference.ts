import {isCurrency,type CurrencyPreference} from './currency';

const preferenceKey='tixora:currency:v2:preference';
const event='tixora:currency-change';
let memory:CurrencyPreference='auto';
export function readPreference():CurrencyPreference {
 try{
  const value=localStorage.getItem(preferenceKey);
  if(value==='auto'||isCurrency(value))return value;
 }catch{}
 try{
  const value=sessionStorage.getItem(preferenceKey);
  if(value==='auto'||isCurrency(value))return value;
 }catch{}
 return memory;
}
export function writePreference(value:CurrencyPreference){
 if(value!=='auto'&&!isCurrency(value))return;
 memory=value;
 try{localStorage.setItem(preferenceKey,value)}catch{}
 try{sessionStorage.setItem(preferenceKey,value)}catch{}
 window.dispatchEvent(new Event(event));
}
export function subscribePreference(listener:()=>void){
 const changed=(e:StorageEvent)=>{if(e.key===preferenceKey||e.key===null)listener()};
 window.addEventListener('storage',changed);
 window.addEventListener(event,listener);
 return()=>{window.removeEventListener('storage',changed);window.removeEventListener(event,listener)};
}
