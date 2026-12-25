import {parseOrganizerIdentity,organizerImage,organizerSlug,type OrganizerIdentity,type Localized,type Locale} from './events';
export type OrganizerProfile=OrganizerIdentity&{description:string;city:string;country:string;cover:string|null;website:string;instagram:string;facebook:string;tiktok:string;contactEmail:string;phone:string};
export type OrganizerSummary=OrganizerProfile&{total:number;upcoming:number};
export type OrganizerPast={id:string;title:Localized;city:Localized;date:string;image:string};
export type OrganizerAdmin={id:number;accountName:string;active:boolean;profile:(OrganizerProfile&{published:boolean;adminHidden:boolean})|null};
const text=(v:unknown,max=3000)=>typeof v==='string'?v.slice(0,max):'';
export function safeHttps(v:unknown,domain?:string):string{
 try{const u=new URL(typeof v==='string'?v:'');return u.protocol==='https:'&&!u.username&&!u.password&&(!domain||u.hostname===domain||u.hostname.endsWith('.'+domain))?u.href:'';}catch{return '';}
}
export const organizerPath=(locale:Locale,slug?:string)=>'/'+locale+'/organisateurs'+(slug?'/'+encodeURIComponent(slug):'');
export function parseProfile(raw:unknown):OrganizerProfile|null{
 const identity=parseOrganizerIdentity(raw);if(!identity)return null;
 const r=raw as Record<string,unknown>;
 return {...identity,description:text(r.description),city:text(r.city,100),country:text(r.country,100),cover:organizerImage(r.cover),
 website:safeHttps(r.website),instagram:safeHttps(r.instagram,'instagram.com'),facebook:safeHttps(r.facebook,'facebook.com'),tiktok:safeHttps(r.tiktok,'tiktok.com'),
 contactEmail:text(r.contactEmail,255),phone:text(r.phone,40)};
}
export function parseDirectory(raw:unknown):OrganizerSummary[]{
 if(!Array.isArray(raw))throw Error('Invalid organizers response');
 return raw.flatMap(r=>{const p=parseProfile(r);return p?[{...p,total:Number.isSafeInteger(r.total)&&r.total>=0?r.total:0,upcoming:Number.isSafeInteger(r.upcoming)&&r.upcoming>=0?r.upcoming:0}]:[];});
}
export function parsePast(raw:unknown):OrganizerPast[]{
 if(!Array.isArray(raw))throw Error('Invalid past events response');
 const loc=(v:unknown):Localized=>{const a=v as Partial<Localized>|null;return {fr:text(a?.fr)||text(a?.ar),ar:text(a?.ar)||text(a?.fr)};};
 return raw.flatMap(r=>{if(!r||typeof r.id!=='string'||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!Number.isFinite(Date.parse(r.date))||!loc(r.title).fr)return [];
 return [{id:r.id,title:loc(r.title),city:loc(r.city),date:r.date,image:organizerImage(r.image)||(/^\/images\/(music|festival|conference|art|hero)\.jpg$/.test(r.image)?r.image:'/images/eventora-fallback.svg')}];});
}
export function validOrganizerSlug(v:unknown){return organizerSlug(v);}
