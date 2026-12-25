/** Local-only event IDs. No customer data, inventory, or API calls. */
export const FAVORITES_KEY='tixora:favorites:v1';
const CHANGE='tixora:favorites-change';
const EMPTY='[]';
let memory=EMPTY;
let memoryOnly=false;

export function isEventId(value:unknown):value is string {
 return typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
}
export function parseFavorites(raw:string|null):string[]{
 try{
  const data:unknown=JSON.parse(raw??EMPTY);
  return Array.isArray(data)?[...new Set(data.filter(isEventId))].slice(0,1000):[];
 }catch{return [];}
}
// A primitive snapshot is stable across React renders and safe during hydration.
export function readFavoritesSnapshot():string{
 if(!memoryOnly)try{
  memory=JSON.stringify(parseFavorites(localStorage.getItem(FAVORITES_KEY)));
 }catch{memoryOnly=true;}
 return memory;
}
export function serverFavoritesSnapshot(){return EMPTY;}
export function toggleFavorite(id:string){
 if(!isEventId(id))return;
 const current=parseFavorites(readFavoritesSnapshot());
 memory=JSON.stringify(current.includes(id)?current.filter(item=>item!==id):[id,...current].slice(0,1000));
 if(!memoryOnly)try{localStorage.setItem(FAVORITES_KEY,memory);}catch{memoryOnly=true;}
 window.dispatchEvent(new Event(CHANGE));
}
export function subscribeFavorites(listener:()=>void){
 const storage=(event:StorageEvent)=>{if(event.key===FAVORITES_KEY||event.key===null)listener();};
 window.addEventListener('storage',storage);window.addEventListener(CHANGE,listener);
 return()=>{window.removeEventListener('storage',storage);window.removeEventListener(CHANGE,listener);};
}
