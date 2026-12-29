import {activeQuantity,type RefundFields,type RefundRecord} from './refunds';
import type {PromoRecord} from './promo';
import type {EventRecord,EventCategory} from './events';
export type EventStatus='published'|'draft'|'archived';
export type OrderStatus='paid'|'pending'|'cancelled';
export type AdminEvent=EventRecord & {capacity:number;remaining?:number;status:EventStatus;createdAt?:string|null;organizer_id?:number|null;organizer_name?:string|null};
// Sort a copy for the Events section; keep the source ordering elsewhere.
export function newestEvents<T extends {createdAt?:string|null}>(events:readonly T[]):T[]{
 const timestamp=(event:T)=>{const value=event.createdAt?Date.parse(event.createdAt):NaN;return Number.isFinite(value)?value:Number.NEGATIVE_INFINITY;};
 return [...events].sort((a,b)=>{const x=timestamp(a),y=timestamp(b);return x===y?0:y>x?1:-1;});
}
export type AdminOrder=RefundFields&{id:string;eventId:string;seatLabels?:string[]|null;seatHoldExpiresAt?:string|null;customer:string;email:string;quantity:number;unitPrice:number;promoCode?:string|null;discount?:number;method:'online'|'cash';status:OrderStatus;ticketCategory?:{id:string;fr:string;ar:string;price:number}|null;date:string;paidDate:string|null;ticketEmailStatus?:'queued'|'sending'|'sent'|'failed'|null;ticketEmailSentAt?:string|null};
export type StaffUser={id:number;name:string;role:'admin'|'manager'|'scanner'|'organizer'};
// UI capabilities mirror the server gates; the backend always enforces ownership.
export function workspaceCapabilities(role:StaffUser['role']){
 return {organizer:role==='organizer',globalAdmin:role==='admin',manageExtras:role==='admin'||role==='organizer'};
}
export function eventStatusChoices(role:StaffUser['role'],event:AdminEvent|null):EventStatus[]{
 if(role==='manager'&&event?.organizer_id&&event.status!=='published')return ['draft','archived'];
 return ['draft','published','archived'];
}
export type CheckIn={id:number;customer:string;event:Record<'fr'|'ar',string>;operator:string|null;checkedAt:string};
export type Staff={id:string;name:string;email:string;role:'manager'|'scanner'|'organizer';eventId?:string|null;active:boolean;accountReady:boolean};
export type AdminTicketRecord={id?:number;createdAt?:string|null;code:string;orderId:string;used:boolean;seatLabel?:string|null;refundId?:string|null;checkedAt?:string|null;checkedBy?:string|null};
export type AdminData={eventCategories?:EventCategory[];refunds?:RefundRecord[];promos?:PromoRecord[];events:AdminEvent[];orders:AdminOrder[];checked:string[];staff:Staff[];ticketRecords:AdminTicketRecord[];today:string};
export function gross(o:AdminOrder){return Math.round(o.quantity*o.unitPrice*100)/100;}
export function total(o:AdminOrder){return Math.round((gross(o)-(o.refundedAmount??0))*100)/100;}
export function paidOrders(data:AdminData){return data.orders.filter(o=>o.status==='paid');}
export function sold(data:AdminData,id:string){return paidOrders(data).filter(o=>o.eventId===id).reduce((sum,o)=>sum+activeQuantity(o),0);}
// The previous API returned ascending ticket IDs; reverse that legacy order if metadata is absent.
export function newestTicketRecords(records:readonly AdminTicketRecord[]):AdminTicketRecord[]{
 const time=(value?:string|null)=>{const parsed=value?Date.parse(value):NaN;return Number.isFinite(parsed)?parsed:null;};
 return records.map((record,index)=>({record,index})).sort((a,b)=>{
  const x=time(a.record.createdAt),y=time(b.record.createdAt);
  if(x!==null&&y!==null&&x!==y)return y-x;
  if(x!==null&&y===null)return -1;
  if(x===null&&y!==null)return 1;
  if(a.record.id!==undefined&&b.record.id!==undefined&&a.record.id!==b.record.id)return b.record.id-a.record.id;
  return b.index-a.index;
 }).map(({record})=>record);
}
export function newestCheckIns<T extends {checkedAt?:string|null}>(records:readonly T[]):T[]{
 const time=(value?:string|null)=>{const parsed=value?Date.parse(value):NaN;return Number.isFinite(parsed)?parsed:0;};
 return [...records].sort((a,b)=>time(b.checkedAt)-time(a.checkedAt));
}
export function tickets(data:AdminData){return newestTicketRecords(data.ticketRecords).flatMap(t=>{if(t.refundId)return [];const order=data.orders.find(o=>o.id===t.orderId&&o.status==='paid');return order?[{code:t.code,order,used:t.used,seatLabel:t.seatLabel,checkedAt:t.checkedAt??null,checkedBy:t.checkedBy??null}]:[];});}
export function stats(data:AdminData){const paid=paidOrders(data);return {revenue:paid.reduce((sum,o)=>sum+total(o),0),sold:paid.reduce((sum,o)=>sum+activeQuantity(o),0),orders:data.orders.filter(o=>activeQuantity(o)>0).length,checkins:tickets(data).filter(t=>t.used).length};}

export type RefundTarget={orderId:string;code?:string};
// The backend remains authoritative; this only controls which actions and initial
// choices the admin interface offers.
export function refundableTickets(data:AdminData,orderId:string){
 const order=data.orders.find(o=>o.id===orderId);
 if(!order||order.status!=='paid'||activeQuantity(order)<=0||order.refundStatus?.includes('pending'))return [];
 return data.ticketRecords.filter(t=>t.orderId===orderId&&!t.used&&!t.refundId);
}
export function initialRefundSelection(data:AdminData,target?:RefundTarget|null){
 if(!target)return {orderId:'',codes:[] as string[],unavailable:false};
 const eligible=refundableTickets(data,target.orderId);
 if(!eligible.length||(target.code!==undefined&&!eligible.some(t=>t.code===target.code)))return {orderId:'',codes:[] as string[],unavailable:true};
 // A ticket action never selects its siblings. Order actions select a sole eligible
 // ticket automatically, but require an explicit selection when several remain.
 return {orderId:target.orderId,codes:target.code!==undefined?[target.code]:eligible.length===1?[eligible[0].code]:[],unavailable:false};
}
