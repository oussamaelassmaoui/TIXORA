export type Locale = 'fr' | 'ar';
export type Localized = Record<Locale,string>;
export type Category = string;
export type CategoryIcon='music'|'festival'|'business'|'art'|'sport'|'workshop'|'exhibition'|'other';
export type CategoryColor='purple'|'orange'|'blue'|'pink';
export type EventCategory={id:string;fr:string;ar:string;icon:CategoryIcon;color:CategoryColor;active:boolean;position:number};
export type TicketCategory={id:string;fr:string;ar:string;price:number;capacity?:number;remaining?:number};
export interface EventRecord {
  id: string; organizerProfile?:OrganizerIdentity|null; title: Localized; description: Localized; category: Category; category_label?:Localized;
  ticket_details?:{time?:string;address?:string;organizer?:string;instructions?:Localized}; ticket_categories?:TicketCategory[]; category_mode?:'shared'|'independent';
  seating_mode?:'free'|'auto'|'choice'; seat_hold_minutes?:number; seat_row_size?:number;
  is_featured?:boolean;
  // Optional legacy V22 API fields. Absence must never enable registration.
  waitlist_enabled?:boolean;waitlist_minutes?:number;
  cancel_hours?:number;allow_partial_refunds?:boolean;cancel_fee_type?:'percent'|'fixed';cancel_fee_value?:number;
  city: Localized; venue: Localized; date: string; price: number; image: string;
}
export type PublicEvent = EventRecord & {capacity:number;remaining:number};
const legacyCategories: Record<string,Localized> = {
  music:{fr:'Concerts',ar:'حفلات موسيقية'},
  festival:{fr:'Festivals',ar:'مهرجانات'},
  business:{fr:'Conférences',ar:'مؤتمرات'},
  art:{fr:'Arts & culture',ar:'فن وثقافة'},
  sport:{fr:'Sport',ar:'رياضة'},workshop:{fr:'Ateliers',ar:'ورشات'},exhibition:{fr:'Expositions',ar:'معارض'},other:{fr:'Autres',ar:'أخرى'},
};
export function categoryLabel(event:{category:string;category_label?:Localized},locale:Locale):string {
  return event.category_label?.[locale]||legacyCategories[event.category]?.[locale]||(locale==='ar'?'أخرى':'Autres');
}
export function activeCategories(catalog:EventCategory[]):EventCategory[]{
  return catalog.filter(c=>c.active).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id));
}
export function effectiveCategory(id:string,catalog:EventCategory[]):string{
  return activeCategories(catalog).some(c=>c.id===id)?id:'all';
}
export function editableCategories(catalog:EventCategory[],current?:string):EventCategory[]{
  return catalog.filter(c=>c.active||c.id===current).sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id));
}
export const formatDate = (date:string, locale:Locale, language:string=locale) => new Intl.DateTimeFormat(language===locale?(locale==='ar'?'ar-MA':'fr-MA'):language,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));

export type OrganizerIdentity={slug:string;name:string;logo:string|null;verified:boolean};
export const organizerSlug=(value:unknown):value is string=>typeof value==='string'&&value.length<=64&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
export const organizerImage=(value:unknown):string|null=>typeof value==='string'&&(/^\/api\/covers\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(value)||(value.length<=2800000&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)))?value:null;
export function parseOrganizerIdentity(value:unknown):OrganizerIdentity|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Record<string,unknown>;
 if(!organizerSlug(v.slug)||typeof v.name!=='string'||!v.name.trim())return null;
 return {slug:v.slug,name:v.name.slice(0,100),logo:organizerImage(v.logo),verified:v.verified===true};
}
