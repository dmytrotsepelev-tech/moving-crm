/* ============ Fleet & GPS: Motive inside the CRM.
   Live truck map, vehicles, trips and GPS history, driver hours (HOS), maintenance, engine faults,
   and GPS hours next to billed hours per job (admin only, for payroll).
   Data: the motive-sync Edge Function copies Motive into motive_vehicles / motive_locations / motive_faults /
   motive_hos_logs every few minutes; the CRM reads it through the crm_motive database function.
   #motivesetup is where an admin pastes the Motive API key. The key is stored privately and is never sent back.
   Also live from Motive webhooks (all 21 event types): the motive-webhook Edge Function writes truck positions into
   motive_vehicles / motive_locations / motive_faults and keeps every event in motive_webhook_events; the "events" action
   of crm_motive feeds Safety, Inspections, HOS violations, Geofences, Engine on/off, Devices, Drivers and Forms (WH below).
   This file is owned by the "Moving CRM to match Smart Moving" thread. ============ */
(function(){
if(typeof NAV==="undefined"||typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
if(!NAV.some(n=>n[0]==="fleet")){const i=NAV.findIndex(n=>n[0]==="dispatch");NAV.splice(i<0?NAV.length-1:i+1,0,["fleet","Fleet & GPS","pin"]);}
/* the rail may already be drawn when this file loads */
function railLink(){const r=document.querySelector("#rail");if(!r||r.querySelector('a[data-r="fleet"]'))return;const d=r.querySelector('a[data-r="dispatch"]');if(!d)return;
  const a=document.createElement("a");a.href="#fleet";a.dataset.r="fleet";a.innerHTML=ic("pin")+"<span>Fleet &amp; GPS</span>";d.after(a)}
setTimeout(railLink,0);setTimeout(railLink,1500);

const FL={sec:"fleet",tab:"map",day:null,veh:"",from:null,to:null,hfrom:null,hto:null,st:null,vs:null,timer:null,map:null,layer:null,tmap:null,tlayer:null,track:[],scrub:0};
ST.fleet=FL;
const M=(action,p)=>restCall("crm_motive",{action,p:p||{}},true);
const fail=e=>toast((e&&e.message)||String(e),true);
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const dshift=(d,n)=>{const x=new Date(d+"T12:00:00");x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
const tm=t=>t?new Date(t).toLocaleTimeString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"2-digit"}):"—";
const dt=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"}):"—";
const ago=t=>{if(!t)return"never";const m=Math.round((Date.now()-new Date(t))/60000);return m<1?"just now":m<60?m+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)+" days ago"};
const hrs=(a,b)=>a&&b?Math.max(0,(new Date(b)-new Date(a))/3600000):null;
const h2=n=>n==null||isNaN(n)?"—":(Math.round(n*100)/100).toFixed(2);
const hm=s=>{if(s==null||s===""||isNaN(s))return"—";s=Number(s);const h=Math.floor(s/3600),m=Math.round((s%3600)/60);return h+":"+String(m).padStart(2,"0")};
const num=n=>n==null||n===""?"—":Math.round(Number(n)).toLocaleString("en-US");
const vname=v=>v?(v.number?"#"+v.number:"Vehicle "+v.id)+(v.truck?" · "+v.truck:""):"";
const isAdmin=()=>!!(FL.st&&FL.st.admin);
const css=`<style id="flcss">.fl-wrap{display:grid;grid-template-columns:1fr 330px;gap:12px}.fl-map{height:560px;border-radius:8px;border:1px solid var(--line);overflow:hidden}
.fl-list{max-height:560px;overflow:auto;padding:0!important}.fl-v{padding:10px 12px;border-bottom:1px solid var(--line);cursor:pointer}.fl-v:hover{background:var(--panel2)}
.fl-v b{font-size:14px}.fl-v small{display:block;color:var(--muted);font-size:12px;margin-top:2px}.fl-dot{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px;vertical-align:middle}
.fl-mv{background:#3fba6c}.fl-id{background:#f0a020}.fl-sp{background:#8a94a6}.fl-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.fl-bar input,.fl-bar select{width:auto!important}
.fl-pin{width:26px;height:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5);color:#fff;font:700 10px/22px Arial;text-align:center}
.fl-darkt{filter:invert(1) hue-rotate(180deg) brightness(.9) contrast(.9)}.fl-ok{color:#3fba6c}.fl-warn{color:#f0a020}.fl-bad{color:var(--bad)}.fl-sum td{font-weight:600}.fl-tl{display:flex;height:16px;border-radius:4px;overflow:hidden;background:var(--panel2);margin:8px 0}
.fl-page{display:grid;grid-template-columns:200px 1fr;gap:14px;align-items:start}.fl-nav{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px 0;position:sticky;top:8px}
.fl-nav a{display:flex;align-items:center;gap:9px;padding:9px 14px;font-size:14px;color:var(--text);cursor:pointer;border-left:3px solid transparent}.fl-nav a:hover{background:var(--panel2)}
.fl-nav a.on{border-left-color:var(--acc,#2f7de1);background:var(--panel2);font-weight:600}.fl-nav a small{margin-left:auto;font-size:10px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
.fl-soon{border:1px solid var(--line);border-radius:8px;padding:22px 24px;background:var(--panel)}.fl-soon h3{margin:0 0 6px;font-size:18px}.fl-soon ul{margin:12px 0 0;padding-left:18px;line-height:1.8;font-size:14px}
.fl-soon .fl-cols{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;margin-top:16px}.fl-soon .fl-c{border:1px dashed var(--line);border-radius:8px;padding:12px}.fl-soon .fl-c b{display:block;font-size:13px}.fl-soon .fl-c span{font-size:22px;font-weight:700;color:var(--muted)}
@media(max-width:900px){.fl-wrap{grid-template-columns:1fr}.fl-map{height:420px}.fl-page{grid-template-columns:1fr}.fl-nav{position:static;display:flex;flex-wrap:wrap}.fl-nav a{border-left:0;border-bottom:3px solid transparent}.fl-nav a.on{border-bottom-color:var(--acc,#2f7de1)}}</style>`;

/* Motive's own left menu, section by section. Built tabs sit under their section; the rest show what will fill in once Motive sends that data. */
const SECS=[
 ["fleet","Fleet View",[["map","Live Map"],["vehicles","Vehicles"],["trips","Trips & GPS History"],["geo","Geofence Visits"],["engine","Engine On/Off"]]],
 ["safety","Safety",[["safety","Safety Events"],["scores","Driver Scores"],["cams","Dash Cam Videos"]]],
 ["compliance","Compliance",[["hos","Driver Hours"],["hosv","HOS Violations"],["dvir","Inspections (DVIR)"],["ifta","IFTA Mileage"]]],
 ["fuel","Fuel",[["fuel","Fuel Purchases"],["idle","Idle Time & MPG"]]],
 ["cards","Cards",[["cards","Fuel Card Spend"]]],
 ["maint","Maintenance",[["maint","Maintenance"],["faults","Engine Faults"]]],
 ["workforce","Workforce",[["drivers","Drivers"],["timecards","Time Cards"]]],
 ["perf","Performance",[["perf","Driver Performance"],["jobs","GPS vs Billed Hours",1]]],
 ["messages","Messages",[["messages","Messages"]]],
 ["documents","Documents",[["documents","Documents"]]],
 ["devices","Devices",[["devices","Devices"]]]];
const SOON={
 safety:["Safety Events","Hard braking, fast acceleration, sharp turns, speeding and phone use, with the driver, truck, place and time of each one.",["Event","Driver","Truck","When","Severity"]],
 scores:["Driver Scores","A safety score for every driver for the week, with the events behind it.",["Driver","Score","Events","Miles"]],
 cams:["Dash Cam Videos","Clips from the dash cams, tied to the safety event that saved them.",["Clip","Driver","Truck","When"]],
 dvir:["Inspections (DVIR)","Pre-trip and post-trip inspection reports, with any defects the driver marked and whether they were fixed.",["Truck","Driver","Type","Defects","When"]],
 ifta:["IFTA Mileage","Miles driven in each state per truck for the quarter, ready for the IFTA filing.",["Truck","State","Miles","Quarter"]],
 fuel:["Fuel Purchases","Every fill-up with gallons, price and where, matched to the truck.",["Truck","Gallons","Amount","Where","When"]],
 idle:["Idle Time & MPG","How long each truck idled and its miles per gallon, week by week.",["Truck","Idle hours","MPG","Miles"]],
 cards:["Fuel Card Spend","Motive Card purchases by driver and truck, and any that look out of place.",["Card","Driver","Amount","Merchant","When"]],
 drivers:["Drivers","Every driver in Motive, their phone, license and which truck they last drove.",["Driver","Phone","License","Last truck"]],
 timecards:["Time Cards","Clock-in and clock-out times each day from the Motive driver app.",["Driver","In","Out","Hours"]],
 perf:["Driver Performance","Miles, drive time, idle time and safety score per driver, side by side.",["Driver","Miles","Drive time","Idle","Score"]],
 messages:["Messages","Messages between the office and drivers in the Motive app.",["Driver","Last message","When"]],
 documents:["Documents","Bills of lading, receipts and photos drivers upload from the road.",["Document","Driver","Truck","When"]],
 devices:["Devices","Vehicle gateways, dash cams and asset trackers, and whether each one is online.",["Device","Truck","Status","Last seen"]]};
/* Tabs filled from Motive webhook events (motive_webhook_events), newest first. kinds = action name patterns. */
const WH={
 geo:["Geofence Visits","Trucks entering and leaving your geofences (yard, storage, customer sites).",["%geofence_event"]],
 engine:["Engine On/Off","Every time a truck's engine was turned on or off, with where it was.",["engine_toggle%"]],
 safety:["Safety Events","Hard braking, fast acceleration, sharp turns, speeding and phone use, with the driver, truck, place and time of each one.",["driver_performance_event%","speeding_event%"]],
 cams:["Dash Cam Videos","Video clips requested from the dash cams, with links once Motive finishes them.",["video_recall%"]],
 hosv:["HOS Violations","Hours-of-service violations from the drivers' Motive logs.",["hos_violation%"]],
 dvir:["Inspections (DVIR)","Pre-trip and post-trip inspection reports, with any defects the driver marked.",["inspection_report%"]],
 drivers:["Drivers","Drivers and users added or changed in Motive.",["user_upserted%"]],
 perf:["Driver Performance","Driver performance events and Motive's AI coaching recaps.",["driver_performance_event%","ai_recap%"]],
 documents:["Documents & Forms","Forms drivers fill in the Motive app (dispatch forms) and their answers.",["form_entry%"]],
 devices:["Devices","Vehicle gateways and dash cams going offline and coming back.",["vehicle_gateway%","dashcam%"]]};
const evName=a=>String(a||"").replace(/_upserted$|_created$|_event$/,"").replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
const SKIP=new Set(["id","action","trigger","vehicle_id","vehicle_number","vehicle","driver","driver_id","lat","lon","raw","company_id"]);
function evType(e){const p=e.p||{};return String(p.type||p.event_type||p.status||p.kind||evName(e.action)).replace(/_/g," ")}
function evWhere(e){const p=e.p||{};return p.description||p.location||(p.geofence&&p.geofence.name)||p.geofence_name||(p.lat!=null&&p.lon!=null?Number(p.lat).toFixed(4)+", "+Number(p.lon).toFixed(4):"")}
function evMore(e){const p=e.p||{},o=[];
  if(p.speed!=null)o.push(Math.round(p.speed)+" mph");if(p.max_speed!=null)o.push("max "+Math.round(p.max_speed)+" mph");if(p.speed_limit!=null)o.push("limit "+Math.round(p.speed_limit));
  if(p.severity)o.push(String(p.severity));if(p.defects&&p.defects.length)o.push(p.defects.length+" defect"+(p.defects.length>1?"s":""));
  if(p.direction)o.push(String(p.direction));if(p.duration!=null)o.push(hm(p.duration));return o.join(" · ")}
async function tabWh(b){const d=WH[FL.tab],s=FL.st||{};
  const rows=FL.evrows=await M("events",{kinds:d[2],days:FL.evdays||30});
  b.innerHTML=`<div class="fl-bar"><b>${esc(d[0])}</b><span class="mut sml">${esc(d[1])}</span><span style="margin-left:auto"></span>
    <select data-chg="flevd" style="width:auto">${[1,7,30,90,180].map(n=>`<option value="${n}" ${n===(FL.evdays||30)?"selected":""}>Last ${n===1?"24 hours":n+" days"}</option>`).join("")}</select></div>
   ${s.webhook_last?"":`<div class="banner warn" style="margin-bottom:12px">Nothing has come from Motive's webhook yet.</div>`}
   <div class="card" style="padding:0"><table class="tight"><thead><tr><th>When</th><th>Truck</th><th>Driver</th><th>What happened</th><th>Where</th><th>Details</th><th></th></tr></thead><tbody>
   ${rows.map((e,i)=>`<tr><td>${dt((e.p&&(e.p.located_at||e.p.start_time||e.p.occurred_at||e.p.created_at))||e.at)}</td><td>${esc(e.number?"#"+e.number:"—")}</td><td>${esc(e.driver||"—")}</td>
     <td><b>${esc(evType(e))}</b><br><span class="mut sml">${esc(evName(e.action))}</span></td><td class="clip">${esc(evWhere(e)||"—")}</td><td>${esc(evMore(e)||"")}</td>
     <td><button class="btn sm" data-act="flev" data-i="${i}">Open</button></td></tr>`).join("")||`<tr><td colspan="7" class="mut" style="text-align:center;padding:22px">Nothing in this period yet. New events show here as Motive sends them.</td></tr>`}
   </tbody></table></div>`}
CHG.flevd=el=>{FL.evdays=Number(el.value)||30;body().catch(fail)};
ACT.flev=el=>{const e=(FL.evrows||[])[Number(el.dataset.i)];if(!e)return;const p=e.p||{};
  const val=v=>v==null?"":typeof v==="object"?JSON.stringify(v).slice(0,400):String(v);
  modal(`<h2>${esc(evType(e))}</h2><p class="mut">${esc(evName(e.action))} · ${dt(e.at)}${e.number?" · truck #"+esc(e.number):""}${e.driver?" · "+esc(e.driver):""}</p>
   <table class="tight"><tbody>${Object.keys(p).filter(k=>!SKIP.has(k)&&p[k]!=null&&p[k]!=="").map(k=>`<tr><td class="mut">${esc(k.replace(/_/g," "))}</td><td style="word-break:break-word">${/^https?:\/\//.test(String(p[k]))?`<a href="${esc(p[k])}" target="_blank" rel="noopener">Open link</a>`:esc(val(p[k]))}</td></tr>`).join("")}</tbody></table>
   <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true)};

