export type PromoRecord={id:string;code:string;type:'percent'|'fixed';value:number;eventId:string|null;categoryId:string|null;expiresOn:string|null;maxUses:number|null;uses:number;active:boolean;paidCount:number;discount:number;revenue:number};
export type PromoQuote={code:string;subtotalCents:number;discountCents:number;totalCents:number;unitCents:number};
export const normalizePromo=(code:string)=>code.trim().toUpperCase();
export const promoKey=(eventId:string,categoryId:string,quantity:number,code:string,unitPrice:number)=>JSON.stringify([eventId,categoryId,quantity,normalizePromo(code),unitPrice]);
export function promoStatus(p:PromoRecord,today:string){
 if(!p.active)return 'inactive';
 if(p.expiresOn&&p.expiresOn<today)return 'expired';
 if(p.maxUses!==null&&p.uses>=p.maxUses)return 'exhausted';
 return 'active';
}
