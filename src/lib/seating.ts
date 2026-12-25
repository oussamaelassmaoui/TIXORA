export type SeatingMode='free'|'auto'|'choice';
export type Seat={id:string;categoryId:string|null;zone:number;row:number;number:number;label:string;state:'available'|'reserved'|'sold'|'blocked'};
export type SeatMap={mode:SeatingMode;rowSize:number;holdMinutes:number;seats:Seat[];locked?:boolean};
export function categorySeats(seats:readonly Seat[],category:string){return seats.filter(s=>(s.categoryId??'')===category);}
export function validSelection(ids:readonly string[],seats:readonly Seat[],category:string,qty:number){
 const valid=new Set(categorySeats(seats,category).filter(s=>s.state==='available').map(s=>s.id));
 return [...new Set(ids)].filter(id=>valid.has(id)).slice(0,Number.isInteger(qty)&&qty>=1&&qty<=5?qty:0);
}
export function toggleSeat(ids:readonly string[],id:string,max:number){
 return ids.includes(id)?ids.filter(x=>x!==id):ids.length<max?[...ids,id]:[...ids];
}

// The API supplies today's date in Africa/Casablanca. Keep today inclusive.
export function seatingEvents<T extends {id:string;date:string;title:Record<'fr'|'ar',string>}>(events:readonly T[],today:string,query=''):T[]{
 const needle=query.trim().toLocaleLowerCase();
 return events.filter(e=>e.date>=today&&(!needle||[e.title.fr,e.title.ar,e.date].join(' ').toLocaleLowerCase().includes(needle)))
  .sort((a,b)=>a.date.localeCompare(b.date)||a.title.fr.localeCompare(b.title.fr)||a.id.localeCompare(b.id));
}
export function seatCounts(seats:readonly Seat[]){
 const counts={total:seats.length,available:0,reserved:0,sold:0,blocked:0};
 for(const seat of seats)counts[seat.state]++;
 return counts;
}
