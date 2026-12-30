'use client';

import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import Image from 'next/image';
import {Download,Share,WifiOff,EllipsisVertical,PlusSquare,X} from 'lucide-react';
import type {Locale} from '@/lib/events';

type InstallEvent = Event & {
  prompt:()=>Promise<unknown>;
  userChoice:Promise<{outcome:'accepted'|'dismissed'}>;
};
type InstallState={ready:boolean;installed:boolean;online:boolean;ios:boolean;prompt:InstallEvent|null;clearPrompt:()=>void};
const PwaContext=createContext<InstallState>({ready:false,installed:false,online:true,ios:false,prompt:null,clearPrompt:()=>{}});
function isIOS(){
  return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
}

export function PwaProvider({locale,children,pro=false}:{locale:Locale;children:ReactNode;pro?:boolean}){
  const [ready,setReady]=useState(false);
  const [installed,setInstalled]=useState(false);
  const [online,setOnline]=useState(true);
  const [ios,setIOS]=useState(false);
  const [prompt,setPrompt]=useState<InstallEvent|null>(null);
  useEffect(()=>{
    const display=window.matchMedia('(display-mode: standalone)');
    const syncDisplay=()=>setInstalled(display.matches||Boolean((navigator as Navigator&{standalone?:boolean}).standalone));
    const syncOnline=()=>setOnline(navigator.onLine);
    const capture=(event:Event)=>{event.preventDefault();setPrompt(event as InstallEvent);};
    const complete=()=>{setInstalled(true);setPrompt(null);};
    window.addEventListener('beforeinstallprompt',capture);
    window.addEventListener('appinstalled',complete);
    window.addEventListener('online',syncOnline);
    window.addEventListener('offline',syncOnline);
    display.addEventListener('change',syncDisplay);
    const timer=window.setTimeout(()=>{syncDisplay();syncOnline();setIOS(isIOS());setReady(window.isSecureContext);},0);
    if(window.isSecureContext&&'serviceWorker' in navigator){
      // Same behavior in dev and production. The worker never caches Next assets,
      // so HMR and deployments don't replay stale JS or automatically reload forms.
      navigator.serviceWorker.register(pro?'/pro-sw.js':'/sw.js',{scope:pro?'/pro/':'/',updateViaCache:'none'}).catch(error=>{
        console.warn('TIXORA: service worker registration unavailable',error);
      });
    }
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener('beforeinstallprompt',capture);
      window.removeEventListener('appinstalled',complete);
      window.removeEventListener('online',syncOnline);
      window.removeEventListener('offline',syncOnline);
      display.removeEventListener('change',syncDisplay);
    };
  },[pro]);
  // Save only the public UI language, not account information. Update on
  // language navigation, new worker activation and when this tab becomes visible.
  useEffect(()=>{
    if(pro||!window.isSecureContext||!('serviceWorker' in navigator))return;
    let alive=true;
    const sync=()=>{
      if(!alive||document.visibilityState!=='visible')return;
      void navigator.serviceWorker.getRegistration('/').then(registration=>{
        if(alive&&document.visibilityState==='visible')registration?.active?.postMessage({type:'TIXORA_PUSH_LOCALE',locale});
      }).catch(()=>{});
    };
    void navigator.serviceWorker.ready.then(()=>sync()).catch(()=>{});
    navigator.serviceWorker.addEventListener('controllerchange',sync);
    document.addEventListener('visibilitychange',sync);
    sync();
    return()=>{alive=false;navigator.serviceWorker.removeEventListener('controllerchange',sync);document.removeEventListener('visibilitychange',sync);};
  },[locale,pro]);
  return <PwaContext.Provider value={{ready,installed,online,ios,prompt,clearPrompt:()=>setPrompt(null)}}>
    {!online&&<div className="pwa-offline-notice" role="status"><WifiOff size={18} aria-hidden="true"/>{pro?(locale==='ar'?'لا يوجد اتصال بالإنترنت. يلزم الاتصال للتحقق من التذاكر وإدارة الفعاليات.':'Hors connexion. Internet est nécessaire pour le contrôle des billets et la gestion des événements.'):(locale==='ar'?'لا يوجد اتصال بالإنترنت. يلزم الاتصال للتحقق من التذاكر والحجوزات.':'Hors connexion. Internet est nécessaire pour vérifier les billets et les réservations.')}</div>}
    {children}
  </PwaContext.Provider>;
}

