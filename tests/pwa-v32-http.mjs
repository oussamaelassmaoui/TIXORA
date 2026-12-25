// Verify the actual production Next.js server; no Laravel or customer data needed.
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','127.0.0.1','--port',String(port)],{stdio:['ignore','pipe','pipe']});
let logs='';server.stdout.on('data',data=>logs+=data);server.stderr.on('data',data=>logs+=data);
const base='http://127.0.0.1:'+port;
try{
  let started=false;
  for(let i=0;i<80;i++){try{if((await fetch(base+'/sw.js')).ok){started=true;break}}catch{}await new Promise(r=>setTimeout(r,250));}
  assert.ok(started,logs);
  const sw=await fetch(base+'/sw.js');assert.equal(sw.status,200);
  assert.match(sw.headers.get('content-type'),/javascript/);
  assert.match(sw.headers.get('cache-control'),/no-store/);
  assert.equal(sw.headers.get('service-worker-allowed'),'/');
  assert.match(sw.headers.get('content-security-policy'),/script-src 'self'/);
  assert.match(await sw.text(),/tixora-offline-/);
  const manifest=await fetch(base+'/branding/tixora.webmanifest');
  assert.equal(manifest.status,200);assert.match(manifest.headers.get('content-type'),/application\/manifest\+json/);
  const m=await manifest.json();assert.equal(m.display,'standalone');
  for(const icon of m.icons)assert.equal((await fetch(base+icon.src)).status,200);
  for(const locale of ['fr','ar']){
    const offline=await fetch(base+'/pwa/offline-'+locale+'.html');
    assert.equal(offline.status,200);assert.match(offline.headers.get('content-type'),/text\/html/);
    assert.ok((await offline.text()).includes('lang="'+locale+'"'));
    for(const route of ['', '/account','/admin']){
      const response=await fetch(base+'/'+locale+route);
      assert.equal(response.status,200);
      const html=await response.text();
      assert.ok(html.includes('/branding/tixora.webmanifest'),locale+route);
      assert.ok(html.includes('/branding/icon-180.png'),locale+route);
      assert.ok(html.includes('name="theme-color" content="#10121b"'),locale+route);
    }
  }
  console.log('V32 production HTTP: service worker, no-store/security headers, manifest MIME, icons, offline FR/AR and 6 FR/AR pages — PASS.');
}finally{server.kill();}
