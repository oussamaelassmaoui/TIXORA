import { NextRequest, NextResponse } from 'next/server';

const COOKIE='eventora_session';
const CUSTOMER_COOKIE='tixora_customer_session';
const allowed: Record<string,RegExp[]> = {
 GET:[/^organizers(?:\/[a-z0-9-]{1,64})?$/,/^admin\/organizer-profiles$/,/^events\/[0-9a-f-]+\/seats$/,/^admin\/events\/[0-9a-f-]+\/seating$/,/^admin\/finance(?:\/[0-9a-f-]+)?$/,/^currency-rates$/, /^admin\/security$/, /^admin\/translation-usage$/, /^translation-languages$/, /^translations\/[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/, /^event-categories$/, /^customer\/orders$/, /^customer\/orders\/[0-9a-f-]+\/pdf$/, /^customer\/orders\/[0-9a-f-]+\/tickets\/[A-F0-9]{48}\/pdf$/, /^admin\/me$/, /^admin\/check-ins$/, /^covers\/[a-f0-9]{32}\.(jpg|png)$/, /^admin\/orders\/[0-9a-f-]+\/pdf$/, /^health$/, /^events$/, /^admin\/data$/, /^admin\/tickets\/[A-F0-9]{48}\/pdf$/],
 POST:[/^admin\/finance\/[0-9a-f-]+\/settlements(?:\/[0-9a-f-]+\/void)?$/,/^admin\/event-categories$/, /^customer\/orders\/[0-9a-f-]+\/(refund|cancel)$/, /^admin\/orders\/[0-9a-f-]+\/refund$/, /^admin\/refunds\/[0-9a-f-]+\/confirm$/, /^promo\/quote$/, /^admin\/promos$/, /^customer\/(request-code|verify-code|logout)$/, /^admin\/staff\/[0-9a-f-]+\/password$/, /^orders\/[0-9a-f-]+\/pdf$/, /^login$/, /^logout$/, /^orders$/, /^admin\/events$/, /^admin\/orders\/[0-9a-f-]+\/(cash|cancel|ticket-email)$/, /^admin\/staff$/, /^admin\/check-in$/],
 PUT:[/^admin\/organizer-profiles\/[0-9]+$/,/^admin\/events\/[0-9a-f-]+\/seating$/,/^admin\/event-categories\/[a-z0-9_]{1,20}$/, /^admin\/events\/[0-9a-f-]+$/],
 PATCH:[/^admin\/events\/[0-9a-f-]+\/seating\/block$/,/^admin\/finance\/[0-9a-f-]+\/rate$/,/^admin\/event-categories\/[a-z0-9_]{1,20}\/status$/, /^admin\/promos\/[0-9a-f-]+$/, /^admin\/events\/[0-9a-f-]+\/status$/, /^admin\/staff\/[0-9a-f-]+$/],
};
const response=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store'}});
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
 const headers:Record<string,string>={Accept:'application/json'};
 if(token&&(endpoint.startsWith('admin/')||endpoint==='logout'||(customer&&!publicCustomer)))headers.Authorization='Bearer '+token;
 let body:string|undefined;
 if(!['GET','HEAD'].includes(req.method)){
  body=await req.text();
  if(body.length>(endpoint.startsWith('admin/organizer-profiles/')?5500000:endpoint.startsWith('admin/events')?2900000:32000))return response({message:'Request too large'},413);
  if(body)headers['Content-Type']='application/json';
 }
 try{
  const base=(process.env.LARAVEL_API_URL??'http://127.0.0.1:8000/api').replace(/\/$/,'');
  const upstream=await fetch(base+'/'+endpoint,{method:req.method,headers,body,cache:'no-store',signal:AbortSignal.timeout(endpoint.endsWith('/pdf')?40000:endpoint==='customer/request-code'||endpoint.startsWith('translations/')||endpoint.startsWith('admin/events')||endpoint.startsWith('admin/event-categories')||endpoint.startsWith('admin/organizer-profiles/')?30000:12000),redirect:'error'});
  if(endpoint.startsWith('covers/')&&upstream.ok&&/^image\/(jpeg|png)$/.test(upstream.headers.get('content-type')??''))return new NextResponse(await upstream.arrayBuffer(),{headers:{'Content-Type':upstream.headers.get('content-type')!,'Cache-Control':'public, max-age=86400','X-Content-Type-Options':'nosniff'}});
  if(endpoint.endsWith('/pdf')&&upstream.ok&&upstream.headers.get('content-type')?.startsWith('application/pdf')){
   return new NextResponse(await upstream.arrayBuffer(),{status:200,headers:{'Content-Type':'application/pdf','Content-Disposition':upstream.headers.get('content-disposition')??'attachment; filename="TIXORA-billet.pdf"','Cache-Control':'private, no-store'}});
  }
  const data=await upstream.json().catch(()=>({message:'Invalid API response'}));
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
  if(endpoint==='logout'||(upstream.status===401&&(endpoint.startsWith('admin/')||endpoint==='login')))result.cookies.delete(COOKIE);
  if((endpoint==='customer/logout'&&upstream.ok)||(customer&&upstream.status===401))result.cookies.delete(CUSTOMER_COOKIE);
  return result;
 }catch{return response({message:'Laravel API unavailable. Start the backend.'},503);}
}
export {handle as GET,handle as POST,handle as PUT,handle as PATCH};
