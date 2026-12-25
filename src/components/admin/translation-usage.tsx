'use client';
import {useEffect,useState} from 'react';
import {Languages,RefreshCw} from 'lucide-react';
import {api} from '@/lib/api';
import type {Locale} from '@/lib/events';

type Usage={enabled:boolean;configured:boolean;month:string;used:number;requests:number;limit:number;remaining:number;blocked:boolean;cached_translations?:number;cached_languages?:{language:string;count:number}[]};

export default function TranslationUsage({locale}:{locale:Locale}){
 const ar=locale==='ar',l=(fr:string,arabic:string)=>ar?arabic:fr;
 const [data,setData]=useState<Usage|null>(null);
 const [error,setError]=useState(false);
 const [reload,setReload]=useState(0);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{
   let active=true;
   const load=()=>{void api<Usage>('admin/translation-usage').then(result=>{if(active){setData(result);setError(false);setLoading(false);}}).catch(()=>{if(active){setError(true);setLoading(false);}});};
   load();const timer=window.setInterval(load,30000);
   return()=>{active=false;window.clearInterval(timer);};
 },[reload]);
 const number=(n:number)=>new Intl.NumberFormat(ar?'ar-MA':'fr-FR').format(n);
 const percent=data&&data.limit>0?Math.min(100,data.used/data.limit*100):0;
 const status=!data?'':!data.enabled?l('Désactivé','غير مفعّل'):!data.configured?l('Clé API manquante','مفتاح API مفقود'):data.remaining<=0?l('Quota local atteint','تم بلوغ الحد المحلي'):data.blocked?l('Service temporairement indisponible','الخدمة غير متاحة مؤقتا'):l('Configuré','مُعدّ');
 return <section className="a-panel a-data-panel tixora-translation-usage">
   <div className="a-panel-head"><div><h2><Languages size={20} aria-hidden="true"/> {l('Traductions Azure','ترجمات Azure')}</h2><p>{l('Compteur local des caractères réservés · mois UTC','عدد المحارف المحجوزة محلياً · الشهر بالتوقيت العالمي')}</p></div><button type="button" className="a-secondary" onClick={()=>{setLoading(true);setReload(n=>n+1)}} disabled={loading}><RefreshCw size={16}/>{l('Actualiser','تحديث')}</button></div>
   {error&&<p role="alert" className="a-muted">{l('Compteur indisponible. Vérifiez la migration Laravel.','العداد غير متاح. تحقق من ترحيل قاعدة البيانات.')}</p>}
   {data&&<>
     <div className="tixora-translation-metrics">
       <div><small>{l('Utilisés (tentatives incluses)','المستخدمة (بما فيها المحاولات)')}</small><strong>{number(data.used)}</strong></div>
       <div><small>{l('Restants','المتبقية')}</small><strong>{number(data.remaining)}</strong></div>
       <div><small>{l('Limite locale','الحد المحلي')}</small><strong>{number(data.limit)}</strong></div>
       <div><small>{l('Requêtes','الطلبات')}</small><strong>{number(data.requests)}</strong></div>
     </div>
     {typeof data.cached_translations==='number'&&<div className="tixora-translation-cache">
       <div><small>{l('Traductions sauvegardées (tous les mois)','الترجمات المحفوظة (كل الأشهر)')}</small><strong>{number(data.cached_translations)}</strong></div>
       <div><small>{l('Langues en cache','اللغات المخزّنة')}</small><strong>{number(data.cached_languages?.length??0)}</strong></div>
       {!!data.cached_languages?.length&&<details><summary>{l('Détail du cache par langue','تفاصيل الذاكرة حسب اللغة')}</summary><ul>{data.cached_languages.map(item=><li key={item.language}><span>{item.language}</span><b>{number(item.count)}</b></li>)}</ul></details>}
       <p className="a-muted">{l('Les textes identiques déjà enregistrés sont réutilisés sans appel Azure, même le mois suivant.','تُعاد استخدام النصوص المتطابقة المحفوظة دون طلب جديد إلى Azure حتى في الشهر التالي.')}</p>
     </div>}
     <progress aria-label={l('Consommation de traduction','استهلاك الترجمة')} max={100} value={percent}/>
     <div className="tixora-translation-foot"><span>{data.month} · {number(Math.round(percent))}%</span><span>{status}</span></div>
     <p className="a-muted">{l('Compteur conservateur de TIXORA, distinct de la facturation Azure. Utilisez une ressource dédiée F0.','عداد تقديري محافظ خاص بالمنصة وليس فاتورة Azure. استخدم مورداً مخصصاً من نوع F0.')}</p>
   </>}
   {!data&&!error&&<p role="status">{l('Chargement…','جاري التحميل…')}</p>}
 </section>;
}
