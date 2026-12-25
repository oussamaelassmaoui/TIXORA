import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import ts from 'typescript';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
const require=createRequire(import.meta.url);
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
function load(p,imports={}){
 const compiled={exports:{}};
 new Function('require','module','exports',ts.transpile(read(p),{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}))(name=>imports[name]??require(name),compiled,compiled.exports);
 return compiled.exports;
}
const memory=new Map();
globalThis.localStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)};
globalThis.window=new EventTarget();
const fav=load('../src/lib/event-favorites.ts');
assert.equal(fav.serverFavoritesSnapshot(),'[]');
assert.deepEqual(fav.parseFavorites('broken'),[]);
assert.deepEqual(fav.parseFavorites('{"id":"event-1"}'),[]);
assert.deepEqual(fav.parseFavorites('["event-1","event-1",null,123,"https://bad","event-2"]'),['event-1','event-2']);
let changes=0;const unsubscribe=fav.subscribeFavorites(()=>changes++);
fav.toggleFavorite('event-1');fav.toggleFavorite('event-2');
assert.deepEqual(fav.parseFavorites(fav.readFavoritesSnapshot()),['event-2','event-1']);
assert.equal(changes,2);
assert.deepEqual(load('../src/lib/event-favorites.ts').parseFavorites(memory.get(fav.FAVORITES_KEY)),['event-2','event-1']);
fav.toggleFavorite('event-1');
assert.equal(changes,3);assert.deepEqual(fav.parseFavorites(fav.readFavoritesSnapshot()),['event-2']);
fav.toggleFavorite('?bad');assert.equal(changes,3);
memory.set(fav.FAVORITES_KEY,'["event-3"]');const update=new Event('storage');Object.defineProperty(update,'key',{value:fav.FAVORITES_KEY});window.dispatchEvent(update);
assert.deepEqual(fav.parseFavorites(fav.readFavoritesSnapshot()),['event-3']);assert.equal(changes,4);
unsubscribe();fav.toggleFavorite('event-4');assert.equal(changes,4);
// Both reads and writes can be blocked by browser policy.
globalThis.localStorage={getItem(){throw Error('denied')},setItem(){throw Error('denied')}};
const blocked=load('../src/lib/event-favorites.ts');blocked.toggleFavorite('event-1');assert.equal(blocked.readFavoritesSnapshot(),'["event-1"]');
globalThis.localStorage={getItem:()=>null,setItem(){throw Error('quota')}};
const quota=load('../src/lib/event-favorites.ts');quota.toggleFavorite('event-2');assert.equal(quota.readFavoritesSnapshot(),'["event-2"]');
const share=load('../src/lib/event-share.ts',{'./event-favorites':fav});
const url=share.eventShareUrl('https://example.test/fr?token=secret#private','fr','event-1','es');
assert.equal(url,'https://example.test/fr/events/event-1?lang=es');
assert.equal(share.eventShareUrl('http://127.0.0.1:3000','ar','event-2'),'http://127.0.0.1:3000/ar/events/event-2');
assert.equal(share.eventShareUrl('javascript:alert(1)','fr','event-1'),'');
assert.equal(share.eventShareUrl('https://example.test','fr','/bad'),'');
assert.equal(share.sharedEventId('?event=event-1&lang=fr'),'event-1');
assert.equal(share.sharedEventId('?event=https://evil.test'),null);
assert.equal(share.sharedEventId('?lang=en'),null);
const links=share.socialLinks(url,'Concert à Rabat & amis');
assert.equal(new URL(links.whatsapp).searchParams.get('text'),'Concert à Rabat & amis\n'+url);
assert.equal(new URL(links.facebook).searchParams.get('u'),url);
assert.equal(new URL(links.facebook).hostname,'www.facebook.com');
// Render the actual share component in both native languages.
Object.defineProperty(window,'location',{value:{origin:'https://example.test'}});
const Component=load('../src/components/event-share.tsx',{'@/lib/event-share':share}).default;
for(const locale of ['fr','ar']){
 const html=renderToStaticMarkup(React.createElement(Component,{eventId:'event-1',locale,language:locale,title:'Concert test',description:'Test',translate:(fr,ar)=>locale==='fr'?fr:ar}));
 assert.ok(html.includes('https://wa.me/?text='));
 assert.ok(html.includes('https://www.facebook.com/sharer/sharer.php?u='));
 assert.ok(html.includes('https://example.test/'+locale+'/events/event-1'));
 assert.ok(html.includes(locale==='fr'?'Copier le lien':'نسخ الرابط'));
 assert.ok(html.includes('rel="noopener noreferrer"'));
}
const home=read('../src/components/home.tsx');
assert.ok(home.includes('(!favoritesOnly||favorites.has(e.id))'));
assert.ok(home.includes('sharedHandled.current=true;'));
assert.ok(home.includes('events.find(e=>e.id===id)'));
assert.ok(home.includes('if(event)open(event)'));
assert.ok(home.includes("api<PublicEvent[]>('events')"));
assert.ok(!home.includes('waitlist_enabled'));
console.log('V22/V23: favorites persistence, toggle, cross-tab notification, denied storage fallback, ID validation, sanitized deep links, social URL encoding and UI integration — PASS');