async function tabSoon(b){const d=SOON[FL.tab]||["This section","",[]],s=FL.st||{};
  b.innerHTML=`<div class="fl-soon"><h3>${esc(d[0])}</h3><p class="mut" style="margin:0">${esc(d[1])}</p>
   <div class="banner${s.key_set?"":" warn"}" style="margin-top:14px">${s.key_set?"This fills in from Motive automatically once your Motive plan sends this data.":"This fills in once the Motive key is connected."+(s.admin?' <a href="#motivesetup">Motive key page</a>':"")}</div>
   <div class="card" style="margin-top:14px;padding:0"><table class="tight"><thead><tr>${d[2].map(h=>`<th>${esc(h)}</th>`).join("")}</tr></thead><tbody><tr><td colspan="${d[2].length||1}" class="mut" style="text-align:center;padding:22px">Nothing yet</td></tr></tbody></table></div></div>`}

/* Leaflet map library, loaded once from a public CDN */
let LP=null;
function leaflet(){if(window.L)return Promise.resolve();if(LP)return LP;
  LP=new Promise((ok,no)=>{const l=document.createElement("link");l.rel="stylesheet";l.href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";document.head.appendChild(l);
    const s=document.createElement("script");s.src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";s.onload=ok;s.onerror=()=>{LP=null;no(new Error("The map could not load. Check the internet connection."))};document.head.appendChild(s)});return LP}
function tiles(m){const dark=document.documentElement.getAttribute("data-ui")==="dark";
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,className:dark?"fl-darkt":"",attribution:'&copy; OpenStreetMap contributors'}).addTo(m)}
const state=v=>{const sp=Number(v.last_speed||0);if(sp>3)return["mv","Moving "+Math.round(sp)+" mph"];const t=String(v.last_type||"").toLowerCase();
  if(t.includes("idle")||t.includes("engine_on")||t.includes("ignition_on"))return["id","Idling"];return["sp","Stopped"]};

async function loadStatus(){FL.st=await M("status");return FL.st}
async function loadVehicles(){FL.vs=await M("vehicles");return FL.vs}
function stopTimer(){if(FL.timer){clearInterval(FL.timer);FL.timer=null}}
window.addEventListener("hashchange",()=>{if((location.hash||"").slice(1)!=="fleet")stopTimer()});

function topBanner(){const s=FL.st||{};
  if(!s.key_set&&s.webhook_last)return`<div class="banner ok"><b>Live from Motive</b> (webhook, last event ${ago(s.webhook_last)}). Trucks, positions, engine on/off, faults and safety events arrive as they happen. Driver logs and past GPS history fill in once the Motive API key is added${s.admin?` on the <a href="#motivesetup">Motive key page</a>`:""}.</div>`;
  if(!s.key_set)return`<div class="banner warn"><b>Motive is not connected yet.</b> ${s.admin?`Paste your Motive API key on the <a href="#motivesetup">Motive key page</a> and the trucks show up here within a few minutes.`:"An admin needs to paste the Motive API key first."}</div>`;
  const last=(s.log||[])[0];
  if(last&&!last.ok)return`<div class="banner bad"><b>The last update from Motive failed</b> (${ago(last.at)}): ${esc(friendlyErr(last.message))}${s.admin?` <a href="#motivesetup">Check the key</a>`:""}</div>`;
  if(!s.vehicles)return`<div class="banner">Waiting for the first update from Motive. It runs every 2 minutes.</div>`;
  return"";}
function friendlyErr(m){m=String(m||"");if(/\b401\b|unauthori/i.test(m))return"Motive did not accept the API key.";if(/\b403\b/.test(m))return"Motive says this key is not allowed to read that data.";if(/\b429\b/.test(m))return"Motive asked us to slow down; the next update will try again.";return m.slice(0,220)}

VIEWS.fleet=async()=>{stopTimer();await Promise.all([loadStatus(),loadVehicles()]);
  const s=FL.st,vs=FL.vs.vehicles||[],moving=vs.filter(v=>state(v)[0]==="mv").length,faults=vs.reduce((a,v)=>a+Number(v.open_faults||0),0);
  const sec=SECS.find(x=>x[0]===FL.sec)||SECS[0],tabs=sec[2].filter(t=>!t[2]||s.admin).map(t=>[t[0],t[1]]);
  if(!tabs.some(t=>t[0]===FL.tab))FL.tab=tabs[0][0];
  const nav=`<nav class="fl-nav">${SECS.map(x=>`<a data-act="flsec" data-s="${x[0]}" class="${x[0]===sec[0]?"on":""}">${esc(x[1])}${x[2].some(t=>!SOON[t[0]]||WH[t[0]])?"":"<small>soon</small>"}</a>`).join("")}</nav>`;
  const right=s.admin?`<a class="btn" href="#motivesetup">Motive key</a> <button class="btn" data-act="flsync">Update now</button>`:"";
  $("#view").innerHTML=css+ph("Fleet","Fleet &amp; GPS",right)+topBanner()+
   `<div class="smtiles"><div class="smt smt-b"><div class="smt-i">${ic("truck")}</div><div><div class="smt-l">Trucks in Motive</div><div class="smt-v">${vs.length}</div></div></div>
    <div class="smt smt-g"><div class="smt-i">${ic("pin")}</div><div><div class="smt-l">Moving now</div><div class="smt-v">${moving}</div></div></div>
    <div class="smt smt-t"><div class="smt-i">${ic("clock")}</div><div><div class="smt-l">Last GPS update</div><div class="smt-v" style="font-size:18px">${ago(s.last_point)}</div></div></div>
    <div class="smt smt-p"><div class="smt-i">${ic("flag")}</div><div><div class="smt-l">Open engine faults</div><div class="smt-v">${faults}</div></div></div></div>`+
   `<div class="fl-page">${nav}<div>`+subtabs("fltab",FL.tab,tabs)+`<div id="flbody" style="margin-top:12px"><p class="mut">Loading…</p></div></div></div>`;
  await body()};
ACT.flsec=el=>{FL.sec=el.dataset.s;const x=SECS.find(z=>z[0]===FL.sec);FL.tab=x?x[2][0][0]:"map";stopTimer();VIEWS.fleet().catch(fail)};
ACT.fltab=el=>{FL.tab=el.dataset.t;$$('[data-act="fltab"]').forEach(b=>b.classList.toggle("on",b.dataset.t===FL.tab));stopTimer();body().catch(fail)};
ACT.flsync=async el=>{el.disabled=true;try{await M("sync_now");toast("Asked Motive for fresh data. It shows here in about a minute.")}catch(e){fail(e)}el.disabled=false};
async function body(){const b=$("#flbody");if(!b)return;FL.map=null;FL.tmap=null;
  try{await ({map:tabMap,vehicles:tabVehicles,trips:tabTrips,hos:tabHos,maint:tabMaint,faults:tabFaults,jobs:tabJobs}[FL.tab]||(WH[FL.tab]?tabWh:SOON[FL.tab]?tabSoon:tabMap))(b)}
  catch(e){b.innerHTML=`<div class="banner bad">${esc(e.message||String(e))}</div>`}}

/* ---------- Live Map ---------- */
async function tabMap(b){const vs=(FL.vs.vehicles||[]);
  b.innerHTML=`<div class="fl-wrap"><div id="flmap" class="fl-map"></div><div class="card fl-list" id="fllist"></div></div><p class="mut sml">Updates every minute while this page is open. Green is moving, orange is idling, gray is stopped.</p>`;
  drawList(vs);
  try{await leaflet()}catch(e){$("#flmap").innerHTML=`<p class="mut" style="padding:20px">${esc(e.message)}</p>`;return}
  const m=FL.map=L.map("flmap",{zoomControl:true}).setView([32.68,-117.1],10);tiles(m);FL.layer=L.layerGroup().addTo(m);drawPins(vs,true);
  FL.timer=setInterval(async()=>{if((location.hash||"").slice(1)!=="fleet"||FL.tab!=="map"){stopTimer();return}
    try{await loadVehicles();drawList(FL.vs.vehicles||[]);drawPins(FL.vs.vehicles||[],false)}catch(_){}},60000)}
function drawList(vs){const l=$("#fllist");if(!l)return;
  l.innerHTML=vs.length?vs.map(v=>{const [k,t]=state(v);return`<div class="fl-v" data-act="flfocus" data-id="${v.id}"><b><span class="fl-dot fl-${k}"></span>${esc(vname(v))}</b>
    <small>${esc(t)}${v.driver_name?" · "+esc(v.driver_name):""}</small><small>${esc(v.last_description||"")}</small><small>${ago(v.last_located_at)}${Number(v.open_faults)?` · <span class="fl-bad">${v.open_faults} fault${v.open_faults>1?"s":""}</span>`:""}</small></div>`}).join("")
   :`<p class="mut" style="padding:14px">No trucks yet. They appear after the first update from Motive.</p>`}
function drawPins(vs,fit){if(!FL.map)return;FL.layer.clearLayers();const pts=[];
  vs.filter(v=>v.last_lat!=null&&v.last_lon!=null).forEach(v=>{const [k,t]=state(v),c=k==="mv"?"#3fba6c":k==="id"?"#f0a020":"#8a94a6";
    const icon=L.divIcon({className:"",html:`<div class="fl-pin" style="background:${c}">${esc(String(v.number||"").slice(0,4))}</div>`,iconSize:[26,26],iconAnchor:[13,13]});
    L.marker([v.last_lat,v.last_lon],{icon}).bindPopup(`<b>${esc(vname(v))}</b><br>${esc(t)}${v.driver_name?"<br>Driver: "+esc(v.driver_name):""}<br>${esc(v.last_description||"")}<br><small>${dt(v.last_located_at)}</small>`).addTo(FL.layer);pts.push([v.last_lat,v.last_lon])});
  if(fit&&pts.length)FL.map.fitBounds(pts,{padding:[40,40],maxZoom:13})}
ACT.flfocus=el=>{const v=(FL.vs.vehicles||[]).find(x=>String(x.id)===el.dataset.id);if(!v||!FL.map||v.last_lat==null)return;FL.map.setView([v.last_lat,v.last_lon],14);
  FL.layer.eachLayer(l=>{const p=l.getLatLng();if(p.lat===v.last_lat&&p.lng===v.last_lon)l.openPopup()})};

/* ---------- Vehicles ---------- */
async function tabVehicles(b){const vs=FL.vs.vehicles||[],tr=FL.vs.trucks||[],ad=isAdmin();
  b.innerHTML=`<div class="card"><table class="tight"><thead><tr><th>Vehicle</th><th>CRM truck</th><th>Year / make / model</th><th>VIN</th><th>Plate</th><th>Odometer</th><th>Engine hours</th><th>Fuel</th><th>Driver</th><th>Last seen</th></tr></thead><tbody>
   ${vs.map(v=>`<tr><td><b>${esc(v.number?"#"+v.number:String(v.id))}</b></td>
     <td>${ad?`<select data-chg="flmap" data-id="${v.id}" style="width:auto"><option value="">Not linked</option>${tr.map(t=>`<option value="${esc(t.id)}" ${t.id===v.resource_id?"selected":""}>${esc(t.name)}</option>`).join("")}</select>`:esc(v.truck||"—")}</td>
     <td>${esc([v.year,v.make,v.model].filter(Boolean).join(" ")||"—")}</td><td>${esc(v.vin||"—")}</td><td>${esc(v.plate||"—")}</td>
     <td>${num(v.odometer)}</td><td>${num(v.engine_hours)}</td><td>${v.fuel_pct!=null?Math.round(v.fuel_pct)+"%":"—"}</td><td>${esc(v.driver_name||"—")}</td><td>${ago(v.last_located_at)}</td></tr>`).join("")||`<tr><td colspan="10" class="mut">No trucks yet.</td></tr>`}
   </tbody></table></div>${ad?`<p class="mut sml">Link each Motive vehicle to its truck in Dispatch. GPS vs Billed Hours uses this link to find which truck did which job.</p>`:""}`}
CHG.flmap=async el=>{try{await M("map_save",{vehicle_id:el.dataset.id,resource_id:el.value});toast("Saved");await loadVehicles()}catch(e){fail(e)}};

/* ---------- Trips & GPS History ---------- */
async function tabTrips(b){FL.day=FL.day||today();const vs=FL.vs.vehicles||[];
  const sum=await M("day",{day:FL.day});
  b.innerHTML=`<div class="fl-bar"><button class="btn sm" data-act="flday" data-n="-1">‹</button><input type="date" value="${FL.day}" data-chg="flday"><button class="btn sm" data-act="flday" data-n="1">›</button>
    <select data-chg="flveh"><option value="">All trucks (day summary)</option>${vs.map(v=>`<option value="${v.id}" ${String(v.id)===String(FL.veh)?"selected":""}>${esc(vname(v))}</option>`).join("")}</select></div>
   <div class="card"><table class="tight"><thead><tr><th>Truck</th><th>Driver(s)</th><th>First moved</th><th>Last moved</th><th>Hours on the road</th><th>Moving time</th><th>Miles</th><th></th></tr></thead><tbody>
   ${(sum||[]).map(r=>`<tr><td><b>${esc(r.number?"#"+r.number:String(r.vehicle_id))}</b>${r.truck?" · "+esc(r.truck):""}</td><td>${esc(r.drivers||"—")}</td><td>${tm(r.first_move)}</td><td>${tm(r.last_move)}</td>
     <td>${h2(hrs(r.first_move,r.last_move))}</td><td>${hm((r.moving_min||0)*60)}</td><td>${r.miles!=null?Math.round(r.miles):"—"}</td><td><button class="btn sm" data-act="flpick" data-id="${r.vehicle_id}">Route</button></td></tr>`).join("")||`<tr><td colspan="8" class="mut">No GPS points for this day.</td></tr>`}
   </tbody></table></div><div id="fltrack" style="margin-top:12px"></div>`;
  if(FL.veh)await drawTrack()}
ACT.flday=el=>{FL.day=dshift(FL.day||today(),Number(el.dataset.n));body().catch(fail)};
CHG.flday=el=>{FL.day=el.value||today();body().catch(fail)};
CHG.flveh=el=>{FL.veh=el.value;if(FL.veh)drawTrack().catch(fail);else{$("#fltrack").innerHTML=""}};
ACT.flpick=el=>{FL.veh=el.dataset.id;const s=$('[data-chg="flveh"]');if(s)s.value=FL.veh;drawTrack().catch(fail)};
/* stops: the truck stood still (under 3 mph) for 5 minutes or more */
function stopsOf(pts){const out=[];let st=null;
  pts.forEach((p,i)=>{const still=Number(p[3]||0)<=3;if(still&&!st)st={i,t:p[0],lat:p[1],lon:p[2],d:p[6]};
    if((!still||i===pts.length-1)&&st){const end=still?p[0]:pts[i-1][0];if(end-st.t>=300)out.push({from:st.t,to:end,lat:st.lat,lon:st.lon,d:st.d,first:st.i===0,last:still&&i===pts.length-1});st=null}});return out}
async function drawTrack(){const host=$("#fltrack");if(!host)return;host.innerHTML='<p class="mut">Loading the route…</p>';
  const pts=FL.track=await M("track",{vehicle_id:FL.veh,day:FL.day}),v=(FL.vs.vehicles||[]).find(x=>String(x.id)===String(FL.veh));
  if(!pts.length){host.innerHTML=`<div class="card mut">No GPS points for ${esc(vname(v))} on ${sdate(FL.day)}.</div>`;return}
  const stops=stopsOf(pts),t=s=>new Date(s*1000).toISOString();
  const span=[pts[0][0],pts[pts.length-1][0]],w=span[1]-span[0]||1;
  /* day timeline: green = moving, gray = standing */
  let bars="",prev=pts[0];for(let i=1;i<pts.length;i++){const p=pts[i],mv=Number(prev[3]||0)>3;bars+=`<i style="display:block;height:100%;width:${((p[0]-prev[0])/w*100).toFixed(3)}%;background:${mv?"#3fba6c":"transparent"}"></i>`;prev=p}
  host.innerHTML=`<div class="fl-wrap"><div><div id="fltmap" class="fl-map" style="height:480px"></div>
     <div class="card" style="margin-top:8px"><b>${esc(vname(v))}</b> · ${sdate(FL.day)} · ${pts.length} GPS points · ${tm(t(span[0]))} to ${tm(t(span[1]))}
      <div class="fl-tl">${bars}</div>
      <input type="range" min="0" max="${pts.length-1}" value="${pts.length-1}" data-chg="flscrub" style="width:100%"><div id="flscrubtxt" class="mut sml"></div></div></div>
    <div class="card fl-list"><div style="padding:10px 12px"><b>Stops</b> <span class="mut sml">(5 minutes or longer)</span></div>
     ${stops.map((s,i)=>`<div class="fl-v" data-act="flstop" data-i="${i}"><b>${tm(t(s.from))} – ${tm(t(s.to))}</b> <span class="mut sml">${hm(s.to-s.from)}</span><small>${esc(s.d||(s.lat.toFixed(4)+", "+s.lon.toFixed(4)))}</small></div>`).join("")||'<p class="mut" style="padding:12px">No stops.</p>'}</div></div>`;
  FL.tstops=stops;
  try{await leaflet()}catch(e){$("#fltmap").innerHTML=`<p class="mut" style="padding:20px">${esc(e.message)}</p>`;return}
  const m=FL.tmap=L.map("fltmap").setView([pts[0][1],pts[0][2]],12);tiles(m);
  const line=L.polyline(pts.map(p=>[p[1],p[2]]),{color:"#2d6cc0",weight:4,opacity:.85}).addTo(m);m.fitBounds(line.getBounds(),{padding:[30,30]});
  stops.forEach(s=>L.circleMarker([s.lat,s.lon],{radius:7,color:"#fff",weight:2,fillColor:"#f0a020",fillOpacity:1}).bindPopup(`<b>Stopped ${hm(s.to-s.from)}</b><br>${tm(t(s.from))} – ${tm(t(s.to))}<br>${esc(s.d||"")}`).addTo(m));
  L.circleMarker([pts[0][1],pts[0][2]],{radius:8,color:"#fff",weight:2,fillColor:"#3fba6c",fillOpacity:1}).bindPopup("Start "+tm(t(pts[0][0]))).addTo(m);
  FL.scrubM=L.circleMarker([pts[pts.length-1][1],pts[pts.length-1][2]],{radius:9,color:"#fff",weight:3,fillColor:"#2d6cc0",fillOpacity:1}).addTo(m);scrubTo(pts.length-1)}
function scrubTo(i){const p=FL.track[i];if(!p)return;if(FL.scrubM)FL.scrubM.setLatLng([p[1],p[2]]);const x=$("#flscrubtxt");
  if(x)x.textContent=`${tm(new Date(p[0]*1000).toISOString())} · ${Math.round(Number(p[3]||0))} mph${p[5]?" · "+p[5]:""}${p[6]?" · "+p[6]:""}${p[7]!=null?" · odometer "+num(p[7]):""}`}
CHG.flscrub=el=>scrubTo(Number(el.value));
document.addEventListener("input",e=>{if(e.target&&e.target.dataset&&e.target.dataset.chg==="flscrub")scrubTo(Number(e.target.value))});
ACT.flstop=el=>{const s=(FL.tstops||[])[Number(el.dataset.i)];if(s&&FL.tmap)FL.tmap.setView([s.lat,s.lon],16)};

/* ---------- Driver Hours (HOS) ---------- */
const HOSK={driving:"dr",on_duty:"on",off_duty:"off",sleeper:"sb",sleeper_berth:"sb",waiting:"wt"};
function durs(r){const o={dr:r.dr,on:r.on,off:r.off,sb:r.sb};const has=Object.values(o).some(x=>x!=null&&x!=="");
  if(has||!r.events)return o;const c={dr:0,on:0,off:0,sb:0};
  (r.events||[]).forEach(e=>{const k=HOSK[String(e.type||"").toLowerCase()];if(!k||!c.hasOwnProperty(k))return;let d=Number(e.dur);if(!d&&e.start&&e.end)d=(new Date(e.end)-new Date(e.start))/1000;c[k]+=d||0});return c}
async function tabHos(b){FL.hto=FL.hto||today();FL.hfrom=FL.hfrom||dshift(FL.hto,-6);
  const rows=await M("hos",{from:FL.hfrom,to:FL.hto}),by={};
  rows.forEach(r=>{const d=durs(r),k=r.driver||"Unknown driver";by[k]=by[k]||{dr:0,on:0,days:0,miles:0,viol:0};by[k].dr+=Number(d.dr||0);by[k].on+=Number(d.on||0)+Number(d.dr||0);by[k].days++;by[k].miles+=Number(r.miles||0);by[k].viol+=Number(r.violations||0)});
  b.innerHTML=`<div class="fl-bar">From <input type="date" value="${FL.hfrom}" data-chg="flhf"> to <input type="date" value="${FL.hto}" data-chg="flht"><span class="mut sml">Hours of service from the drivers' Motive logs.</span></div>
   <div class="card"><h3 style="margin:0 0 8px">Totals per driver</h3><table class="tight"><thead><tr><th>Driver</th><th>Days logged</th><th>Driving</th><th>On duty (incl. driving)</th><th>Miles</th><th>Violations</th></tr></thead><tbody>
    ${Object.entries(by).sort((a,b)=>b[1].on-a[1].on).map(([n,t])=>`<tr><td><b>${esc(n)}</b></td><td>${t.days}</td><td>${hm(t.dr)}</td><td>${hm(t.on)}</td><td>${num(t.miles)}</td><td class="${t.viol?"fl-bad":""}">${t.viol}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No driver logs in these days.</td></tr>'}</tbody></table></div>
   <div class="card" style="margin-top:12px"><h3 style="margin:0 0 8px">Daily logs</h3><table class="tight"><thead><tr><th>Date</th><th>Driver</th><th>Vehicle</th><th>Driving</th><th>On duty</th><th>Off duty</th><th>Sleeper</th><th>Miles</th><th>Violations</th><th>Certified</th><th></th></tr></thead><tbody>
    ${rows.map((r,i)=>{const d=durs(r);return`<tr><td>${sdate(r.date)}</td><td>${esc(r.driver||"—")}</td><td>${esc(r.vehicles||"—")}</td><td>${hm(d.dr)}</td><td>${hm(d.on)}</td><td>${hm(d.off)}</td><td>${hm(d.sb)}</td><td>${num(r.miles)}</td>
      <td class="${r.violations?"fl-bad":""}">${r.violations||0}</td><td>${r.certified===true?'<span class="fl-ok">Yes</span>':r.certified===false?'<span class="fl-warn">No</span>':"—"}</td><td>${(r.events||[]).length?`<button class="btn sm" data-act="flhos" data-i="${i}">Log</button>`:""}</td></tr>`}).join("")||'<tr><td colspan="11" class="mut">No driver logs in these days.</td></tr>'}</tbody></table></div>`;
  FL.hosrows=rows}
CHG.flhf=el=>{FL.hfrom=el.value;body().catch(fail)};CHG.flht=el=>{FL.hto=el.value;body().catch(fail)};
ACT.flhos=el=>{const r=(FL.hosrows||[])[Number(el.dataset.i)];if(!r)return;
  modal(`<h2>${esc(r.driver||"Driver")} · ${sdate(r.date)}</h2><table class="tight"><thead><tr><th>Status</th><th>From</th><th>To</th><th>Length</th><th>Where</th></tr></thead><tbody>
   ${(r.events||[]).map(e=>`<tr><td>${esc(String(e.type||"").replace(/_/g," "))}</td><td>${tm(e.start)}</td><td>${tm(e.end)}</td><td>${hm(e.dur||(e.start&&e.end?(new Date(e.end)-new Date(e.start))/1000:null))}</td><td>${esc(e.loc||"")}</td></tr>`).join("")}</tbody></table>
   <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true)};
