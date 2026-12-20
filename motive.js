/* ============ Fleet & GPS: Motive inside the CRM.
   Live truck map, vehicles, trips and GPS history, driver hours (HOS), maintenance, engine faults,
   and GPS hours next to billed hours per job (admin only, for payroll).
   Data: the motive-sync Edge Function copies Motive into motive_vehicles / motive_locations / motive_faults /
   motive_hos_logs every few minutes; the CRM reads it through the crm_motive database function.
   #motivesetup is where an admin pastes the Motive API key. The key is stored privately and is never sent back.
   Also live from Motive webhooks (all 21 event types): the motive-webhook Edge Function writes truck positions into
   motive_vehicles / motive_locations / motive_faults and keeps every event in motive_webhook_events; the "events" action
   of crm_motive feeds Safety, Inspections, HOS violations, Geofences, Engine on/off, Devices, Drivers and Forms (WH below).
   This file is owned by the "Moving CRM to match Smart Moving" thread; Dec 20 the "Motive truck tracking" thread made the menu and
   screens match Motive's own app (Live cards, History search, Trips, Drivers with HOS clocks, Safety overview, Idle, IFTA, Geofences,
   Maintenance overview) from motive_records via crm_motive2. ============ */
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
.fl-live{grid-template-columns:300px 1fr}.fl-card{border-left:3px solid #8a94a6;margin:8px;border-radius:6px;border-top:1px solid var(--line);border-right:1px solid var(--line);border-bottom:1px solid var(--line)!important;background:var(--panel)}
.fl-c-mv{border-left-color:#3fba6c}.fl-c-id{border-left-color:#f0a020}.fl-c-st{border-left-color:#c3c8d2;opacity:.8}.fl-crow{display:flex;justify-content:space-between;gap:8px}.fl-cfoot{display:flex;gap:10px;align-items:center;margin-top:8px;padding-top:6px;border-top:1px solid var(--line)}
.fl-tk{color:var(--acc,#2f7de1);font-weight:600;font-size:13px;display:inline-flex;gap:4px;align-items:center}.fl-tk svg{width:15px;height:15px}.fl-stale{text-decoration:underline dotted}
.fl-chip{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11px;font-weight:700;border:1px solid var(--line)}.fl-on{background:#2f7de1;color:#fff;border-color:#2f7de1}.fl-insvc{background:rgba(63,186,108,.15);color:#2b9a55;border-color:transparent}
.fl-tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));background:#23262d;color:#fff;border-radius:8px;overflow:hidden;margin-bottom:12px}.fl-tiles>div{padding:12px 14px;border-right:1px solid rgba(255,255,255,.12)}.fl-tiles small{display:block;font-size:11px;opacity:.75;text-transform:uppercase;letter-spacing:.03em}.fl-tiles b{font-size:20px}
.fl-bars div{display:grid;grid-template-columns:150px 1fr 40px;gap:8px;align-items:center;font-size:13px;margin:6px 0}.fl-bars i{display:block;height:14px;background:#2f4fa0;border-radius:2px}
.fl-ring{width:110px;height:110px;border-radius:50%;display:grid;place-items:center;margin:8px auto;font-size:24px;font-weight:700}.fl-3{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
@media(max-width:900px){.fl-live{grid-template-columns:1fr}.fl-wrap{grid-template-columns:1fr}.fl-map{height:420px}.fl-page{grid-template-columns:1fr}.fl-nav{position:static;display:flex;flex-wrap:wrap}.fl-nav a{border-left:0;border-bottom:3px solid transparent}.fl-nav a.on{border-bottom-color:var(--acc,#2f7de1)}}</style>`;

/* Motive's own left menu, section by section. Built tabs sit under their section; the rest show what will fill in once Motive sends that data. */
const SECS=[
 ["fleet","Fleet View",[["map","Live"],["history","History"],["vehicles","Vehicles"],["drv","Drivers"],["mtrips","Trips"],["geo","Geofences"],["trips","GPS by Day"],["engine","Engine On/Off"]]],
 ["safety","Safety",[["sover","Overview"],["sevents","Events"],["speeding","Speeding"],["cams","Video Requests"]]],
 ["compliance","Compliance",[["hos","Logs"],["hosv","HOS Violations"],["dvir","Inspections (DVIR)"],["ifta","IFTA Mileage"]]],
 ["fuel","Fuel",[["idle","Idle Time"],["ifta","IFTA Summary"],["fuel","Fuel Purchases"]]],
 ["cards","Cards",[["cards","Fuel Card Spend"]]],
 ["maint","Maintenance",[["mover","Overview"],["faults","Fault Codes"],["maint","Services"],["dvir","Inspections"]]],
 ["workforce","Workforce",[["drv","Drivers"],["drivers","Driver Changes"],["timecards","Time Cards"]]],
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
 drivers:["Driver Changes","Drivers and users added or changed in Motive.",["user_upserted%"]],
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
const M2=(action,p)=>restCall("crm_motive2",{action,p:p||{}},true);
async function loadLive(){try{const r=await M2("live");FL.live={};(r||[]).forEach(x=>FL.live[x.vehicle_id]=x)}catch(_){FL.live=FL.live||{}}}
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

VIEWS.fleet=async()=>{stopTimer();await Promise.all([loadStatus(),loadVehicles(),loadLive()]);
  const s=FL.st,vs=FL.vs.vehicles||[],moving=vs.filter(v=>state(v)[0]==="mv").length,faults=vs.reduce((a,v)=>a+Number(v.open_faults||0),0);
  const sec=SECS.find(x=>x[0]===FL.sec)||SECS[0],tabs=sec[2].filter(t=>!t[2]||s.admin).map(t=>[t[0],t[1]]);
  if(!tabs.some(t=>t[0]===FL.tab))FL.tab=tabs[0][0];
  const nav=`<nav class="fl-nav">${SECS.map(x=>`<a data-act="flsec" data-s="${x[0]}" class="${x[0]===sec[0]?"on":""}">${esc(x[1])}${x[2].some(t=>!SOON[t[0]]||WH[t[0]]||NEWT[t[0]])?"":"<small>soon</small>"}</a>`).join("")}</nav>`;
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
  try{await ({map:tabMap,vehicles:tabVehicles,trips:tabTrips,hos:tabHos,maint:tabMaint,faults:tabFaults,jobs:tabJobs,...NEWT}[FL.tab]||(WH[FL.tab]?tabWh:SOON[FL.tab]?tabSoon:tabMap))(b)}
  catch(e){b.innerHTML=`<div class="banner bad">${esc(e.message||String(e))}</div>`}}

/* ---------- Live Map ---------- */
async function tabMap(b){const vs=(FL.vs.vehicles||[]);
  b.innerHTML=`<div class="fl-bar"><input id="fllq" placeholder="Search by driver, vehicle, place" value="${esc(FL.lq||"")}" style="min-width:240px">
     <select data-chg="fllf"><option value="">Status: all</option>${[["mv","Moving"],["id","Idling"],["sp","Stationary"],["st","Stale"]].map(o=>`<option value="${o[0]}" ${FL.lf===o[0]?"selected":""}>${o[1]}</option>`).join("")}</select>
     <span id="flcount" class="mut sml" style="margin-left:auto"></span></div>
   <div class="fl-wrap fl-live"><div class="card fl-list" id="fllist"></div><div id="flmap" class="fl-map"></div></div><p class="mut sml">Updates every minute while this page is open. Green is moving, orange is idling, gray is stationary, faded is stale (no update for a day and a half).</p>`;
  drawList(vs);
  try{await leaflet()}catch(e){$("#flmap").innerHTML=`<p class="mut" style="padding:20px">${esc(e.message)}</p>`;return}
  const m=FL.map=L.map("flmap",{zoomControl:true}).setView([32.68,-117.1],10);tiles(m);FL.layer=L.layerGroup().addTo(m);drawPins(vs,true);
  FL.timer=setInterval(async()=>{if((location.hash||"").slice(1)!=="fleet"||FL.tab!=="map"){stopTimer();return}
    try{await Promise.all([loadVehicles(),loadLive()]);drawList(FL.vs.vehicles||[]);drawPins(FL.vs.vehicles||[],false)}catch(_){}},60000)}
/* Motive's Live cards: street, city, how long in this state, truck number. Stale = no update for a day. */
function liveOf(v){const lv=(FL.live||{})[v.id]||{},sp=Number(v.last_speed||0),last=v.last_located_at?new Date(v.last_located_at):null;
  if(!last||Date.now()-last>36*3600e3)return{k:"st",txt:"Stale",since:last};
  if(sp>3)return{k:"mv",txt:"Moving "+Math.round(sp)+" mph",since:lv.move_start?new Date(lv.move_start):null};
  const t=String(v.last_type||"").toLowerCase();if(t.includes("idle")||t.includes("engine_on")||t.includes("ignition_on"))return{k:"id",txt:"Idling",since:lv.stop_since?new Date(lv.stop_since):null};
  const ss=lv.stop_since?new Date(lv.stop_since):null;return{k:"sp",txt:ss?"Stationary for "+dur(Date.now()-ss):"Stationary",since:ss}}
const dur=ms=>{const m=Math.max(0,Math.round(ms/60000));if(m<60)return m+"m";const h=Math.floor(m/60);if(h<24)return h+"h "+(m%60)+"m";const d=Math.floor(h/24);return d+"d"+(d<3&&h%24?" "+(h%24)+"h":"")};
function cardTime(t){if(!t)return"—";const ms=Date.now()-new Date(t);if(ms<86400e3)return dur(ms);return new Date(t).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric"})}
function addr(v){const d=String(v.last_description||"").trim(),m=d.match(/^(.*?),\s*(.*)$/);return m?[m[1],m[2]]:[d||((v.last_lat!=null)?Number(v.last_lat).toFixed(4)+", "+Number(v.last_lon).toFixed(4):"No location yet"),""]}
function drawList(vs){const l=$("#fllist");if(!l)return;const q=(FL.lq||"").toLowerCase(),f=FL.lf||"";
  const rows=vs.filter(v=>{const st=liveOf(v);if(f&&st.k!==f)return false;if(!q)return true;return [v.number,v.driver_name,v.last_description,v.truck,v.make,v.model].join(" ").toLowerCase().includes(q)});
  const c=$("#flcount");if(c)c.textContent="Showing "+rows.length+" vehicle"+(rows.length===1?"":"s");
  l.innerHTML=rows.length?rows.map(v=>{const st=liveOf(v),[a1,a2]=addr(v);return`<div class="fl-v fl-card fl-c-${st.k}" data-act="flfocus" data-id="${v.id}">
    <div class="fl-crow"><b>${esc(a1)}</b><span class="mut sml">${cardTime(v.last_located_at)}</span></div><small>${esc(a2)}</small>
    <small class="${st.k==="st"?"fl-stale":""}">${esc(st.txt)}${v.driver_name?" · "+esc(v.driver_name):""}</small>
    <div class="fl-cfoot"><span class="fl-tk">${ic("truck")} ${esc(String(v.number||v.id))}</span>${v.truck?`<span class="mut sml">${esc(v.truck)}</span>`:""}${Number(v.open_faults)?`<span class="fl-bad sml">${v.open_faults} fault${v.open_faults>1?"s":""}</span>`:""}</div></div>`}).join("")
   :`<p class="mut" style="padding:14px">${vs.length?"No vehicles match.":"No trucks yet. They appear after the first update from Motive."}</p>`}
CHG.fllf=el=>{FL.lf=el.value;drawList(FL.vs.vehicles||[])};
document.addEventListener("input",e=>{if(e.target&&e.target.id==="fllq"){FL.lq=e.target.value;drawList((FL.vs&&FL.vs.vehicles)||[])}});
function drawPins(vs,fit){if(!FL.map)return;FL.layer.clearLayers();const pts=[];
  vs.filter(v=>v.last_lat!=null&&v.last_lon!=null).forEach(v=>{const L2=liveOf(v),k=L2.k,t=L2.txt,c=k==="mv"?"#3fba6c":k==="id"?"#f0a020":k==="st"?"#c3c8d2":"#8a94a6";
    const icon=L.divIcon({className:"",html:`<div class="fl-pin" style="background:${c}">${esc(String(v.number||"").slice(0,4))}</div>`,iconSize:[26,26],iconAnchor:[13,13]});
    L.marker([v.last_lat,v.last_lon],{icon}).bindPopup(`<b>${esc(vname(v))}</b><br>${esc(t)}${v.driver_name?"<br>Driver: "+esc(v.driver_name):""}<br>${esc(v.last_description||"")}<br><small>${dt(v.last_located_at)}</small>`).addTo(FL.layer);pts.push([v.last_lat,v.last_lon])});
  if(fit&&pts.length)FL.map.fitBounds(pts,{padding:[40,40],maxZoom:13})}
ACT.flfocus=el=>{const v=(FL.vs.vehicles||[]).find(x=>String(x.id)===el.dataset.id);if(!v||!FL.map||v.last_lat==null)return;FL.map.setView([v.last_lat,v.last_lon],14);
  FL.layer.eachLayer(l=>{const p=l.getLatLng();if(p.lat===v.last_lat&&p.lng===v.last_lon)l.openPopup()})};

/* ---------- Vehicles ---------- */
async function tabVehicles(b){const vs=FL.vs.vehicles||[],tr=FL.vs.trucks||[],ad=isAdmin();
  b.innerHTML=`<div class="card" style="padding:0"><table class="tight"><thead><tr><th>Vehicle ID / YMM</th><th>Driver</th><th>Location / updated</th><th>Availability</th><th>Defects / faults</th><th>CRM truck</th><th>Odometer</th><th>Engine hours</th><th>Fuel</th><th>VIN / plate</th></tr></thead><tbody>
   ${vs.map(v=>{const[a1,a2]=addr(v);return`<tr><td><b class="fl-tk">${esc(String(v.number||v.id))}</b><br><span class="mut sml">${esc([v.make,v.model].filter(Boolean).join(" ")+(v.year?" "+v.year:"")||"—")}</span></td>
     <td>${esc(v.driver_name||"Unidentified driver")}</td><td>${esc(a1)}${a2?", "+esc(a2):""}<br><span class="mut sml">${dt(v.last_located_at)}</span></td>
     <td><span class="fl-chip ${String(v.status||"active")==="active"?"fl-insvc":""}">${String(v.status||"active")==="active"?"In service":esc(v.status)}</span></td>
     <td>${Number(v.open_faults)?`<a data-act="flgo" data-s="maint" data-t="faults" class="fl-bad">${v.open_faults} fault${v.open_faults>1?"s":""}</a>`:'<span class="mut">—</span>'}</td>
     <td>${ad?`<select data-chg="flmap" data-id="${v.id}" style="width:auto"><option value="">Not linked</option>${tr.map(t=>`<option value="${esc(t.id)}" ${t.id===v.resource_id?"selected":""}>${esc(t.name)}</option>`).join("")}</select>`:esc(v.truck||"—")}</td>
     <td>${num(v.odometer)}</td><td>${num(v.engine_hours)}</td><td>${v.fuel_pct!=null?Math.round(v.fuel_pct)+"%":"—"}</td><td class="sml">${esc(v.vin||"—")}<br>${esc(v.plate||"")}</td></tr>`}).join("")||`<tr><td colspan="10" class="mut">No trucks yet.</td></tr>`}
   </tbody></table></div><p class="mut sml">Showing ${vs.length} of ${vs.length}.${ad?" Link each Motive vehicle to its truck in Dispatch; GPS vs Billed Hours uses this link to find which truck did which job.":""}</p>`}
ACT.flgo=el=>{FL.sec=el.dataset.s;FL.tab=el.dataset.t;stopTimer();VIEWS.fleet().catch(fail)};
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

/* ============ Screens that copy Motive's own app (data from motive_records via crm_motive2; motive-sync mode=extra every 30 min) ============ */
const mi=n=>n==null||isNaN(n)?"—":(Math.round(Number(n)*10)/10).toLocaleString("en-US",{maximumFractionDigits:1});
const mph=k=>k==null||isNaN(k)?"—":Math.round(Number(k)*0.621371);
const nice=t=>String(t||"").replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
function range(key,days){FL[key+"to"]=FL[key+"to"]||today();FL[key+"from"]=FL[key+"from"]||dshift(FL[key+"to"],-(days-1));
  return`From <input type="date" value="${FL[key+"from"]}" data-chg="flrg" data-k="${key}from"> to <input type="date" value="${FL[key+"to"]}" data-chg="flrg" data-k="${key}to">`}
CHG.flrg=el=>{FL[el.dataset.k]=el.value;body().catch(fail)};
function vSel(){const vs=FL.vs.vehicles||[];return`<select data-chg="flmv"><option value="">Vehicle: all</option>${vs.map(v=>`<option value="${v.id}" ${String(FL.mv||"")===String(v.id)?"selected":""}>${esc(String(v.number||v.id))}</option>`).join("")}</select>`}
CHG.flmv=el=>{FL.mv=el.value;body().catch(fail)};

/* Trips: Motive's Fleet View > Trips list */
async function tabMTrips(b){const head=range("tr",8);
  const rows=FL.trows=await M2("trips",{from:FL.trfrom,to:FL.trto,vehicle_id:FL.mv||""});
  const tot=rows.reduce((a,r)=>a+Number(r.miles||0),0),secs=rows.reduce((a,r)=>a+Number(r.dur||0),0);
  b.innerHTML=`<div class="fl-bar">${head}${vSel()}<span class="mut sml" style="margin-left:auto">${rows.length} trips · ${mi(tot)} mi · ${hm(secs)} driving</span></div>
   <div class="card" style="padding:0"><table class="tight"><thead><tr><th>Origin (PST)</th><th>Destination (PST)</th><th>Dist (mi) / duration</th><th>Vehicle ID / mode</th><th>Driver</th><th>Notes</th><th></th></tr></thead><tbody>
   ${rows.map((r,i)=>`<tr><td><b>${dt(r.start)}</b><br><span class="mut sml clip">${esc(r.origin||"—")}</span></td><td><b>${dt(r.end)}</b><br><span class="mut sml clip">${esc(r.destination||"—")}</span></td>
     <td><b>${mi(r.miles)}</b><br><span class="mut sml">${hm(r.dur)}</span></td><td><b class="fl-tk">${esc(r.number||"—")}</b><br><span class="mut sml">${r.type==="driving"?"Regulated":esc(nice(r.type))}</span></td>
     <td>${r.driver?esc(r.driver):'<span class="fl-warn">Unidentified driver</span>'}</td><td class="sml">${esc(r.notes||"")}</td><td><button class="btn sm" data-act="fltrip" data-i="${i}">Map</button></td></tr>`).join("")
     ||`<tr><td colspan="7" class="mut" style="text-align:center;padding:22px">No trips in these days.</td></tr>`}</tbody></table></div>`}
ACT.fltrip=async el=>{const r=(FL.trows||[])[Number(el.dataset.i)];if(!r)return;
  modal(`<h2>Truck ${esc(r.number||"")} · ${dt(r.start)} to ${tm(r.end)}</h2><p class="mut">${esc(r.origin||"")} → ${esc(r.destination||"")} · ${mi(r.miles)} mi · ${hm(r.dur)}</p><div id="fltripmap" class="fl-map" style="height:420px"></div>
   <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true);
  try{const [pts]=await Promise.all([M2("trip_track",{vehicle_id:r.vehicle_id,start:r.start,end:r.end}),leaflet()]);const host=$("#fltripmap");if(!host)return;
    const m=L.map(host);tiles(m);const ll=pts.map(p=>[p[1],p[2]]);if(r.olat!=null)ll.unshift([r.olat,r.olon]);if(r.dlat!=null)ll.push([r.dlat,r.dlon]);
    if(!ll.length){host.innerHTML='<p class="mut" style="padding:20px">No GPS points for this trip.</p>';return}
    const line=L.polyline(ll,{color:"#2d6cc0",weight:4}).addTo(m);m.fitBounds(line.getBounds(),{padding:[30,30]});
    L.circleMarker(ll[0],{radius:8,color:"#fff",weight:2,fillColor:"#3fba6c",fillOpacity:1}).bindPopup("Start "+tm(r.start)).addTo(m);
    L.circleMarker(ll[ll.length-1],{radius:8,color:"#fff",weight:2,fillColor:"#d9534f",fillOpacity:1}).bindPopup("End "+tm(r.end)).addTo(m);
    if(pts.length<3)host.insertAdjacentHTML("afterend",'<p class="mut sml">Only the start and end are shown; Motive keeps the detailed GPS trail for the last two days here.</p>')}
  catch(e){fail(e)}};

/* History: Motive's "who was near this place" search. Click the map to drop the point. */
async function tabHistory(b){FL.hday=FL.hday||today();
  b.innerHTML=`<div class="fl-bar">Within <select id="flhr">${[0.1,0.25,0.5,1,2,5].map(n=>`<option value="${n}" ${Number(FL.hr||0.25)===n?"selected":""}>${n} miles</option>`).join("")}</select>
    on <input type="date" id="flhd" value="${FL.hday}"> from <input type="time" id="flhf" value="${FL.hf||"00:00"}"> to <input type="time" id="flht" value="${FL.ht||"23:59"}">
    <button class="btn pri" data-act="flnear">Search</button><span class="mut sml">Click the map to pick the place (yard, customer address, storage).</span></div>
   <div class="fl-wrap"><div id="flhmap" class="fl-map"></div><div class="card fl-list" id="flhres"><p class="mut" style="padding:14px">Pick a place on the map, then Search.</p></div></div>`;
  try{await leaflet()}catch(e){$("#flhmap").innerHTML=`<p class="mut" style="padding:20px">${esc(e.message)}</p>`;return}
  const m=FL.hmap=L.map("flhmap").setView(FL.hpt||[32.6655,-117.1119],FL.hpt?14:11);tiles(m);FL.hlayer=L.layerGroup().addTo(m);
  const put=()=>{FL.hlayer.clearLayers();if(!FL.hpt)return;L.marker(FL.hpt).addTo(FL.hlayer);L.circle(FL.hpt,{radius:Number($("#flhr").value||0.25)*1609.34,color:"#2f7de1",weight:1,fillOpacity:.1}).addTo(FL.hlayer)};
  m.on("click",e=>{FL.hpt=[e.latlng.lat,e.latlng.lng];put()});$("#flhr").onchange=put;put()}
ACT.flnear=async()=>{if(!FL.hpt){toast("Click the map to pick the place first",true);return}
  FL.hr=Number($("#flhr").value);FL.hday=$("#flhd").value||today();FL.hf=$("#flhf").value||"00:00";FL.ht=$("#flht").value||"23:59";
  const z=d=>{const x=new Date(d+"T12:00:00Z"),u=new Date(x.toLocaleString("en-US",{timeZone:"America/Los_Angeles"}));const off=Math.round((x-u)/3600000);return(off>=0?"-":"+")+String(Math.abs(off)).padStart(2,"0")+":00"};
  const tz=z(FL.hday),host=$("#flhres");host.innerHTML='<p class="mut" style="padding:14px">Searching…</p>';
  try{const rows=await M2("near",{lat:FL.hpt[0],lon:FL.hpt[1],mi:FL.hr,from_ts:FL.hday+"T"+FL.hf+":00"+tz,to_ts:FL.hday+"T"+FL.ht+":59"+tz});
    host.innerHTML=`<div style="padding:10px 12px"><b>${rows.length} vehicle${rows.length===1?"":"s"}</b> <span class="mut sml">within ${FL.hr} mi</span></div>`+
     (rows.map(r=>`<div class="fl-v"><b class="fl-tk">${ic("truck")} ${esc(r.number||String(r.vehicle_id))}</b><small>First there ${tm(r.first)} · last ${tm(r.last)}</small><small>Closest ${r.closest_mi} mi${r.driver?" · "+esc(r.driver):""}</small></div>`).join("")||'<p class="mut" style="padding:12px">No trucks were there in that time.</p>')}
  catch(e){host.innerHTML=`<p class="fl-bad" style="padding:12px">${esc(e.message)}</p>`}};

/* Drivers: Motive's Fleet View > Drivers (duty status + HOS clocks) */
async function tabDrv(b){const rows=await M2("drivers");
  const clk=s=>s==null?"—":`<span class="${Number(s)<=0?"fl-bad":""}">${hm(s)}</span>`;
  const wk=r=>{const a=(r.recap&&r.recap.on_duty_duration)||[],d=(r.recap&&r.recap.driving_duration)||[],t0=today();let td=0,w=0;
    a.concat(d).forEach(x=>{w+=Number(x.duration||0);if(x.date===t0)td+=Number(x.duration||0)});return[td,w]};
  b.innerHTML=`<div class="card" style="padding:0"><table class="tight"><thead><tr><th></th><th>Driver name / ID</th><th>Vehicle ID</th><th>Last trip ended</th><th>Break</th><th>Drive</th><th>Shift</th><th>Cycle</th><th>Hrs today</th><th>Hrs this wk</th></tr></thead><tbody>
   ${rows.map(r=>{const c=r.clocks||{},[td,w]=wk(r),on=/on_duty|driving/.test(String(r.duty||""));return`<tr><td><span class="fl-chip ${on?"fl-on":""}">${on?"ON":String(r.duty||"").includes("driving")?"D":"OFF"}</span></td>
     <td><b>${esc(r.name||"—")}</b><br><span class="mut sml">${esc(r.company_id||"")}</span></td><td>${esc(r.vehicle||(r.last_trip&&r.last_trip.number)||"—")}</td>
     <td>${r.last_trip?esc(r.last_trip.where||"")+`<br><span class="mut sml">${dt(r.last_trip.at)}</span>`:"—"}</td>
     <td>${clk(c.break)}</td><td>${clk(c.drive)}</td><td>${clk(c.shift)}</td><td>${clk(c.cycle)}</td><td>${hm(td)}</td><td>${hm(w)}</td></tr>`}).join("")||'<tr><td colspan="10" class="mut">No drivers copied from Motive yet.</td></tr>'}
   </tbody></table></div><p class="mut sml">Time left on each hours-of-service clock, from Motive. Red means none left. Phones and license numbers stay in Motive.</p>`}

/* Safety: Motive's Overview, Events and Speeding */
const STY={hard_brake:"Hard braking",hard_accel:"Hard acceleration",hard_corner:"Hard cornering",crash:"Collision",close_following:"Close following",stop_sign_violation:"Stop sign violation",speeding:"Speeding",cell_phone:"Phone use",seat_belt_violation:"Seat belt"};
async function tabSafetyOver(b){const d=FL.sdata=await M2("safety",{});
  const ev=d.events||[],sp=d.speeding||[],n=ev.length+sp.length,per=d.miles?(n/(d.miles/1000)):0,by={};
  ev.forEach(e=>{const k=STY[e.type]||nice(e.type);by[k]=(by[k]||0)+1});if(sp.length)by.Speeding=(by.Speeding||0)+sp.length;
  const mx=Math.max(1,...Object.values(by)),wk=d.weekly||[],wmx=Math.max(1,...wk.map(w=>w.n));
  b.innerHTML=`<div class="fl-tiles"><div><small>Period</small><b style="font-size:14px">${sdate(d.from)} – ${sdate(d.to)}</b></div><div><small>Distance driven (mi)</small><b>${num(d.miles)}</b></div>
    <div><small>Events</small><b>${n}</b></div><div><small>Events / 1K mi</small><b>${per.toFixed(1)}</b></div><div><small>Speeding</small><b>${sp.length}</b></div><div><small>Collisions</small><b>${ev.filter(e=>e.type==="crash").length}</b></div></div>
   <div class="fl-3"><div class="card"><h3 style="margin:0 0 8px">Safety factors</h3><p class="mut sml" style="margin:0 0 8px">What drove events in the last 4 weeks.</p>
     <div class="fl-bars">${Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div><span>${esc(k)}</span><i style="width:${(v/mx*100).toFixed(0)}%"></i><b>${v}</b></div>`).join("")||'<p class="mut">No events. Nice.</p>'}</div></div>
    <div class="card"><h3 style="margin:0 0 8px">Events per week</h3><div style="display:flex;align-items:flex-end;gap:6px;height:130px">${wk.map(w=>`<div title="${sdate(w.wk)}: ${w.n}" style="flex:1;background:#2f7de1;height:${(w.n/wmx*100).toFixed(0)}%;min-height:3px;border-radius:2px"></div>`).join("")||'<p class="mut">No events in 12 weeks.</p>'}</div><p class="mut sml">Last 12 weeks, harsh-driving events.</p></div></div>
   <p class="mut sml">Motive's own safety score (it showed 80 on Dec 19) is worked out inside Motive and isn't sent through its API, so this page shows the events behind it.</p>`}
async function tabSafetyEv(b){const d=await M2("safety",{from:dshift(today(),-89)}),ev=d.events||[];
  b.innerHTML=`<div class="card" style="padding:0"><table class="tight"><thead><tr><th>When</th><th>Event</th><th>Vehicle</th><th>Driver</th><th>Where</th><th>Speed</th><th>Intensity</th></tr></thead><tbody>
   ${ev.map(e=>`<tr><td>${dt(e.at)}</td><td><b>${esc(STY[e.type]||nice(e.type))}</b></td><td>${esc(e.number||"—")}</td><td>${esc(e.driver||"Unidentified driver")}</td><td>${esc(e.where||"—")}</td>
     <td>${e.start_speed!=null?mph(e.start_speed)+" → "+mph(e.end_speed)+" mph":"—"}</td><td>${esc(e.intensity||"")}</td></tr>`).join("")||'<tr><td colspan="7" class="mut" style="text-align:center;padding:22px">No safety events in the last 90 days.</td></tr>'}
   </tbody></table></div><p class="mut sml">Last 90 days from Motive. Video clips, when a dash cam saved one, are under Video Requests.</p>`}
async function tabSpeeding(b){const d=await M2("safety",{from:dshift(today(),-89)}),sp=d.speeding||[];
  b.innerHTML=`<div class="card" style="padding:0"><table class="tight"><thead><tr><th>When</th><th>Vehicle</th><th>Top speed</th><th>Posted limit</th><th>Over by</th><th>Where</th></tr></thead><tbody>
   ${sp.map(e=>`<tr><td>${dt(e.at)}</td><td>${esc(e.number||"—")}</td><td><b>${mph(e.max)} mph</b></td><td>${mph(e.limit)} mph</td><td class="fl-bad">${e.max!=null&&e.limit!=null?mph(e.max-e.limit)+" mph":"—"}</td><td>${esc(e.where||"—")}</td></tr>`).join("")
     ||'<tr><td colspan="6" class="mut" style="text-align:center;padding:22px">No speeding in the last 90 days.</td></tr>'}</tbody></table></div><p class="mut sml">From Motive's speeding alerts as they come in.</p>`}

/* Fuel: idle time, IFTA miles by state, fuel purchases */
async function tabIdle(b){const head=range("id",7),d=await M2("idle",{from:FL.idfrom,to:FL.idto}),bt=d.by_truck||[];
  b.innerHTML=`<div class="fl-bar">${head}</div><div class="card" style="padding:0;margin-bottom:12px"><table class="tight"><thead><tr><th>Vehicle</th><th>Idle events</th><th>Idle time</th><th>Driving time</th><th>Idle %</th><th>Miles</th></tr></thead><tbody>
   ${bt.map(r=>{const pc=r.drive_sec?Number(r.idle_sec)/(Number(r.idle_sec)+Number(r.drive_sec))*100:null;return`<tr><td><b class="fl-tk">${esc(r.number||"—")}</b></td><td>${r.events}</td><td>${hm(r.idle_sec)}</td><td>${hm(r.drive_sec)}</td><td class="${pc>20?"fl-bad":pc>10?"fl-warn":""}">${pc==null?"—":pc.toFixed(1)+"%"}</td><td>${mi(r.miles)}</td></tr>`}).join("")
     ||'<tr><td colspan="6" class="mut">No idling in these days.</td></tr>'}</tbody></table></div>
   <div class="card" style="padding:0"><table class="tight"><thead><tr><th>Started</th><th>Ended</th><th>Length</th><th>Vehicle</th><th>Where</th></tr></thead><tbody>
   ${(d.events||[]).map(e=>`<tr><td>${dt(e.at)}</td><td>${tm(e.end)}</td><td>${hm((new Date(e.end)-new Date(e.at))/1000)}</td><td>${esc(e.number||"—")}</td><td>${esc(e.where||"—")}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">No idle events.</td></tr>'}</tbody></table></div>`}
async function tabIfta(b){if(!FL.iffrom){const t=today(),q=Math.floor((Number(t.slice(5,7))-1)/3)*3+1;FL.iffrom=t.slice(0,4)+"-"+String(q).padStart(2,"0")+"-01";FL.ifto=t}
  const head=range("if",90),rows=await M2("ifta",{from:FL.iffrom,to:FL.ifto}),st={};rows.forEach(r=>st[r.state]=(st[r.state]||0)+Number(r.miles||0));
  b.innerHTML=`<div class="fl-bar">${head}<span class="mut sml">Miles driven in each state, for the IFTA filing (Motive keeps the last 30 days here; older quarters are in Motive).</span></div>
   <div class="fl-tiles">${Object.entries(st).map(([k,v])=>`<div><small>${esc(k)}</small><b>${mi(v)} mi</b></div>`).join("")||"<div><small>Total</small><b>0 mi</b></div>"}</div>
   <div class="card" style="padding:0"><table class="tight"><thead><tr><th>Vehicle</th><th>State</th><th>Trips</th><th>Miles</th></tr></thead><tbody>
   ${rows.map(r=>`<tr><td><b class="fl-tk">${esc(r.number||"—")}</b></td><td>${esc(r.state||"—")}</td><td>${r.trips}</td><td>${mi(r.miles)}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No miles in these days.</td></tr>'}</tbody></table></div>`}
async function tabFuel(b){const head=range("fu",30),rows=await M2("fuel",{from:FL.fufrom,to:FL.futo});
  b.innerHTML=`<div class="fl-bar">${head}</div><div class="card" style="padding:0"><table class="tight"><thead><tr><th>When</th><th>Vehicle</th><th>Driver</th><th>Gallons</th><th>Amount</th><th>Vendor</th><th>Where</th></tr></thead><tbody>
   ${rows.map(r=>`<tr><td>${dt(r.at)}</td><td>${esc(r.number||"—")}</td><td>${esc(r.driver||"—")}</td><td>${mi(r.gallons)}</td><td>${r.amount!=null?"$"+Number(r.amount).toFixed(2):"—"}</td><td>${esc(r.vendor||"—")}</td><td>${esc(r.where||"—")}</td></tr>`).join("")
     ||'<tr><td colspan="7" class="mut" style="text-align:center;padding:22px">No fuel purchases entered in Motive for these days. Motive shows purchases added with its Add fuel purchase button or a Motive Card.</td></tr>'}</tbody></table></div>`}

/* Maintenance overview like Motive's: availability, vehicles with defects, vehicles with fault codes */
async function tabMOver(b){const vs=FL.vs.vehicles||[],fl=await M("faults"),open=fl.filter(f=>!/closed|inactive|resolved/i.test(String(f.status||"open")));
  const vf=new Set(open.map(f=>f.vehicle_id)),ins=vs.filter(v=>String(v.status||"active")==="active").length;
  const ring=(n,t,c)=>`<div class="fl-ring" style="border:10px solid ${c}">${n}</div><p class="mut sml" style="text-align:center;margin:0">${t}</p>`;
  b.innerHTML=`<div class="fl-3"><div class="card"><h3 style="margin:0">Availability</h3>${ring(vs.length,"Total vehicles","#3fba6c")}<table class="tight"><tbody><tr><td>In service</td><td>${ins}</td></tr><tr><td>In shop</td><td>0</td></tr><tr><td>Out of service</td><td>${vs.length-ins}</td></tr></tbody></table></div>
    <div class="card"><h3 style="margin:0">Vehicles with defects</h3>${ring(0,"From driver inspections","#c3c8d2")}<p class="mut sml">Drivers aren't filing inspections (DVIR) in Motive yet, so there are no defects to show.</p></div>
    <div class="card"><h3 style="margin:0">Vehicles with fault codes</h3>${ring(vf.size,open.length+" open fault"+(open.length===1?"":"s"),vf.size?"#d9534f":"#c3c8d2")}
     <table class="tight"><tbody>${[...vf].map(id=>{const v=vs.find(x=>x.id===id);return`<tr><td>Truck ${esc(v?String(v.number):String(id))}</td><td>${open.filter(f=>f.vehicle_id===id).length}</td></tr>`}).join("")}</tbody></table>
     <button class="btn sm" data-act="flgo" data-s="maint" data-t="faults">See fault codes</button></div></div>`}

/* Geofences: Motive's geofences on the map, then visits from Motive's alerts */
async function tabGeo(b){const g=await M2("geofences");
  b.innerHTML=`<div class="fl-wrap"><div id="flgmap" class="fl-map" style="height:420px"></div><div class="card fl-list">${g.map(x=>`<div class="fl-v"><b>${esc(x.name||"Geofence")}</b><small>${esc(x.category||"")}</small><small>${esc(x.address||"")}</small></div>`).join("")||'<p class="mut" style="padding:12px">No geofences in Motive.</p>'}</div></div><div id="flgvis" style="margin-top:12px"></div>`;
  const vis=$("#flgvis");const saveTab=FL.tab;FL.tab="geo";await tabWh(vis);FL.tab=saveTab;
  try{await leaflet();const m=L.map("flgmap").setView([32.6655,-117.1119],12);tiles(m);const all=[];
    g.forEach(x=>{if(x.points&&x.points.length){const ll=x.points.map(p=>[p.lat,p.lon]);L.polygon(ll,{color:"#2f7de1",weight:2,fillOpacity:.15}).bindPopup(esc(x.name||"")).addTo(m);all.push(...ll)}
      else if(x.lat!=null){L.circle([x.lat,x.lon],{radius:Number(x.radius||100),color:"#2f7de1"}).bindPopup(esc(x.name||"")).addTo(m);all.push([x.lat,x.lon])}});
    if(all.length)m.fitBounds(all,{padding:[40,40],maxZoom:16})}catch(e){}}

const NEWT={mtrips:tabMTrips,history:tabHistory,drv:tabDrv,sover:tabSafetyOver,sevents:tabSafetyEv,speeding:tabSpeeding,idle:tabIdle,ifta:tabIfta,fuel:tabFuel,mover:tabMOver,geo:tabGeo};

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
