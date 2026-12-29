import type {Localized} from './events';
export type FinanceEvent={id:string;title:Localized;date:string;organizer:string;rateBps:number|null};
export type SettlementDirection='to_platform'|'to_organizer';
export type Settlement={id:string;direction:SettlementDirection;amountCents:number;reference:string;transferDate:string;recordedAt:string;voidedAt:string|null;voidReason:string|null};
export type FinanceReport=FinanceEvent&{
 rateLocked:boolean;rateHistory:{rateBps:number;date:string}[];settlements:Settlement[];
 cancellationFeeCents?:number;pendingCancellationFeeCents?:number;
 grossCents:number;refundedCents:number;pendingRefundCents:number;netCents:number;availableCents:number;
 commissionCents:number|null;organizerShareCents:number|null;commissionAvailableCents:number|null;organizerAvailableCents:number|null;
 platformRecordedCents:number;organizerRecordedCents:number;platformRoomCents:number|null;organizerRoomCents:number|null;
 platformExcessCents:number|null;organizerExcessCents:number|null;
};
// Exact decimal parsing, without floating-point currency multiplication or scientific notation.
export function decimalHundredths(value:string,max:number):number|null{
 const match=/^(\d{1,13})(?:[.,](\d{1,2}))?$/.exec(value.trim());
 if(!match)return null;
 const amount=Number(match[1])*100+Number((match[2]??'').padEnd(2,'0'));
 return Number.isSafeInteger(amount)&&amount<=max?amount:null;
}
export function financeAccess(role:string){return role==='admin'||role==='organizer';}
