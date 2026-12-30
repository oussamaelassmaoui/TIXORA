import type {RefundFields,RefundReceipt} from './refunds';
import type {Localized} from './events';
export type CustomerOrderStatus='pending'|'paid'|'cancelled';
export type CustomerTicket={code:string;used:boolean;seatLabel?:string|null;refundId?:string|null};
export type CustomerOrder=RefundFields&{canCancel?:boolean;allowPartial?:boolean;cancelHours?:number;
 id:string;seatLabels?:string[]|null;seatHoldExpiresAt?:string|null;quantity:number;amount:number;promoCode?:string|null;discount?:number;status:CustomerOrderStatus;createdAt:string;
 category:{id:string;fr:string;ar:string;price:number}|null;
 event:{title:Localized;city:Localized;venue:Localized;date:string;image:string;status:string};
 tickets:CustomerTicket[];refunds?:RefundReceipt[];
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

export type WalletView='all'|'upcoming'|'used'|'cancelled';
export function walletOrders(orders:readonly CustomerOrder[],view:WalletView,today:string){
 return orders.filter(o=>view==='all'||(view==='upcoming'?o.status!=='cancelled'&&o.event.status==='published'&&o.event.date>=today&&(o.status==='pending'||o.tickets.some(t=>ticketState(o,t,today)==='valid')):view==='used'?o.tickets.some(t=>ticketState(o,t,today)==='used'):o.status==='cancelled'||o.tickets.some(t=>Boolean(t.refundId))));
}
// Current status snapshots, not a history of messages or delivery confirmations.
export function customerActivity(orders:readonly CustomerOrder[],today:string){
 return [...orders].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,8).map(order=>{
  const state=order.refundStatus??(order.status==='paid'&&order.event.status==='published'&&order.event.date>=today&&order.tickets.some(t=>ticketState(order,t,today)==='valid')?'ready':order.status);
  return {key:order.id+':'+state,order,state};
 });
}

export function walletSearch(order:CustomerOrder,query:string){
 const normalize=(value:string)=>value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase();
 return normalize([order.id,order.event.title.fr,order.event.title.ar,order.event.city.fr,order.event.city.ar,order.event.venue.fr,order.event.venue.ar].join(' ')).includes(normalize(query.trim()));
}
