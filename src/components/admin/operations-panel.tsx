'use client';
import {useState} from 'react';
import {api} from '@/lib/api';
import type {AdminData} from '@/lib/admin';
import type {Locale} from '@/lib/events';
export default function OperationsPanel({locale,data}:{locale:Locale;data:AdminData}){
 const ar=locale==='ar',tr=(fr:string,arabic:string)=>ar?arabic:fr;
 const [check,setCheck]=useState<{ok:boolean;time:string}|null>(null),[busy,setBusy]=useState(false);
 async function verify(){
  setBusy(true);try{const health=await api<{ok:boolean;application:string}>('health');setCheck({ok:health.ok===true&&health.application==='TIXORA',time:new Date().toISOString()});}catch{setCheck({ok:false,time:new Date().toISOString()});}finally{setBusy(false);}
 }
 const counts=['queued','sending','failed','sent'] as const;
 return <section className="a-panel v50-operations"><div className="a-panel-head"><div><h2>{tr('État opérationnel','حالة التشغيل')}</h2><p>{tr('Contrôle de disponibilité et état des e-mails de billets dans les commandes chargées.','فحص التوفر وحالة رسائل التذاكر في الطلبات المحملة.')}</p></div><button className="a-secondary" type="button" disabled={busy} onClick={()=>void verify()}>{busy?tr('Vérification…','جاري الفحص…'):tr('Tester l’API','فحص الواجهة')}</button></div>
 <p role="status">{check?(check.ok?tr('API accessible','الواجهة متاحة'):tr('API indisponible ou réponse invalide','الواجهة غير متاحة أو الإجابة غير صحيحة'))+' · '+new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{dateStyle:'short',timeStyle:'medium',timeZone:'Africa/Casablanca'}).format(new Date(check.time)):tr('API non testée','لم يتم الفحص')}</p>
 <div className="v50-kpis">{counts.map((status,i)=><div key={status}><small>{[tr('En attente','قيد الانتظار'),tr('En cours','جاري الإرسال'),tr('Échec','فشل'),tr('Envoyés','تم الإرسال')][i]}</small><strong>{data.orders.filter(o=>o.ticketEmailStatus===status).length}</strong></div>)}</div>
 <p className="v50-count">{tr('État issu des commandes, pas de preuve de livraison. Base de données, cron et sauvegardes : non vérifiés par ce test.','الحالة من الطلبات ولا تثبت التسليم. قاعدة البيانات والمهام والنسخ الاحتياطية غير مفحوصة بهذا الاختبار.')}</p></section>;
}