if(!ACT.closemodal)ACT.closemodal=()=>closeModal();

/* ---------- Maintenance ---------- */
const KINDS=["Oil change","Tires","Brakes","Annual inspection","DOT inspection","Smog / emissions","Battery","Transmission service","Coolant","Air filter","Liftgate service","Registration renewal","Body repair","Other"];
async function tabMaint(b){const rows=await M("service_list"),vs=FL.vs.vehicles||[],ad=isAdmin(),t0=today();
  /* the latest record of each kind per truck decides what is due next */
  const seen={},due=[];rows.forEach(r=>{const k=(r.vehicle_id||r.truck)+"|"+r.kind;if(seen[k])return;seen[k]=1;if(!r.next_due_on&&!r.next_due_miles)return;
    const v=vs.find(x=>String(x.id)===String(r.vehicle_id)),odo=v&&v.odometer!=null?Number(v.odometer):null;let st="ok",why=[];
    if(r.next_due_on){const days=Math.round((new Date(r.next_due_on)-new Date(t0))/86400000);if(days<0){st="bad";why.push("was due "+sdate(r.next_due_on))}else{if(days<=30)st="warn";why.push("due "+sdate(r.next_due_on))}}
    if(r.next_due_miles&&odo!=null){const left=Number(r.next_due_miles)-odo;if(left<0){st="bad";why.push(num(-left)+" miles past")}else{if(left<=500&&st!=="bad")st="warn";why.push(num(left)+" miles left")}}
    due.push({r,v,st,why})});
  due.sort((a,b)=>({bad:0,warn:1,ok:2}[a.st]-{bad:0,warn:1,ok:2}[b.st]));
  b.innerHTML=`<div class="fl-bar"><button class="btn pri" data-act="flsvc">${ic("plus")}Add service</button><span class="mut sml">Log what was done to each truck and when the next one is due.</span></div>
   ${due.length?`<div class="card" style="margin-bottom:12px"><h3 style="margin:0 0 8px">Coming up</h3><table class="tight"><thead><tr><th>Truck</th><th>Service</th><th>Status</th></tr></thead><tbody>
    ${due.map(d=>`<tr><td>${esc(d.v?vname(d.v):(d.r.truck||"—"))}</td><td>${esc(d.r.kind)}</td><td class="fl-${d.st==="bad"?"bad":d.st==="warn"?"warn":"ok"}">${d.st==="bad"?"Overdue":d.st==="warn"?"Due soon":"OK"} · ${esc(d.why.join(", "))}</td></tr>`).join("")}</tbody></table></div>`:""}
   <div class="card"><h3 style="margin:0 0 8px">Service history</h3><table class="tight"><thead><tr><th>Date</th><th>Truck</th><th>Service</th><th>Odometer</th>${ad?"<th>Cost</th>":""}<th>Shop</th><th>Next due</th><th>Notes</th><th></th></tr></thead><tbody>
    ${rows.map(r=>{const v=vs.find(x=>String(x.id)===String(r.vehicle_id));return`<tr><td>${sdate(r.done_on)}</td><td>${esc(v?vname(v):(r.truck||"—"))}</td><td>${esc(r.kind)}</td><td>${num(r.odometer)}</td>${ad?`<td>${r.cost!=null?money(r.cost):"—"}</td>`:""}
      <td>${esc(r.vendor||"—")}</td><td>${[r.next_due_on?sdate(r.next_due_on):"",r.next_due_miles?num(r.next_due_miles)+" mi":""].filter(Boolean).join(" or ")||"—"}</td><td class="clip">${esc(r.note||"")}</td>
      <td><button class="btn sm" data-act="flsvc" data-id="${r.id}">Edit</button>${ad?` <button class="btn sm" data-act="flsvcdel" data-id="${r.id}">Remove</button>`:""}</td></tr>`}).join("")||'<tr><td colspan="9" class="mut">Nothing logged yet.</td></tr>'}</tbody></table></div>`;
  FL.svc=rows}
