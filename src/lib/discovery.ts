import type {PublicEvent} from './events';
export type DiscoveryFilters={date:string;dateTo?:string;maxPrice:string;free:boolean;available:boolean;sort:'newest'|'date'|'price'|'price-desc'};
export const defaultDiscovery:DiscoveryFilters={date:'',dateTo:'',maxPrice:'',free:false,available:false,sort:'newest'};
export function eventMinPrice(event:PublicEvent){
 const prices=(event.ticket_categories??[]).map(c=>c.price).filter(p=>Number.isFinite(p)&&p>=0);
 return prices.length?Math.min(...prices):event.price;
}
export function filterDiscovery(events:readonly PublicEvent[],filters:DiscoveryFilters,fresh:boolean){
 const cap=filters.maxPrice===''?Infinity:Number(filters.maxPrice);
 const filtered=events.filter(e=>(!filters.date||(filters.dateTo?e.date>=filters.date:e.date===filters.date))&&(!filters.dateTo||e.date<=filters.dateTo)&&eventMinPrice(e)<=cap&&(!filters.free||eventMinPrice(e)===0)&&(!filters.available||(fresh&&e.remaining>0)));
 return filters.sort==='date'?[...filtered].sort((a,b)=>a.date.localeCompare(b.date)):filters.sort==='price'?[...filtered].sort((a,b)=>eventMinPrice(a)-eventMinPrice(b)):filters.sort==='price-desc'?[...filtered].sort((a,b)=>eventMinPrice(b)-eventMinPrice(a)):filtered;
}
export function discoveryCities(events:readonly PublicEvent[]){
 const cities=new Map<string,{name:PublicEvent['city'];count:number;image:string}>();
 for(const event of events){const key=event.city.fr;if(!key.trim())continue;const old=cities.get(key);if(old)old.count++;else cities.set(key,{name:event.city,count:1,image:event.image});}
 return [...cities.values()].sort((a,b)=>b.count-a.count||a.name.fr.localeCompare(b.name.fr));
}
export function discoverRecommendations(events:readonly PublicEvent[],favorites:ReadonlySet<string>,city:string){
 const liked=events.filter(e=>favorites.has(e.id));
 const likedCategories=new Set(liked.map(e=>e.category));
 const likedCities=new Set(liked.map(e=>e.city.fr));
 return events.filter(e=>e.remaining>0&&!favorites.has(e.id)).map((event,index)=>({event,index,score:(city&&event.city.fr===city?4:0)+(likedCategories.has(event.category)?3:0)+(likedCities.has(event.city.fr)?2:0)+(event.is_featured?1:0)}))
 .sort((a,b)=>b.score-a.score||a.index-b.index).slice(0,3).map(x=>x.event);
}
