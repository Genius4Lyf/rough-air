// Rough Air: keeps downloaded files on the phone. Only phones ask for this (see phone.js).
// The page itself always comes from the network when there is one, so an update shows on the next visit.
const NAME='roughair-1',CDN='https://cdn.jsdelivr.net/';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==NAME)await caches.delete(k);await self.clients.claim()})()));
// a running page names its version: files of any other version are dropped
self.addEventListener('message',e=>{const v=e.data&&e.data.keep;if(!v)return;e.waitUntil((async()=>{const c=await caches.open(NAME);for(const r of await c.keys()){const q=new URL(r.url).searchParams.get('v');if(q&&q!==v)await c.delete(r)}
  // what the first visit already downloaded is taken from the browser's own store, not fetched twice
  for(const u of e.data.have||[])if(!await c.match(u))try{await put(u,await fetch(u,{cache:'force-cache',mode:'cors',credentials:'same-origin'}))}catch(x){}})())});
const put=async(r,a)=>{if(a&&a.ok&&a.status===200){const c=await caches.open(NAME);await c.put(r,a).catch(()=>{})}};
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||r.headers.has('range'))return;
  const own=u.origin===location.origin;if(!own&&!r.url.startsWith(CDN))return;if(own&&u.pathname.startsWith('/api/'))return;
  if(r.mode==='navigate'){if(u.pathname!=='/'&&u.pathname!=='/index.html')return;
    e.respondWith((async()=>{const old=()=>caches.match('/',{cacheName:NAME}),net=fetch(r).then(a=>{const k=a.clone();e.waitUntil(put('/',k));return a});
      const slow=new Promise(y=>setTimeout(async()=>{const a=await old();if(a)y(a)},4000));try{return await Promise.race([net,slow])}catch(x){return await old()||Response.error()}})());return}
  // these names change whenever the file does
  const fixed=!own||u.searchParams.has('v')||/^\/voice\/.+-[0-9a-f]{8}\.mp3$/.test(u.pathname);
  if(fixed){e.respondWith((async()=>{const h=await caches.match(r,{cacheName:NAME});if(h)return h;const a=await fetch(r);e.waitUntil(put(r,a.clone()));return a})());return}
  if(/\.(png|jpg|webmanifest)$/.test(u.pathname))e.respondWith((async()=>{const h=await caches.match(r,{cacheName:NAME}),net=fetch(r).then(a=>{e.waitUntil(put(r,a.clone()));return a});if(h){net.catch(()=>{});return h}return net})())});
