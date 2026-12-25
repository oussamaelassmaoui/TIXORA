/** Public event metadata only. Never include order IDs, QR codes or email addresses. */
export type CalendarEvent = {
 id?:string; title:string; date:string; time?:string|null;
 description?:string; location?:string;
};
export const EVENT_TIME_ZONE='Africa/Casablanca';
const compact=(d:Date)=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
function calendarDate(value:string){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1000-01-01'||value>'9998-12-31')return null;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value?date:null;
}
const wallClock=new Intl.DateTimeFormat('en-CA',{timeZone:EVENT_TIME_ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
function localParts(ms:number){
 const parts=Object.fromEntries(wallClock.formatToParts(new Date(ms)).map(p=>[p.type,p.value]));
 return Date.UTC(+parts.year,+parts.month-1,+parts.day,+parts.hour,+parts.minute,+parts.second);
}
/** Return a single unambiguous Casablanca instant, not the visitor's local time. */
export function eventStart(date:string,time?:string|null):Date|null{
 const day=calendarDate(date);
 if(!day||typeof time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))return null;
 const [h,m]=time.split(':').map(Number);
 const wanted=day.getTime()+(h*60+m)*60000;
 // Sample both sides of a possible zone transition. Ambiguous/nonexistent local hours fall back to date only.
 const offsets=new Set([-36,-12,0,12,36].map(hours=>{
  const test=wanted+hours*3600000;
  return localParts(test)-test;
 }));
 const matches=[...offsets].map(offset=>wanted-offset).filter(v=>localParts(v)===wanted);
 return matches.length===1?new Date(matches[0]):null;
}
export function calendarSlot(event:CalendarEvent){
 const day=calendarDate(event.date);
 if(!day)return null;
 const start=eventStart(event.date,event.time);
 if(start)return {allDay:false,start:compact(start),end:compact(new Date(start.getTime()+3600000))};
 return {allDay:true,start:event.date.replaceAll('-',''),end:new Date(day.getTime()+86400000).toISOString().slice(0,10).replaceAll('-','')};
}
// RFC 5545 TEXT escaping prevents content from injecting calendar properties.
export function icsText(value:string){
 return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g,'').replace(/\\/g,'\\\\').replace(/\r\n|\r|\n/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
}
export function foldIcs(line:string){
 const encoder=new TextEncoder();let bytes=0,result='';
 for(const char of line){
  const n=encoder.encode(char).length;
  if(bytes+n>75){result+='\r\n ';bytes=1;}
  result+=char;bytes+=n;
 }
 return result;
}
function uid(event:CalendarEvent){
 if(event.id&&/^[A-Za-z0-9_-]{1,128}$/.test(event.id))return event.id+'@tixora';
 // Older customer API only returns public title/location/date. Stable non-private fallback.
 let hash=2166136261;
 for(const char of JSON.stringify([event.title,event.date,event.location??''])){hash=Math.imul(hash^char.codePointAt(0)!,16777619);}
 return 'event-'+(hash>>>0).toString(16)+'@tixora';
}
function publicUrl(value:string){
 try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?url.href:'';}catch{return '';}
}
export function buildCalendar(event:CalendarEvent,link:string,note:string,now=new Date()){
 const slot=calendarSlot(event);if(!slot)return null;
 const url=publicUrl(link);
 const description=[event.description,note,url].filter(Boolean).join('\n\n');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//TIXORA//Event Calendar//FR','CALSCALE:GREGORIAN','BEGIN:VEVENT','UID:'+uid(event),'DTSTAMP:'+compact(now),
  (slot.allDay?'DTSTART;VALUE=DATE:':'DTSTART:')+slot.start,(slot.allDay?'DTEND;VALUE=DATE:':'DTEND:')+slot.end,
  'SUMMARY:'+icsText(event.title),'DESCRIPTION:'+icsText(description),'LOCATION:'+icsText(event.location??'')];
 if(url)lines.push('URL:'+url);
 lines.push('END:VEVENT','END:VCALENDAR');
 const params=new URLSearchParams({action:'TEMPLATE',text:event.title,dates:slot.start+'/'+slot.end,details:description,location:event.location??''});
 return {ics:lines.map(foldIcs).join('\r\n')+'\r\n',google:'https://calendar.google.com/calendar/render?'+params,allDay:slot.allDay};
}
