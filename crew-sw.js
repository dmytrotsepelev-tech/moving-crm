/* Movers Portal: keep the page on the phone so it opens with no signal. Only crew.html and the logo are handled; everything else passes through. */
const C="crew-v1";
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["crew.html","logo.png"])).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("crew-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
  const f=u.pathname.split("/").pop();if(f!=="crew.html"&&f!=="logo.png")return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();caches.open(C).then(c=>c.put(f,cp))}return r}).catch(()=>caches.match(f,{ignoreSearch:true})))});
