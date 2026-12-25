import type {RefundFields} from './refunds';
import type {Localized} from './events';
export type CustomerOrderStatus='pending'|'paid'|'cancelled';
export type CustomerTicket={code:string;used:boolean;seatLabel?:string|null;refundId?:string|null};
export type CustomerOrder=RefundFields&{canCancel?:boolean;allowPartial?:boolean;cancelHours?:number;
 id:string;seatLabels?:string[]|null;seatHoldExpiresAt?:string|null;quantity:number;amount:number;promoCode?:string|null;discount?:number;status:CustomerOrderStatus;createdAt:string;
 category:{id:string;fr:string;ar:string;price:number}|null;
 event:{title:Localized;city:Localized;venue:Localized;date:string;image:string;status:string};
 tickets:CustomerTicket[];
};
export type CustomerData={email:string;orders:CustomerOrder[];today:string};
export function filterCustomerOrders(orders:CustomerOrder[],filter:'all'|'refunds'|CustomerOrderStatus){
 return filter==='all'?orders:orders.filter(o=>filter==='refunds'?Boolean(o.refundStatus):o.status===filter);
}
export function ticketState(order:CustomerOrder,ticket:CustomerTicket,today:string){
 if(ticket.refundId)return 'cancelled';
 if(order.status!=='paid')return 'unavailable';
 if(ticket.used)return 'used';
 if(order.event.status!=='published'||order.event.date<today)return 'expired';
 return 'valid';
}
