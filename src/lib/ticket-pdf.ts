import {retryAfterSeconds} from './private-zip-retry';
// Shared PDF validation for proxy and client. No ticket data is logged.
export const MAX_TICKET_PDF_BYTES=8*1024*1024;
export function validTicketPdf(bytes:ArrayBuffer):boolean{
 if(bytes.byteLength<12||bytes.byteLength>MAX_TICKET_PDF_BYTES)return false;
 const b=new Uint8Array(bytes),decoder=new TextDecoder();
 return decoder.decode(b.subarray(0,5))==='%PDF-'&&decoder.decode(b.subarray(Math.max(0,b.length-64))).trimEnd().endsWith('%%EOF');
}
export class TicketPdfError extends Error{
 constructor(public status:number,public reference?:string,public retryAfter?:number){super('Ticket PDF unavailable');this.name='TicketPdfError';}
}
export function pdfErrorText(error:unknown,locale:'fr'|'ar'):string{
 const ar=locale==='ar',status=error instanceof TicketPdfError?error.status:0;
 const message=status===401?(ar?'انتهت الجلسة. سجل الدخول مجدداً.':'Session expirée. Reconnectez-vous.'):status===403||status===404?(ar?'التذكرة غير متاحة أو غير مصرح لك بالوصول إليها.':'Billet indisponible ou accès non autorisé.'):status===409?(ar?'التذكرة متاحة بعد تأكيد الأداء.':'Billets disponibles après confirmation du paiement.'):status===429?(ar?'طلبات كثيرة. حاول لاحقاً.':'Trop de demandes. Réessayez plus tard.'):ar?'تعذر تحميل التذكرة. حاول مجدداً.':'Impossible de télécharger le billet. Réessayez.';
 return message+(error instanceof TicketPdfError&&error.reference?' · '+(ar?'المرجع: ':'Réf. : ')+error.reference:'');
}
export async function fetchTicketPdf(path:string,options:RequestInit={}):Promise<Blob>{
 const response=await fetch(path,{...options,credentials:'same-origin',cache:'no-store'});
 const ref=response.headers.get('x-tixora-pdf-ref');
 const reference=ref&&/^[a-f0-9]{32}$/.test(ref)?ref:undefined;
 if(!response.ok)throw new TicketPdfError(response.status,reference,retryAfterSeconds(response.headers.get('retry-after')));
 if(!/^application\/pdf(?:;|$)/i.test(response.headers.get('content-type')??''))throw new TicketPdfError(502,reference);
 const bytes=await response.arrayBuffer();if(!validTicketPdf(bytes))throw new TicketPdfError(502,reference);
 return new Blob([bytes],{type:'application/pdf'});
}
export function saveTicketPdf(blob:Blob,filename:string):string{
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=filename;document.body.appendChild(link);link.click();link.remove();
 // Caller may keep a visible fallback link for iOS/PWA; caller owns URL lifetime.
 return url;
}
