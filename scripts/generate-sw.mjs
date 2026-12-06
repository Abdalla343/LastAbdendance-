import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
const root = path.resolve('dist');
function list(dir) { return fs.readdirSync(dir, { withFileTypes: true }).flatMap(d => d.isDirectory() ? list(path.join(dir,d.name)) : [path.join(dir,d.name)]); }
const assets = list(root).filter(p => path.relative(root, p) !== 'sw.js').map(p => ({ url: '/' + path.relative(root,p).split(path.sep).join('/'), sha: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') })).sort((a,b) => a.url.localeCompare(b.url));
const version = crypto.createHash('sha256').update(JSON.stringify(assets)).update(fs.readFileSync(new URL(import.meta.url))).digest('hex').slice(0,20);
const code = `const VERSION=${JSON.stringify(version)}, ASSETS=${JSON.stringify(assets)}, CACHE='abdendance-static-${version}';
self.addEventListener('install', e => e.waitUntil((async () => { const c=await caches.open(CACHE); try { for (const a of ASSETS) { const r=await fetch(a.url,{cache:'no-store'}); if(!r.ok) throw Error(a.url); const b=await r.clone().arrayBuffer(); const h=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join(''); if(h!==a.sha) throw Error(a.url); await c.put(a.url,r); } } catch(err) { await caches.delete(CACHE); throw err; } })()));
async function verify(a, r) {
  if (!r?.ok) return false;
  const bytes = await r.arrayBuffer();
  const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join('');
  return hash === a.sha;
}
self.addEventListener('message', e => {
  if (e.data === 'activate-update') { e.waitUntil(self.skipWaiting()); return; }
  if (e.data !== 'verify-assets' || !e.ports[0]) return;
  const port = e.ports[0];
  e.waitUntil((async () => {
    const c = await caches.open(CACHE), missing = [];
    for (const [i, a] of ASSETS.entries()) {
      try {
        if (!await verify(a, await c.match(a.url))) {
          await c.delete(a.url);
          const fresh = await fetch(a.url, {cache:'no-store', signal:AbortSignal.timeout(12000)});
          if (!await verify(a, fresh.clone())) throw Error(a.url);
          await c.put(a.url, fresh);
        }
      } catch { missing.push(a.url); }
      port.postMessage({ done:false, checked:i+1, total:ASSETS.length });
    }
    port.postMessage({ done:true, version:VERSION, missing });
  })().catch(() => port.postMessage({done:true, missing:['Cache Storage']})));
});
self.addEventListener('activate', e => e.waitUntil((async()=>{ for(const k of await caches.keys()) if(k.startsWith('abdendance-static-')&&k!==CACHE) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e=>{ const u=new URL(e.request.url); if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')) return; if(e.request.mode==='navigate'){e.respondWith(caches.open(CACHE).then(c=>c.match('/index.html')).then(r=>r||fetch(e.request).catch(()=>new Response('Abdendance: reconnect to restore application files. / أعد الاتصال لاستعادة ملفات التطبيق.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})))); return;} if(ASSETS.some(a=>a.url===u.pathname)) e.respondWith(caches.open(CACHE).then(c=>c.match(u.pathname)).then(r=>r||fetch(e.request))); });`;
fs.writeFileSync(path.join(root,'sw.js'),code);
console.log(`Service worker ${version}: ${assets.length} verified static resources`);
