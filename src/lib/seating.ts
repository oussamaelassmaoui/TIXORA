export type SeatingMode='free'|'auto'|'choice';
export type Seat={id:string;categoryId:string|null;zone:number;row:number;number:number;label:string;state:'available'|'reserved'|'sold'|'blocked'};
export type SeatMap={mode:SeatingMode;rowSize:number;holdMinutes:number;seats:Seat[];locked?:boolean;layout?:SeatZoneLayout[]};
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

export const seatZoneColors=['violet','gold','blue','teal','rose','slate'] as const;
export type SeatZoneColor=typeof seatZoneColors[number];
export type SeatZoneLayout={categoryId:string|null;capacity:number;rowSize:number;aisleAfter:number;color:SeatZoneColor};
export type SeatZone={id:string;name:string;capacity?:number;price:number};
// Existing maps may have no layout document; infer their real zone order from persisted seats.
export function studioLayout(zones:readonly SeatZone[],map:SeatMap):SeatZoneLayout[]{
 const byZone=new Map(zones.map(z=>[z.id,z]));
 const result:SeatZoneLayout[]=[];
 const colors:SeatZoneColor[]=['violet','blue','teal','rose','slate','gold'];
 const stored=map.layout??[];
 const ids=stored.length?stored.map(z=>z.categoryId??''):Array.from(new Set(map.seats.map(s=>s.categoryId??'')));
 for(const id of [...new Set([...ids,...zones.map(z=>z.id)])]){
  const zone=byZone.get(id);if(!zone)continue;
  const old=stored.find(z=>(z.categoryId??'')===id);
  const width=old?.rowSize??map.rowSize;
  result.push({categoryId:id||null,capacity:zone.capacity??0,rowSize:width,aisleAfter:old?.aisleAfter??0,color:old?.color??(/vip/i.test(zone.name)?'gold':colors.find(c=>c!=='gold'&&!result.some(r=>r.color===c))??colors[result.length%colors.length])});
 }
 return result;
}
export function previewZoneSeats(layout:SeatZoneLayout,zone:number):Seat[]{
 if(!Number.isInteger(layout.capacity)||layout.capacity<1||layout.capacity>5000||!Number.isInteger(layout.rowSize)||layout.rowSize<1||layout.rowSize>40)return [];
 return Array.from({length:layout.capacity},(_,i)=>{
  const row=Math.floor(i/layout.rowSize)+1,number=i%layout.rowSize+1,label='Z'+zone+'-R'+row+'-S'+number;
  return {id:'preview-'+label,categoryId:layout.categoryId,zone,row,number,label,state:'available'};
 });
}
export function studioLayoutValid(layout:readonly SeatZoneLayout[],capacity:number):boolean{
 return layout.length>0&&layout.length<=8&&capacity<=5000&&layout.reduce((n,z)=>n+z.capacity,0)===capacity&&
 new Set(layout.map(z=>z.categoryId)).size===layout.length&&layout.every(z=>Number.isInteger(z.capacity)&&z.capacity>0&&Number.isInteger(z.rowSize)&&z.rowSize>=1&&z.rowSize<=40&&Number.isInteger(z.aisleAfter)&&z.aisleAfter>=0&&z.aisleAfter<z.rowSize&&seatZoneColors.includes(z.color));
}
export function moveStudioZone(layout:readonly SeatZoneLayout[],id:string|null,direction:-1|1):SeatZoneLayout[]{
 const i=layout.findIndex(z=>z.categoryId===id),next=i+direction;
 if(i<0||next<0||next>=layout.length)return [...layout];
 const result=[...layout];[result[i],result[next]]=[result[next],result[i]];return result;
}
export function reorderStudioZone(layout:readonly SeatZoneLayout[],source:string,target:string):SeatZoneLayout[]{
 const from=layout.findIndex(z=>(z.categoryId??'')===source),to=layout.findIndex(z=>(z.categoryId??'')===target);
 if(from<0||to<0||from===to)return [...layout];
 const result=[...layout];const [zone]=result.splice(from,1);result.splice(to,0,zone);return result;
}

// Read-only presentation of the actual server inventory. Never create synthetic seat IDs.
export type PublicSeatTariff=SeatZone & {priceLabel:string;selectable:boolean};
export function publicSeatZones(map:SeatMap,tariffs:readonly PublicSeatTariff[]){
 const ordered=[...map.seats].sort((a,b)=>a.zone-b.zone||a.row-b.row||a.number-b.number);
 const groups=new Map<string,Seat[]>();
 for(const seat of ordered){const id=seat.categoryId??'';const group=groups.get(id);if(group)group.push(seat);else groups.set(id,[seat]);}
 const zones=Array.from(groups,([id,seats])=>({id,name:tariffs.find(t=>t.id===id)?.name??('Zone '+seats[0].zone),price:tariffs.find(t=>t.id===id)?.price??0,capacity:seats.length}));
 return studioLayout(zones,{...map,seats:ordered}).map(layout=>{
  const id=layout.categoryId??'',seats=groups.get(id)??[],tariff=tariffs.find(t=>t.id===id);
  return {id,layout,seats,number:seats[0]?.zone??0,tariff,counts:seatCounts(seats)};
 });
}

// Suggest a contiguous available run in the chosen zone, without crossing its aisle.
export function adjacentAvailableSeats(seats:readonly Seat[],qty:number,aisleAfter=0):string[]{
 if(!Number.isInteger(qty)||qty<1||qty>5)return [];
 let run:Seat[]=[];
 for(const s of [...seats].sort((a,b)=>a.zone-b.zone||a.row-b.row||a.number-b.number)){
  if(s.state!=='available'){run=[];continue;}
  const last=run.at(-1);
  if(last&&(last.zone!==s.zone||last.row!==s.row||last.number+1!==s.number||(aisleAfter>0&&s.number===aisleAfter+1)))run=[];
  run.push(s);
  if(run.length===qty)return run.map(x=>x.id);
 }
 return [];
}
