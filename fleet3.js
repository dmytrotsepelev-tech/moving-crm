/* ============ Fleet & GPS, part 3 (loads after fleet2.js): the things that used to send you to Motive's website.
   - Dash cam: ask for a past video or a picture right now; it is saved in the CRM's own private storage when the camera sends it.
   - Geofences: draw, change, switch off; arrivals, departures and time spent come from the trucks' own GPS points.
   - Messages with the movers (their phone page) and with drivers in the Motive Driver app.
   - Live location link for one truck, with an end time (track.html).
   Data: database function crm_fleet3 (migration 20261226250000). What goes to Motive is sent by the edge function motive-act and its
   answer is kept in crm_fleet_motive_req, so a "no" from Motive is shown here in its own words. ============ */
(function(){
if(!window.FLX)return;const X=window.FLX;
const{FL,M2,MO,SECS2,HBTN,drPill,rng,empty,foot,moI,mdy,hmS,nice,ago,tm,today,dshift,body,fail,vehOf,ymmOf,pill,F,csv}=X;
const Q=(action,p)=>restCall("crm_fleet3",{p:{...(p||{}),action}},true);X.fq3=Q;
const uid=()=>crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2);
const val=id=>{const e=document.getElementById(id);return e?String(e.value||"").trim():""};
const trucks=()=>[...(FL.vs&&FL.vs.vehicles||[])].sort((a,b)=>String(a.number).localeCompare(String(b.number),undefined,{numeric:true}));
const tOpts=sel=>`<option value="">Pick the truck</option>`+trucks().map(v=>`<option value="${v.id}" ${String(v.id)===String(sel||"")?"selected":""}>Truck ${esc(v.number)}${ymmOf(v)?" · "+esc(ymmOf(v)):""}</option>`).join("");
const admin=()=>!!(FL.st&&FL.st.admin),onFleet=()=>(location.hash||"").slice(1)==="fleet";
const CAM={front_facing:"Road",driver_facing:"Driver"};
document.head.insertAdjacentHTML("beforeend",`<style id="fycss">
.fy-map{height:420px;border-bottom:1px solid var(--ml);z-index:0}.fy-m2{height:300px;border:1px solid var(--line);border-radius:6px;margin-top:8px;z-index:0}
.fy-st{display:inline-flex;align-items:center;gap:6px;font-size:12.5px}.fy-st:before{content:"";width:8px;height:8px;border-radius:50%;background:#f59e0b;flex:none}.fy-st.done:before{background:#2fa35a}.fy-st.failed:before{background:#dc2626}
.fy-err{color:#b42318;font-size:12px;max-width:420px;white-space:normal;margin-top:2px}
.fy-th{flex:1;overflow:auto;padding:16px 18px;display:flex;flex-direction:column;gap:8px;min-height:320px;max-height:60vh}.fy-b{max-width:76%;padding:8px 12px;border-radius:12px;font-size:14px;white-space:pre-wrap;overflow-wrap:anywhere;background:#f0f2f5;color:#1f2937;align-self:flex-start}.fy-b.me{background:#1f63c6;color:#fff;align-self:flex-end}.fy-b small{display:block;font-size:11px;opacity:.75;margin-top:3px}
.fy-send{display:flex;gap:8px;padding:12px 14px;border-top:1px solid var(--ml);align-items:flex-end}.fy-send textarea{flex:1;resize:vertical;min-height:42px;margin:0}
.fy-p{flex:1;min-width:0}.fy-p b{display:block;font-weight:600}.fy-p small{display:block;color:#6b7280;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.fy-g{padding:12px 26px 4px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:.04em}.mo-msg aside .fy-g{display:block;padding:12px 14px 6px;border:0;cursor:default}
.fy-ck label{display:inline-flex!important;flex-direction:row!important;gap:8px;align-items:center;margin:4px 16px 4px 0;font-size:14px}.fy-ck input{width:auto!important;margin:0!important}
.fy-info{background:#f3f6fb;color:#1f2937;border-radius:6px;padding:10px 12px;font-size:13px;margin-top:10px}
.fy-bk{display:none!important}@media(max-width:700px){.fy-stack thead{display:none}.fy-stack tr{display:block;border-bottom:1px solid #eef0f2;padding:8px 0}.fy-stack td{display:block;border:0!important;padding:3px 14px!important;text-align:left!important}.fy-map{height:300px}.mo-msg aside{border-right:0}.mo-msg:not(.chat)>div,.mo-msg.chat>aside{display:none!important}.fy-bk{display:inline-flex!important;margin:0 10px 8px 0}.fy-g{padding-left:14px}}
</style>`);
/* press once: off while it runs, the form stays open if it fails */
async function save(el,fn,msg){el.disabled=true;try{const r=await fn();closeModal();if(msg)toast(msg);if(onFleet())await body();return r||true}catch(e){fail(e);el.disabled=false;return false}}
/* waits for Motive's answer to one request; gives up quietly after about a minute and a half */
async function answer(id,alive){for(let i=0;i<30;i++){await new Promise(z=>setTimeout(z,i<6?1500:3500));if(alive&&!alive())return null;let r;try{r=await Q("req",{id})}catch(_){continue}if(r&&(r.status==="done"||r.status==="failed"))return r}return null}

/* ---------- unread messages next to Messages in the menu ---------- */
function badge(){const a=document.querySelector('.mo-ni[data-s="messages"]');if(!a)return;const b=a.querySelector(".fx-nb");if(b)b.remove();if(FL.y&&FL.y.unread)a.insertAdjacentHTML("beforeend",`<b class="fx-nb">${FL.y.unread}</b>`)}
const boot0=X.boot;X.boot=async()=>{await Promise.all([boot0?boot0():null,Q("boot").then(r=>{FL.y=r},()=>{FL.y=FL.y||{unread:0}})])};
const view0=VIEWS.fleet;VIEWS.fleet=async()=>{const r=await view0();badge();return r};

/* ============ dash cam requests ============ */
const ST={queued:"Sending to Motive",working:"Asking Motive",waiting:"Waiting for the truck's camera",done:"Ready",failed:"Did not work"};
MO.requests=async b=>{const rows=await Q("requests");FL.yr={};rows.forEach(r=>FL.yr[r.id]=r);const wait=rows.some(r=>["queued","working","waiting"].includes(r.status));
  b.innerHTML=`<div class="mo-tw">${rows.length?`<table class="mo-t fy-stack"><thead><tr><th>Asked for</th><th>Truck</th><th>Moment</th><th>Camera</th><th>Reason</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td>${mdy(r.at)}<small>${esc(r.by||"")}</small></td><td>${esc(r.number||"")}</td>
    <td>${r.kind==="video"?`${mdy(r.p.start)}<small>${r.p.minutes} minute${r.p.minutes>1?"s":""} of video</small>`:`${mdy(r.at)}<small>Picture</small>`}</td><td>${(r.kind==="video"?r.p.cameras:[r.p.position]).map(c=>CAM[c]||nice(c)).join(", ")}</td><td>${esc(r.note||"")}</td>
    <td><span class="fy-st ${r.status}">${ST[r.status]}</span>${r.error?`<div class="fy-err">${esc(r.error)}</div>`:r.result&&r.result.note?`<div class="fy-err">${esc(r.result.note)}</div>`:""}</td><td>${r.status==="done"?`<button class="mo-hb" data-act="fyopen" data-id="${r.id}">${moI("play")} Open</button>`:""}</td></tr>`).join("")}</tbody></table>
    <p class="mo-note" style="padding:10px 26px">The camera sends a video when the truck is switched on and has signal, so it can take a while. The list checks by itself.</p>`
   :empty("No videos asked for yet. Press Request video and pick the truck, day and time.","safety")}</div>${foot(rows.length,rows.length)}`;
  clearTimeout(FL.yt);if(wait)FL.yt=setTimeout(()=>{if(onFleet()&&FL.tab==="requests"&&document.visibilityState==="visible"&&!document.querySelector("#modal.open"))body().catch(()=>{})},30000)};
HBTN.safety=[["Request video","a","fyvid"],["Picture now","a","fypic"]];
ACT.fyopen=el=>{const r=FL.yr[el.dataset.id];if(!r)return;modal(`<h2>${r.kind==="video"?"Dash cam video":"Dash cam picture"} · Truck ${esc(r.number||"")}</h2><p class="mut">${mdy(r.kind==="video"?r.p.start:r.at)}${r.note?" · "+esc(r.note):""}</p>${r.result&&r.result.note?`<div class="fy-err" style="margin-bottom:8px">${esc(r.result.note)}</div>`:""}<div id="mo_clip"><div style="background:#111;border-radius:6px;height:200px;display:grid;place-items:center;color:#fff">Loading…</div></div>
   <div class="fx-act"><span id="fy_dl" style="display:contents"></span><button class="btn" data-act="closemodal">Close</button></div>`,1);X.moClipFill({id:"req-"+r.id,d:{}}).then(()=>dlBtns(r)).catch(fail)};
/* one Download per camera: the player's own short-lived link, asked for as a file */
function dlBtns(r){const h=$("#fy_dl"),c=$("#mo_clip");if(!h||!c)return;h.innerHTML=[...c.querySelectorAll("video,img")].map((m,i)=>{const u=m.currentSrc||m.src||(m.querySelector("source")||{}).src;if(!/^https:/.test(u||""))return"";const cam=(r.kind==="video"?r.p.cameras:[r.p.position])[i],n="truck-"+(r.number||"")+"-"+(CAM[cam]||"camera").toLowerCase()+(m.tagName==="IMG"?".jpg":".mp4");return`<a class="btn" href="${esc(u+(u.includes("?")?"&":"?")+"download="+encodeURIComponent(n))}">Download ${esc((CAM[cam]||"").toLowerCase())}</a>`}).join("")}
const camBox=(name,one)=>`<div class="fy-ck">${Object.entries(CAM).map(([k,l],i)=>`<label><input type="${one?"radio":"checkbox"}" name="${name}" value="${k}" ${i===0?"checked":""}> ${l}-facing</label>`).join("")}</div>`;
const needAdmin=()=>{if(admin())return false;toast("Only an admin can ask for dash cam footage",true);return true};
ACT.fyvid=el=>{if(needAdmin())return;const d=el&&el.dataset||{},n=new Date(Date.now()-3600000);FL.yop=uid();
  modal(`<h2>Request a dash cam video</h2><p class="mut">Motive asks the truck's camera for the minutes you pick. The video is saved here in the CRM.</p><div class="fx-f"><div class="w"><label class="l">Truck</label><select id="fy_v" data-chg="fyvt">${tOpts(d.v||FL.vid)}</select></div>
   <div><label class="l">Day</label><input id="fy_d" type="date" max="${today()}" value="${esc(d.d||today())}"></div><div><label class="l">Start time</label><input id="fy_t" type="time" value="${esc(d.t||String(n.getHours()).padStart(2,"0")+":"+String(n.getMinutes()).padStart(2,"0"))}"></div>
   <div><label class="l">How long</label><select id="fy_m"><option value="1">1 minute</option><option value="2">2 minutes</option><option value="3">3 minutes</option></select></div><div><label class="l">Camera</label>${camBox("fy_c")}</div>
   <div class="w"><label class="l">Why (optional)</label><input id="fy_n" maxlength="300" value="${esc(d.n||"")}" placeholder="Customer says we hit the mailbox"></div></div><div id="fy_q"></div>
   <div class="fx-act"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="fyvids">Request video</button></div>`);if(val("fy_v"))CHG.fyvt()};
CHG.fyvt=async()=>{const box=$("#fy_q"),v=val("fy_v");if(!box)return;if(!v){box.innerHTML="";return}box.innerHTML=`<div class="fy-info">Asking Motive which hours this camera still has…</div>`;
  const alive=()=>$("#fy_q")===box&&val("fy_v")===v;let r=null;try{r=await answer((await Q("timeline",{vehicle_id:v})).id,alive)}catch(e){if(alive())box.innerHTML=`<div class="fy-info">${esc(e.message)}</div>`;return}if(!alive())return;
  if(!r){box.innerHTML=`<div class="fy-info">Motive has not answered yet. You can still send the request.</div>`;return}if(r.status==="failed"){box.innerHTML=`<div class="fy-info">${esc(r.error)}</div>`;return}
  const q=(r.result.quota||{}).regular,s=r.result.spans||[],out=[];if(q&&q.remaining_minutes!=null)out.push(`<b>${esc(q.remaining_minutes)} of ${esc(q.total_minutes)} video minutes left this month.</b>`);
  FL.ysp={v,s};const dd=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
  if(s.length)out.push("The camera has video from "+s.map(x=>`${mdy(x.start_time)} to ${dd(x.start_time)===dd(x.end_time)?tm(x.end_time):mdy(x.end_time)}`).join("; ")+".");else if(!r.result.note)out.push("Motive lists no saved hours for this camera right now.");if(r.result.note)out.push(esc(r.result.note));
  box.innerHTML=out.length?`<div class="fy-info">${out.join("<br>")}</div>`:""};
ACT.fyvids=async el=>{const cameras=$$('input[name="fy_c"]:checked').map(x=>x.value);if(!val("fy_v"))return toast("Pick the truck",true);if(!val("fy_d")||!val("fy_t"))return toast("Pick the day and time",true);if(!cameras.length)return toast("Pick a camera",true);
  if(FL.ysp&&FL.ysp.v===val("fy_v")&&FL.ysp.s.length){const u=new Date(val("fy_d")+"T"+val("fy_t")+":00Z"),t=u.getTime()-(Date.parse(u.toLocaleString("en-US",{timeZone:"America/Los_Angeles"})+" UTC")-u.getTime());
    if(!FL.ysp.s.some(x=>t+6e4*Number(val("fy_m"))>=new Date(x.start_time)&&t<=new Date(x.end_time))&&!confirm("Motive says this camera has no video at that time. Ask anyway?"))return}
  const r=await save(el,()=>Q("video",{vehicle_id:val("fy_v"),day:val("fy_d"),time:val("fy_t"),minutes:val("fy_m"),cameras,note:val("fy_n"),op:FL.yop}));if(r)await said(r.id,"Motive took the request. The video shows here when the camera sends it.")};
/* says right away if Motive refused */
async function said(id,ok){if(onFleet()&&FL.tab!=="requests")X.open("safety","requests");toast("Asking Motive…");
  for(let i=0;i<10;i++){await new Promise(z=>setTimeout(z,1500));let r;try{r=await Q("req",{id})}catch(_){continue}if(r.status==="failed"){toast(r.error,true);break}if(r.status==="waiting"||r.status==="done"){toast(ok);break}}if(onFleet()&&FL.tab==="requests")await body().catch(()=>{})}
ACT.fypic=el=>{if(needAdmin())return;FL.yop=uid();modal(`<h2>Take a dash cam picture now</h2><p class="mut">Works while the truck is switched on.</p><label class="l">Truck</label><select id="fy_v" style="width:100%">${tOpts((el&&el.dataset&&el.dataset.v)||FL.vid)}</select><label class="l" style="margin-top:10px;display:block">Camera</label>${camBox("fy_p",1)}
   <label class="l" style="margin-top:10px;display:block">Why (optional)</label><input id="fy_n" maxlength="300" style="width:100%"><div class="fx-act"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="fypics">Take picture</button></div>`)};
ACT.fypics=async el=>{const c=$('input[name="fy_p"]:checked');if(!val("fy_v"))return toast("Pick the truck",true);const r=await save(el,()=>Q("image",{vehicle_id:val("fy_v"),position:c&&c.value,note:val("fy_n"),op:FL.yop}));if(r)await said(r.id,"Motive is getting the picture. It shows here in about a minute.")};

/* ============ geofences ============ */
const CATS=["Terminal / Yard","Job Site","Maintenance Facility","Fuel Station","Restricted Location","Shipper / Receiver","Truck Stop / Rest Area","Weigh Station / Scale","Uncategorized"];
{const s=SECS2.find(x=>x[0]==="fleet"),c=SECS2.find(x=>x[0]==="crm");if(s)s[3].push(["geo","Geofences"],["shares","Shared links"]);if(c)c[3]=c[3].filter(t=>t[0]!=="geo")}
HBTN.fleet=[["Share live location","a","fyshare"],["+ New geofence","a","fygeo"]];
const drawGeo=(m,g,o)=>{const st={color:g.active===false?"#9ca3af":"#2f7de1",weight:2,fillOpacity:.13,...(o||{})};return(g.radius?L.circle([g.lat,g.lon],{radius:g.radius,...st}):L.polygon((g.points||[]).map(p=>[p.lat,p.lon]),st)).addTo(m)};
const ft=m=>Math.round(m*3.28084/10)*10,size=g=>g.radius?ft(g.radius).toLocaleString()+" ft around the point":"Drawn shape";
const mins=s=>s<3600?Math.round(s/60)+" min":Math.floor(s/3600)+"h "+Math.round(s%3600/60)+"m";
ACT.fygcsv=()=>csv("geofence-visits",[["Truck","Geofence","Arrived","Left","Minutes","Driver"],...(FL.ygv||[]).map(x=>[x.number,x.name,x.in?mdy(x.in):"before "+mdy(x.first),x.out?mdy(x.out):"still there",Math.round((new Date(x.out||Date.now())-new Date(x.in||x.first))/6e4),x.driver||""])]);
MO.geo=async b=>{const[a,z]=rng(6,0),g=await Q("geo");if(FL.yg&&!g.some(x=>x.id===FL.yg&&x.active))FL.yg="";const ga=await Q("geo_visits",{from:a,to:z,geo:FL.yg||""}),vf=F().veh,vn=vf&&(vehOf(vf)||{}).number,v=vf?ga.filter(x=>String(x.vehicle_id||"")===String(vf)||String(x.number)===String(vn)):ga;FL.ygv=v;
  const vs=v.map(x=>Math.max(0,(new Date(x.out||Date.now())-new Date(x.in||x.first))/1000)),vt=vs.reduce((s,x)=>s+x,0);FL.ygs={};g.forEach(x=>FL.ygs[x.id]=x);
  b.innerHTML=`<div id="fy_map" class="fy-map"></div><div class="mo-tw"><table class="mo-t fy-stack"><thead><tr><th>Geofence</th><th>Type</th><th>Size</th><th>Trucks there now</th><th>Alerts</th><th></th></tr></thead><tbody>${g.map(x=>`<tr${x.active?"":' style="opacity:.6"'}><td><b>${esc(x.name)}</b><small>${esc(x.address||"")}</small>${x.push&&x.push.status==="failed"?`<div class="fy-err">Saved in the CRM only. ${esc(x.push.error||"")}</div>`:""}</td><td>${esc(x.category)}</td><td>${size(x)}</td>
     <td>${x.active?(x.here.length?x.here.map(n=>"Truck "+esc(n)).join(", "):"None"):"Switched off"}</td><td>${[x.on_enter&&"Arrive",x.on_exit&&"Leave"].filter(Boolean).join(", ")||"Off"}</td>
     <td style="white-space:nowrap;text-align:right">${admin()?`<button class="mo-hb" data-act="fygeo" data-id="${x.id}">Edit</button> <button class="mo-hb" data-act="fygon" data-id="${x.id}" data-on="${x.active?"":1}">${x.active?"Switch off":"Switch on"}</button>`:""}</td></tr>`).join("")||`<tr><td colspan="6" class="mut">No geofences yet. Press + New geofence.</td></tr>`}</tbody></table>
    <div class="mo-fb"><b>Arrivals and departures</b>${drPill(6,0)}<select class="mo-pill" data-chg="fygsel"><option value="">All geofences</option>${g.filter(x=>x.active).map(x=>`<option value="${x.id}" ${x.id===FL.yg?"selected":""}>${esc(x.name)}</option>`).join("")}</select>${pill("veh","Vehicle",trucks().map(t=>[t.id,t.number]))}<span class="sp"></span>${v.length?'<button class="mo-hb" data-act="fygcsv">Export</button>':""}</div>
    ${v.length?`<div class="fx-top"><div><b>${v.length}</b><small>visits</small></div><div><b>${mins(vt)}</b><small>there in all</small></div><div><b>${mins(vt/v.length)}</b><small>average visit</small></div></div>`:""}
    ${v.length?`<table class="mo-t fy-stack"><thead><tr><th>Truck</th><th>Geofence</th><th>Arrived</th><th>Left</th><th>Time there</th><th>Driver</th></tr></thead><tbody>${v.map(x=>`<tr><td>${esc(x.number||"")}</td><td>${esc(x.name)}</td><td>${x.in?mdy(x.in):"Before "+mdy(x.first)}</td><td>${x.out?mdy(x.out):"Still there"}</td><td>${x.in||x.out?(x.in?"":"Over ")+mins((new Date(x.out||Date.now())-new Date(x.in||x.first))/1000):"All of it"}</td><td>${esc(x.driver||"")||"—"}</td></tr>`).join("")}</tbody></table>`:`<p class="mo-note" style="padding:14px 26px">No truck was in ${FL.yg?"this geofence":"a geofence"} on these days.</p>`}</div>`;
  try{await X.leaflet();if(!$("#fy_map"))return;const m=L.map("fy_map").setView([32.6655,-117.1119],12);X.tiles(m);const all=L.featureGroup();g.forEach(x=>{const s=drawGeo(m,x).bindPopup(esc(x.name));all.addLayer(s)});
    trucks().forEach(t=>{if(t.last_lat!=null)L.marker([t.last_lat,t.last_lon],{icon:L.divIcon({className:"",html:`<div style="background:#111827;color:#fff;border-radius:10px;font:600 11px Arial;padding:2px 6px;display:inline-block;white-space:nowrap">${esc(t.number)}</div>`,iconAnchor:[8,8]})}).addTo(m)});
    if(g.length)m.fitBounds(all.getBounds(),{padding:[40,40],maxZoom:15})}catch(e){const x=$("#fy_map");if(x)x.innerHTML=`<p class="mut" style="padding:20px">${esc(e.message)}</p>`}};
CHG.fygsel=el=>{FL.yg=el.value;body().catch(fail)};
let ED=null;
ACT.fygeo=async el=>{if(!admin())return toast("Only an admin can change geofences",true);const g=FL.ygs&&FL.ygs[el&&el.dataset.id]||null;
  modal(`<h2>${g?"Edit geofence":"New geofence"}</h2><div class="fx-f"><div><label class="l">Name</label><input id="fy_gn" maxlength="100" value="${esc(g?g.name:"")}" placeholder="Storage on Main St"></div><div><label class="l">Type</label><select id="fy_gc">${CATS.concat(g&&!CATS.includes(g.category)?[g.category]:[]).map(c=>`<option ${c===(g?g.category:"Job Site")?"selected":""}>${esc(c)}</option>`).join("")}</select></div>
    <div class="w"><label class="l">Address</label><div style="display:flex;gap:8px"><input id="fy_ga" style="flex:1" value="${esc(g?g.address||"":"")}" placeholder="Type an address, then press Find"><button class="btn" data-act="fygfind">Find</button></div></div></div>
    <div id="fy_gm" class="fy-m2"></div><p class="mut sml" style="margin:6px 0 0">${g&&!g.radius?"This one was drawn in Motive. Tap the map only if you want to replace it with a circle.":"Tap the map to move the circle."}</p>
    <label class="l" style="display:block;margin-top:8px">Size: <span id="fy_gsz"></span></label><input id="fy_gr" type="range" min="100" max="5280" step="20" style="width:100%" value="${g&&g.radius?Math.min(5280,ft(g.radius)):400}">
    <div class="fy-ck" style="margin-top:8px"><label><input type="checkbox" id="fy_ge" ${g&&g.on_enter?"checked":""}> Alert me when a truck arrives</label><label><input type="checkbox" id="fy_gx" ${g&&g.on_exit?"checked":""}> Alert me when a truck leaves</label></div>
    <div class="fx-act"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="fygsave">Save</button></div>`,1);
  X.drawGeo=drawGeo;const me=ED={g,q:g?g.address||"":"",lat:g&&g.lat,lon:g&&g.lon,shape:null,m:null,moved:false};const rr=$("#fy_gr"),sz=()=>{const e=$("#fy_gsz");if(e)e.textContent=g&&!g.radius&&!me.moved?"drawn shape":Number(rr.value).toLocaleString()+" ft around the point"};
  me.draw=()=>{sz();if(!me.m)return;if(me.shape)me.shape.remove();me.shape=null;if(g&&!g.radius&&!me.moved)me.shape=drawGeo(me.m,g);else if(me.lat!=null)me.shape=L.circle([me.lat,me.lon],{radius:rr.value/3.28084,color:"#2f7de1"}).addTo(me.m)};
  rr.addEventListener("input",()=>{me.sized=true;me.draw()});sz();
  try{await X.leaflet();if(ED!==me||!$("#fy_gm"))return;me.m=L.map("fy_gm").setView([me.lat??32.6655,me.lon??-117.1119],g?15:12);X.tiles(me.m);me.m.on("click",e=>{me.lat=e.latlng.lat;me.lon=e.latlng.lng;me.moved=true;me.q=val("fy_ga");me.draw()});me.draw();if(me.shape)me.m.fitBounds(me.shape.getBounds(),{padding:[30,30],maxZoom:16})}catch(e){fail(e)}};
ACT.fygfind=async el=>{const q=val("fy_ga"),me=ED;if(!q)return toast("Type an address first",true);el.disabled=true;try{const r=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q="+encodeURIComponent(q)),j=await r.json();
    if(!j[0])throw new Error("That address was not found. Tap the place on the map instead.");me.lat=+j[0].lat;me.lon=+j[0].lon;me.moved=true;me.q=q;me.draw();if(me.m)me.m.setView([me.lat,me.lon],16)}catch(e){fail(e)}finally{el.disabled=false}};
ACT.fygsave=async el=>{const me=ED,g=me.g;if(!val("fy_gn"))return toast("Give the geofence a name",true);
  /* a new address without Find would be saved on the old spot */
  /* a shape drawn in Motive keeps its shape: there the address is only text */if(val("fy_ga")&&val("fy_ga")!==me.q&&!(g&&!g.radius&&!me.moved)){const q=val("fy_ga");await ACT.fygfind(el);if(me.q!==q)return;toast("The circle moved to the new address. Look at the map, then press Save again.");return}
  const circle=g?(g.radius?true:me.moved):true;if(circle&&me.lat==null)return toast("Find the address or tap the place on the map",true);
  /* a circle nobody touched is sent back exactly as it was */
  const p={id:g?g.id:"",name:val("fy_gn"),category:val("fy_gc"),address:val("fy_ga"),note:g?g.note||"":"",on_enter:$("#fy_ge").checked,on_exit:$("#fy_gx").checked,...(circle?{lat:me.lat,lon:me.lon,radius:g&&g.radius&&!me.sized?g.radius:Math.round($("#fy_gr").value/3.28084)}:{})};
  const r=await save(el,()=>Q("geo_save",p),"Saved");if(r&&r.req)geoSaid(r.req)};
ACT.fygon=async el=>{const on=!!el.dataset.on;if(!on&&!confirm("Switch this geofence off? Its visits and alerts stop, here and in Motive."))return;el.disabled=true;try{const r=await Q("geo_active",{id:el.dataset.id,on});toast(on?"Switched on":"Switched off");await body();if(r.req)geoSaid(r.req)}catch(e){fail(e);el.disabled=false}};
async function geoSaid(id){const r=await answer(id,()=>onFleet()&&FL.tab==="geo");if(!r)return;if(r.status==="failed")toast("Saved in the CRM. "+r.error,true);else toast("Saved in the CRM and in Motive");if(onFleet()&&FL.tab==="geo"&&!document.querySelector("#modal.open"))await body().catch(()=>{})}

/* ============ live location links ============ */
const linkOf=t=>location.origin+location.pathname.replace(/[^/]*$/,"")+"track.html?t="+t;
const copy=async t=>{try{await navigator.clipboard.writeText(t);toast("Link copied")}catch(_){prompt("Copy this link",t)}};
const seen=v=>v&&v.last_located_at?ago(v.last_located_at):"never";
CHG.fysv=()=>{const v=vehOf(val("fy_v")),h=$("#fy_seen");if(!h)return;if(!v){h.innerHTML="";return}const old=!v.last_located_at||Date.now()-new Date(v.last_located_at)>864e5;h.innerHTML=`<div class="fy-info" ${old?'style="background:#fdf0e3"':""}>${old?`<b>This truck has not sent its place for a while (last seen ${esc(seen(v))}).</b> The customer would see an old spot.`:`Last seen ${esc(seen(v))}.`}</div>`};
ACT.fyshare=el=>{const d=el&&el.dataset||{};$$(".mo-menu").forEach(p=>p.remove());modal(`<h2>Share a truck's live location</h2><p class="mut">You get a link to send to a customer. It shows that truck on a map and nothing else, and stops working by itself.</p><label class="l">Truck</label><select id="fy_v" style="width:100%" data-chg="fysv">${tOpts(d.id||FL.vid||(FL.tab==="map"?FL.lsel:""))}</select><div id="fy_seen"></div>
   <label class="l" style="display:block;margin-top:10px">Works for</label><select id="fy_h" style="width:100%">${[[2,"2 hours"],[4,"4 hours"],[8,"8 hours"],[12,"12 hours"],[24,"1 day"],[72,"3 days"]].map(([v,l])=>`<option value="${v}" ${v===4?"selected":""}>${l}</option>`).join("")}</select>
   <label class="l" style="display:block;margin-top:10px">Who is it for (only you see this)</label><input id="fy_n" maxlength="200" style="width:100%" value="${esc(d.n||"")}" placeholder="Job 17292, Maria"><div class="fx-act"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="fysharego">Make link</button></div>`);CHG.fysv()};
ACT.fysharego=async el=>{if(!val("fy_v"))return toast("Pick the truck",true);el.disabled=true;try{const r=await Q("share",{vehicle_id:val("fy_v"),hours:val("fy_h"),note:val("fy_n")}),u=linkOf(r.token);
    modal(`<h2>The link is ready</h2><p class="mut">Send it yourself by text or email. The CRM did not send it to anyone.</p><input id="fy_u" readonly value="${esc(u)}" style="width:100%"><div class="fx-act"><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">See what they see</a><a class="btn" href="sms:?&body=${encodeURIComponent("You can see where our truck is here: "+u)}">Text it</a><a class="btn" href="mailto:?subject=${encodeURIComponent("Where our truck is")}&body=${encodeURIComponent("You can see where our truck is here: "+u)}">Email it</a><button class="btn pri" data-act="fycopy" data-u="${esc(u)}">Copy link</button></div>`);if(onFleet()&&FL.tab==="shares")body().catch(()=>{})}catch(e){fail(e);el.disabled=false}};
ACT.fycopy=el=>copy(el.dataset.u);
MO.shares=async b=>{const r=await Q("shares");b.innerHTML=`<div class="mo-tw">${r.length?`<table class="mo-t fy-stack"><thead><tr><th>Truck</th><th>For</th><th>Made</th><th>Ends</th><th>Opened</th><th></th></tr></thead><tbody>${r.map(s=>`<tr${s.live?"":' style="opacity:.6"'}><td>${esc(s.number||"")}</td><td>${esc(s.note||"")||"—"}</td><td>${mdy(s.created_at)}<small>${esc(s.by||"")}</small></td><td>${s.stopped_at?"Stopped "+mdy(s.stopped_at):mdy(s.until)}</td><td>${s.opens?s.opens+(s.opens===1?" time":" times"):"Not yet"}</td>
    <td style="text-align:right;white-space:nowrap">${s.live?`<button class="mo-hb" data-act="fycopy" data-u="${esc(linkOf(s.token))}">Copy link</button> <button class="mo-hb" data-act="fystop" data-t="${s.token}">Stop</button>`:"Ended"}</td></tr>`).join("")}</tbody></table>`:empty("No links yet. Press Share live location to make one for a customer.","fleet")}</div>${foot(r.length,r.length)}`};
ACT.fystop=async el=>{el.disabled=true;try{await Q("share_stop",{token:el.dataset.t});toast("The link no longer works");await body()}catch(e){fail(e);el.disabled=false}};

/* ============ messages ============ */
HBTN.messages=[["Message several people","a","fymany"]];
const ini=n=>String(n||"").split(" ").map(x=>x[0]).join("").slice(0,2).toUpperCase(),pk=p=>p.via+"|"+p.name;
const row=p=>`<div class="${pk(p)===FL.ysel?"on":""}" data-act="fysel" data-k="${esc(pk(p))}"><span class="mo-av">${esc(ini(p.name))}</span><span class="fy-p"><b>${esc(p.name)}</b><small>${p.body?(p.mine?"You: ":"")+esc(p.body):p.via==="crew"&&!p.seen?"Has not opened the phone page yet":""}</small></span>${p.unread?`<b class="fx-nb">${p.unread}</b>`:""}</div>`;
const side=ps=>`<div class="fy-g">Movers' phone page</div>${ps.filter(p=>p.via==="crew").map(row).join("")}<div class="fy-g">Motive Driver app</div>${ps.filter(p=>p.via==="motive").map(row).join("")}`;
MO.msgs=async b=>{const ps=FL.yps=await Q("people");let s=ps.find(p=>pk(p)===FL.ysel)||ps.find(p=>p.unread)||ps[0];
  if(!s){b.innerHTML=empty("No movers have a phone page yet. Make one on the Dispatch board first.","messages");return}FL.ysel=pk(s);
  b.innerHTML=`<div class="mo-msg${FL.ychat?" chat":""}"><aside id="fy_as">${side(ps)}</aside>
   <div style="display:flex;flex-direction:column;min-width:0"><div style="padding:14px 18px;border-bottom:1px solid var(--ml)"><button class="mo-hb fy-bk" data-act="fyback">‹ All people</button><b>${esc(s.name)}</b><small class="mut" style="display:block;font-size:12.5px">${s.via==="crew"?(s.seen?"Shows on their phone page. Last opened "+mdy(s.seen):"They have not opened their phone page yet, so they will see it when they do. The CRM does not text them."):"Goes to the Motive Driver app. Their answers stay in Motive."}</small></div>
    <div class="fy-th" id="fy_th"></div><div class="fy-send"><textarea id="fy_b" rows="1" maxlength="1000" placeholder="Message ${esc(s.name)}"></textarea><button class="btn pri" data-act="fysend">Send</button></div></div></div>`;
  const ta=$("#fy_b");ta.value=(FL.ydr||{})[FL.ysel]||"";ta.addEventListener("input",()=>{(FL.ydr=FL.ydr||{})[FL.ysel]=ta.value});await thread(s,true)};
async function thread(s,first){const k=pk(s),r=await Q("thread",{person:s.name,via:s.via}),t=$("#fy_th");if(!t||FL.ysel!==k)return;
  const h=r.length?r.map(m=>`<div class="fy-b${m.out?" me":""}">${esc(m.body)}<small>${m.out&&m.by?esc(m.by)+" · ":""}${mdy(m.at)}${m.out?(m.error?" · Not sent: "+esc(m.error):s.via==="crew"?(m.read?" · Read":" · Not read yet"):m.status==="done"?" · Sent":" · Sending"):""}</small></div>`).join(""):`<p class="mut" style="margin:auto">No messages yet.</p>`;
  if(t.dataset.h!==h){t.dataset.h=h;t.innerHTML=h;t.scrollTop=t.scrollHeight}
  if(first&&s.unread){FL.y={unread:Math.max(0,(FL.y&&FL.y.unread||0)-s.unread)};s.unread=0;badge()}}
ACT.fyback=()=>{FL.ychat=0;body().catch(fail)};
ACT.fysel=el=>{FL.ychat=1;FL.ysel=el.dataset.k;body().catch(fail)};
const drop=()=>{FL.ymo={}};drop();
ACT.fysend=async el=>{const s=FL.yps.find(p=>pk(p)===FL.ysel),t=val("fy_b");if(!t)return toast("Type a message",true);el.disabled=true;const key=FL.ysel+"|"+t,op=FL.ymo[key]=FL.ymo[key]||uid();
  try{await Q("send",{people:[{name:s.name,via:s.via}],body:t,op});delete FL.ymo[key];if(FL.ydr)delete FL.ydr[FL.ysel];await body()}catch(e){fail(e);el.disabled=false}};
ACT.fymany=async()=>{const ps=FL.yps||await Q("people");FL.yps=ps;FL.yop=uid();modal(`<h2>Message several people</h2><label class="l">Message</label><textarea id="fy_mb" rows="3" maxlength="1000" style="width:100%"></textarea><label class="l" style="display:block;margin-top:10px">Who gets it</label>
   ${["crew","motive"].map(v=>`<div style="margin-top:6px"><b class="sml">${v==="crew"?"Movers' phone page":"Motive Driver app"}</b><div class="fx-ck">${ps.filter(p=>p.via===v).map(p=>`<label><input type="checkbox" name="fy_who" value="${esc(pk(p))}"> <span>${esc(p.name)}${v==="crew"&&!p.seen?' <small class="mut">has not opened the page yet</small>':""}</span></label>`).join("")}</div></div>`).join("")}
   <div class="fx-act"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="fymanys">Send</button></div>`)};
ACT.fymanys=async el=>{const w=$$('input[name="fy_who"]:checked').map(x=>x.value);if(!val("fy_mb"))return toast("Type a message",true);if(!w.length)return toast("Pick who gets it",true);
  await save(el,()=>Q("send",{people:FL.yps.filter(p=>w.includes(pk(p))).map(p=>({name:p.name,via:p.via})),body:val("fy_mb"),op:FL.yop}),"Sent to "+w.length+(w.length===1?" person":" people"))};
setInterval(()=>{if(!onFleet()||FL.tab!=="msgs"||document.visibilityState!=="visible"||!$("#fy_th"))return;const s=(FL.yps||[]).find(p=>pk(p)===FL.ysel);if(!s)return;
  /* somebody else may have written: the list and the number in the menu follow, what you are typing stays */
  Q("people").then(ps=>{const a=$("#fy_as");if(!a)return;FL.yps=ps;const y=a.scrollTop;a.innerHTML=side(ps);a.scrollTop=y;FL.y={...(FL.y||{}),unread:ps.reduce((t,p)=>t+Number(p.unread||0),0)};badge();return thread(ps.find(p=>pk(p)===FL.ysel)||s,true)}).catch(()=>{})},20000);
})();
