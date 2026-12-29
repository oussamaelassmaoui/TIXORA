'use client';
import {useEffect,useState,useRef,type FormEvent,type CSSProperties} from 'react';
import {ArrowDown,ArrowUp,Grid2X2,ZoomIn,ZoomOut,RefreshCw,LockKeyhole} from 'lucide-react';
import {api} from '@/lib/api';
import type {AdminEvent} from '@/lib/admin';
import type {Locale} from '@/lib/events';
import type {Seat,SeatMap,SeatingMode,SeatZone,SeatZoneLayout,SeatZoneColor} from '@/lib/seating';
import {categorySeats,seatingEvents,seatCounts,studioLayout,studioLayoutValid,previewZoneSeats,moveStudioZone,reorderStudioZone,seatZoneColors} from '@/lib/seating';
import {SeatGrid} from '@/components/seat-map';

const tr=(locale:Locale,fr:string,ar:string)=>locale==='ar'?ar:fr;
const colorNames:Record<SeatZoneColor,Record<Locale,string>>={violet:{fr:'Violet',ar:'بنفسجي'},gold:{fr:'Or',ar:'ذهبي'},blue:{fr:'Bleu',ar:'أزرق'},teal:{fr:'Turquoise',ar:'فيروزي'},rose:{fr:'Rose',ar:'وردي'},slate:{fr:'Ardoise',ar:'رمادي'}};
const money=(v:number,locale:Locale)=>new Intl.NumberFormat(locale==='ar'?'ar-MA':'fr-MA',{style:'currency',currency:'MAD',maximumFractionDigits:2}).format(v);
const ROWS_PER_PAGE=12;

