/* Movers Portal: keep the page and its scripts on the phone so it opens with no signal, or with a very weak one. Everything else passes through.
   The newest copy is always tried first; after 5 seconds without an answer the copy on the phone opens and the newest one is stored for next time. */
const C="crew-v2",KEEP=/^(crew\.html|logo\.png|crew(fleet|msg|walk|papers)\.js|errlog\.js)$/;
self.addEventListener("install",e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(["crew.html","logo.png"])).then(()=>self.skipWaiting()))});
self.addEventListener("activate",e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith("crew-")&&k!==C).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
/* Office CRM: its files carry a version (sales.js?v=90). A file is opened from this computer only after a second download, 20 minutes or more after
   the first, brought the very same text: right after an update the site can still hand out the old text under the new number. It is looked at again
   in the background every 30 minutes, so a file changed without a new number is right at the next opening. Until then, and for all else, the internet is used. */
const J="crm-js-v1",T1=12e5,T2=18e5;
const put=(c,url,txt,t,ok)=>c.put(url,new Response(txt,{headers:{"content-type":"text/javascript; charset=utf-8","x-t":String(t),"x-ok":ok?"1":""}}));
async function keep(url,r){const txt=await r.text();if(!txt)return;const c=await caches.open(J),k=await c.match(url),now=Date.now();
  if(k&&await k.text()===txt){const t=+k.headers.get("x-t"),ok=!!k.headers.get("x-ok");if(ok||now-t>T1)await put(c,url,txt,now,true);return}
  await put(c,url,txt,now,false);const p=new URL(url).pathname;for(const q of await c.keys())if(q.url!==url&&new URL(q.url).pathname===p)await c.delete(q)}
const good=r=>r.ok&&r.status===200&&/javascript/.test(r.headers.get("content-type")||"");
async function office(e){const url=e.request.url;let k=null;try{k=await (await caches.open(J)).match(url)}catch(_){}
  if(k&&k.headers.get("x-ok")){if(Date.now()-k.headers.get("x-t")>T2)e.waitUntil(new Promise(ok=>setTimeout(ok,8000)).then(()=>fetch(url,{cache:"no-cache"})).then(r=>good(r)?keep(url,r):0).catch(()=>{}));return k}
  try{const r=await fetch(e.request);if(good(r)){const cp=r.clone();e.waitUntil(keep(url,cp).catch(()=>{}))}return r.ok||!k?r:k}catch(x){if(k)return k;throw x}}
self.addEventListener("fetch",e=>{const u=new URL(e.request.url);if(e.request.method!=="GET"||u.origin!==location.origin)return;
  const f=u.pathname.split("/").pop();if(/^\?v=\d+$/.test(u.search)&&/\.js$/.test(f)&&!KEEP.test(f))return e.respondWith(office(e));
  if(!KEEP.test(f)||u.pathname!==new URL(f,self.registration.scope).pathname)return;
  const net=fetch(e.request).then(r=>{if(r.ok){const cp=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(f,cp)))}return r});
  net.catch(()=>{});
  const kept=()=>caches.match(f,{ignoreSearch:true});
  e.respondWith(new Promise((res,rej)=>{let done=false;const t=setTimeout(async()=>{const k=await kept();if(k&&!done){done=true;res(k)}},5000);
    net.then(r=>{clearTimeout(t);if(!done){done=true;res(r)}},async x=>{clearTimeout(t);if(done)return;done=true;const k=await kept();k?res(k):rej(x)})}))});
