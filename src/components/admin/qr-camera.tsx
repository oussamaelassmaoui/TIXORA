'use client';
import {useEffect,useRef,useState} from 'react';
import type {Locale} from '@/lib/events';
import {CameraOff} from 'lucide-react';

export default function QrCamera({locale,onCode,onClose,privateCode=false}:{privateCode?:boolean;locale:Locale;onCode:(code:string)=>void;onClose:()=>void}){
 const ar=locale==='ar';
 const video=useRef<HTMLVideoElement>(null);
 const callbacks=useRef({onCode,onClose});
 useEffect(()=>{callbacks.current={onCode,onClose};},[onCode,onClose]);
 const [error,setError]=useState('');
 const [ready,setReady]=useState(false);
 useEffect(()=>{
  let stopped=false, frame=0, stream:MediaStream|undefined, last=0;
  const halt=()=>{stopped=true;cancelAnimationFrame(frame);stream?.getTracks().forEach(track=>track.stop());};
  async function start(){
   try{
    if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia)throw new Error(ar?'الكاميرا تحتاج اتصال HTTPS أو localhost.':'La caméra exige HTTPS ou localhost.');
    const {default:jsQR}=await import('jsqr');
    if(stopped)return;
    stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:960}},audio:false});
    if(stopped){stream.getTracks().forEach(track=>track.stop());return;}
    const v=video.current;if(!v)return halt();
    v.srcObject=stream;await v.play();if(stopped)return;
    setReady(true);
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw new Error(ar?'تعذر تشغيل الماسح.':'Scanner indisponible.');
    const tick=(time:number)=>{
     if(stopped)return;
     if(time-last>140&&v.readyState>=2&&v.videoWidth>0&&v.videoHeight>0){
      last=time;
      const scale=Math.min(1,800/v.videoWidth);
      canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
      ctx.drawImage(v,0,0,canvas.width,canvas.height);
      const img=ctx.getImageData(0,0,canvas.width,canvas.height);
      const found=jsQR(img.data,img.width,img.height,{inversionAttempts:'attemptBoth'});
      if(found&&(privateCode?/^P-[0-9a-f]{48}$/i:/^[0-9a-f]{48}$/i).test(found.data.trim())){
       halt();callbacks.current.onCode(found.data.trim().toUpperCase());return;
      }
     }
     frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
   }catch(err){if(!stopped){setError(err instanceof Error&&err.name==='NotAllowedError'?(ar?'اسمح بالوصول إلى الكاميرا.':'Autorisez l’accès à la caméra.'):(err as Error).message);halt();}}
  }
  void start();return halt;
 },[ar,privateCode]);
 return <div className="a-camera" aria-label={ar?'ماسح رمز التذكرة':'Scanner QR'}>
  <div className="a-camera-frame"><video ref={video} muted playsInline autoPlay aria-label={ar?'معاينة الكاميرا':'Aperçu caméra'}/>{ready&&!error&&<div className="a-camera-target" aria-hidden="true"/>}</div>
  {!ready&&!error&&<p role="status">{ar?'جاري تشغيل الكاميرا…':'Démarrage de la caméra…'}</p>}
  {error&&<p role="alert" className="a-form-error">{error} {ar?'يمكن إدخال الرمز يدوياً.':'La saisie manuelle reste disponible.'}</p>}
  <button type="button" className="a-secondary" onClick={onClose}><CameraOff size={17}/>{ar?'إغلاق الكاميرا':'Fermer la caméra'}</button>
 </div>;
}
