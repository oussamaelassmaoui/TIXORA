import assert from 'node:assert/strict';

const base = process.argv[2] ?? 'http://127.0.0.1:8787';
const offline = process.argv.includes('--expect-offline');
const get = (path, options = {}) => fetch(new URL(path, base), {
  redirect: 'manual', signal: AbortSignal.timeout(15000), ...options,
});

const root = await get('/');
assert.ok([301, 302, 307, 308].includes(root.status), 'home redirect');
assert.match(root.headers.get('location') ?? '', /\/fr(?:$|\?)/);
for (const path of ['/fr', '/ar', '/fr/admin', '/pro/fr', '/pro/ar']) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') ?? '', /text\/html/);
  const body = await response.text();
  assert.ok(body.includes('TIXORA'), path + ' branding');
}
for (const path of ['/branding/tixora.webmanifest', '/branding/tixora-pro.webmanifest']) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  const manifest = await response.json();
  assert.ok(manifest.name && manifest.start_url);
}
for (const path of ['/sw.js', '/pro-sw.js']) {
  const response = await get(path);
  assert.equal(response.status, 200, path);
  assert.match(response.headers.get('content-type') ?? '', /javascript/);
}
const unauthenticated = await get('/api/admin/me');
assert.equal(unauthenticated.status, 401, 'admin API must reject missing session');
const customer = await get('/api/customer/orders');
assert.equal(customer.status, 401, 'customer API must reject missing session');
const blocked = await get('/api/orders', {method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'});
assert.equal(blocked.status, 403, 'foreign origin must not reach Laravel');
const denied = await get('/api/not-a-public-endpoint');
assert.equal(denied.status, 404);
const geo = await get('/api/visitor-country');
assert.equal(geo.status, 200);
assert.match(geo.headers.get('cache-control') ?? '', /no-store/);
const country = (await geo.json()).country;
assert.ok(country === null || /^[A-Z]{2}$/.test(country));
const events = await get('/api/events');
assert.equal(events.status, offline ? 503 : 200, 'Laravel API reachability');
if (!offline) assert.ok(Array.isArray(await events.json()), 'real event API must return an array');
console.log('HTTP smoke checks passed; Laravel ' + (offline ? 'not connected (expected)' : 'reachable'));
