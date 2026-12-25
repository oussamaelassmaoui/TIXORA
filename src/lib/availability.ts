export type AvailabilityStatus='available'|'limited'|'last'|'sold-out'|'unknown';
export function availability(event:{capacity?:number;remaining?:number}|undefined,fresh=true){
  if(!fresh||!event||typeof event.capacity!=='number'||!Number.isSafeInteger(event.capacity)||event.capacity<1||typeof event.remaining!=='number'||!Number.isSafeInteger(event.remaining)||event.remaining<0||event.remaining>event.capacity)
    return {status:'unknown' as AvailabilityStatus,remaining:null,capacity:null,ratio:0,max:0};
  const {capacity,remaining}=event;
  const ratio=remaining/capacity;
  const status:AvailabilityStatus=remaining===0?'sold-out':ratio<.1?'last':ratio<=.3?'limited':'available';
  return {status,remaining,capacity,ratio,max:Math.min(5,remaining)};
}


export function categoryAvailability(event:{capacity:number;remaining:number;category_mode?:'shared'|'independent';ticket_categories?:{id:string;capacity?:number;remaining?:number}[]}|undefined,id:string,fresh=true){
  const total=availability(event,fresh);
  if(!event||total.status==='unknown')return total;
  const categories=event.ticket_categories??[];
  if(!categories.length)return total;
  const category=categories.find(c=>c.id===id);
  if(!category)return availability(undefined);
  if(event.category_mode!=='independent')return total;
  const own=availability(category,fresh);
  if(own.status==='unknown')return own;
  return {...own,max:Math.min(own.max,total.max)};
}
