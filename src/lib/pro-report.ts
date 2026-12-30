import type {AdminOrder} from './admin';
import {total} from './admin';
export function periodSales(orders:AdminOrder[],today:string,days:number){
 const day=(offset:number)=>{const d=new Date(today+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);};
 const start=day(1-days),previousStart=day(1-days*2);
 let current=0,previous=0;
 for(const order of orders){if(order.status!=='paid'||!order.paidDate)continue;const date=order.paidDate;if(date>=start&&date<=today)current+=total(order);else if(date>=previousStart&&date<start)previous+=total(order);}
 return {current,previous};
}
export function csvText(rows:readonly (readonly (string|number|null)[])[]){
 const esc=(v:string|number|null)=>{const s=String(v??'');return '"'+(typeof v==='string'&&/^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(s)?"'"+s:s).replaceAll('"','""')+'"';};
 return '\ufeff'+rows.map(r=>r.map(esc).join(';')).join('\r\n');
}
export function downloadCsv(filename:string,rows:readonly (readonly (string|number|null)[])[]){
 const url=URL.createObjectURL(new Blob([csvText(rows)],{type:'text/csv;charset=utf-8;'}));const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
