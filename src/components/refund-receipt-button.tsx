'use client';
import {useState} from 'react';
import type {RefundReceipt} from '@/lib/refunds';
import type {Locale} from '@/lib/events';
import {Download} from 'lucide-react';

export default function RefundReceiptButton({record,locale,className}:{record:RefundReceipt;locale:Locale;className:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 async function download(){
  if(busy||record.status!=='confirmed')return;
  setBusy(true);setError(false);
  try{
   const {createRefundReceipt}=await import('@/lib/refund-receipt');
   const pdf=await createRefundReceipt(record);
   pdf.save('TIXORA-remboursement-'+record.id+'.pdf');
  }catch{setError(true);}finally{setBusy(false);}
 }
 if(record.status!=='confirmed')return null;
 return <><button type="button" className={className} disabled={busy} onClick={()=>void download()}><Download size={15}/>{locale==='ar'?'وصل الاسترجاع PDF (بالفرنسية)':'Reçu de remboursement PDF'}</button>{error&&<small role="alert">{locale==='ar'?'تعذر إنشاء الوصل.':'Impossible de créer le reçu.'}</small>}</>;
}
