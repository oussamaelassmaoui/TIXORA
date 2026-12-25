import type {Locale} from './events';
export type RefundStatus='refund_pending'|'refunded'|'partial_pending'|'partial_refunded';
export type RefundFields={activeQuantity?:number;cancelledQuantity?:number;refundedAmount?:number;refundPendingAmount?:number;refundStatus?:RefundStatus|null};
export type RefundRecord={id:string;orderId:string;quantity:number;amount:number;status:'pending'|'confirmed';reason:string;requestedBy:string|null;confirmedBy:string|null;date:string;confirmedAt:string|null};
export function activeQuantity(o:RefundFields&{quantity:number;status:string}){return o.status==='cancelled'?0:o.activeQuantity??o.quantity;}
export function refundLabel(s:RefundStatus,locale:Locale){return ({
 refund_pending:{fr:'Remboursement en attente',ar:'استرجاع قيد الانتظار'},refunded:{fr:'Remboursé',ar:'تم الاسترجاع'},
 partial_pending:{fr:'Annulation partielle · remboursement en attente',ar:'إلغاء جزئي · استرجاع قيد الانتظار'},partial_refunded:{fr:'Partiellement remboursé',ar:'استرجاع جزئي'}
})[s][locale];}
export function refundAmountCents(unit:number,count:number){return Math.round(unit*100)*count;}
export function cancellationText(hours:number,partial:boolean,locale:Locale){
 return hours<0?(locale==='ar'?'لا يسمح بالإلغاء الاختياري من طرف الزبون.':'Annulation volontaire non autorisée.'):(locale==='ar'?'الإلغاء إلى غاية '+hours+' ساعة قبل البداية.':'Annulation jusqu’à '+hours+' h avant le début.')+(partial?(locale==='ar'?' الإلغاء الجزئي متاح.':' Annulation partielle autorisée.'):'');
}
