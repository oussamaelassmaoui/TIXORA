import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
function load(path,imports={}){
 const out={exports:{}};
 new Function('require','module','exports',ts.transpile(read(path),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}))(name=>imports[name]??require(name),out,out.exports);
 return out.exports;
}
const cal=load('../src/lib/event-calendar.ts');
const event={id:'event-1',title:'Concert, Rabat; édition spéciale',date:'2026-07-27',time:'20:00',description:'Première ligne\r\nATTENDEE:mailto:example.invalid\n'+('موسيقى '.repeat(32)),location:'Salle, Rabat; Maroc'};
const slot=cal.calendarSlot(event);
assert.deepEqual(slot,{allDay:false,start:'20260727T190000Z',end:'20260727T200000Z'});
// Ramadan offset differs from the historical July fixture; the visitor zone must not affect conversion.
const future=cal.eventStart('2027-06-01','20:00');
assert.equal(new Intl.DateTimeFormat('en-GB',{timeZone:cal.EVENT_TIME_ZONE,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(future),'20:00');
assert.equal(cal.eventStart('2026-03-01','20:00').toISOString(),'2026-03-01T20:00:00.000Z');
assert.deepEqual(cal.calendarSlot({...event,date:'2028-02-29',time:null}),{allDay:true,start:'20280229',end:'20280301'});
assert.deepEqual(cal.calendarSlot({...event,date:'2026-12-31',time:'24:00'}),{allDay:true,start:'20261231',end:'20270101'});
for(const date of ['2026-02-30','2026-13-01','bad','2026-1-1'])assert.equal(cal.calendarSlot({...event,date}),null);
// Check a nonexistent and ambiguous hour around Morocco's 2026 clock changes.
assert.equal(cal.eventStart('2026-02-15','02:30'),null);
assert.equal(cal.eventStart('2026-03-22','02:30'),null);
const sample=cal.buildCalendar(event,'https://example.test/fr?event=event-1','Créneau indicatif',new Date('2026-12-24T12:00:00Z'));
assert.ok(sample);
const unfolded=sample.ics.replace(/\r\n /g,'');
assert.ok(unfolded.includes('UID:event-1@tixora\r\n'));
assert.ok(unfolded.includes('DTSTAMP:20261224T120000Z\r\n'));
assert.ok(unfolded.includes('DTSTART:20260727T190000Z\r\n'));
assert.ok(unfolded.includes('DTEND:20260727T200000Z\r\n'));
assert.ok(unfolded.includes('SUMMARY:Concert\\, Rabat\\; édition spéciale\r\n'));
assert.ok(!unfolded.includes('\r\nATTENDEE:'));
assert.ok(unfolded.includes('\\nATTENDEE:mailto:example.invalid'));
assert.ok(sample.ics.endsWith('END:VCALENDAR\r\n'));
for(const line of sample.ics.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
const google=new URL(sample.google);
assert.equal(google.origin,'https://calendar.google.com');
assert.equal(google.searchParams.get('dates'),'20260727T190000Z/20260727T200000Z');
assert.equal(google.searchParams.get('text'),event.title);
const account={title:'Test',date:'2026-12-27',location:'Rabat'};
const allday=cal.buildCalendar(account,'https://example.test/fr','Date seule');
assert.ok(allday.ics.includes('DTSTART;VALUE=DATE:20261227'));
assert.ok(allday.ics.includes('DTEND;VALUE=DATE:20261228'));
assert.equal(new URL(allday.google).searchParams.get('dates'),'20261227/20261228');
assert.equal(cal.buildCalendar({...account,date:'invalid'},'',''),null);
assert.ok(!cal.buildCalendar(account,'javascript:alert(1)','').ics.includes('URL:javascript:'));
const fav=load('../src/lib/event-favorites.ts');
const share=load('../src/lib/event-share.ts',{'./event-favorites':fav});
const Calendar=load('../src/components/event-calendar.tsx',{'@/lib/event-calendar':cal,'@/lib/event-share':share}).default;
for(const locale of ['fr','ar']){
 const html=renderToStaticMarkup(React.createElement(Calendar,{event,locale}));
 assert.ok(html.includes(locale==='fr'?'Ajouter au calendrier':'أضف إلى التقويم'));
 assert.ok(html.includes('type="button"'));
 assert.ok(!html.includes('calendar.google.com')); // no external link is opened/rendered on initial load
}
const home=read('../src/components/home.tsx');
assert.ok(home.includes('public-bottom-nav'));
assert.ok(home.includes('id="event-search"')&&home.includes('href="#event-search"'));
assert.ok(home.includes('selectedFresh&&<EventCalendar'));
assert.ok(home.includes('time:selected.ticket_details?.time'));
const customer=read('../src/components/customer-account.tsx');
const line=customer.split('\n').find(l=>l.includes('<EventCalendar'));
assert.ok(line.includes("o.status!=='cancelled'")&&line.includes('o.event.date>=data.today'));
assert.ok(!line.includes('o.id')&&!line.includes('ticket.code')&&!line.includes('email'));
const css=read('../src/app/globals.css').split('/* V25')[1];
assert.ok(css.includes('.public-bottom-nav{display:none}')&&css.includes('@media(max-width:640px)'));
assert.ok(css.includes('env(safe-area-inset-bottom,0px)'));
assert.ok(css.includes('.public-home .event-grid{grid-template-columns:minmax(0,1fr)'));
console.log('V25/V26: Casablanca winter/Ramadan/DST, date-only, invalid dates, iCalendar escape/folding, Google URL, ID privacy, FR/AR component render and responsive contracts — PASS');
