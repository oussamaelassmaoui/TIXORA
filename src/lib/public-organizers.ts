import {cache} from 'react';
import {parseDirectory,parseProfile,parsePast,type OrganizerProfile,type OrganizerPast,type OrganizerSummary} from './organizers';
const get=async(path:string)=>fetch((process.env.LARAVEL_API_URL||'http://127.0.0.1:8000/api').replace(/\/+$/,'')+path,{cache:'no-store',headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000)});
export const loadOrganizers=cache(async():Promise<{ok:true;profiles:OrganizerSummary[]}|{ok:false}>=>{
 try{const r=await get('/organizers');if(!r.ok)return {ok:false};return {ok:true,profiles:parseDirectory(await r.json())};}catch{return {ok:false};}
});
export const loadOrganizer=cache(async(slug:string):Promise<{kind:'ok';profile:OrganizerProfile;past:OrganizerPast[]}|{kind:'missing'|'error'}>=>{
 try{const r=await get('/organizers/'+encodeURIComponent(slug));if(r.status===404)return {kind:'missing'};if(!r.ok)return {kind:'error'};const raw=await r.json();const p=parseProfile(raw.profile);if(!p||p.slug!==slug)return {kind:'error'};return {kind:'ok',profile:p,past:parsePast(raw.past)};}catch{return {kind:'error'};}
});
