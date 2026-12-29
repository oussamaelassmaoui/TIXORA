'use client';
import {useEffect,useRef,useState,type CSSProperties} from 'react';
import {RefreshCw,ZoomIn,ZoomOut,Maximize,Check} from 'lucide-react';
import {api} from '@/lib/api';
import {categorySeats,validSelection,toggleSeat,publicSeatZones,adjacentAvailableSeats,type PublicSeatTariff,type Seat,type SeatMap,type SeatZoneLayout} from '@/lib/seating';
import type {Locale} from '@/lib/events';

export function SeatGrid({seats,selected=[],locale,onSeat,admin=false,disabled=false,layout,showStage=true,showLegend=true,preview=false}:{seats:Seat[];selected?:string[];locale:Locale;onSeat:(s:Seat)=>void;admin?:boolean;disabled?:boolean;layout?:SeatZoneLayout;showStage?:boolean;showLegend?:boolean;preview?:boolean}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const rows=new Map<string,Seat[]>();
 for(const seat of seats){const k=seat.zone+'-'+seat.row;const row=rows.get(k)??[];row.push(seat);rows.set(k,row);}
 return <div className={'seat-plan'+(layout?' seat-tone-'+layout.color:'')+(!showStage?' seat-plan-inner':'')}>
 {showStage&&<div className="seat-stage">{tr('Scène / devant','المنصة / الأمام')}</div>}
 <div className="seat-scroll" tabIndex={0} role="region" aria-label={tr('Plan des places','مخطط المقاعد')} dir="ltr">
 {Array.from(rows.entries()).map(([key,row])=><div className="seat-row" key={key}><span className="seat-row-label">R{row[0].row}</span>{row.map(s=>{const cls='seat-cell '+s.state+(selected.includes(s.id)?' selected':'')+((layout?.aisleAfter??0)>0&&s.number===(layout?.aisleAfter??0)+1?' seat-aisle':'');return preview?<span key={s.id} className={cls+' seat-preview'} title={s.label}>{s.number}</span>:<button type="button" key={s.id} className={cls} disabled={disabled||(s.state==='reserved'||s.state==='sold')||(!admin&&s.state==='blocked')} aria-pressed={selected.includes(s.id)} aria-label={s.label+' · '+(s.state==='available'?tr('Libre','متاح'):s.state==='reserved'?tr('Réservé','محجوز'):s.state==='sold'?tr('Vendu','مباع'):tr('Bloqué','محظور'))} title={s.label} onClick={()=>onSeat(s)}>{s.number}</button>;})}</div>)}
 {!rows.size&&<p>{tr('Aucune place dans cette zone.','لا توجد مقاعد في هذه المنطقة.')}</p>}
 </div>
 {showLegend&&<div className="seat-legend">{([['available',tr('Libre','متاح')],['selected',tr('Sélection','اختيار')],['reserved',tr('Réservé','محجوز')],['sold',tr('Vendu','مباع')],['blocked',tr('Bloqué','محظور')]] as const).map(([c,l])=><span key={c}><i className={c}/>{l}</span>)}</div>}
 </div>;
}
const ZOOM_LEVELS=[0,48,56,64] as const;
const ROWS_PER_PAGE=12;
type VisualZone=ReturnType<typeof publicSeatZones>[number];

function PublicZone({zone,category,qty,selected,locale,disabled,onChange,onCategoryChange}:{zone:VisualZone;category:string;qty:number;selected:string[];locale:Locale;disabled:boolean;onChange:(ids:string[])=>void;onCategoryChange:(id:string,seatId?:string)=>void}){
 const tr=(fr:string,ar:string)=>locale==='ar'?ar:fr;
 const [page,setPage]=useState(0);
 const rows=[...new Set(zone.seats.map(s=>s.row))];
 const pages=Math.max(1,Math.ceil(rows.length/ROWS_PER_PAGE)),current=Math.min(page,pages-1);
 const currentRows=new Set(rows.slice(current*ROWS_PER_PAGE,(current+1)*ROWS_PER_PAGE));
 const active=zone.id===category,canChoose=Boolean(zone.tariff?.selectable&&zone.counts.available>0);
 return <section className={'seat-visual-zone seat-tone-'+zone.layout.color+(active?' is-active':'')} dir={locale==='ar'?'rtl':'ltr'} aria-label={zone.tariff?.name??tr('Zone '+zone.number,'منطقة '+zone.number)}>
  <div className="seat-visual-zone-head">
   <div><h3><i aria-hidden="true"/>{zone.tariff?.name??tr('Zone '+zone.number,'منطقة '+zone.number)}</h3><span>{zone.counts.available} / {zone.counts.total} {tr('libres','متاحة')}{zone.tariff?' · '+zone.tariff.priceLabel:''}</span></div>
   {active?<span className="seat-visual-current"><Check size={14}/>{tr('Tarif choisi','النوع المختار')}</span>:<button type="button" className="seat-visual-action" disabled={disabled||!canChoose} onClick={()=>onCategoryChange(zone.id)}>{canChoose?tr('Choisir ce tarif','اختر هذا النوع'):tr('Indisponible','غير متاح')}</button>}
  </div>
  <SeatGrid seats={zone.seats.filter(s=>currentRows.has(s.row))} selected={active?selected:[]} layout={zone.layout} locale={locale} showStage={false} showLegend={false} disabled={disabled||!canChoose||(active&&(!Number.isInteger(qty)||qty<1||qty>5))} onSeat={s=>{if(disabled||!canChoose||s.state!=='available'||(s.categoryId??'')!==zone.id)return;if(!active){onCategoryChange(zone.id,s.id);return;}if(Number.isInteger(qty)&&qty>=1&&qty<=5)onChange(toggleSeat(selected,s.id,qty));}}/>
  {pages>1&&<div className="seat-visual-pages"><button type="button" className="seat-visual-action" disabled={current===0} onClick={()=>setPage(current-1)}>{tr('Précédent','السابق')}</button><span>{tr('Rangées','صفوف')} {rows[current*ROWS_PER_PAGE]}–{rows[Math.min(rows.length,(current+1)*ROWS_PER_PAGE)-1]} / {rows.length}</span><button type="button" className="seat-visual-action" disabled={current>=pages-1} onClick={()=>setPage(current+1)}>{tr('Suivant','التالي')}</button></div>}
 </section>;
}