ACT.flsvc=el=>{const r=(FL.svc||[]).find(x=>x.id===el.dataset.id)||{},vs=FL.vs.vehicles||[],tr=FL.vs.trucks||[],ad=isAdmin();
  const f=(l,id,v,t)=>`<label style="display:block;margin:8px 0 3px"><b>${l}</b></label><input id="${id}" type="${t||"text"}" value="${esc(v==null?"":v)}" style="width:100%">`;
  const opts=vs.map(v=>`<option value="v:${v.id}" ${String(v.id)===String(r.vehicle_id)?"selected":""}>${esc(vname(v))}</option>`).join("")+tr.filter(t=>!vs.some(v=>v.resource_id===t.id)).map(t=>`<option value="t:${esc(t.name)}" ${!r.vehicle_id&&r.truck===t.name?"selected":""}>${esc(t.name)}</option>`).join("");
  modal(`<h2>${r.id?"Edit service":"Add service"}</h2><label style="display:block;margin:8px 0 3px"><b>Truck</b></label><select id="sv_t" style="width:100%">${opts}</select>
   <label style="display:block;margin:8px 0 3px"><b>What was done</b></label><input id="sv_k" list="sv_kl" value="${esc(r.kind||"")}" style="width:100%"><datalist id="sv_kl">${KINDS.map(k=>`<option value="${esc(k)}">`).join("")}</datalist>
   <div style="display:grid;grid-template-columns:1fr 1fr;gap:0 12px">${f("Date","sv_d",r.done_on||today(),"date")}${f("Odometer","sv_o",r.odometer,"number")}
   ${ad?f("Cost ($)","sv_c",r.cost,"number"):""}${f("Shop / vendor","sv_v",r.vendor)}${f("Next due date","sv_nd",r.next_due_on,"date")}${f("Next due at odometer","sv_nm",r.next_due_miles,"number")}</div>
   <label style="display:block;margin:8px 0 3px"><b>Notes</b></label><textarea id="sv_n" rows="3" style="width:100%">${esc(r.note||"")}</textarea>
   <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button> <button class="btn pri" data-act="flsvcsave" data-id="${esc(r.id||"")}">Save</button></div>`)};
