'use client';
import {useEffect,useRef,useState} from 'react';
import {api} from '@/lib/api';
import type {Locale} from '@/lib/events';
import QrCamera from './qr-camera';

type ScanEvent={id:string;title:string;date:string};
type ScanResult={name:string;category:string|null;table_name:string|null;places:number;entered:number;remaining:number};
export default function PrivateScanner({locale,eventId}:{locale:Locale;eventId?:string}){
 const ar=locale==='ar', L=(fr:string,a:string)=>ar?a:fr;
 const [events,setEvents]=useState<ScanEvent[]>([]),[selected,setSelected]=useState(eventId??''),[code,setCode]=useState(''),[result,setResult]=useState<ScanResult|null>(null),[qty,setQty]=useState(1),[camera,setCamera]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const pending=useRef<{event:string;code:string;qty:number;id:string}|null>(null),lock=useRef(false);
 useEffect(()=>{let active=true;api<ScanEvent[]>('admin/private-scan').then(v=>{if(active){setEvents(v);if(!eventId)setSelected(v[0]?.id??'');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[eventId]);
 async function scan(value:string,quantity=0){
  if(lock.current||!selected)return;lock.current=true;setBusy(true);setCamera(false);setError('');
  const normalized=value.trim().toUpperCase();
  if(quantity===0){setCode(normalized);setResult(null);pending.current=null;}
  const old=pending.current;
  const operation=quantity>0&&old&&old.event===selected&&old.code===normalized&&old.qty===quantity?old.id:crypto.randomUUID();
  if(quantity>0)pending.current={event:selected,code:normalized,qty:quantity,id:operation};
  try{const v=await api<ScanResult>('admin/private-scan/'+selected,'POST',{code:normalized,quantity,operation});setResult(v);setQty(1);pending.current=null;}
  catch(e){setError((e as Error).message);if(quantity>0)setError((e as Error).message+' — '+L('En cas de délai dépassé, réessayez exactement la même validation.','عند انتهاء المهلة أعد نفس عملية التحقق.'));}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="a-panel a-private-panel"><h2>{L('Contrôle des invitations privées','مراقبة الدعوات الخاصة')}</h2><div className="a-form-grid"><label>{L('Événement du jour','فعالية اليوم')}<select value={selected} disabled={busy} onChange={e=>{setSelected(e.target.value);setResult(null);setCode('');pending.current=null;}}><option value="">{L('Choisir','اختر')}</option>{events.map(e=><option key={e.id} value={e.id}>{e.title}</option>)}</select></label></div>
 {!events.some(e=>e.id===selected)?<p className="a-muted">{L('Aucun événement privé autorisé aujourd’hui.','لا توجد فعاليات خاصة متاحة اليوم.')}</p>:<><form className="a-scan-form" onSubmit={e=>{e.preventDefault();void scan(code);}}><label>{L('Code invitation (P-…)','رمز الدعوة')}<input value={code} onChange={e=>{setCode(e.target.value);setResult(null);}} dir="ltr" required maxLength={50}/></label><button className="a-secondary" disabled={busy}>{L('Vérifier','تحقق')}</button></form>{camera?<QrCamera locale={locale} privateCode onClose={()=>setCamera(false)} onCode={v=>void scan(v)}/>:<button className="a-secondary" disabled={busy} onClick={()=>setCamera(true)}>{L('Scanner QR privé','مسح رمز خاص')}</button>}
 {result&&<div className={'a-scan-result '+(result.remaining?'valid':'used')}><div><strong>{result.name}</strong><p>{result.category??''} {result.table_name?' · '+result.table_name:''}</p><p>{L('Entrées','الدخول')} {result.entered}/{result.places} · {L('Restantes','المتبقي')} {result.remaining}</p>{result.remaining>0&&<form className="a-form-grid" onSubmit={e=>{e.preventDefault();void scan(code,qty);}}><label>{L('Personnes à valider','عدد الأشخاص')}<input type="number" min={1} max={result.remaining} required value={qty} onChange={e=>setQty(Number(e.target.value))}/></label><button className="a-primary" disabled={busy}>{L('Valider les entrées','تأكيد الدخول')}</button></form>}</div></div>}</>}
 {error&&<p role="alert" className="a-form-error">{error}</p>}</section>;
}
