import { NextRequest, NextResponse } from 'next/server';
import {MAX_TICKET_PDF_BYTES,validTicketPdf} from '@/lib/ticket-pdf';

const COOKIE='eventora_session';
const CUSTOMER_COOKIE='tixora_customer_session';
const allowed: Record<string,RegExp[]> = {
 GET:[/^admin\/offline-scan\/events$/,/^customer\/notifications(?:\/(?:count|push))?$/,/^admin\/private-business\/[0-9a-f-]+(?:\/documents\/[0-9a-f-]+\/pdf)?$/,/^admin\/private-events(?:\/[0-9a-f-]+(?:\/(?:preview|guests\/[0-9a-f-]+|batch\/[0-9]+)\/pdf)?)?$/,/^admin\/private-scan$/,/^organizers(?:\/[a-z0-9-]{1,64})?$/,/^admin\/organizer-profiles$/,/^events\/[0-9a-f-]+\/seats$/,/^admin\/events\/[0-9a-f-]+\/seating$/,/^admin\/finance(?:\/[0-9a-f-]+)?$/,/^currency-rates$/, /^admin\/security$/, /^admin\/translation-usage$/, /^translation-languages$/, /^translations\/[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/, /^event-categories$/, /^customer\/orders$/, /^customer\/orders\/[0-9a-f-]+\/pdf$/, /^customer\/orders\/[0-9a-f-]+\/tickets\/[A-F0-9]{48}\/pdf$/, /^admin\/me$/, /^admin\/check-ins$/, /^covers\/[a-f0-9]{32}\.(jpg|png|webp)$/, /^admin\/orders\/[0-9a-f-]+\/pdf$/, /^health$/, /^events$/, /^admin\/data$/, /^admin\/tickets\/[A-F0-9]{48}\/pdf$/],
 POST:[/^admin\/offline-scan\/(?:prepare|[0-9a-f-]{36}\/(?:sync|close))$/,/^customer\/notifications\/(?:read|read-all|dismiss|dismiss-all|push\/(?:subscribe|unsubscribe|preview))$/,/^private-rsvp$/,/^admin\/private-business\/[0-9a-f-]+\/(?:settings|expenses|tasks|tables|logo|templates|documents|payments\/[0-9a-f-]+\/void|(?:expenses|tasks|seat|rsvp|templates)\/[0-9a-f-]+)$/,/^admin\/private-events(?:\/[0-9a-f-]+\/(?:sheet|guests|payment|issue|design|assign|status|reopen|guests\/[0-9a-f-]+\/(?:revoke|email)))?$/,/^admin\/private-scan\/[0-9a-f-]+$/,/^admin\/events\/[0-9a-f-]+\/multipart$/,/^admin\/organizer-profiles\/[0-9]+\/multipart$/,/^admin\/finance\/[0-9a-f-]+\/settlements(?:\/[0-9a-f-]+\/void)?$/,/^admin\/event-categories$/, /^customer\/orders\/[0-9a-f-]+\/(refund|cancel)$/, /^admin\/orders\/[0-9a-f-]+\/refund$/, /^admin\/refunds\/[0-9a-f-]+\/confirm$/, /^promo\/quote$/, /^admin\/promos$/, /^customer\/(request-code|verify-code|logout)$/, /^admin\/staff\/[0-9a-f-]+\/password$/, /^orders\/[0-9a-f-]+\/pdf$/, /^login$/, /^logout$/, /^orders$/, /^admin\/events$/, /^admin\/orders\/[0-9a-f-]+\/(cash|cancel|ticket-email)$/, /^admin\/staff$/, /^admin\/check-in$/],
 PUT:[/^admin\/private-events\/[0-9a-f-]+(?:\/guests\/[0-9a-f-]+)?$/,/^admin\/organizer-profiles\/[0-9]+$/,/^admin\/events\/[0-9a-f-]+\/seating$/,/^admin\/event-categories\/[a-z0-9_]{1,20}$/, /^admin\/events\/[0-9a-f-]+$/],
 PATCH:[/^admin\/events\/[0-9a-f-]+\/seating\/block$/,/^admin\/finance\/[0-9a-f-]+\/rate$/,/^admin\/event-categories\/[a-z0-9_]{1,20}\/status$/, /^admin\/promos\/[0-9a-f-]+$/, /^admin\/events\/[0-9a-f-]+\/status$/, /^admin\/staff\/[0-9a-f-]+$/],
};
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
// Bound streamed request bytes before buffering, even when Content-Length is absent.
async function readBody(req:Pick<Request,'headers'|'body'>,limit:number):Promise<ArrayBuffer|null>{
 const length=req.headers.get('content-length');
 if(length!==null&&Number(length)>limit)return null;
 const reader=req.body?.getReader();if(!reader)return new ArrayBuffer(0);
 const chunks:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();return null;}chunks.push(value);}}
 finally{reader.releaseLock();}
 const bytes=new Uint8Array(total);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}return bytes.buffer;
}
async function handle(req:NextRequest,context:{params:Promise<{path:string[]}>}){
 const {path}=await context.params;const endpoint=path.join('/');
 if(!allowed[req.method]?.some(r=>r.test(endpoint)))return response({message:'Not found'},404);
 if(req.method!=='GET'){
  const origin=req.headers.get('origin');
  try{if(!origin||(process.env.EVENTORA_PUBLIC_ORIGIN?new URL(origin).origin!==new URL(process.env.EVENTORA_PUBLIC_ORIGIN).origin:new URL(origin).host!==req.headers.get('host')))return response({message:'Invalid origin'},403);}catch{return response({message:'Invalid origin'},403);}
 }
 const secureCookie=process.env.EVENTORA_SECURE_COOKIE==='true'||req.nextUrl.protocol==='https:'||process.env.EVENTORA_PUBLIC_ORIGIN?.startsWith('https://')===true;
 const customer=endpoint.startsWith('customer/');
 const publicCustomer=endpoint==='customer/request-code'||endpoint==='customer/verify-code';
 const cookie=customer?CUSTOMER_COOKIE:COOKIE;
 const token=req.cookies.get(cookie)?.value;
 if((endpoint.startsWith('admin/')||endpoint==='logout'||(customer&&!publicCustomer&&endpoint!=='customer/logout'))&&!token)return response({message:'Authentication required'},401);
 const reservation=endpoint==='orders'&&req.method==='POST';
 const orderRef=reservation?crypto.randomUUID().replaceAll('-',''):undefined;
 const orderFailure=(status:number,reason:string,retryAfter?:string|null)=>{
  console.warn('TIXORA reservation proxy',{reference:orderRef,status,reason});
  const result=response({message:reason,reference:orderRef},status);
  if(retryAfter)result.headers.set('Retry-After',retryAfter);
  return result;
 };
 const pdf=endpoint.endsWith('/pdf');
 const pdfRef=pdf?crypto.randomUUID().replaceAll('-',''):undefined;
 const headers:Record<string,string>={Accept:pdf?'application/json, application/pdf':'application/json'};
 if(pdfRef)headers['X-Tixora-Pdf-Ref']=pdfRef;
 if(token&&(endpoint.startsWith('admin/')||endpoint==='logout'||(customer&&!publicCustomer)))headers.Authorization='Bearer '+token;
 let body:string|ArrayBuffer|undefined;
 if(!['GET','HEAD'].includes(req.method)){
  const type=req.headers.get('content-type')??'';
  const multipart=/^multipart\/form-data;/i.test(type);
  const privateUpload=/^admin\/private-business\/[0-9a-f-]+\/logo$/.test(endpoint)||/^admin\/private-events\/[0-9a-f-]+\/(sheet|design)$/.test(endpoint);
  const imageRoute=req.method==='POST'&&(endpoint==='admin/events'||endpoint.endsWith('/multipart'));
  if((multipart&&!imageRoute&&!privateUpload)||(endpoint.endsWith('/multipart')&&!multipart))return response({message:'Unsupported content type'},415);
  if(multipart&&!/;\s*boundary=(?:"[^"]+"|[^;\s]+)/i.test(type))return response({message:'Missing multipart boundary'},400);
  const limit=privateUpload?450*1024:endpoint.startsWith('admin/private-events/')?512*1024:multipart?900*1024:imageRoute||endpoint.startsWith('admin/events/')||endpoint.startsWith('admin/organizer-profiles/')?65536:32000;
  try{const bytes=await readBody(req,limit);if(bytes===null)return response({message:'Request too large'},413);if(bytes.byteLength){body=multipart?bytes:new TextDecoder().decode(bytes);headers['Content-Type']=multipart?type:'application/json';}}catch{return response({message:'Invalid request body'},400);}
 }
 try{
  const base=(process.env.LARAVEL_API_URL??'http://127.0.0.1:8000/api').replace(/\/$/,'');
  const page=req.nextUrl.searchParams.get('page');
  const query=endpoint==='customer/notifications'&&page&&/^[1-9][0-9]{0,4}$/.test(page)?'?page='+page:'';
  const upstream=await fetch(base+'/'+endpoint+query,{method:req.method,headers,body,cache:'no-store',signal:AbortSignal.timeout(endpoint.endsWith('/pdf')?40000:reservation?30000:endpoint==='customer/request-code'||endpoint.startsWith('translations/')||endpoint.startsWith('admin/private-events')||endpoint.startsWith('admin/events')||endpoint.startsWith('admin/event-categories')||endpoint.startsWith('admin/organizer-profiles/')?30000:12000),redirect:'error'});
  if(endpoint.startsWith('covers/')&&upstream.ok&&/^image\/(jpeg|png|webp)$/.test(upstream.headers.get('content-type')??''))return new NextResponse(await upstream.arrayBuffer(),{headers:{'Content-Type':upstream.headers.get('content-type')!,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
  if(pdf){
   const fail=(status:number,reason:string)=>{
    console.warn('TIXORA PDF proxy',{reference:pdfRef,status,upstreamStatus:upstream.status,reason});
    const result=NextResponse.json({message:'Ticket PDF unavailable',reference:pdfRef},{status,headers:{'Cache-Control':'private, no-store','X-Tixora-Pdf-Ref':pdfRef!,'X-Content-Type-Options':'nosniff'}});
    if(status===429){const retry=upstream.headers.get('retry-after');if(retry)result.headers.set('Retry-After',retry);}
    if(status===401&&(customer||endpoint.startsWith('admin/')))result.cookies.delete(cookie);
    return result;
   };
   if(!upstream.ok){await upstream.body?.cancel().catch(()=>{});return fail(upstream.status>=500?502:upstream.status,'upstream_status');}
   if(!/^application\/pdf(?:;|$)/i.test(upstream.headers.get('content-type')??'')){await upstream.body?.cancel().catch(()=>{});return fail(502,'unexpected_content_type');}
   const bytes=await readBody(upstream,MAX_TICKET_PDF_BYTES);
   if(!bytes||!validTicketPdf(bytes)){await upstream.body?.cancel().catch(()=>{});return fail(502,'invalid_pdf');}
   const individual=endpoint.includes('/tickets/');
   const filename=endpoint.startsWith('admin/private-events/')?'TIXORA-invitations.pdf':individual?'TIXORA-billet-'+path[path.length-2].slice(0,12)+'.pdf':'TIXORA-billets.pdf';
   const mode=req.nextUrl.searchParams.get('view')==='inline'?'inline':'attachment';
   return new NextResponse(bytes,{status:200,headers:{'Content-Type':'application/pdf','Content-Disposition':mode+'; filename="'+filename+'"','Content-Length':String(bytes.byteLength),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','X-Tixora-Pdf-Ref':pdfRef!}});
  }
  const data=await upstream.json().catch(()=>null);
  if(reservation&&upstream.status===429)return orderFailure(429,'RESERVATION_RATE_LIMIT',upstream.headers.get('retry-after'));
  if(reservation&&upstream.status>=500)return orderFailure(upstream.status,'RESERVATION_UPSTREAM_ERROR');
  if(reservation&&upstream.ok&&(!data||typeof data.reference!=='string'||!data.reference||typeof data.amount!=='number'||!Number.isFinite(data.amount)||data.amount<0))return orderFailure(502,'RESERVATION_INVALID_RESPONSE');
  if(data===null)return response({message:upstream.status===413?'Image request too large for the hosting server':'Invalid response from the hosting server'},upstream.ok?502:upstream.status);
  if(endpoint==='customer/verify-code'&&upstream.ok){
   if(typeof data.token!=='string'||!(/^[a-f0-9]{64}$/).test(data.token)||![28800,2592000].includes(data.expiresIn))return response({message:'Invalid customer session'},502);
   const result=response({email:data.email});
   result.cookies.set(CUSTOMER_COOKIE,data.token,{httpOnly:true,sameSite:'strict',secure:secureCookie,path:'/',maxAge:data.expiresIn});
   return result;
  }
  if(endpoint==='login'&&upstream.ok){
   if(typeof data.token!=='string')return response({message:'Invalid login response'},502);
   const result=response({name:data.name});
   result.cookies.set(COOKIE,data.token,{httpOnly:true,sameSite:'strict',secure:secureCookie,path:'/',maxAge:28800});
   return result;
  }
  const result=response(upstream.status>=500?{message:'Laravel API error'}:data,upstream.status);
  if(upstream.status===429){const retry=upstream.headers.get('retry-after');if(retry)result.headers.set('Retry-After',retry);}
  if(endpoint==='logout'||(upstream.status===401&&(endpoint.startsWith('admin/')||endpoint==='login')))result.cookies.delete(COOKIE);
  if((endpoint==='customer/logout'&&upstream.ok)||(customer&&upstream.status===401))result.cookies.delete(CUSTOMER_COOKIE);
  return result;
 }catch(error){
  if(reservation){const timeout=error instanceof Error&&(error.name==='TimeoutError'||error.name==='AbortError');return orderFailure(timeout?504:503,timeout?'RESERVATION_TIMEOUT':'RESERVATION_NETWORK');}
  if(pdfRef){const timeout=error instanceof Error&&(error.name==='TimeoutError'||error.name==='AbortError');const status=timeout?504:503;console.warn('TIXORA PDF proxy',{reference:pdfRef,status,reason:timeout?'timeout':'network_or_body'});return NextResponse.json({message:'Ticket PDF unavailable',reference:pdfRef},{status,headers:{'Cache-Control':'private, no-store','X-Tixora-Pdf-Ref':pdfRef,'X-Content-Type-Options':'nosniff'}});}
  return response({message:'Laravel API unavailable. Start the backend.'},503);
 }
}
export {handle as GET,handle as POST,handle as PUT,handle as PATCH};