export function PublicSeatPlan({map,tariffs,category,qty,ids,onChange,onCategoryChange,locale,disabled}:{map:SeatMap;tariffs:PublicSeatTariff[];category:string;qty:number;ids:string[];onChange:(ids:string[])=>void;onCategoryChange:(id:string,seatId?:string)=>void;locale:Locale;disabled:boolean}){
 const tr=(fr:string,ar:string)=>locale==='ar'?ar:fr;
 const [zoom,setZoom]=useState(0),[expanded,setExpanded]=useState(false);
 const room=useRef<HTMLDivElement>(null);
 const zones=publicSeatZones(map,tariffs);
 const selected=validSelection(ids,map.seats,category,qty);
 const activeZone=zones.find(z=>z.id===category);
 const suggestion=activeZone?.tariff?.selectable?adjacentAvailableSeats(activeZone.seats,qty,activeZone.layout.aisleAfter):[];
 const selectedSeats=categorySeats(map.seats,category).filter(s=>selected.includes(s.id));
 const tariff=tariffs.find(t=>t.id===category);
 const cols=Math.max(1,...map.seats.map(s=>s.number));
 const gapWidth=(cols-1)*4+(zones.some(z=>z.layout.aisleAfter>0)?24:0)+80;
 const size=ZOOM_LEVELS[zoom];
 const style={'--visual-columns':cols,'--visual-extra':gapWidth+'px','--visual-seat-size':size?size+'px':`clamp(26px, calc((100cqi - ${gapWidth}px) / ${cols}), 42px)`} as CSSProperties;
 return <div className={'seat-visual'+(expanded?' seat-visual-expanded':'')} style={style}>
  <div className="seat-visual-toolbar"><span>{map.seats.length} {tr('places','مقاعد')} · {zones.length} {tr('zones','مناطق')}</span><button type="button" className="seat-visual-action" aria-pressed={expanded} onClick={()=>setExpanded(v=>!v)}><Maximize size={15}/>{expanded?tr('Réduire le plan','تصغير المخطط'):tr('Agrandir le plan','تكبير المخطط')}</button><div className="seat-visual-zoom"><button type="button" className="seat-visual-action" aria-label={tr('Zoom arrière','تصغير')} disabled={zoom===0} onClick={()=>setZoom(v=>v-1)}><ZoomOut size={17}/></button><button type="button" className="seat-visual-action" aria-label={tr('Ajuster le plan','ملاءمة المخطط')} onClick={()=>setZoom(0)}><Maximize size={15}/>{size?size+' px':tr('Ajuster','ملاءمة')}</button><button type="button" className="seat-visual-action" aria-label={tr('Zoom avant','تكبير')} disabled={zoom===ZOOM_LEVELS.length-1} onClick={()=>setZoom(v=>v+1)}><ZoomIn size={17}/></button></div></div>
  <div className="premium-zone-nav">{zones.map((z,i)=><button key={z.id} type="button" className={'seat-visual-action seat-tone-'+z.layout.color} onClick={()=>room.current?.querySelectorAll('.seat-visual-zone')[i]?.scrollIntoView({block:'nearest',behavior:'smooth'})}><i/>{z.tariff?.name??tr('Zone '+z.number,'منطقة '+z.number)}</button>)}{suggestion.length>0&&<button className="seat-visual-action" type="button" disabled={disabled} onClick={()=>onChange(suggestion)}>{tr('Proposer des places côte à côte','اقتراح مقاعد متجاورة')}</button>}</div><p className="seat-visual-hint">{tr('Cliquez sur un siège. Changer de zone remplace la sélection et remet la quantité à 1. Un seul tarif par réservation.','انقر على مقعد. تغيير المنطقة يستبدل الاختيار ويعيد العدد إلى تذكرة واحدة. نوع واحد لكل حجز.')}</p>
  {!zones.length?<p role="alert">{tr('Aucune place disponible dans le plan.','لا توجد مقاعد في المخطط.')}</p>:<div className="seat-visual-scroll" tabIndex={0} role="region" aria-label={tr('Plan complet de la salle','مخطط القاعة الكامل')} dir="ltr"><div className="seat-visual-room" ref={room}>
   <div className="seat-stage">{tr('SCÈNE / DEVANT','المنصة / الأمام')}</div>
   {zones.map(zone=><PublicZone key={zone.id} zone={zone} category={category} qty={qty} selected={selected} locale={locale} disabled={disabled} onChange={onChange} onCategoryChange={onCategoryChange}/>)}
   <div className="seat-visual-entrance">{tr('ENTRÉE','المدخل')}</div>
  </div></div>}
  <div className="seat-legend">{([['available',tr('Libre (couleur de zone)','متاح (لون المنطقة)')],['selected',tr('Sélection','اختيار')],['reserved',tr('Réservé','محجوز')],['sold',tr('Vendu','مباع')],['blocked',tr('Bloqué','محظور')]] as const).map(([c,l])=><span key={c}><i className={c}/>{l}</span>)}</div>
  <div className="seat-visual-summary" role="status"><div><strong>{selected.length} / {Number.isInteger(qty)&&qty>0?qty:0} {tr('places choisies','مقاعد مختارة')}</strong>{tariff&&<span>{tariff.name} · {tariff.priceLabel} / {tr('billet','تذكرة')}</span>}</div>{selectedSeats.length>0&&<div className="seat-visual-chips">{selectedSeats.map(s=><button type="button" className="seat-visual-action" key={s.id} disabled={disabled} aria-label={tr('Retirer '+s.label,'إزالة '+s.label)} onClick={()=>onChange(selected.filter(id=>id!==s.id))}><bdi>{s.label}</bdi> ×</button>)}</div>}</div>
  <small>{tr('Les places ne sont bloquées qu’après validation de la réservation.','لا يتم حجز المقاعد إلا بعد تأكيد الحجز.')}</small>
 </div>;
}