export function PwaInstall({locale,translate=(value:string)=>value,pro=false}:{locale:Locale;translate?:(value:string)=>string;pro?:boolean}){
  const {ready,installed,online,ios,prompt,clearPrompt}=useContext(PwaContext);
  const [help,setHelp]=useState(false);
  const [busy,setBusy]=useState(false);
  const lock=useRef(false);
  const tr=(fr:string,ar:string)=>{const label=locale==='ar'?ar:translate(fr);return pro?label.replaceAll('TIXORA','TIXORA PRO').replaceAll('تيكسورا','تيكسورا برو'):label;};
  if(!ready||installed||!online)return null;
  async function install(){
    if(lock.current)return;
    if(!prompt){setHelp(value=>!value);return;}
    lock.current=true;setBusy(true);setHelp(false);
    try{
      // Call within the original click so the browser retains user activation.
      await prompt.prompt();
      const choice=await prompt.userChoice;
      if(choice.outcome==='dismissed')setHelp(false);
    }catch{setHelp(true);}
    finally{clearPrompt();lock.current=false;setBusy(false);}
  }
  return <aside className="pwa-install" aria-label={tr('Installation de TIXORA','تثبيت تيكسورا')}>
    <div className="pwa-install-main">
      <div className="pwa-install-icon"><Image src={pro?'/branding/pro-icon-192.png':'/branding/icon-192.png'} alt="" width={52} height={52} unoptimized/></div>
      <div className="pwa-install-copy"><strong>{pro?'TIXORA PRO':tr('TIXORA, à portée de main','تيكسورا في متناول يدك')}</strong><p>{pro?(locale==='ar'?'ثبّت تطبيق الفريق للوصول المباشر إلى مساحتك المهنية.':'Installez l’application équipe pour accéder directement à votre espace professionnel.'):tr('Installez l’application pour retrouver rapidement vos événements et vos billets.','ثبّت التطبيق للوصول بسرعة إلى فعالياتك وتذاكرك.')}</p></div>
      <button type="button" className="btn pwa-install-button" onClick={install} disabled={busy} aria-expanded={help} aria-controls={help?'pwa-install-help':undefined}><Download size={19} aria-hidden="true"/>{tr('Installer l’application','تثبيت التطبيق')}</button>
    </div>
    {help&&<div id="pwa-install-help" className="pwa-install-help">
      <div className="pwa-install-help-title"><strong>{tr('Comment installer TIXORA ?','كيف تثبّت تيكسورا؟')}</strong><button type="button" aria-label={tr('Fermer','إغلاق')} onClick={()=>setHelp(false)} className="pwa-help-close"><X size={18}/></button></div>
      {ios?<ol><li>{tr('Ouvrez TIXORA dans Safari.','افتح تيكسورا في سفاري.')}</li><li><Share size={16} aria-hidden="true"/>{tr('Touchez Partager (ou le menu du navigateur).','اضغط على مشاركة (أو قائمة المتصفح).')}</li><li><PlusSquare size={16} aria-hidden="true"/>{tr('Choisissez Sur l’écran d’accueil, puis Ajouter.','اختر إضافة إلى الشاشة الرئيسية، ثم إضافة.')}</li></ol>:<ol><li>{tr('Ouvrez TIXORA dans Chrome, Edge ou un navigateur compatible.','افتح تيكسورا في كروم أو إيدج أو متصفح متوافق.')}</li><li><EllipsisVertical size={16} aria-hidden="true"/>{tr('Ouvrez le menu du navigateur ou utilisez l’icône d’installation dans la barre d’adresse.','افتح قائمة المتصفح أو استخدم رمز التثبيت في شريط العنوان.')}</li><li>{tr('Si disponible, choisissez Installer l’application ou Ajouter à l’écran d’accueil.','إذا كان الخيار متاحاً، اختر تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية.')}</li></ol>}
      <p>{tr('Si l’option n’apparaît pas, vérifiez que le site est ouvert en HTTPS dans un navigateur compatible, ou que TIXORA n’est pas déjà installée.','إذا لم يظهر الخيار، تحقق من فتح الموقع عبر HTTPS في متصفح متوافق، أو من أن التطبيق ليس مثبتاً بالفعل.')}</p>
    </div>}
  </aside>;
}