export function StudioZoneView({zone,layout,seats,locale,preview,disabled,onSeat}:{zone:SeatZone;layout:SeatZoneLayout;seats:Seat[];locale:Locale;preview:boolean;disabled:boolean;onSeat:(s:Seat)=>void}){
 const l=(fr:string,ar:string)=>tr(locale,fr,ar);
 const [page,setPage]=useState(0);
 const rowIds=[...new Set(seats.map(s=>s.row))].sort((a,b)=>a-b);
 const pages=Math.max(1,Math.ceil(rowIds.length/ROWS_PER_PAGE)),current=Math.min(page,pages-1);
 const visibleRows=new Set(rowIds.slice(current*ROWS_PER_PAGE,(current+1)*ROWS_PER_PAGE));
 const visible=seats.filter(s=>visibleRows.has(s.row));
 const count=seatCounts(seats);
 return <section className={'studio-zone seat-tone-'+layout.color}>
  <div className="studio-zone-title"><h3>{zone.name}</h3><strong>{money(zone.price,locale)}</strong><span>{count.total} {l('places','مقاعد')} · {rowIds.length} {l('rangées','صفوف')}</span></div>
  <SeatGrid seats={visible} layout={layout} locale={locale} admin disabled={disabled} preview={preview} showStage={false} showLegend={false} onSeat={onSeat}/>
  {pages>1&&<div className="studio-pagination"><button className="a-secondary" type="button" onClick={()=>setPage(current-1)} disabled={current===0}>{l('Précédent','السابق')}</button><span>{l('Rangées','صفوف')} {rowIds[current*ROWS_PER_PAGE]}–{rowIds[Math.min(rowIds.length,(current+1)*ROWS_PER_PAGE)-1]} / {rowIds.length}</span><button className="a-secondary" type="button" onClick={()=>setPage(current+1)} disabled={current>=pages-1}>{l('Suivant','التالي')}</button></div>}
  {!preview&&<p>{count.available} {l('libres','متاحة')} · {count.reserved} {l('réservées','محجوزة')} · {count.sold} {l('vendues','مباعة')} · {count.blocked} {l('bloquées','محظورة')}</p>}
 </section>;
}
export default function SeatingPanel({events,today,initialId,locale,refresh,onEditEvent}:{events:AdminEvent[];today:string;initialId:string;locale:Locale;refresh:()=>Promise<void>;onEditEvent:(event:AdminEvent)=>void}){
 const l=(fr:string,ar:string)=>tr(locale,fr,ar);
 const eligible=seatingEvents(events,today);
 const [chosenId,setId]=useState(initialId),[search,setSearch]=useState('');
 const id=eligible.some(e=>e.id===chosenId)?chosenId:eligible[0]?.id??'';
 const event=eligible.find(e=>e.id===id);
 // Stable primitive key: a dashboard refresh should not discard local drafts when zone data did not change.
 const zoneSnapshot=JSON.stringify(event?.ticket_categories?.length?event.ticket_categories.map(c=>({id:c.id,name:c[locale]||c.fr||c.ar,capacity:c.capacity,price:c.price})):event?[{id:'',name:tr(locale,'Standard (zone unique)','عادي (منطقة واحدة)'),capacity:event.capacity,price:event.price}]:[]);
 const zones:SeatZone[]=JSON.parse(zoneSnapshot);
 const [loaded,setLoaded]=useState<{id:string;map:SeatMap}|null>(null),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false);
 const map=loaded?.id===id?loaded.map:null;
 const [mode,setMode]=useState<SeatingMode>('free'),[hours,setHours]=useState('24'),[layout,setLayout]=useState<SeatZoneLayout[]>([]),[view,setView]=useState<'draft'|'saved'>('draft'),[zoom,setZoom]=useState(40);
 const [zoneChoice,setZoneChoice]=useState<{eventId:string;categoryId:string}|null>(null);
 const category=zoneChoice?.eventId===id&&zones.some(z=>z.id===zoneChoice.categoryId)?zoneChoice.categoryId:layout[0]?.categoryId??zones[0]?.id??'';
 const activeZone=zones.find(z=>z.id===category);
 const activeLayout=layout.find(z=>(z.categoryId??'')===category);
 const lock=useRef(false),draggedZone=useRef<string|undefined>(undefined);
 const visible=seatingEvents(eligible,today,search),listed=visible.some(e=>e.id===id)?visible:event?[event,...visible]:visible;
 const statusLabel=(status:AdminEvent['status'])=>status==='published'?l('Publié','منشور'):status==='draft'?l('Brouillon','مسودة'):l('Archivé','مؤرشف');
 useEffect(()=>{
  let active=true;if(!id)return;
  const currentZones:SeatZone[]=JSON.parse(zoneSnapshot);
  api<SeatMap>('admin/events/'+id+'/seating').then(m=>{if(active){setLoaded({id,map:m});setMode(m.mode);setHours(String(m.holdMinutes/60));setLayout(studioLayout(currentZones,m));setView(m.mode==='free'&&!m.locked?'draft':'saved');setError('');}}).catch(e=>{if(active){setLoaded(null);setError(e.message);}});
  return()=>{active=false;};
 },[id,revision,zoneSnapshot]);
 async function action(path:string,method:string,body:unknown){
  if(lock.current||!id)return;lock.current=true;setBusy(true);setError('');setNotice('');
  try{await api('admin/events/'+id+'/seating'+path,method,body);setLoaded(null);setRevision(v=>v+1);await refresh();setNotice(path?l('État du siège enregistré.','تم حفظ حالة المقعد.'):l('Plan enregistré.','تم حفظ المخطط.'));}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 }
 function save(e:FormEvent){e.preventDefault();if(!map||map.locked)return;if(!event)return;
  const minutes=mode==='free'?map.holdMinutes:Number(hours)*60;
  if(!Number.isInteger(minutes)||minutes<15||minutes>525600||(mode!=='free'&&!studioLayoutValid(layout,event.capacity)))return;
  if(!window.confirm(l('Enregistrer ce plan ? Si un plan existe sans commandes, ses sièges et blocages manuels seront régénérés.','حفظ المخطط؟ إذا وجد مخطط بدون طلبات فسيتم إعادة إنشاء مقاعده وإلغاء الحجب اليدوي.')))return;
  void action('','PUT',{mode,rowSize:mode==='free'?map.rowSize:layout[0]?.rowSize??map.rowSize,holdMinutes:minutes,...(mode==='free'?{}:{layout})});
 }
 function block(s:Seat){if(s.state==='reserved'||s.state==='sold')return;void action('/block','PATCH',{seatId:s.id,blocked:s.state!=='blocked'});}
 function updateZone(change:Partial<Pick<SeatZoneLayout,'rowSize'|'aisleAfter'|'color'>>){
  if(!activeLayout||map?.locked)return;
  setLayout(old=>old.map(z=>{if((z.categoryId??'')!==category)return z;const next={...z,...change};return {...next,aisleAfter:Math.min(next.aisleAfter,Math.max(0,next.rowSize-1))};}));
 }
 const categoryReady=Boolean(event&&studioLayoutValid(layout,event.capacity));
 const savedLayout=map?studioLayout(zones,map):[];
 const showSaved=Boolean(map&&(map.locked||view==='saved'));
 const displayedLayout=showSaved?savedLayout:layout;
 const showPlan=showSaved?map?.mode!=='free':mode!=='free'&&categoryReady;
 const counts=seatCounts(map?.seats??[]);
 const reload=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await refresh();setLoaded(null);setRevision(v=>v+1);}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}};
 return <section className="a-panel a-seating studio"><div className="studio-header"><div><h2><Grid2X2 size={20}/>{l('Éditeur de salle','محرر مخطط القاعة')}</h2><p>{l('Plan de salle · zones, rangées et allées','مخطط القاعة · المناطق والصفوف والممرات')}</p></div><button type="button" className="a-secondary" disabled={busy} onClick={()=>void reload()}><RefreshCw size={16}/>{l('Actualiser les événements','تحديث الفعاليات')}</button></div>
 <div className="a-form-grid studio-event-selector"><label>{l('Rechercher un événement','البحث عن فعالية')}<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={l('Nom ou date…','الاسم أو التاريخ…')}/></label>
 <label>{l('Événements du jour et à venir','فعاليات اليوم والقادمة')}<select value={id} disabled={busy||!eligible.length} onChange={e=>{setLoaded(null);setError('');setNotice('');setId(e.target.value);}}>{!eligible.length&&<option value="">{l('Aucun événement à venir','لا توجد فعاليات قادمة')}</option>}{listed.map(e=><option key={e.id} value={e.id}>{e.title[locale]} · {e.date} · {statusLabel(e.status)}</option>)}</select></label></div>
 {search.trim()&&!visible.length&&<p role="status">{l('Aucun résultat pour cette recherche.','لا توجد نتائج للبحث.')}</p>}
 {error&&<p role="alert" className="a-form-error">{error}</p>}{notice&&<p role="status" className="promo-success">{notice}</p>}
 {id&&!map&&!error&&<p role="status">{l('Chargement…','جاري التحميل…')}</p>}
 {event&&map&&<>
 <div className="studio-metrics">{[[l('Capacité physique','السعة الإجمالية'),event.capacity],[l('Zones / tarifs','المناطق / الأسعار'),zones.length],[l('Places libres','المقاعد المتاحة'),map.mode==='free'?'—':counts.available],[l('Vendues / réservées','مباعة / محجوزة'),map.mode==='free'?'—':counts.sold+' / '+counts.reserved]].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
 {map.locked&&<div className="studio-lock"><LockKeyhole size={18}/><p>{map.mode==='free'?l('Placement libre verrouillé : des commandes existent.','مقاعد حرة مثبتة بسبب وجود طلبات.'):l('Structure verrouillée : des commandes existent. Les sièges libres peuvent toujours être bloqués.','المخطط مثبت لوجود طلبات. يمكن حجب المقاعد المتاحة.')}</p></div>}
 <div className="studio-workspace">
 <aside className="studio-controls">
 <div className="studio-zone-heading"><h3>{l('Zones / tarifs','المناطق / الأسعار')}</h3>{!map.locked&&map.mode==='free'&&<button className="a-secondary" type="button" onClick={()=>onEditEvent(event)} disabled={busy}>{l('+ Zone / tarif','+ منطقة / نوع')}</button>}</div>
 <div className="studio-zone-list">{layout.map((z,i)=>{const item=zones.find(v=>v.id===(z.categoryId??''));if(!item)return null;return <button type="button" key={item.id} className={'studio-zone-choice '+(category===item.id?'selected':'')+' seat-tone-'+z.color} aria-pressed={category===item.id} draggable={!map.locked&&!busy} onDragStart={e=>{if(map.locked||busy){e.preventDefault();return;}draggedZone.current=item.id;e.dataTransfer.setData('text/plain',item.id);e.dataTransfer.effectAllowed='move';}} onDragOver={e=>{if(!map.locked&&draggedZone.current!==undefined){e.preventDefault();e.dataTransfer.dropEffect='move';}}} onDrop={e=>{e.preventDefault();const source=draggedZone.current;draggedZone.current=undefined;if(!map.locked&&!busy&&source!==undefined){setLayout(old=>reorderStudioZone(old,source,item.id));setView('draft');}}} onDragEnd={()=>{draggedZone.current=undefined;}} onClick={()=>setZoneChoice({eventId:id,categoryId:item.id})}><i/><span><strong>{item.name}</strong><small>{money(item.price,locale)} · {item.capacity??l('Capacité partagée','سعة مشتركة')}</small></span><b>{i+1}</b></button>;})}</div>
 {!map.locked&&layout.length>1&&<p>{l('Glissez les zones pour les réordonner, ou utilisez les flèches.','اسحب المناطق لترتيبها أو استخدم الأسهم.')}</p>}
 {!map.locked&&<form className="studio-form" onSubmit={save}>
 <label>{l('Placement','نوع المقاعد')}<select value={mode} onChange={e=>{setMode(e.target.value as SeatingMode);setView('draft');}}><option value="free">{l('Libre','حر')}</option><option value="auto">{l('Numéroté automatique','مرقم تلقائياً')}</option><option value="choice">{l('Numéroté au choix','مرقم بالاختيار')}</option></select></label>
 {mode!=='free'&&<>
 {activeLayout&&activeZone&&<><h3>{activeZone.name}</h3>
 <label>{l('Places par rangée','المقاعد في الصف')}<input type="number" required min="1" max="40" value={activeLayout.rowSize||''} onChange={e=>{updateZone({rowSize:Number(e.target.value)});setView('draft');}}/></label>
 <label>{l('Allée après le siège','الممر بعد المقعد')}<select value={activeLayout.aisleAfter} onChange={e=>{updateZone({aisleAfter:Number(e.target.value)});setView('draft');}}><option value={0}>{l('Sans allée','بدون ممر')}</option>{Array.from({length:Math.max(0,Math.min(39,activeLayout.rowSize-1))},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
 <label>{l('Couleur de zone','لون المنطقة')}<select value={activeLayout.color} onChange={e=>{updateZone({color:e.target.value as SeatZoneColor});setView('draft');}}>{seatZoneColors.map(c=><option key={c} value={c}>{colorNames[c][locale]}</option>)}</select></label>
 <div className="studio-order-controls"><button type="button" className="a-secondary" disabled={layout[0]?.categoryId===activeLayout.categoryId} onClick={()=>{setLayout(old=>moveStudioZone(old,activeLayout.categoryId,-1));setView('draft');}}><ArrowUp size={15}/>{l('Vers la scène','نحو المنصة')}</button><button type="button" className="a-secondary" disabled={layout.at(-1)?.categoryId===activeLayout.categoryId} onClick={()=>{setLayout(old=>moveStudioZone(old,activeLayout.categoryId,1));setView('draft');}}><ArrowDown size={15}/>{l('Vers l’entrée','نحو المدخل')}</button></div>
 <p>{activeLayout.rowSize>0?Math.ceil(activeLayout.capacity/activeLayout.rowSize):'—'} {l('rangées · dernière rangée ajustée','صفوف · الصف الأخير مضبوط')}</p></>}
 <label>{l('Délai de paiement (heures)','مهلة الأداء بالساعات')}<input type="number" min=".25" max="8760" step=".25" required value={hours} onChange={e=>setHours(e.target.value)}/></label>
 {!categoryReady&&<p role="alert">{l('Le plan nécessite des capacités indépendantes totalisant la capacité de l’événement (maximum 5 000 places).','يجب أن يكون لكل نوع سعة مستقلة ومجموعها يساوي سعة الفعالية (حتى 5000 مقعد).')}</p>}
 </>}
 {map.mode!=='free'&&<p>{l('Pour modifier les capacités ou les tarifs, repassez d’abord en placement libre uniquement si aucune commande n’existe.','لتعديل السعة أو الأنواع اختر الوضع الحر أولاً إذا لم تكن هناك طلبات.')}</p>}
 <button className="a-primary" type="submit" disabled={busy||(mode!=='free'&&!categoryReady)}>{l('Enregistrer / générer le plan','حفظ / إنشاء المخطط')}</button></form>}
 </aside>
 <div className="studio-canvas" style={{'--studio-seat-size':zoom+'px'} as CSSProperties}>
 <div className="studio-toolbar"><div className="studio-tabs">{!map.locked&&<button type="button" aria-pressed={!showSaved} className={!showSaved?'selected':''} onClick={()=>setView('draft')}>{l('Aperçu du brouillon','معاينة المسودة')}</button>}{(map.mode!=='free'||map.locked)&&<button type="button" aria-pressed={showSaved} className={showSaved?'selected':''} onClick={()=>setView('saved')}>{l('Plan enregistré','المخطط المحفوظ')}</button>}</div><div className="studio-zoom"><button type="button" className="a-icon-button" aria-label={l('Zoom arrière','تصغير')} disabled={zoom<=24} onClick={()=>setZoom(v=>v-8)}><ZoomOut size={17}/></button><span>{Math.round(zoom/40*100)}%</span><button type="button" className="a-icon-button" aria-label={l('Zoom avant','تكبير')} disabled={zoom>=56} onClick={()=>setZoom(v=>v+8)}><ZoomIn size={17}/></button></div></div>
 {showPlan?<>
 <div className="studio-stage">{l('SCÈNE / DEVANT','المنصة / الأمام')}</div>
 {displayedLayout.map((z,i)=>{const item=zones.find(v=>v.id===(z.categoryId??''));if(!item)return null;const seats=showSaved?categorySeats(map.seats,item.id):previewZoneSeats(z,i+1);return <StudioZoneView key={id+'-'+(showSaved?'saved':'draft')+'-'+item.id} zone={item} layout={z} seats={seats} locale={locale} preview={!showSaved} disabled={busy} onSeat={block}/>;})}
 <div className="studio-entrance">{l('ENTRÉE','المدخل')}</div>
 {showSaved?<><div className="seat-legend">{([['available',l('Libre (couleur de zone)','متاح (لون المنطقة)')],['reserved',l('Réservé','محجوز')],['sold',l('Vendu','مباع')],['blocked',l('Bloqué','محظور')]] as const).map(([state,label])=><span key={state}><i className={state}/>{label}</span>)}</div><p>{l('Cliquez sur un siège libre pour le bloquer ou sur un siège bloqué pour le libérer.','انقر على مقعد متاح لحجبه أو محجوب لتحريره.')}</p></>:<p>{l('Prévisualisation uniquement : aucun siège n’est créé avant l’enregistrement.','معاينة فقط: لا يتم إنشاء المقاعد قبل الحفظ.')}</p>}
 </>:<div className="studio-empty"><Grid2X2 size={36}/><h3>{l('Aucun plan numéroté','لا يوجد مخطط مرقم')}</h3><p>{l('Choisissez un placement numéroté et des capacités valides pour afficher le plan.','اختر مقاعد مرقمة وسعات صالحة لعرض المخطط.')}</p></div>}
 </div>
 </div>
 </>}
 </section>;
}
