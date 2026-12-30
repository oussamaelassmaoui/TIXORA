'use client';
import {useScanFeedback} from '@/lib/scan-feedback';
import {useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import BrandLogo from '@/components/brand-logo';
import {Camera,Check,CircleAlert,Globe2,LogOut,QrCode,RotateCcw,ScanLine} from 'lucide-react';
import type {Locale} from '@/lib/events';
import type {CheckIn,StaffUser} from '@/lib/admin';
import type {Mutate} from './gate';
import {copy} from './copy';
import QrCamera from './qr-camera';
import PrivateScanner from './private-scanner';

export default function ScannerWorkspace({locale,user,history,mutate,logout,refresh,busy,pro=false}:{locale:Locale;user:StaffUser;history:CheckIn[];mutate:Mutate;logout:()=>Promise<void>;refresh:()=>Promise<void>;busy:boolean;pro?:boolean}){
 const ar=locale==='ar', t=copy[locale];
 const feedback=useScanFeedback();
 const [code,setCode]=useState(''),[camera,setCamera]=useState(false),[error,setError]=useState('');
 const [result,setResult]=useState<{result:'valid'|'used'|'invalid';customer?:string;checkedAt?:string;seatLabel?:string|null}|null>(null);
 const [historyQuery,setHistoryQuery]=useState('');
 const matches=history.filter(h=>[h.customer,h.event?.[locale],h.operator].join(' ').toLowerCase().includes(historyQuery.toLowerCase()));
 const lock=useRef(false);
 const dateTime=(s:string)=>new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{dateStyle:'short',timeStyle:'short',timeZone:'Africa/Casablanca'}).format(new Date(s));
 async function scan(value:string){
  if(lock.current||busy)return;
  lock.current=true;setCamera(false);setCode(value);setError('');setResult(null);
  try{const response=await mutate('admin/check-in','POST',{code:value.trim()}) as NonNullable<typeof result>;setResult(response);feedback.play(response.result);}
  catch(e){setError((e as Error).message);}
  finally{lock.current=false;}
 }
 function submit(e:FormEvent){e.preventDefault();void scan(code);}
 return <div className="admin-app a-controller" aria-busy={busy}><header className="a-controller-header">
 <Link href={pro?'/pro/'+locale:'/'+locale+'/admin'} className="a-brand"><BrandLogo/>{pro&&<span className="pro-wordmark">PRO</span>}</Link>
 <div className="a-controller-actions"><Link className="a-language" href={pro?(ar?'/pro/fr':'/pro/ar'):(ar?'/fr/admin':'/ar/admin')}><Globe2 size={18}/>{t.language}</Link><button className="a-icon-button" aria-label={ar?'تسجيل الخروج':'Déconnexion'} onClick={()=>void logout()}><LogOut size={20}/></button></div>
 </header><main className="a-controller-main"><div className="a-page-heading"><div><h1>{t.scanner}</h1><p>{user.name} · {t.scannerRole}</p></div><button className="a-icon-button" aria-label={ar?'تحديث':'Actualiser'} disabled={busy} onClick={()=>void refresh()}><RotateCcw size={18}/></button></div>
 {!pro&&<Link href={'/pro/'+locale} className="a-secondary">{ar?'تطبيق TIXORA PRO':'Installer TIXORA PRO'}</Link>}
 <a className="a-secondary" href={'/pro/offline-scanner.html?lang='+locale}>{ar?'ماسح دون اتصال':'Scanner Offline'}</a>
 <section className="a-panel a-scanner"><span className="a-scan-icon"><QrCode size={52}/></span><h2>{t.scanTitle}</h2><p>{t.scanText}</p><button type="button" className="a-secondary" aria-pressed={feedback.enabled} onClick={()=>void feedback.toggle()}>{feedback.enabled?(ar?'إيقاف الصوت':'Désactiver le son'):(ar?'تفعيل الصوت':'Activer le son')}</button>
 {!camera&&<button type="button" className="a-primary" disabled={busy} onClick={()=>{setError('');setResult(null);setCamera(true);}}><Camera size={19}/>{ar?'مسح بالكاميرا':'Scanner un QR code'}</button>}
 {camera&&<QrCamera locale={locale} onClose={()=>setCamera(false)} onCode={value=>void scan(value)}/>}
 <form className="a-scan-form" onSubmit={submit}><label>{t.code}<input dir="ltr" required maxLength={64} value={code} onChange={e=>{setCode(e.target.value);setResult(null);}} autoComplete="off"/></label><button className="a-secondary" disabled={busy}><ScanLine size={19}/>{t.scan}</button></form>
 {error&&<p className="a-form-error" role="alert">{error}</p>}
 {result&&<div className={'a-scan-result '+result.result} role="status">{result.result==='valid'?<Check size={24}/>:<CircleAlert size={24}/>}<div><strong>{t[result.result]}</strong>{result.seatLabel&&<p>{ar?'المقعد':'Place'}: <bdi>{result.seatLabel}</bdi></p>}{result.customer&&<p>{result.customer}{result.checkedAt?' · '+dateTime(result.checkedAt):''}</p>}</div></div>}
 </section><section className="a-panel a-data-panel"><div className="a-panel-head"><div><h2>{t.checkinHistory}</h2><p>{ar?'آخر 100 عملية دخول اليوم':'100 dernières entrées du jour'}</p></div></div>
 <div className="a-form-grid"><label>{ar?"بحث في سجل الدخول":"Rechercher dans les entrées"}<input value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)}/></label></div><p className="v50-count">{matches.length} / {history.length} {ar?"دخول معروض":"entrées affichées"}</p><div className="a-controller-history">{matches.length?matches.map(h=><article key={h.id}><span className="a-metric-icon green"><Check size={18}/></span><div><strong>{h.customer}</strong><small>{h.event?.[locale]} · {h.operator??'—'}</small></div><time>{dateTime(h.checkedAt)}</time></article>):<p className="a-empty">{t.empty}</p>}</div>
 </section><PrivateScanner locale={locale}/></main></div>;
}
