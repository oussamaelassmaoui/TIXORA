'use client';
import Image from 'next/image';
import {useEffect,useState} from 'react';
import {checkImage} from '@/lib/prepare-cover';
import type {Locale} from '@/lib/events';

export function UploadProgress({value,locale}:{value:number|null;locale:Locale}){
 if(value===null)return null;
 const ar=locale==='ar';
 return <div role="status" aria-live="polite" style={{margin:'8px 0'}}>
  {value<0?(ar?'جاري ضغط الصورة…':'Optimisation de l’image…'):value===100?(ar?'جاري الحفظ…':'Enregistrement côté serveur…'):(ar?'جاري الإرسال':'Envoi')+' '+value+' %'}
  {value>=0&&<progress aria-label={ar?'تقدم الإرسال':'Progression de l’envoi'} value={value} max={100} style={{width:'100%',height:8,accentColor:'#ac92f5'}}/>}
 </div>;
}
export default function ImageUploadField({name,label,current,disabled,locale}:{name:string;label:string;current?:string|null;disabled?:boolean;locale:Locale}){
 const [preview,setPreview]=useState<string|null>(null),[error,setError]=useState('');
 useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview);},[preview]);
 const src=preview||current;
 return <label>{label}
  <input type="file" name={name} accept="image/jpeg,image/png,image/webp" disabled={disabled} onChange={e=>{
   setError('');setPreview(null);const file=e.currentTarget.files?.[0];if(!file)return;
   try{checkImage(file);setPreview(URL.createObjectURL(file));}
   catch(err){setError(err instanceof Error?err.message:'Image invalide');}
  }}/>
  {src&&<span style={{position:'relative',display:'block',height:96,maxWidth:220,overflow:'hidden',borderRadius:8,marginTop:8}}><Image src={src} alt={locale==='ar'?'معاينة الصورة':'Aperçu de l’image'} fill unoptimized style={{objectFit:'contain'}} sizes="220px"/></span>}
  {error&&<small role="alert" className="a-form-error">{error}</small>}
 </label>;
}
