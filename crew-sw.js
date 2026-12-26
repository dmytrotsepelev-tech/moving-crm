/* Movers Portal: keep the page and its scripts on the phone so it opens with no signal, or with a very weak one. Everything else passes through.
   The newest copy is always tried first; after 5 seconds without an answer the copy on the phone opens and the newest one is stored for next time. */
const C="crew-v2",KEEP=/^(crew\.html|logo\.png|crew(fleet|msg|walk|papers)\.js|errlog\.js)$/;
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["crew.html","logo.png"])).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("crew-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
  const f=u.pathname.split("/").pop();if(!KEEP.test(f)||u.pathname!==new URL(f,self.registration.scope).pathname)return;
  const net=fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(f,cp)))}return r});
  net.catch(()=>{});
  const kept=()=>caches.match(f,{ignoreSearch:true});
  e.respondWith(new Promise((res,rej)=>{let done=false;const t=setTimeout(async()=>{const k=await kept();if(k&&!done){done=true;res(k)}},5000);
    net.then(r=>{clearTimeout(t);if(!done){done=true;res(r)}},async x=>{clearTimeout(t);if(done)return;done=true;const k=await kept();k?res(k):rej(x)})}))});