ACT.flsvcsave=async el=>{const t=$("#sv_t").value||"",v=t.startsWith("v:")?t.slice(2):"",veh=(FL.vs.vehicles||[]).find(x=>String(x.id)===v);
  const p={id:el.dataset.id,vehicle_id:v,truck:t.startsWith("t:")?t.slice(2):(veh&&veh.truck)||(veh?"#"+veh.number:""),kind:$("#sv_k").value,done_on:$("#sv_d").value,odometer:$("#sv_o").value,
    vendor:$("#sv_v").value,next_due_on:$("#sv_nd").value,next_due_miles:$("#sv_nm").value,note:$("#sv_n").value};
  if($("#sv_c"))p.cost=$("#sv_c").value;else{const old=(FL.svc||[]).find(x=>x.id===el.dataset.id);if(old&&old.cost!=null)p.cost=String(old.cost)}
  el.disabled=true;try{await M("service_save",p);closeModal();toast("Saved");body()}catch(e){fail(e);el.disabled=false}};
ACT.flsvcdel=async el=>{if(!confirm("Remove this service record?"))return;try{await M("service_remove",{id:el.dataset.id});toast("Removed");body()}catch(e){fail(e)}};

/* ---------- Engine Faults ---------- */
async function tabFaults(b){const rows=await M("faults");
  b.innerHTML=`<div class="card"><table class="tight"><thead><tr><th>Truck</th><th>Code</th><th>What it means</th><th>Status</th><th>First seen</th><th>Last seen</th></tr></thead><tbody>
   ${rows.map(f=>`<tr><td>${esc(f.number?"#"+f.number:"—")}</td><td><b>${esc(f.code_label||f.code||"—")}</b></td><td class="clip" title="${esc(f.description||"")}">${esc(f.description||"—")}</td>
     <td class="${/open|active/i.test(f.status||"open")?"fl-bad":"fl-ok"}">${esc(f.status||"open")}</td><td>${dt(f.first_observed_at)}</td><td>${dt(f.last_observed_at)}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No engine faults in the last 30 days.</td></tr>'}</tbody></table></div>`}

/* ---------- GPS vs Billed Hours (admin) ---------- */
async function tabJobs(b){FL.to=FL.to||today();FL.from=FL.from||dshift(FL.to,-13);
  const d=await M("jobs_gps",{from:FL.from,to:FL.to}),rows=d.jobs||[];let tg=0,tb=0,tc=0;
  const tr=rows.map(r=>{const g=hrs(r.gps_from,r.gps_to),c=hrs(r.clock_in,r.clock_out),bl=r.billed!=null?Number(r.billed)+Number(r.travel||0):null;
    const diff=g!=null&&bl!=null?bl-g:null;if(g!=null&&!(r.shared>1))tg+=g;if(bl!=null)tb+=bl;if(c!=null)tc+=c;
    const note=!r.has_truck?"No truck on the Dispatch board":!r.mapped?"Truck not linked to a Motive vehicle (Vehicles tab)":g==null?"No GPS movement that day":r.shared>1?`Truck did ${r.shared} jobs that day; GPS covers the whole day`:"";
    return`<tr><td>${sdate(r.day)}</td><td><a href="#" data-act="open" data-id="${esc(r.opp)}">${esc(r.job||"")}</a></td><td>${esc(r.customer||"")}</td><td>${esc(r.team||"")}</td><td>${esc(r.trucks||"—")}${r.vehicles?` <span class="mut sml">(#${esc(r.vehicles)})</span>`:""}</td>
     <td>${g!=null?tm(r.gps_from)+" – "+tm(r.gps_to):"—"}</td><td><b>${h2(g)}</b></td><td>${c!=null?h2(c):"—"}</td><td><b>${bl!=null?h2(bl):"—"}</b>${bl==null&&r.est!=null?` <span class="mut sml">est ${h2(r.est)}</span>`:""}</td>
     <td class="${diff==null?"":Math.abs(diff)<=0.5?"fl-ok":diff>0?"fl-warn":"fl-bad"}">${diff==null?"—":(diff>0?"+":"")+h2(diff)}</td><td>${r.miles!=null?Math.round(r.miles):"—"}</td><td class="mut sml">${esc(note)}</td></tr>`}).join("");
  b.innerHTML=`<div class="fl-bar">From <input type="date" value="${FL.from}" data-chg="fljf"> to <input type="date" value="${FL.to}" data-chg="fljt"> <button class="btn sm" data-act="flcsv">Download CSV</button>
    <span class="mut sml">GPS hours run from the first time the truck moved to the last time it moved that day. Billed hours come from the job's final numbers in Accounting.</span></div>
   <div class="card"><table class="tight"><thead><tr><th>Date</th><th>Job</th><th>Customer</th><th>Crew</th><th>Truck</th><th>GPS moving window</th><th>GPS hours</th><th>Crew clock</th><th>Billed hours</th><th>Billed − GPS</th><th>Miles</th><th></th></tr></thead><tbody>
    ${tr||'<tr><td colspan="12" class="mut">No jobs on the Dispatch board in these days.</td></tr>'}
    ${rows.length?`<tr class="fl-sum"><td colspan="6">Totals</td><td>${h2(tg)}</td><td>${h2(tc)}</td><td>${h2(tb)}</td><td></td><td></td><td class="mut sml">Shared-truck days left out of the GPS total</td></tr>`:""}</tbody></table></div>`;
  FL.jobrows=rows}
CHG.fljf=el=>{FL.from=el.value;body().catch(fail)};CHG.fljt=el=>{FL.to=el.value;body().catch(fail)};
ACT.flcsv=()=>{const q=s=>`"${String(s==null?"":s).replace(/"/g,'""')}"`,L2=[["Date","Job","Customer","Crew","Truck","GPS from","GPS to","GPS hours","Crew clock hours","Billed hours","Billed minus GPS","Miles"].map(q).join(",")];
  (FL.jobrows||[]).forEach(r=>{const g=hrs(r.gps_from,r.gps_to),c=hrs(r.clock_in,r.clock_out),bl=r.billed!=null?Number(r.billed)+Number(r.travel||0):null;
    L2.push([r.day,r.job,r.customer,r.team,r.trucks,r.gps_from?tm(r.gps_from):"",r.gps_to?tm(r.gps_to):"",g!=null?h2(g):"",c!=null?h2(c):"",bl!=null?h2(bl):"",g!=null&&bl!=null?h2(bl-g):"",r.miles!=null?Math.round(r.miles):""].map(q).join(","))});
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([L2.join("\n")],{type:"text/csv"}));a.download=`gps-vs-billed-${FL.from}-to-${FL.to}.csv`;a.click()};

/* ---------- #motivesetup: paste the Motive API key (admin) ---------- */
VIEWS.motivesetup=async()=>{let s;try{s=await loadStatus()}catch(e){$("#view").innerHTML=`<div class="card" style="padding:20px;max-width:640px"><p>${esc(e.message)}</p></div>`;return}
  if(!s.admin){$("#view").innerHTML=`<div class="card" style="padding:20px;max-width:640px"><h1 style="margin-top:0">Motive API key</h1><p>Only an admin can set the Motive key.</p></div>`;return}
  const last=(s.log||[])[0];
  $("#view").innerHTML=`<div class="card" style="padding:22px;max-width:680px"><div class="kick">Fleet &amp; GPS</div><h1 style="margin-top:0">Motive API key</h1>
   <p class="mut">In your Motive dashboard, open the admin settings, find <b>API Keys</b>, create a key and copy it. Paste it below and press Save. It is stored privately on the server and is never shown again, here or anywhere in the CRM.</p>
   <label style="display:block;margin:14px 0 4px"><b>API key</b> ${s.key_set?'<span style="color:#2fa35a">✓ saved</span>':""}</label>
   <input id="mt_key" type="password" autocomplete="new-password" placeholder="${s.key_set?"Paste again only to replace it":"Paste the Motive API key"}" style="width:100%">
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:16px">${s.key_set?'<button class="btn" data-act="mtremove">Remove key</button>':""}<button class="btn pri" data-act="mtsave">Save</button></div>
   <div id="mt_res" style="margin-top:16px">${s.key_set?connLine(s):""}</div>
   <p class="mut sml" style="margin-top:16px">After the key is saved the CRM copies Motive every 2 minutes (truck locations), every 15 minutes (GPS history and engine faults) and every hour (driver logs). See it all under <a href="#fleet">Fleet &amp; GPS</a>.</p></div>`};
function connLine(s){const last=(s.log||[])[0];
  if(!last)return`<div class="banner">Waiting for the first update from Motive…</div>`;
  if(!last.ok)return`<div class="banner bad">Last try ${ago(last.at)}: ${esc(friendlyErr(last.message))}</div>`;
  return`<div class="banner ok">Connected. ${s.vehicles} truck${s.vehicles===1?"":"s"} found, last update ${ago(last.at)}. <a href="#fleet">Open Fleet &amp; GPS</a></div>`}
ACT.mtsave=async el=>{const v=($("#mt_key").value||"").trim();if(!v){toast("Paste the key first",true);return}el.disabled=true;
  try{await M("save_key",{key:v});$("#mt_key").value="";toast("Saved");const r=$("#mt_res");if(r)r.innerHTML='<div class="banner">Saved. Checking the key with Motive…</div>';
    const t0=Date.now();for(let i=0;i<24;i++){await new Promise(z=>setTimeout(z,5000));if((location.hash||"").slice(1)!=="motivesetup")return;
      const s=await loadStatus(),last=(s.log||[])[0];if(last&&new Date(last.at).getTime()>t0-5000){const rr=$("#mt_res");if(rr)rr.innerHTML=connLine(s);return}}
    const rr=$("#mt_res");if(rr)rr.innerHTML='<div class="banner">Saved. Motive has not answered yet; the next update runs within 2 minutes.</div>'}
  catch(e){fail(e)}finally{el.disabled=false}};
ACT.mtremove=async el=>{if(!confirm("Remove the Motive key? Fleet & GPS stops updating until a new key is saved."))return;try{await M("remove_key");toast("Removed");route()}catch(e){fail(e)}};
})();
