import type {Locale} from './events';
export type RefundStatus='refund_pending'|'refunded'|'partial_pending'|'partial_refunded';
export type CancellationFeeType='percent'|'fixed';
export type CancellationFeePolicy={cancelFeeType?:CancellationFeeType;cancelFeeValue?:number};
export type RefundFields=CancellationFeePolicy&{activeQuantity?:number;cancelledQuantity?:number;refundedAmount?:number;refundPendingAmount?:number;refundStatus?:RefundStatus|null};
export type RefundReceipt={id:string;orderId:string;quantity:number;amount:number;feeAmount?:number;status:'pending'|'confirmed';date:string;confirmedAt:string|null};
export type RefundRecord=RefundReceipt&{reason:string;requestedBy:string|null;confirmedBy:string|null};
export function activeQuantity(o:RefundFields&{quantity:number;status:string}){return o.status==='cancelled'?0:o.activeQuantity??o.quantity;}
export function refundLabel(s:RefundStatus,locale:Locale){return ({
 refund_pending:{fr:'Remboursement en attente',ar:'استرجاع قيد الانتظار'},refunded:{fr:'Remboursé',ar:'تم الاسترجاع'},
 partial_pending:{fr:'Annulation partielle · remboursement en attente',ar:'إلغاء جزئي · استرجاع قيد الانتظار'},partial_refunded:{fr:'Partiellement remboursé',ar:'استرجاع جزئي'}
})[s][locale];}
export function refundAmountCents(unit:number,count:number){return Math.round(unit*100)*count;}
export function cancellationText(hours:number,partial:boolean,locale:Locale){
 return hours<0?(locale==='ar'?'لا يسمح بالإلغاء الاختياري من طرف الزبون.':'Annulation volontaire non autorisée.'):(locale==='ar'?'الإلغاء إلى غاية '+hours+' ساعة قبل البداية.':'Annulation jusqu’à '+hours+' h avant le début.')+(partial?(locale==='ar'?' الإلغاء الجزئي متاح.':' Annulation partielle autorisée.'):'');
}

// Values are basis points (15% = 1500) or integer MAD centimes (30 MAD = 3000).
export function cancellationQuote(unit:number,count:number,policy:CancellationFeePolicy,full=false){
 const cents=Math.round(unit*100),value=policy.cancelFeeValue??0;
 const fee=full?0:Math.min(cents,policy.cancelFeeType==='fixed'?value:Math.floor((cents*value+5000)/10000));
 return {grossCents:cents*count,feeCents:fee*count,refundCents:(cents-fee)*count};
}
export function cancellationFeeText(policy:CancellationFeePolicy,locale:Locale){
 const value=policy.cancelFeeValue??0,ar=locale==='ar';
 if(!value)return ar?'بدون رسوم إلغاء.':'Sans frais d’annulation.';
 const format=new Intl.NumberFormat(ar?'ar-MA':'fr-MA',{maximumFractionDigits:2});
 return (ar?'رسوم الإلغاء لكل تذكرة: ':'Frais d’annulation par billet : ')+format.format(value/100)+(policy.cancelFeeType==='fixed'?(ar?' درهم (في حدود المبلغ المدفوع).':' MAD (plafonnés au prix payé).'):(ar?'٪ من السعر المدفوع.':' % du prix payé.'));
}
