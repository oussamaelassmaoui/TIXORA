'use client';
import {useEffect,useState,useRef,type FormEvent} from 'react';
import {api} from '@/lib/api';
import type {AdminEvent} from '@/lib/admin';
import type {Locale} from '@/lib/events';
import type {Seat,SeatMap,SeatingMode} from '@/lib/seating';
import {categorySeats,seatingEvents,seatCounts} from '@/lib/seating';
import {SeatGrid} from '@/components/seat-map';

export default function SeatingPanel({events,today,initialId,locale,refresh,onEditEvent}:{events:AdminEvent[];today:string;initialId:string;locale:Locale;refresh:()=>Promise<void>;onEditEvent:(event:AdminEvent)=>void}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const eligible=seatingEvents(events,today);
 const [chosenId,setId]=useState(initialId),[search,setSearch]=useState('');
 const id=eligible.some(e=>e.id===chosenId)?chosenId:eligible[0]?.id??'';
 const event=eligible.find(e=>e.id===id);
 const [loaded,setLoaded]=useState<{id:string;map:SeatMap}|null>(null),[error,setError]=useState(''),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false);
 const map=loaded?.id===id?loaded.map:null;
 const [mode,setMode]=useState<SeatingMode>('free'),[rowSize,setRowSize]=useState('12'),[hours,setHours]=useState('24'),[zoneChoice,setZoneChoice]=useState<{eventId:string;categoryId:string}|null>(null);
 const lock=useRef(false);
 const zones=event?.ticket_categories?.length?event.ticket_categories.map(c=>({id:c.id,name:c[locale]||c.fr||c.ar,capacity:c.capacity,price:c.price})):event?[{id:'',name:tr('Standard (zone unique)','عادي (منطقة واحدة)'),capacity:event.capacity,price:event.price}]:[];
 const category=zoneChoice?.eventId===id&&zones.some(z=>z.id===zoneChoice.categoryId)?zoneChoice.categoryId:zones[0]?.id??'';
 const visible=seatingEvents(eligible,today,search);
 const listed=visible.some(e=>e.id===id)?visible:event?[event,...visible]:visible;
 const statusLabel=(status:AdminEvent['status'])=>status==='published'?tr('Publié','منشور'):status==='draft'?tr('Brouillon','مسودة'):tr('Archivé','مؤرشف');
 useEffect(()=>{
  let active=true;if(!id)return;
  api<SeatMap>('admin/events/'+id+'/seating').then(m=>{if(active){setLoaded({id,map:m});setMode(m.mode);setRowSize(String(m.rowSize));setHours(String(m.holdMinutes/60));setError('');}}).catch(e=>{if(active){setLoaded(null);setError(e.message);}});
  return()=>{active=false;};
 },[id,revision]);
 async function action(path:string,method:string,body:unknown){
  if(lock.current||!id)return;lock.current=true;setBusy(true);setError('');
  try{await api('admin/events/'+id+'/seating'+path,method,body);setLoaded(null);setRevision(v=>v+1);await refresh();}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}
 }
 function save(e:FormEvent){e.preventDefault();if(!map||map.locked)return;
  const minutes=Number(hours)*60,rows=Number(rowSize);
  if(!Number.isInteger(minutes)||minutes<15||minutes>525600||!Number.isInteger(rows)||rows<1||rows>40)return;
  if(!window.confirm(tr('Remplacer le plan actuel ? Les blocages manuels seront réinitialisés.','استبدال المخطط الحالي؟ سيتم إعادة ضبط المقاعد المحظورة.')))return;
  void action('','PUT',{mode,rowSize:rows,holdMinutes:minutes});
 }
 function block(s:Seat){if(s.state==='reserved'||s.state==='sold')return;void action('/block','PATCH',{seatId:s.id,blocked:s.state!=='blocked'});}
 const counts=seatCounts(map?.seats??[]),zoneSeats=categorySeats(map?.seats??[],category),zoneCounts=seatCounts(zoneSeats);
 const categoryReady=!!event&&(!event.ticket_categories?.length||(zones.every(z=>Number.isInteger(z.capacity)&&Number(z.capacity)>0)&&zones.reduce((n,z)=>n+(z.capacity??0),0)===event.capacity));
 const countLine=(c:ReturnType<typeof seatCounts>)=>`${c.available} ${tr('libres','متاحة')} · ${c.reserved} ${tr('réservées','محجوزة')} · ${c.sold} ${tr('vendues','مباعة')} · ${c.blocked} ${tr('bloquées','محظورة')}`;
 const reload=async()=>{if(lock.current)return;lock.current=true;setBusy(true);setError('');try{await refresh();setLoaded(null);setRevision(v=>v+1);}catch(e){setError((e as Error).message);}finally{lock.current=false;setBusy(false);}};
 return <section className="a-panel a-seating"><h2>{tr('Plan de salle','مخطط القاعة')}</h2>
 <div className="a-seat-event-head"><p>{eligible.length} {tr('événements aujourd’hui et à venir','فعاليات اليوم والقادمة')}</p><button type="button" className="a-secondary" disabled={busy} onClick={()=>void reload()}>{tr('Actualiser les événements','تحديث الفعاليات')}</button></div>
 <label>{tr('Rechercher un événement','البحث عن فعالية')}<input value={search} onChange={e=>setSearch(e.target.value)} placeholder={tr('Nom ou date…','الاسم أو التاريخ…')}/></label>
 <label>{tr('Événement','الفعالية')}<select value={id} disabled={busy||!eligible.length} onChange={e=>{setLoaded(null);setError('');setId(e.target.value);}}>{!eligible.length&&<option value="">{tr('Aucun événement à venir','لا توجد فعاليات قادمة')}</option>}{listed.map(e=><option key={e.id} value={e.id}>{e.title[locale]} · {e.date} · {statusLabel(e.status)}</option>)}</select></label>
 {search.trim()&&!visible.length&&<p role="status">{tr('Aucun résultat pour cette recherche.','لا توجد نتائج للبحث.')}</p>}
 {error&&<p role="alert" className="a-form-error">{error}</p>}
 {id&&!map&&!error&&<p role="status">{tr('Chargement…','جاري التحميل…')}</p>}
 {event&&map&&<>
 <p>{tr('Capacité physique','السعة الإجمالية')}: {event.capacity} · {tr('Plan jusqu’à 5 000 places numérotées.','المخطط يدعم حتى 5000 مقعد مرقم.')}</p>
 <div className="a-seat-zone-summary"><div className="a-seat-event-head"><h3>{tr('Zones / tarifs','المناطق / الأسعار')}</h3>{map.mode==='free'&&!map.locked&&<button type="button" className="a-secondary" onClick={()=>onEditEvent(event)} disabled={busy}>{tr('Modifier les catégories de billets','تعديل أنواع التذاكر')}</button>}</div>
 <div className="a-seat-zone-cards">{zones.map(z=>{const c=seatCounts(categorySeats(map.seats,z.id));return <button type="button" key={z.id} className={'a-seat-zone-card '+(category===z.id?'selected':'')} aria-pressed={category===z.id} disabled={busy} onClick={()=>setZoneChoice({eventId:id,categoryId:z.id})}><strong>{z.name}</strong><span>{z.price} MAD · {z.capacity??tr('Capacité partagée','سعة مشتركة')}{z.capacity!==undefined?' '+tr('places','مقاعد'):''}</span>{map.mode!=='free'&&<small>{c.available} / {c.total} {tr('libres','متاحة')}</small>}</button>;})}</div>
 {map.mode==='free'&&!categoryReady&&<p role="status">{tr('Pour un plan numéroté, activez la capacité indépendante dans les catégories de billets : la somme des capacités doit correspondre à la capacité physique.','للمخطط المرقم فعّل السعة المستقلة لكل نوع تذكرة، ويجب أن يساوي المجموع السعة الإجمالية.')}</p>}
 {map.mode!=='free'&&!map.locked&&<p>{tr('Pour changer la structure des zones, enregistrez d’abord le placement libre (cela supprime le plan actuel), modifiez les catégories, puis générez un nouveau plan.','لتغيير المناطق احفظ أولاً الوضع الحر (يحذف المخطط الحالي)، ثم عدّل الأنواع وأنشئ مخططاً جديداً.')}</p>}
 </div>
 {map.locked?<p>{map.mode==='free'?tr('Placement libre verrouillé : des commandes existent. Il n’est pas possible de numéroter rétroactivement les places.','المقاعد الحرة مثبتة بسبب وجود طلبات ولا يمكن ترقيمها بأثر رجعي.'):tr('Plan verrouillé : des commandes existent. Vous pouvez toujours bloquer les sièges libres.','المخطط مثبت لوجود طلبات. يمكنك حظر المقاعد المتاحة.')}</p>:<form className="a-form-grid" onSubmit={save}>
 <label>{tr('Placement','نوع المقاعد')}<select value={mode} onChange={e=>setMode(e.target.value as SeatingMode)}><option value="free">{tr('Libre','حر')}</option><option value="auto">{tr('Numéroté automatique','مرقم تلقائياً')}</option><option value="choice">{tr('Numéroté au choix','مرقم بالاختيار')}</option></select></label>
 {mode!=='free'&&<><label>{tr('Places par rangée (dernière rangée ajustée)','المقاعد في الصف')}<input type="number" min="1" max="40" required value={rowSize} onChange={e=>setRowSize(e.target.value)}/></label><label>{tr('Délai de paiement (heures)','مهلة الأداء بالساعات')}<input type="number" min=".25" max="8760" step=".25" required value={hours} onChange={e=>setHours(e.target.value)}/></label><p>{tr('Les zones utilisent les capacités des catégories de billets.','تستخدم المناطق سعة أنواع التذاكر.')}</p></>}
 <button className="a-primary" type="submit" disabled={busy||(mode!=='free'&&!categoryReady)}>{tr('Enregistrer / générer le plan','حفظ / إنشاء المخطط')}</button></form>}
 {map.mode!=='free'&&<><p>{tr('Cliquez sur une place libre pour la bloquer, ou sur une place bloquée pour la libérer.','انقر على مقعد متاح لحظره أو مقعد محظور لتحريره.')}</p>
 <label>{tr('Zone / tarif','المنطقة / النوع')}<select value={category} disabled={busy} onChange={e=>setZoneChoice({eventId:id,categoryId:e.target.value})}>{zones.map(z=><option value={z.id} key={z.id}>{z.name} · {seatCounts(categorySeats(map.seats,z.id)).available}/{seatCounts(categorySeats(map.seats,z.id)).total} {tr('libres','متاحة')}</option>)}</select></label>
 <SeatGrid seats={zoneSeats} locale={locale} admin disabled={busy} onSeat={block}/>
 <p><strong>{tr('Zone sélectionnée','المنطقة المختارة')} ({zoneCounts.total} {tr('places','مقاعد')}) :</strong> {countLine(zoneCounts)}</p>
 <p><strong>{tr('Total événement','إجمالي الفعالية')} ({counts.total} {tr('places','مقاعد')}) :</strong> {countLine(counts)}</p></>}
 <button className="a-secondary" disabled={busy} onClick={()=>void reload()}>{tr('Actualiser','تحديث')}</button>
 </>}
 </section>;
}
