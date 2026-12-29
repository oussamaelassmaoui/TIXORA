// Respect server throttling without restarting the whole ZIP or replaying writes.
export function retryAfterSeconds(header:string|null,now=Date.now()):number|undefined{
 if(!header)return undefined;
 const seconds=/^\d+$/.test(header)?Number(header):(Date.parse(header)-now)/1000;
 return Number.isFinite(seconds)?Math.max(1,Math.ceil(seconds)):undefined;
}
function wait(ms:number,signal?:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException('Export cancelled','AbortError'));return;}
  const onAbort=()=>{clearTimeout(timer);reject(new DOMException('Export cancelled','AbortError'));};
  const timer=setTimeout(()=>{signal?.removeEventListener('abort',onAbort);resolve();},ms);
  signal?.addEventListener('abort',onAbort,{once:true});
 });
}
type RateLimit={status:number;retryAfter?:number};
function isRateLimit(e:unknown):e is RateLimit{
 return !!e&&typeof e==='object'&&'status' in e&&e.status===429;
}
export async function retryZipRead<T>(read:()=>Promise<T>,onWait:(seconds:number)=>void,signal?:AbortSignal,sleep=wait):Promise<T>{
 for(let attempt=0;;attempt++){
  signal?.throwIfAborted();
  try{return await read();}
  catch(e){
   if(!isRateLimit(e)||attempt>=2)throw e;
   const requested=e.retryAfter;
   const delay=typeof requested==='number'&&Number.isFinite(requested)?Math.max(1,Math.ceil(requested)+1):65;
   if(delay>120)throw e; // don't retry sooner than requested
   for(let remaining=delay;remaining>0;remaining--){
    onWait(remaining);await sleep(1000,signal);signal?.throwIfAborted();
   }
  }
 }
}