export default function SeatPicker({eventId,category,qty,ids,onChange,locale,disabled,tariffs,onCategoryChange,onMap}:{eventId:string;category:string;qty:number;ids:string[];onChange:(ids:string[])=>void;locale:Locale;disabled:boolean;tariffs:PublicSeatTariff[];onCategoryChange:(id:string,seatId?:string)=>void;onMap?:(eventId:string,map:SeatMap)=>void}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const [map,setMap]=useState<SeatMap|null>(null),[error,setError]=useState(false),[revision,setRevision]=useState(0);
 const latest=useRef({ids,category,qty,onChange,onMap});useEffect(()=>{latest.current={ids,category,qty,onChange,onMap};},[ids,category,qty,onChange,onMap]);
 useEffect(()=>{let active=true;let busy=false;
  async function load(){if(busy)return;busy=true;try{
   const data=await api<SeatMap>('events/'+eventId+'/seats');if(!active)return;
   setMap(data);setError(false);const current=latest.current;current.onMap?.(eventId,data);
   const next=data.mode==='choice'?validSelection(current.ids,data.seats,current.category,current.qty):[];
   if(next.length!==current.ids.length)current.onChange(next);
  }catch{if(active){setMap(null);setError(true);latest.current.onChange([]);}}finally{busy=false;}}
  void load();const interval=window.setInterval(()=>void load(),15000);return()=>{active=false;window.clearInterval(interval);};
 },[eventId,revision]);
 return <section className="seat-picker seat-picker-visual"><div className="seat-picker-head"><strong>{tr('Choisissez vos places','اختر مقاعدك')}</strong><button type="button" className="event-share-action" onClick={()=>setRevision(x=>x+1)} disabled={disabled}><RefreshCw size={15}/>{tr('Actualiser','تحديث')}</button></div>
 {error?<p role="alert">{tr('Plan indisponible. Actualisez avant de réserver.','المخطط غير متاح. حدّث قبل الحجز.')}</p>:!map?<p role="status">{tr('Chargement du plan…','تحميل المخطط…')}</p>:map.mode!=='choice'?<p>{tr('Le mode de placement a changé. Rouvrez cet événement.','تغير نوع المقاعد. افتح الفعالية مجدداً.')}</p>:<PublicSeatPlan map={map} tariffs={tariffs} category={category} qty={qty} ids={ids} onChange={onChange} onCategoryChange={onCategoryChange} locale={locale} disabled={disabled}/>}
 </section>;
}
