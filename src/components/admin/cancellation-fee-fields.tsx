'use client';
import {useState} from 'react';
import type {Locale} from '@/lib/events';
import type {CancellationFeeType} from '@/lib/refunds';

export default function CancellationFeeFields({locale,initialType,initialValue}:{locale:Locale;initialType:CancellationFeeType;initialValue:number}){
 const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:fr;
 const [type,setType]=useState(initialType);
 const [values,setValues]=useState({percent:initialType==='percent'?String(initialValue/100):'0',fixed:initialType==='fixed'?String(initialValue/100):'0'});
 return <>
  <label>{l('Type de frais d’annulation','نوع رسوم الإلغاء')}<select name="cancelFeeType" value={type} onChange={e=>setType(e.target.value==='fixed'?'fixed':'percent')}><option value="percent">{l('Pourcentage du prix payé','نسبة من السعر المدفوع')}</option><option value="fixed">{l('Montant fixe par billet (MAD)','مبلغ ثابت لكل تذكرة (درهم)')}</option></select></label>
  <label>{type==='percent'?l('Frais d’annulation (%)','رسوم الإلغاء (%)'):l('Frais d’annulation par billet (MAD)','رسوم الإلغاء لكل تذكرة (درهم)')}<input name="cancelFeeValue" required type="number" min="0" max={type==='percent'?100:1000000} step=".01" value={values[type]} onChange={e=>setValues(v=>({...v,[type]:e.target.value}))}/></label>
  <p className="a-muted">{l('0 = gratuit. Applicable uniquement aux nouvelles réservations. Aucun frais ajouté au prix de vente ; le montant retenu ne dépasse jamais le prix payé.','صفر = إلغاء مجاني. للحجوزات الجديدة فقط. لا تضاف رسوم لسعر البيع ولا تتجاوز الرسوم السعر المدفوع.')}</p>
 </>;
}
