import {availability,categoryAvailability} from './availability';
import type {PublicEvent} from './events';

export const FEATURED_LIMIT=6;

// Public API supplies only published, current/future events; defensively reject
// explicitly non-public records if another caller supplies them.
export function featuredEvents(events: PublicEvent[]): PublicEvent[] {
  const publicEvents=events.filter(e=>!('status' in e)||e.status==='published');
  const ordered=[...publicEvents].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  const picked=ordered.filter(e=>e.is_featured===true);
  const available=ordered.filter(e=>availability(e).max>0);
  return (picked.length?picked:available.length?available:ordered).slice(0,FEATURED_LIMIT);
}

export function featuredPrice(event: PublicEvent,fresh: boolean): number|null {
  if(!fresh||availability(event,fresh).max===0)return null;
  const categories=event.ticket_categories??[];
  const prices=categories.length?categories.filter(c=>categoryAvailability(event,c.id,fresh).max>0).map(c=>c.price):[event.price];
  const valid=prices.filter(p=>Number.isFinite(p)&&p>=0);
  return valid.length?Math.min(...valid):null;
}

export function slideIndex(ids:string[],activeId:string|null): number {
  const index=activeId===null?-1:ids.indexOf(activeId);
  return Math.max(0,index);
}
export function nextSlide(ids:string[],activeId:string|null,direction:1|-1): string|null {
  return ids.length?ids[(slideIndex(ids,activeId)+direction+ids.length)%ids.length]:null;
}
