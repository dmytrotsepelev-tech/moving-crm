/* Affiliates map: keep the page, the street-map files and the map library on the phone so the map opens with no internet.
   Only GET requests for those files are handled; database calls always go straight to the network. */
const C="affmap-v2";
const CDN=["cdnjs.cloudflare.com","fonts.googleapis.com","fonts.gstatic.com"];
self.addEventListener("install",e=>{e.waitUntil(self.skipWaiting())});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("affmap-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const keep=(req,res)=>{if(res&&(res.ok||res.type==="opaque")){const cp=res.clone();caches.open(C).then(c=>c.put(req,cp)).catch(()=>{})}return res};
self.addEventListener("fetch",e=>{const q=e.request;if(q.method!=="GET")return;const u=new URL(q.url);
  if(u.origin===location.origin){
    if(u.pathname.endsWith(".json")){const key=new Request(u.origin+u.pathname);
      e.respondWith(fetch(q).then(r=>keep(key,r)).catch(()=>caches.match(key).then(h=>h||Response.error())));return}
    if(u.pathname.endsWith(".txt")){e.respondWith(caches.match(q,{ignoreSearch:true}).then(h=>h||fetch(q).then(r=>keep(q,r))));return}
    if(u.pathname.endsWith("/")||u.pathname.endsWith("index.html")){
      const key=new Request(u.origin+u.pathname.replace(/[^/]*$/,"")+"index.html");
      e.respondWith(fetch(q).then(r=>keep(key,r)).catch(()=>caches.match(key).then(h=>h||Response.error())));return}
    return}
  if(CDN.includes(u.hostname)){e.respondWith(caches.match(q).then(h=>h||fetch(q).then(r=>keep(q,r))))}
});
