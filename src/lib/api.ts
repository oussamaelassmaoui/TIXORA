import {retryAfterSeconds} from './private-zip-retry';
export class ApiError extends Error {
 constructor(message:string,public status:number,public retryAfter?:number,public reference?:string){super(message);this.name='ApiError';}
}
function apiFailure(data:unknown,status:number,retryAfter?:number):ApiError{
 const value=data&&typeof data==='object'?data as Record<string,unknown>:{};
 const errors=value.errors&&typeof value.errors==='object'?Object.values(value.errors).flat():[];
 const detail=errors.find((e):e is string=>typeof e==='string');
 const fallback=status===413?'Fichier ou requête trop volumineux.':status===400?'Requête refusée par le serveur (HTTP 400). Vérifiez le format et la taille.':'API error (HTTP '+status+')';
 return new ApiError(detail??(typeof value.message==='string'?value.message:fallback),status,retryAfter,typeof value.reference==='string'&&/^[a-f0-9]{32}$/.test(value.reference)?value.reference:undefined);
}
export async function api<T>(path:string,method='GET',body?:unknown,onProgress?:(percent:number)=>void):Promise<T>{
 if(body instanceof FormData&&onProgress){
  return new Promise<T>((resolve,reject)=>{
   const xhr=new XMLHttpRequest();xhr.open(method,'/api/'+path);xhr.timeout=90000;
   xhr.setRequestHeader('Accept','application/json');
   xhr.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.min(100,Math.round(e.loaded/e.total*100)));};
   xhr.onload=()=>{
    let data:unknown;try{data=JSON.parse(xhr.responseText);}catch{if(xhr.status>=200&&xhr.status<300){reject(new ApiError('Réponse serveur invalide.',502));return;}}
    if(xhr.status<200||xhr.status>=300){reject(apiFailure(data,xhr.status));return;}
    onProgress(100);resolve(data as T);
   };
   xhr.onerror=()=>reject(new ApiError('Connexion interrompue pendant l’envoi.',0));
   xhr.ontimeout=()=>reject(new ApiError('Délai dépassé. Vérifiez si la modification a été enregistrée avant de réessayer.',408));
   xhr.onabort=()=>reject(new ApiError('Envoi annulé.',0));
   // The browser must generate the multipart boundary and Content-Length.
   xhr.send(body);
  });
 }
 const multipart=body instanceof FormData;
 const res=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...(body!==undefined&&!multipart?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:multipart?body:JSON.stringify(body)}:{})});
 let data:unknown;try{data=await res.json();}catch{if(res.ok)throw new ApiError('Réponse serveur invalide.',502);}
 if(!res.ok)throw apiFailure(data,res.status,retryAfterSeconds(res.headers.get('retry-after')));
 return data as T;
}
