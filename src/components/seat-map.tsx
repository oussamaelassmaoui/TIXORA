'use client';
import {useEffect,useRef,useState} from 'react';
import {RefreshCw} from 'lucide-react';
import {api} from '@/lib/api';
import {categorySeats,validSelection,toggleSeat,type Seat,type SeatMap} from '@/lib/seating';
import type {Locale} from '@/lib/events';

export function SeatGrid({seats,selected=[],locale,onSeat,admin=false,disabled=false}:{seats:Seat[];selected?:string[];locale:Locale;onSeat:(s:Seat)=>void;admin?:boolean;disabled?:boolean}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const rows=new Map<string,Seat[]>();
 for(const seat of seats){const k=seat.zone+'-'+seat.row;const row=rows.get(k)??[];row.push(seat);rows.set(k,row);}
 return <div className="seat-plan">
 <div className="seat-stage">{tr('Scène / devant','المنصة / الأمام')}</div>
 <div className="seat-scroll" tabIndex={0} role="region" aria-label={tr('Plan des places','مخطط المقاعد')} dir="ltr">
 {Array.from(rows.entries()).map(([key,row])=><div className="seat-row" key={key}><span className="seat-row-label">R{row[0].row}</span>{row.map(s=><button type="button" key={s.id} className={'seat-cell '+s.state+(selected.includes(s.id)?' selected':'')} disabled={disabled||(s.state==='reserved'||s.state==='sold')||(!admin&&s.state==='blocked')} aria-pressed={selected.includes(s.id)} aria-label={s.label+' · '+(s.state==='available'?tr('Libre','متاح'):s.state==='reserved'?tr('Réservé','محجوز'):s.state==='sold'?tr('Vendu','مباع'):tr('Bloqué','محظور'))} title={s.label} onClick={()=>onSeat(s)}>{s.number}</button>)}</div>)}
 {!rows.size&&<p>{tr('Aucune place dans cette zone.','لا توجد مقاعد في هذه المنطقة.')}</p>}
 </div>
 <div className="seat-legend">{([['available',tr('Libre','متاح')],['selected',tr('Sélection','اختيار')],['reserved',tr('Réservé','محجوز')],['sold',tr('Vendu','مباع')],['blocked',tr('Bloqué','محظور')]] as const).map(([c,l])=><span key={c}><i className={c}/>{l}</span>)}</div>
 </div>;
}
export default function SeatPicker({eventId,category,qty,ids,onChange,locale,disabled}:{eventId:string;category:string;qty:number;ids:string[];onChange:(ids:string[])=>void;locale:Locale;disabled:boolean}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const [map,setMap]=useState<SeatMap|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 const latest=useRef({ids,category,qty,onChange});useEffect(()=>{latest.current={ids,category,qty,onChange};},[ids,category,qty,onChange]);
 useEffect(()=>{let active=true;let busy=false;
  async function load(){if(busy)return;busy=true;try{
   const data=await api<SeatMap>('events/'+eventId+'/seats');if(!active)return;
   setMap(data);setError(false);const current=latest.current;
   const next=validSelection(current.ids,data.seats,current.category,current.qty);
   if(next.length!==current.ids.length)current.onChange(next);
  }catch{if(active){setMap(null);setError(true);latest.current.onChange([]);}}finally{busy=false;}}
  void load();const interval=window.setInterval(()=>void load(),15000);return()=>{active=false;window.clearInterval(interval);};
 },[eventId,revision]);
 const seats=categorySeats(map?.seats??[],category);
 const selected=validSelection(ids,seats,category,qty);
 return <section className="seat-picker"><div className="seat-picker-head"><strong>{tr('Choisissez vos places','اختر مقاعدك')}</strong><button type="button" className="event-share-action" onClick={()=>setRevision(x=>x+1)} disabled={disabled}><RefreshCw size={15}/>{tr('Actualiser','تحديث')}</button></div>
 {error?<p role="alert">{tr('Plan indisponible. Actualisez avant de réserver.','المخطط غير متاح. حدّث قبل الحجز.')}</p>:!map?<p role="status">{tr('Chargement du plan…','تحميل المخطط…')}</p>:map.mode!=='choice'?<p>{tr('Le mode de placement a changé. Rouvrez cet événement.','تغير نوع المقاعد. افتح الفعالية مجدداً.')}</p>:<>
 <SeatGrid seats={seats} selected={selected} locale={locale} disabled={disabled} onSeat={s=>onChange(toggleSeat(selected,s.id,qty))}/>
 <p role="status">{selected.length} / {qty} · {seats.filter(s=>selected.includes(s.id)).map(s=>s.label).join(', ')}</p><small>{tr('Les places ne sont bloquées qu’après validation de la réservation.','لا يتم حجز المقاعد إلا بعد تأكيد الحجز.')}</small>
 </>}
 </section>;
}
