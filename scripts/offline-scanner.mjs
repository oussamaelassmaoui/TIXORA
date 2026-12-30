import jsQR from 'jsqr';
import {CODE,validatePack,localScan,applyResults} from './offline-scanner-core.mjs';

const ar=new URLSearchParams(location.search).get('lang')==='ar', tr=(fr,a)=>ar?a:fr;
document.documentElement.lang=ar?'ar':'fr';document.documentElement.dir=ar?'rtl':'ltr';
for(const el of document.querySelectorAll('[data-fr]'))el.textContent=ar?el.dataset.ar:el.dataset.fr;
const by=id=>document.getElementById(id);
by('back').href=ar?'/pro/ar':'/pro/fr';
const msg=value=>{by('message').textContent=value;};
const result=(kind,value)=>{const el=by('result');el.hidden=false;el.className='result '+kind;el.textContent=value;};
let db,current=null,working=false,syncing=false,scanning=false,stream=null,frame=0,cameraEpoch=0,channel;
const labels={pending:tr('Admis localement — à synchroniser','مقبول محلياً — بانتظار المزامنة'),valid:tr('Confirmé par le serveur','مؤكد من الخادم'),used:tr('Déjà utilisé / conflit','مستعمل مسبقاً / تعارض'),invalid:tr('Refusé par le serveur','مرفوض من الخادم')};
const counts=s=>({pending:s.entries.filter(e=>e.status==='pending').length,confirmed:s.entries.filter(e=>e.status==='valid').length,conflicts:s.entries.filter(e=>e.status==='used'||e.status==='invalid').length});
function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open('tixora-offline-scanner-v51',1);r.onupgradeneeded=()=>r.result.createObjectStore('station');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Stockage indisponible'));});}
// One read/write transaction serializes scans across tabs. No raw QR is persisted.
function update(fn){return new Promise((resolve,reject)=>{const tx=db.transaction('station','readwrite'),store=tx.objectStore('station'),req=store.get('current');let value,error;
 req.onsuccess=()=>{try{const old=req.result??null;const next=fn(old);value=next.value;if(next.state!==old){if(next.state===null)store.delete('current');else store.put(next.state,'current');}}catch(e){error=e;tx.abort();}};
 tx.oncomplete=()=>{resolve(value);};tx.onabort=()=>reject(error??tx.error??Error('Stockage interrompu'));tx.onerror=()=>{};
});}
async function read(){return update(s=>({state:s,value:s}));}
function alive(s){return s?.kind==='ready'&&!s.closing&&Date.now()>=s.lastSeen&&Date.now()+s.offset<Date.parse(s.pack.expiresAt);}
async function refresh(){current=await read();render();}
function notify(){channel?.postMessage('update');}
function render(){
 const ready=current?.kind==='ready', prep=current?.kind==='preparing';
 by('network').textContent=navigator.onLine?tr('Réseau disponible','الشبكة متاحة'):tr('Hors connexion','دون اتصال');
 by('prepare').hidden=ready;by('station').hidden=!ready;
 by('load').disabled=working||!navigator.onLine;
 by('event').disabled=working||prep;by('start').disabled=working||!navigator.onLine||!by('consent').checked||(!prep&&!by('event').value);
 by('start').textContent=prep?tr('Réessayer le téléchargement','إعادة محاولة التحميل'):tr('Télécharger et activer','تحميل وتفعيل');
 if(!ready)return;
 const c=counts(current),valid=alive(current);
 by('title').textContent=current.pack.title[ar?'ar':'fr'];
 by('expiration').textContent=(valid?tr('Poste actif jusqu’à ','الجهاز نشط إلى '):tr('Session expirée ou clôture en cours — ','انتهت الجلسة أو يتم إنهاؤها — '))+new Intl.DateTimeFormat(ar?'ar-MA':'fr-MA',{timeZone:'Africa/Casablanca',dateStyle:'short',timeStyle:'short'}).format(new Date(current.pack.expiresAt));
 by('total').textContent=String(current.pack.tickets.length);for(const key of Object.keys(c))by(key).textContent=String(c[key]);
 by('camera').disabled=!valid||scanning||working;by('verify').disabled=!valid||scanning||working;by('code').disabled=!valid||working;
 by('sync').disabled=syncing||working||!navigator.onLine||!c.pending||current.closing;by('close').disabled=working||syncing||!navigator.onLine||Boolean(c.pending);
 if(!valid)stopCamera();
 const items=current.entries.slice(-100).reverse().map(e=>{const li=document.createElement('li');li.textContent='#'+e.ticketId+' · '+labels[e.status];return li;});
 by('history').replaceChildren(...items);
}
async function call(path,body){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),18000);
 try{const response=await fetch('/api/admin/offline-scan/'+path,{method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',signal:ctl.signal,headers:{Accept:'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  const data=await response.json().catch(()=>null);
  if(!response.ok){const error=Error(response.status===401||response.status===403?tr('Session non autorisée. Reconnectez-vous avec le même compte TIXORA PRO, puis revenez ici.','الجلسة غير مصرح بها. أعد الدخول بنفس الحساب ثم ارجع.'):response.status===429?tr('Trop de demandes. Réessayez plus tard.','طلبات كثيرة. حاول لاحقاً.'):typeof data?.message==='string'?data.message:tr('Requête refusée','رفض الطلب')+' ('+response.status+')');error.status=response.status;throw error;}
  if(!data)throw Error(tr('Réponse invalide','إجابة غير صالحة'));return data;
 }finally{clearTimeout(timer);}
}
async function shellReady(){
 if(!isSecureContext||!navigator.serviceWorker||!crypto.subtle)throw Error(tr('HTTPS et stockage local nécessaires.','يلزم HTTPS والتخزين المحلي.'));
 await navigator.serviceWorker.register('/pro-sw.js',{scope:'/pro/',updateViaCache:'none'});
 for(let i=0;i<60;i++){if(navigator.serviceWorker.controller?.scriptURL.endsWith('/pro-sw.js')&&await caches.match('/pro/offline-scanner.html')&&await caches.match('/pro/offline-scanner-v51.js')&&await caches.match('/pro/offline-scanner-v51.css'))return;await new Promise(r=>setTimeout(r,250));}
 throw Error(tr('Le cache du scanner n’est pas prêt. Actualisez puis réessayez en ligne.','ذاكرة الماسح غير جاهزة. حدّث الصفحة ثم حاول عبر الإنترنت.'));
}
async function loadEvents(){
 if(working||!navigator.onLine)return;
 working=true;render();
 try{const {events}=await call('events');if(!Array.isArray(events))throw Error('Liste invalide');const options=events.map(e=>{const o=document.createElement('option');o.value=e.id;o.textContent=e.title[ar?'ar':'fr']+' · '+e.date;return o;});by('event').replaceChildren(...options);if(!events.length)msg(tr('Aucun événement publié aujourd’hui.','لا توجد فعالية منشورة اليوم.'));else msg('');}
 catch(e){msg(e.message);}
 finally{working=false;render();}
}
async function start(){
 if(working||!by('consent').checked||!navigator.onLine)return;
 working=true;render();
 try{
  await shellReady();
  // Request persistent storage when available; refusal is not a guarantee of retention.
  try{await navigator.storage?.persist?.();}catch{/* optional */}
  const selected=by('event').value;
  const attempt=await update(old=>{if(old?.kind==='ready')throw Error(tr('Poste déjà préparé.','الجهاز مجهز مسبقاً.'));if(old?.kind==='preparing')return {state:old,value:old};if(!selected)throw Error(tr('Choisissez un événement.','اختر فعالية.'));const next={kind:'preparing',sessionId:crypto.randomUUID(),eventId:selected};return {state:next,value:next};});
  notify();current=attempt;render();
  const started=performance.now();
  const pack=await call('prepare',{eventId:attempt.eventId,sessionId:attempt.sessionId});
  if(!validatePack(pack,attempt.sessionId,attempt.eventId))throw Error(tr('Liste de billets invalide.','قائمة تذاكر غير صالحة.'));
  const now=Date.now();
  await update(old=>{if(old?.kind==='ready'&&old.pack.sessionId===pack.sessionId)return {state:old};if(old?.kind!=='preparing'||old.sessionId!==pack.sessionId)throw Error('Session modifiée');return {state:{kind:'ready',pack,offset:Date.parse(pack.serverNow)-now+Math.max(0,performance.now()-started),lastSeen:now,entries:[]}};});
  notify();msg(tr('Poste préparé. Vous pouvez couper le réseau.','تم تجهيز الجهاز. يمكنك قطع الشبكة.'));
 }catch(e){
  // A definitive refusal did not create a lease. Keep ambiguous failures to replay the same UUID.
  if([400,401,403,404,409,422].includes(e.status))await update(old=>({state:old?.kind==='preparing'?null:old})).catch(()=>{});
  msg(e.message);
 }finally{working=false;await refresh();}
}
async function scan(raw){
 if(scanning||working)return;scanning=true;stopCamera();render();
 try{
  const code=raw.trim().toUpperCase();by('code').value='';
  if(!CODE.test(code)){result('invalid',tr('Code non reconnu.','رمز غير معروف.'));return;}
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))),b=>b.toString(16).padStart(2,'0')).join('');
  const outcome=await update(old=>{const r=localScan(old,hash,Date.now(),crypto.randomUUID());return {state:r.state,value:r.result};});
  notify();
  if(outcome==='pending')result('pending',labels.pending);
  else if(outcome==='used')result('used',tr('Déjà contrôlé sur cet appareil.','تم التحقق مسبقاً على هذا الجهاز.'));
  else if(outcome==='expired')result('invalid',tr('Session expirée. Ne pas admettre.','انتهت الجلسة. لا تسمح بالدخول.'));
  else result('invalid',tr('Billet absent de la liste téléchargée. Ne pas admettre.','التذكرة غير موجودة في القائمة. لا تسمح بالدخول.'));
 }catch(e){result('invalid',tr('Enregistrement impossible. Ne pas admettre : ','تعذر التسجيل. لا تسمح بالدخول: ')+e.message);}
 finally{scanning=false;await refresh();}
}
async function synchronize(){
 if(syncing||working||!navigator.onLine)return;syncing=true;render();
 try{
  while(true){const state=await read();if(state?.kind!=='ready'||state.closing)break;const batch=state.entries.filter(e=>e.status==='pending').slice(0,50);if(!batch.length)break;
   const response=await call(state.pack.sessionId+'/sync',{entries:batch.map(({clientId,ticketId,hash,proof})=>({clientId,ticketId,hash,proof}))});
   await update(old=>{if(old?.kind!=='ready'||old.pack.sessionId!==state.pack.sessionId)throw Error('Session modifiée');const next=applyResults(old,batch,response);if(!next)throw Error(tr('Réponse de synchronisation incomplète.','استجابة مزامنة غير مكتملة.'));return {state:next};});notify();await refresh();
  }
  msg(tr('Synchronisation terminée. Vérifiez les conflits avant clôture.','انتهت المزامنة. تحقق من التعارضات قبل الإنهاء.'));
 }catch(e){msg(tr('Synchronisation interrompue. Les entrées restent enregistrées : ','انقطعت المزامنة. تبقى الإدخالات محفوظة: ')+e.message);}
 finally{syncing=false;await refresh();}
}
async function closeStation(){
 if(working||syncing||!navigator.onLine)return;
 if(!confirm(tr('Clôturer définitivement ce poste ? Le journal local sera effacé après confirmation du serveur. Vérifiez les conflits avant de continuer.','إنهاء الجهاز نهائياً؟ سيُحذف السجل المحلي بعد تأكيد الخادم. تحقق من التعارضات قبل المتابعة.')))return;
 working=true;stopCamera();render();
 try{
  const state=await update(old=>{if(old?.kind!=='ready'||counts(old).pending)throw Error(tr('Synchronisez d’abord toutes les entrées.','زامن كل الإدخالات أولاً.'));const next={...old,closing:true};return {state:next,value:next};});notify();
  const response=await call(state.pack.sessionId+'/close',{});if(response.closed!==true)throw Error('Réponse invalide');
  await update(old=>({state:old?.kind==='ready'&&old.pack.sessionId===state.pack.sessionId?null:old}));notify();
  by('result').hidden=true;by('consent').checked=false;msg(tr('Poste clôturé. Contrôle connecté de nouveau disponible.','تم إنهاء الجهاز. المراقبة المتصلة متاحة مجدداً.'));
 }catch(e){msg(e.message);}
 finally{working=false;await refresh();}
}
function stopCamera(){cameraEpoch++;cancelAnimationFrame(frame);stream?.getTracks().forEach(t=>t.stop());stream=null;by('video').srcObject=null;by('cameraArea').hidden=true;}
async function camera(){
 if(!alive(current)||scanning||working)return;
 stopCamera();const epoch=cameraEpoch;
 try{
  const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:960}},audio:false});
  if(epoch!==cameraEpoch){media.getTracks().forEach(t=>t.stop());return;}
  stream=media;const v=by('video');v.srcObject=stream;by('cameraArea').hidden=false;await v.play();
  if(epoch!==cameraEpoch)return;
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)throw Error('Caméra indisponible');let last=0;
  function tick(time){if(epoch!==cameraEpoch)return;if(time-last>140&&v.readyState>=2&&v.videoWidth){last=time;const size=Math.min(1,800/v.videoWidth);canvas.width=Math.round(v.videoWidth*size);canvas.height=Math.round(v.videoHeight*size);ctx.drawImage(v,0,0,canvas.width,canvas.height);const img=ctx.getImageData(0,0,canvas.width,canvas.height);const qr=jsQR(img.data,img.width,img.height,{inversionAttempts:'attemptBoth'});if(qr){void scan(qr.data);return;}}frame=requestAnimationFrame(tick);}
  frame=requestAnimationFrame(tick);
 }catch(e){stopCamera();msg(tr('Caméra indisponible. Utilisez la saisie manuelle.','الكاميرا غير متاحة. استخدم الإدخال اليدوي.')+' '+e.message);}
}
async function init(){
 try{
  db=await openDb();
  if('BroadcastChannel'in window){channel=new BroadcastChannel('tixora-offline-scanner-v51');channel.onmessage=()=>void refresh();}
  by('load').onclick=()=>void loadEvents();by('start').onclick=()=>void start();by('consent').onchange=render;by('event').onchange=render;
  by('manual').onsubmit=e=>{e.preventDefault();void scan(by('code').value);};by('camera').onclick=()=>void camera();by('stop').onclick=stopCamera;by('sync').onclick=()=>void synchronize();by('close').onclick=()=>void closeStation();
  window.addEventListener('offline',render);window.addEventListener('online',()=>{render();if(current?.kind==='ready'&&counts(current).pending)void synchronize();else if(!current)void loadEvents();});
  window.addEventListener('pagehide',stopCamera);
  // Retain entries even on closed tab. Auto-sync only while this page is open.
  setInterval(()=>{void refresh().then(()=>{if(navigator.onLine&&current?.kind==='ready'&&counts(current).pending)void synchronize();}).catch(()=>{});},15000);
  await refresh();if(!current&&navigator.onLine)void loadEvents();if(current?.kind==='ready'&&counts(current).pending&&navigator.onLine)void synchronize();
 }catch(e){by('prepare').hidden=true;by('station').hidden=true;msg(tr('Stockage local indisponible. Impossible d’utiliser le mode hors connexion.','التخزين المحلي غير متاح. لا يمكن استخدام وضع دون اتصال.')+' '+e.message);}
}
void init();
