import type {Locale,Localized} from './events';
export type WaitlistStatus='waiting'|'offered'|'claimed'|'expired'|'cancelled';
export type WaitlistEntry={id:number;eventId:string;title:Localized;category:Localized|null;status:WaitlistStatus;position:number|null;expiresAt:string|null;price:number|null;orderId:string|null;mailStatus:string|null;customer?:string;email?:string};
export function waitlistLabel(status:WaitlistStatus,locale:Locale){
 return ({waiting:['En attente','قيد الانتظار'],offered:['Place disponible','مكان متاح'],claimed:['Réservation enregistrée','تم تسجيل الحجز'],expired:['Offre expirée','انتهت المهلة'],cancelled:['Annulée','ملغاة']} as const)[status][locale==='ar'?1:0];
}
export function offerSeconds(expiresAt:string|null,now:number){const expiry=expiresAt?Date.parse(expiresAt):NaN;return Number.isFinite(expiry)?Math.max(0,Math.ceil((expiry-now)/1000)):0;}
export function durationLabel(seconds:number){return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');}
