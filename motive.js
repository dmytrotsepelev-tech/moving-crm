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
function evType(e){const p=e.p||{};if(e.action==="engine_toggle_event"&&p.trigger)return"Engine "+String(p.trigger).replace(/_/g," ").replace(/^engine /i,"");return String(p.type||p.event_type||p.status||p.kind||evName(e.action)).replace(/_/g," ")}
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
const state=v=>{const sp=Number(v.last_speed||0);if(sp>3)return["mv","Moving "+Math.round(sp)+" mph"];return idling(v)?["id","Idling"]:["sp","Stopped"]};
/* Motive sends no "idling" status. A running engine keeps sending a speed (0 while the truck stands); once it is off the speed is empty. */
const idling=v=>v.last_speed!=null&&Number(v.last_speed)<=3&&!/engine_stop/.test(String(v.last_type||""))&&!!v.last_located_at&&Date.now()-new Date(v.last_located_at)<10*60e3;

async function loadStatus(){FL.st=await M("status");return FL.st}
async function loadVehicles(){FL.vs=await M("vehicles");vtMerge();return FL.vs}
/* VIN and plate typed in Truck details fill what Motive leaves empty */
function vtMerge(){const t=FL.vt||{};((FL.vs&&FL.vs.vehicles)||[]).forEach(v=>{const x=t[v.id];if(!x)return;if(x.vin)v.vin=x.vin;if(x.plate)v.plate=x.plate+(x.plate_state?" ("+x.plate_state+")":"")})}
const M2=async(action,p)=>{const r=await restCall("crm_motive2",{action,p:p||{}},true);return action==="trips"&&window.FLX&&FLX.trips?FLX.trips(r):r};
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
async function body(){if(FL.vid)return vpBody();const b=$("#flbody");if(!b)return;FL.map=null;FL.tmap=null;
  try{await (MO[FL.tab]||{map:tabMap,vehicles:tabVehicles,trips:tabTrips,hos:tabHos,maint:tabMaint,faults:tabFaults,jobs:tabJobs,...NEWT}[FL.tab]||(WH[FL.tab]?tabWh:SOON[FL.tab]?tabSoon:tabLive))(b)}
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
  if(sp>3&&Date.now()-last>20*60e3)return{k:"sp",txt:"Lost signal while driving "+dur(Date.now()-last)+" ago",since:last};
  if(sp>3)return{k:"mv",txt:"Moving "+Math.round(sp)+" mph",since:lv.move_start?new Date(lv.move_start):null};
  const ss=lv.stop_since?new Date(lv.stop_since):null;if(idling(v)&&(!ss||Date.now()-ss>=3*60e3))return{k:"id",txt:ss?"Idling for "+dur(Date.now()-ss):"Idling",since:ss};
  return{k:"sp",txt:ss?"Stationary for "+dur(Date.now()-ss):"Stationary",since:ss}}
const dur=ms=>{const m=Math.max(0,Math.round(ms/60000));if(m<60)return m+"m";const h=Math.floor(m/60);if(h<24)return h+"h "+(m%60)+"m";const d=Math.floor(h/24);return d+"d"+(d<3&&h%24?" "+(h%24)+"h":"")};
function cardTime(t){if(!t)return"—";const ms=Date.now()-new Date(t);if(ms<86400e3)return dur(ms);return new Date(t).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric"})}
/* Motive shows the street; its API only sends the city, so the street comes from OpenStreetMap's address lookup (cached per spot, one lookup a second) */
const GEO=(()=>{try{return JSON.parse(localStorage.getItem("flgeo")||"{}")}catch(_){return{}}})();let geoQ=[],geoBusy=false;
const gk=v=>Number(v.last_lat).toFixed(4)+","+Number(v.last_lon).toFixed(4);
function geoNeed(vs){vs.forEach(v=>{if(v.last_lat==null)return;const k=gk(v);if(GEO[k]===undefined&&!geoQ.includes(k))geoQ.push(k)});if(!geoBusy&&geoQ.length)geoRun()}
async function geoRun(){geoBusy=true;while(geoQ.length){const k=geoQ.shift(),[la,lo]=k.split(",");
  try{const r=await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&lat=${la}&lon=${lo}`,{headers:{Accept:"application/json"}});const j=await r.json(),a=j.address||{};
    GEO[k]=a.road?[(a.house_number?a.house_number+" ":"")+a.road,[a.city||a.town||a.village||a.suburb,a.state==="California"?"CA":a.state].filter(Boolean).join(", ")]:null}catch(_){GEO[k]=null}
  try{localStorage.setItem("flgeo",JSON.stringify(GEO))}catch(_){}
  await new Promise(ok=>setTimeout(ok,1100))}
  geoBusy=false;const l=$("#fllist");if(!l)return;if(l.closest(".mo")){if(!FL.lsel&&FL.lrows)l.innerHTML=FL.lrows.map(liveCard).join("")}else drawList((FL.vs&&FL.vs.vehicles)||[])}
const ABBR=[[/\bAvenue\b/g,"Ave"],[/\bStreet\b/g,"St"],[/\bBoulevard\b/g,"Blvd"],[/\bDrive\b/g,"Dr"],[/\bRoad\b/g,"Rd"],[/\bHighway\b/g,"Hwy"],[/\bLane\b/g,"Ln"],[/\bPlace\b/g,"Pl"],[/\bCourt\b/g,"Ct"],[/\bParkway\b/g,"Pkwy"],[/^(\d+ )?West /,"$1W "],[/^(\d+ )?East /,"$1E "],[/^(\d+ )?North /,"$1N "],[/^(\d+ )?South /,"$1S "]];
const abbr=t=>ABBR.reduce((x,[r,w])=>x.replace(r,w),String(t||""));
function addr(v){if(v.last_lat!=null){const g=GEO[gk(v)];if(g)return[abbr(g[0]),g[1]]}
  const d=String(v.last_description||"").trim(),m=d.match(/^(.*?),\s*(.*)$/);return m?[m[1],m[2]]:[d||((v.last_lat!=null)?Number(v.last_lat).toFixed(4)+", "+Number(v.last_lon).toFixed(4):"No location yet"),""]}
function drawList(vs){const l=$("#fllist");if(!l)return;geoNeed(vs);const q=(FL.lq||"").toLowerCase(),f=FL.lf||"";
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

/* ---------- Engine Faults ---------- */
async function tabFaults(b){const rows=await M("faults");
  b.innerHTML=`<div class="card"><table class="tight"><thead><tr><th>Truck</th><th>Code</th><th>What it means</th><th>Status</th><th>First seen</th><th>Last seen</th></tr></thead><tbody>
   ${rows.map(f=>`<tr><td>${esc(f.number?"#"+f.number:"—")}</td><td><b>${esc(f.code_label||f.code||"—")}</b></td><td class="clip" title="${esc(f.description||"")}">${esc(f.description||"—")}</td>
     <td class="${/open|active/i.test(f.status||"open")?"fl-bad":"fl-ok"}">${esc(f.status||"open")}</td><td>${dt(f.first_observed_at)}</td><td>${dt(f.last_observed_at)}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No engine faults in the last 30 days.</td></tr>'}</tbody></table></div>`}

/* ---------- GPS vs Billed Hours (admin) ---------- */
/* one truck on two jobs, or one job on two days: the two numbers are not about the same hours, so no difference is shown */const jobDiff=(r,g,bl)=>g!=null&&bl!=null&&!(r.shared>1)&&!(r.days>1)?bl-g:null;
async function tabJobs(b){FL.to=FL.to||today();FL.from=FL.from||dshift(FL.to,-13);
  const d=await M("jobs_gps",{from:FL.from,to:FL.to}),rows=d.jobs||[],days={},seen={};rows.forEach(r=>{const k=r.opp||r.job;days[k]=(days[k]||0)+1});rows.forEach(r=>{const k=r.opp||r.job;r.days=days[k];r.again=!!seen[k];seen[k]=1});let tg=0,tb=0,tc=0;
  const tr=rows.map(r=>{const g=hrs(r.gps_from,r.gps_to),c=hrs(r.clock_in,r.clock_out),bl=r.billed!=null?Number(r.billed)+Number(r.travel||0):null;
    const diff=jobDiff(r,g,bl);if(g!=null&&!(r.shared>1))tg+=g;if(bl!=null&&!r.again)tb+=bl;if(c!=null)tc+=c;
    const note=!r.has_truck?"No truck on the Dispatch board":!r.mapped?"Truck not linked to a Motive vehicle (Vehicles tab)":g==null?"No GPS movement that day":r.shared>1?`Truck did ${r.shared} jobs that day; GPS covers the whole day`:r.days>1?`Job runs over ${r.days} days; the billed hours are for the whole job and count once`:"";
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
    L2.push([r.day,r.job,r.customer,r.team,r.trucks,r.gps_from?tm(r.gps_from):"",r.gps_to?tm(r.gps_to):"",g!=null?h2(g):"",c!=null?h2(c):"",bl!=null?h2(bl):"",jobDiff(r,g,bl)!=null?h2(jobDiff(r,g,bl)):"",r.miles!=null?Math.round(r.miles):""].map(q).join(","))});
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
   <p style="margin:10px 0 0;font-size:13.5px"><b>Driver:</b> ${r.driver?esc(r.driver):"nobody marked"}${r.notes?` · <b>Note:</b> ${esc(r.notes)}`:""}</p>
   <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">${ACT.fxtd?`<button class="btn" data-act="fxtd" data-i="${esc(el.dataset.i)}">${r.driver?"Change driver":"Set driver"}</button>`:""}<button class="btn" data-act="closemodal">Close</button></div>`,true);
  try{const [pts]=await Promise.all([M2("trip_track",{vehicle_id:r.vehicle_id,start:r.start,end:r.end}),leaflet()]);const host=$("#fltripmap");if(!host)return;
    const m=L.map(host);tiles(m);const ll=hclean(pts).map(p=>[p[1],p[2]]);const okp=(a,b)=>a!=null&&b!=null&&Math.abs(a)>1&&Math.abs(b)>1;if(okp(r.olat,r.olon))ll.unshift([r.olat,r.olon]);if(okp(r.dlat,r.dlon))ll.push([r.dlat,r.dlon]);
    if(!ll.length){host.innerHTML='<p class="mut" style="padding:20px">No GPS points for this trip.</p>';return}
    const line=L.polyline(ll,{color:"#2d6cc0",weight:4}).addTo(m);m.fitBounds(line.getBounds(),{padding:[30,30]});
    L.circleMarker(ll[0],{radius:8,color:"#fff",weight:2,fillColor:"#3fba6c",fillOpacity:1}).bindPopup("Start "+tm(r.start)).addTo(m);
    L.circleMarker(ll[ll.length-1],{radius:8,color:"#fff",weight:2,fillColor:"#d9534f",fillOpacity:1}).bindPopup("End "+tm(r.end)).addTo(m);
    if(pts.length<3)host.insertAdjacentHTML("afterend",'<p class="mut sml">No GPS points are stored for this trip, so only the start and the end are shown.</p>')}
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

/* ============================================================================================================
   MOTIVE LOOK (Dec 20, thread "Motive truck tracking in the CRM"): the whole Fleet & GPS page laid out like
   Motive's own app: black section menu, "<Section>  All groups" header with the section's buttons, tabs with a
   blue underline, filter pills, Motive's table columns, "Showing N of N" footers, summary bars, rings and the
   Action center rail. Data: crm_motive (vehicles, faults, track, service log), crm_motive2 (trips, drivers,
   live, near) and crm_motive_rec (raw Motive records copied by motive-sync mode=extra every 30 min).
   Buttons that would change something inside Motive (Create geofence, Add fuel purchase, Request video...)
   open that page of Motive in a new tab instead; the CRM never writes to Motive.
   ============================================================================================================ */
const MO_URL="https://app.gomotive.com/en-US/#/";
const MOI={bell:'<path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 21h4"/>',search:'<circle cx="11" cy="11" r="6"/><path d="M20 20l-4-4"/>',fleet:'<path d="M12 21s-6-5.6-6-11a6 6 0 1112 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>',
 safety:'<path d="M12 3l7 3v5c0 5-3.4 8.4-7 10-3.6-1.6-7-5-7-10V6z"/><path d="M9 12l2 2 4-4"/>',compliance:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 15l3-3 2 2 3-4"/>',
 fuel:'<path d="M5 20V5a1 1 0 011-1h7a1 1 0 011 1v15M4 20h11M14 9h2l2 2v6a1.5 1.5 0 003 0V9l-3-3"/><path d="M7 8h5"/>',cards:'<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18"/>',
 maint:'<path d="M14.7 6.3a4 4 0 00-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 005.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',workforce:'<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/>',
 dispatch:'<path d="M12 3l8 4v6c0 4-3.5 7-8 8-4.5-1-8-4-8-8V7z"/><path d="M9 12h6M12 9v6"/>',perf:'<path d="M4 18a8 8 0 1116 0"/><path d="M12 18l4-6"/>',
 messages:'<rect x="3" y="5" width="13" height="10" rx="2"/><path d="M8 19h10a2 2 0 002-2V9"/>',documents:'<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
 analytics:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',devices:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M10 18h4"/>',crm:'<path d="M4 6h16M4 12h16M4 18h10"/>',
 truck:'<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7" cy="17.5" r="1.6"/><circle cx="17" cy="17.5" r="1.6"/>',cal:'<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
 clock:'<circle cx="12" cy="12" r="8"/><path d="M12 8v4l3 2"/>',chev:'<path d="M7 10l5 5 5-5"/>',left:'<path d="M14 6l-6 6 6 6"/>',right:'<path d="M10 6l6 6-6 6"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',
 ext:'<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',sort:'<path d="M8 5v14M8 19l-3-3M8 19l3-3M16 19V5M16 5l-3 3M16 5l3 3"/>',dots:'<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
 check:'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',play:'<path d="M8 5l11 7-11 7z"/>',pause:'<path d="M8 5v14M16 5v14"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3"/>',
 empty:'<rect x="4" y="5" width="16" height="14" rx="2"/><path d="M4 10h16M9 14h6"/>',plus:'<path d="M12 5v14M5 12h14"/>',filter:'<path d="M4 6h16M7 12h10M10 18h4"/>',cam:'<rect x="3" y="7" width="13" height="10" rx="2"/><path d="M16 11l5-3v8l-5-3"/>'};
const moI=(n,c)=>`<svg class="mi ${c||""}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${MOI[n]||""}</svg>`;
const MOCSS=`<style id="mocss">
:where(.mo) svg.mi{width:16px;height:16px;flex:none}.mo{--mb:#1b6fd8;--ml:#e6e8eb;--mt:#16181d;--mm:#6b7280;display:grid;grid-template-columns:200px 1fr;min-height:calc(100vh - 60px);background:#fff;color:var(--mt);font:14px/1.4 Inter,"Segoe UI",Roboto,Arial,sans-serif;margin:-18px -22px -40px;border-top:1px solid var(--ml)}
.mo *{box-sizing:border-box}.mo a{color:inherit}
.mo-nav{background:#000;color:#e5e5e5;display:flex;flex-direction:column;padding:10px 0;position:sticky;top:0;max-height:100vh;overflow:auto}
.mo-brand{font:800 17px/1 Inter,Arial;color:#fff;padding:6px 18px 14px;letter-spacing:-.2px}.mo-brand small{display:block;font:500 10px/1.6 Inter,Arial;color:#9ca3af;letter-spacing:.04em;text-transform:uppercase}
.mo-ni{display:flex;align-items:center;gap:10px;padding:7px 18px;cursor:pointer;font-size:13.5px;border-left:3px solid transparent;color:#e5e5e5;text-decoration:none}.mo-ni svg{width:17px;height:17px;flex:none}
.mo-ni:hover{background:#1c1c1c}.mo-ni.on{color:#5aa2ff;border-left-color:#2f86ff;background:#111}.mo-sep{height:1px;background:#2b2b2b;margin:10px 16px}
.mo-navfoot{margin-top:auto;padding:12px 18px 4px;font-size:11px;color:#8b8f97;line-height:1.5}.mo-navfoot a{color:#9ec5ff;cursor:pointer}
.mo-srch{margin:0 12px 6px;position:relative}.mo-srch input{width:100%;background:#151515;border:1px solid #2e2e2e;color:#eee;border-radius:6px;padding:6px 8px 6px 28px;font-size:13px}.mo-srch svg{position:absolute;left:8px;top:7px;width:15px;height:15px;color:#9ca3af}
.mo-srchres{position:absolute;left:0;right:0;top:34px;background:#fff;color:#111;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.3);z-index:50;max-height:320px;overflow:auto}.mo-srchres div{padding:8px 10px;cursor:pointer;font-size:13px;border-bottom:1px solid #eee}.mo-srchres div:hover{background:#f3f6fb}
.mo-main{min-width:0;display:flex;flex-direction:column;background:#fff}
.mo-head{display:flex;align-items:center;gap:12px;padding:14px 26px 0}.mo-title{display:flex;align-items:baseline;gap:12px;flex:1;min-width:0}.mo-title b{font-size:18px;font-weight:650}
.mo-crumb{font-size:18px;color:var(--mm)}.mo-crumb a{cursor:pointer}.mo-crumb a:hover{color:var(--mt)}.mo-crumb b{color:var(--mt)}
.mo-grp{color:#4b5563;font-size:16px;display:inline-flex;align-items:center;gap:4px}.mo-grp svg{width:15px;height:15px}
.mo-hb{display:inline-flex;align-items:center;gap:6px;height:32px;padding:0 12px;border:1px solid #cfd3d9;border-radius:6px;background:#fff;color:var(--mt);font:600 13px Inter,Arial;cursor:pointer;text-decoration:none;white-space:nowrap}
.mo-hb:hover{background:#f6f7f9}.mo-hb svg{width:14px;height:14px}.mo-hb.pri{background:var(--mb);border-color:var(--mb);color:#fff}.mo-hb.icon{width:32px;padding:0;justify-content:center}.mo-hb[disabled]{opacity:.5;cursor:default}
.mo-tabs{display:flex;align-items:center;gap:22px;padding:0 26px;border-bottom:1px solid var(--ml);margin-top:12px;overflow:auto}.mo-tab{padding:11px 0 10px;border-bottom:2px solid transparent;cursor:pointer;color:#374151;font-size:14px;white-space:nowrap}
.mo-tab.on{color:var(--mb);border-bottom-color:var(--mb)}.mo-tab:hover{color:var(--mt)}.mo-tsep{width:1px;height:18px;background:#d8dbe0}
.mo-body{flex:1;min-height:0;position:relative;display:flex;flex-direction:column}
.mo-fb{display:flex;align-items:center;gap:8px;padding:14px 26px;flex-wrap:wrap;border-bottom:1px solid var(--ml)}.mo-fb .sp{flex:1}
.mo-pill{appearance:none;-webkit-appearance:none;height:32px;border:1px solid #cfd3d9;border-radius:6px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23374151' stroke-width='2'%3E%3Cpath d='M7 10l5 5 5-5'/%3E%3C/svg%3E") no-repeat right 9px center;padding:0 28px 0 11px;font:13px Inter,Arial;color:#1f2937;cursor:pointer;width:auto!important;min-width:0}
.mo-pill.set{background-color:#eaf2fd;border-color:#a9c8f2;color:#0b4fa8}
.mo-inp{height:32px;border:1px solid #cfd3d9;border-radius:6px;padding:0 10px 0 30px;font:13px Inter,Arial;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Ccircle cx='11' cy='11' r='6'/%3E%3Cpath d='M20 20l-4-4'/%3E%3C/svg%3E") no-repeat 10px center;width:240px!important;color:#111}
.mo-tog{height:32px;border:1px solid #cfd3d9;border-radius:6px;background:#fff;padding:0 11px;font:13px Inter,Arial;cursor:pointer;color:#1f2937}.mo-tog.on{background:#eaf2fd;border-color:#a9c8f2;color:#0b4fa8}
.mo-dr{position:relative}.mo-drb{height:32px;border:1px solid #cfd3d9;border-radius:6px;background:#fff;padding:0 10px;font:13px Inter,Arial;cursor:pointer;display:inline-flex;align-items:center;gap:7px;color:#1f2937}.mo-drb svg{width:14px;height:14px}
.mo-pop{position:absolute;top:36px;left:0;background:#fff;border:1px solid #d6d9de;border-radius:8px;box-shadow:0 10px 30px rgba(0,0,0,.15);padding:12px;z-index:60;display:grid;grid-template-columns:150px 1fr;gap:12px;min-width:420px}
.mo-pop .pr div{padding:6px 8px;border-radius:5px;cursor:pointer;font-size:13px}.mo-pop .pr div:hover,.mo-pop .pr div.on{background:#eef4fd;color:#0b4fa8}.mo-pop label{font-size:11px;color:var(--mm);text-transform:uppercase;letter-spacing:.03em}
.mo-pop input{width:100%;height:32px;border:1px solid #cfd3d9;border-radius:6px;padding:0 8px;margin:4px 0 10px;font:13px Inter,Arial}
.mo-tw{flex:1;overflow:auto}.mo-t{width:100%;border-collapse:collapse;font-size:13px}.mo-t th{position:sticky;top:0;background:#fff;text-align:left;font:600 10.5px/1.25 Inter,Arial;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;padding:10px 12px;border-bottom:1px solid var(--ml);white-space:nowrap;z-index:2}
.mo-t th.r,.mo-t td.r{text-align:right}.mo-t td{padding:11px 12px;border-bottom:1px solid #eef0f2;vertical-align:top}.mo-t tr.ck{cursor:pointer}.mo-t tr.ck:hover td{background:#f8fafc}.mo-t td:first-child,.mo-t th:first-child{padding-left:26px}
.mo-t small{display:block;color:var(--mm);font-size:12px;margin-top:2px}.mo-ln{color:var(--mb);cursor:pointer;font-weight:500}.mo-ln:hover{text-decoration:underline}.mo-unid{color:#946200;text-decoration:underline dotted;font-style:italic}
.mo-foot{border-top:1px solid var(--ml);padding:9px 26px;font-size:12.5px;color:#4b5563;background:#fff;position:sticky;bottom:0}
.mo-chip{display:inline-block;padding:2px 7px;border-radius:4px;font-size:12px;font-weight:500;white-space:nowrap}.mo-chip.g{background:#e4f6ea;color:#1c7a3e}.mo-chip.y{background:#fff1cc;color:#8a5a00}.mo-chip.r{background:#fde8e8;color:#b42318}.mo-chip.b{background:#1b6fd8;color:#fff}.mo-chip.k{background:#eef0f3;color:#374151}.mo-chip.o{background:#f97316;color:#fff;font-weight:700}
.mo-duty{display:inline-block;min-width:34px;text-align:center;border-radius:12px;font:700 10px/18px Inter,Arial;border:1px solid #cfd3d9;color:#374151}.mo-duty.on{background:#1b6fd8;border-color:#1b6fd8;color:#fff}.mo-duty.d{background:#16a34a;border-color:#16a34a;color:#fff}
.mo-zero{color:#c81e1e}.mo-sev{color:#c81e1e;font-size:12px;text-decoration:underline dotted}.mo-sev.m{color:#b45309}.mo-sev.l{color:#6b7280}.mo-sev.n{color:#6b7280;text-decoration:none}
.mo-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;color:#374151;padding:70px 20px;text-align:center;font-size:13px}.mo-empty svg{width:38px;height:38px;color:#111}
.mo-ov{display:grid;grid-template-columns:1fr 300px;flex:1;min-height:0}.mo-ovm{padding:18px 18px 30px 26px;overflow:auto;background:#f5f6f8}.mo-rail{border-left:1px solid var(--ml);padding:18px 20px;overflow:auto;background:#fff}
.mo-rail h4{margin:0 0 12px;font-size:14px;font-weight:600}.mo-rail .ri{display:flex;justify-content:space-between;gap:10px;font-size:13px;padding:6px 0}.mo-rail .ri small{display:block;color:var(--mm);font-size:11.5px}.mo-rail .ri b{font-weight:600}
.mo-rail .rs{border-top:1px solid var(--ml);margin:14px 0;padding-top:14px}.mo-rail a.ql{display:block;color:var(--mb);font-size:13px;padding:4px 0;cursor:pointer;text-decoration:none}.mo-rail a.ql:hover{text-decoration:underline}
.mo-ok{text-align:center;padding:10px 0;color:#374151;font-size:13px}.mo-ok svg{width:36px;height:36px;color:#16a34a;display:block;margin:0 auto 6px}.mo-ok b{display:block}
.mo-sum{background:#1f2023;color:#fff;border-radius:6px;margin-bottom:14px}.mo-sumh{display:flex;align-items:center;gap:10px;padding:11px 16px;border-bottom:1px solid #34363b;font-size:13px}.mo-sumh b{font-weight:650;white-space:nowrap}.mo-sumh .sp{flex:1}
.mo-sumh span{white-space:nowrap}.mo-sumh select{width:auto!important;min-width:0;flex:none;margin:0;background:#2b2d31;color:#fff;border:1px solid #45474c;border-radius:5px;height:28px;font:12px Inter,Arial;padding:0 8px}.mo-seg{display:inline-flex;border:1px solid #45474c;border-radius:5px;overflow:hidden}.mo-seg span{padding:4px 9px;font-size:11px;cursor:pointer;color:#cfd2d6}.mo-seg span.on{background:#e5e7eb;color:#111;font-weight:600}
.mo-sumg{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr))}.mo-sumg>div{padding:12px 16px;border-right:1px solid #34363b}.mo-sumg>div:last-child{border-right:0}.mo-sumg small{display:block;font-size:11.5px;color:#d1d5db;text-decoration:underline dotted #6b7280}.mo-sumg b{font-size:17px;font-weight:650;display:inline-block;margin-top:4px}.mo-sumg em{font-style:normal;font-size:12px;margin-left:6px}.mo-up{color:#ef6b6b}.mo-dn{color:#4ade80}
.mo-score{display:flex;align-items:center;gap:12px}.mo-score .big{font-size:38px;font-weight:700;line-height:1}
.mo-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px;margin-bottom:14px}.mo-card{background:#fff;border:1px solid var(--ml);border-radius:6px;padding:14px 16px}.mo-card h3{margin:0 0 3px;font-size:14px;font-weight:600;display:flex;justify-content:space-between}.mo-card h3 small{font-weight:400;color:var(--mm);font-size:11.5px}
.mo-card .cap{font-size:10.5px;color:var(--mm);text-transform:uppercase;letter-spacing:.04em;margin-bottom:8px}
.mo-ring{width:116px;height:116px;border-radius:50%;margin:10px auto 14px;display:grid;place-items:center;position:relative}.mo-ring:after{content:"";position:absolute;inset:13px;background:#fff;border-radius:50%}.mo-ring div{position:relative;z-index:1;text-align:center;font-size:24px;font-weight:600;line-height:1}.mo-ring small{display:block;font-size:9.5px;color:var(--mm);letter-spacing:.05em;margin-top:4px}
.mo-leg{display:grid;grid-template-columns:14px 1fr auto auto;gap:6px 8px;font-size:12.5px;align-items:center}.mo-leg i{width:10px;height:10px;display:block;border-radius:2px}.mo-leg span:nth-child(4n+3){color:var(--mm);text-align:right}
.mo-bars{display:flex;align-items:flex-end;gap:6px;height:150px;border-bottom:1px solid #e5e7eb;padding-top:10px}.mo-bars div{flex:1;background:#0b2a8a;min-height:0;position:relative}.mo-bars div span{position:absolute;bottom:-18px;left:50%;transform:translateX(-50%);font-size:9.5px;color:var(--mm);white-space:nowrap}
.mo-fbar div{display:grid;grid-template-columns:150px 1fr 40px;gap:8px;align-items:center;font-size:12.5px;margin:8px 0}.mo-fbar i{display:block;height:14px;background:#0b2a8a}
.mo-live{display:grid;grid-template-columns:248px 1fr;flex:1;min-height:560px}.mo-llist{border-right:1px solid var(--ml);overflow:auto;background:#f5f6f8;padding:8px}
.mo-lc{background:#fff;border:1px solid #e1e4e8;border-left:4px solid #3a3d42;border-radius:4px;padding:12px 12px 0;margin-bottom:8px;cursor:pointer;box-shadow:0 1px 2px rgba(0,0,0,.05)}.mo-lc:hover{box-shadow:0 2px 6px rgba(0,0,0,.12)}
.mo-lc.st{border-left-color:#c7cbd1}.mo-lc.mv{border-left-color:#16a34a}.mo-lc.id{border-left-color:#f59e0b}.mo-lc .t{display:flex;justify-content:space-between;gap:6px;font-size:13px}.mo-lc .t span{color:#4b5563;white-space:nowrap}.mo-lc .s{font-size:13px;color:#374151;margin:8px 0 10px}.mo-lc .s.stale{text-decoration:underline dotted;color:#6b7280}
.mo-lc .f{border-top:1px solid #eceef1;padding:8px 0;display:flex;align-items:center;gap:8px;font-size:13px}.mo-lc .f svg{width:17px;height:17px;color:#6b7280}.mo-lc .f b{color:var(--mb);font-weight:500}
.mo-lmap{position:relative}.mo-lmap .fl-map{height:100%;min-height:560px;border:0;border-radius:0}.mo-mapbar{position:absolute;left:0;right:0;bottom:0;z-index:500;background:rgba(255,255,255,.92);text-align:center;font-size:12px;padding:4px}
.mo-locs{position:absolute;left:16px;top:14px;z-index:500}.mo-locs input{height:32px;width:170px;border:1px solid #cfd3d9;border-radius:6px;padding:0 10px 0 30px;font:13px Inter,Arial;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2'%3E%3Ccircle cx='11' cy='11' r='6'/%3E%3Cpath d='M20 20l-4-4'/%3E%3C/svg%3E") no-repeat 10px center;box-shadow:0 1px 3px rgba(0,0,0,.15)}
.mo-legend{position:absolute;right:12px;bottom:30px;z-index:500}.mo-legbox{position:absolute;right:0;bottom:38px;background:#fff;border:1px solid #d6d9de;border-radius:6px;padding:10px 12px;font-size:12px;width:170px;box-shadow:0 6px 18px rgba(0,0,0,.15)}.mo-legbox div{display:flex;align-items:center;gap:8px;margin:4px 0}.mo-legbox i{width:12px;height:12px;border-radius:50%;display:block}
.mo-pin{width:30px;height:30px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 5px rgba(0,0,0,.45);display:grid;place-items:center;color:#fff}.mo-pin svg{width:15px;height:15px}.mo-plab{background:#3a3d42;color:#fff;font:600 11px/16px Inter,Arial;padding:0 5px;border-radius:3px;margin-top:2px;text-align:center}
.mo-dp{background:#fff;overflow:auto;font-size:13px}.mo-dph{padding:10px 14px 0}.mo-dpn{display:flex;gap:6px;align-items:center;color:#6b7280}.mo-dpn button{background:none;border:0;cursor:pointer;color:#374151;padding:2px}.mo-dpn button svg{width:16px;height:16px}.mo-dpn .x{margin-left:auto}
.mo-dph h2{margin:4px 0 2px;font-size:17px}.mo-dph .ymm{color:#4b5563;font-size:12px}.mo-dpl{display:flex;gap:14px;padding:10px 14px;border-bottom:1px solid var(--ml)}.mo-dpl a{color:var(--mb);cursor:pointer}
.mo-dps{padding:12px 14px;border-bottom:1px solid var(--ml)}.mo-dps h4{margin:0 0 8px;font-size:13px;display:flex;gap:8px;align-items:center}.mo-dps h4 span{font-weight:400;color:#6b7280}.mo-cap{font-size:10.5px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em;margin-top:10px}
.mo-tele{background:#f4f5f7;border-radius:6px;padding:10px 12px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}.mo-tele small{display:block;font-size:10px;color:#6b7280;text-transform:uppercase}.mo-tele b{font-size:14px;font-weight:500}
.mo-row{display:flex;justify-content:space-between;align-items:center;background:#f4f5f7;border-radius:6px;padding:12px;margin-top:10px;cursor:pointer}.mo-row .n{background:#fde68a;color:#78350f;border-radius:10px;font-size:11px;padding:1px 7px;margin-left:auto;margin-right:8px}
.mo-kv{display:grid;grid-template-columns:110px 1fr;gap:6px 8px;font-size:12.5px}.mo-kv span{color:#6b7280;text-transform:uppercase;font-size:10.5px;letter-spacing:.03em;padding-top:2px}
.mo-vp{display:grid;grid-template-columns:300px 1fr;flex:1;min-height:600px}.mo-vpl{border-right:1px solid var(--ml);display:flex;flex-direction:column;min-height:0}.mo-vpl .dt{display:flex;gap:8px;padding:16px 18px;border-bottom:1px solid var(--ml)}.mo-vpl .dt input{flex:1;height:34px;border:1px solid #cfd3d9;border-radius:6px;padding:0 10px;font:13px Inter,Arial}
.mo-tlw{flex:1;overflow:auto;padding:8px 0}.mo-tli{display:grid;grid-template-columns:62px 16px 1fr;gap:6px;padding:6px 18px;cursor:pointer;font-size:13px}.mo-tli:hover{background:#f5f7fa}.mo-tli .tt{color:#6b7280;font-size:12px;text-align:right;padding-top:1px}
.mo-tli .dot{width:10px;height:10px;border-radius:50%;background:#16a34a;margin-top:4px}.mo-tli .sq{width:8px;height:8px;background:#4b5563;margin:5px 1px 0}.mo-tli .gr{color:#16a34a}.mo-tlt{border-top:1px solid var(--ml);padding:12px 18px;font-size:12px}.mo-tlt small{display:block;color:#6b7280;text-transform:uppercase;font-size:10.5px}
.mo-vpm{display:flex;flex-direction:column;min-width:0}.mo-vpm .fl-map{flex:1;min-height:420px;border:0;border-radius:0}.mo-play{border-top:1px solid var(--ml);padding:8px 18px 10px}.mo-play input[type=range]{width:100%}
.mo-ticks{display:flex;justify-content:space-between;font-size:10.5px;color:#6b7280;margin-top:-2px}.mo-pr{display:grid;grid-template-columns:40px 150px 1fr 90px;gap:14px;align-items:center;margin-top:8px;font-size:12.5px}.mo-pr small{display:block;font-size:10px;color:#6b7280;text-transform:uppercase}
.mo-pb{width:34px;height:34px;border-radius:50%;border:0;background:#111;color:#fff;display:grid;place-items:center;cursor:pointer}.mo-pb svg{width:14px;height:14px}
.mo-hl{max-width:640px;margin:18px auto;display:flex;flex-direction:column;gap:12px;width:100%}.mo-hl .mo-card h3{font-size:15px;margin-bottom:10px}
.mo-note{font-size:12px;color:#6b7280;margin:8px 0}.mo-lanes{display:grid;grid-template-columns:240px 1fr;gap:0;flex:1;background:#f5f6f8}.mo-lanes>div{padding:14px 18px;overflow:auto}.mo-lane{margin-bottom:16px}.mo-lane h4{margin:0 0 6px;font-size:13.5px}.mo-lane div{background:#fff;border:1px solid var(--ml);border-radius:4px;padding:12px;font-size:12px;color:#6b7280}
.mo-msg{display:grid;grid-template-columns:240px 1fr;flex:1;min-height:520px}.mo-msg aside{border-right:1px solid var(--ml)}.mo-msg aside div{display:flex;gap:10px;align-items:center;padding:12px 14px;border-bottom:1px solid #f0f1f3;font-size:13px;cursor:pointer}.mo-msg aside div.on{background:#eef4fd}
.mo-av{width:30px;height:30px;border-radius:50%;background:#d1d5db;display:grid;place-items:center;font-size:11px;color:#374151;flex:none}
.mo-menu{position:absolute;right:20px;background:#fff;border:1px solid #d6d9de;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.15);z-index:70;min-width:170px;padding:4px 0}.mo-menu div{padding:8px 14px;font-size:13px;cursor:pointer}.mo-menu div:hover{background:#f3f6fb}
.mo-dots{width:30px;height:28px;border:1px solid #cfd3d9;border-radius:5px;background:#fff;cursor:pointer;display:grid;place-items:center}.mo-dots svg{width:15px;height:15px}
.mo-thumb{width:84px;height:48px;border-radius:3px;object-fit:cover;background:#111;display:block}.mo-vd{background:#fff;border:1px solid #cfd3d9;border-radius:5px;padding:5px 10px;font:600 12px Inter,Arial;cursor:pointer}
.mo-xbanner{background:#fff8e6;border-bottom:1px solid #f3dca2;color:#6b4e00;font-size:12.5px;padding:8px 26px}
@media(max-width:900px){.mo{grid-template-columns:1fr;margin:-10px}.mo-nav{position:static;max-height:none;flex-direction:row;flex-wrap:wrap}.mo-sep,.mo-navfoot,.mo-srch{display:none}.mo-live,.mo-ov,.mo-vp,.mo-lanes,.mo-msg{grid-template-columns:1fr}.mo-rail{border-left:0}.mo-lmap{order:-1}.mo-lmap .fl-map{min-height:0!important;height:340px!important}.mo-sum .mo-sumg{grid-template-columns:repeat(2,1fr)!important}}
.mo-nis{display:contents}.mo-main{height:calc(100vh - 54px);overflow:auto}.mo-main>.mo-body>.mo-tw{min-height:260px}
/* Fleet & GPS looks like Motive, which is always light: in the dark theme its pages keep their light colors */
:root[data-ui="dark"] :is(.mo,.mx-dw,.mx-sf){color-scheme:light;--bg:#f2f4f7;--panel:#fff;--panel2:#f7f9fb;--line:#e1e6ec;--text:#1d2733;--muted:#6a7684;--link:#16703d;--accent:#1b8a4b;--accent-ink:#fff;--accent-soft:#e6f4ec;--warn:#c77700;--bad:#c9392f;--info:#2b6cb0;--teal:#0e8f86;--orange:#e07b2e;--d-panel:initial;--d-soft:initial;--d-blue:initial;--d-green:initial;--d-orange:initial;--d-red:initial;--d-yellow:initial;--d-purple:initial;--d-text:initial;--d-mut:initial;--d-dim:initial;--d-tblue:initial;--d-tgreen:initial;--d-torange:initial;--d-tred:initial;--d-tyellow:initial;--d-tpurple:initial;--d-line:initial;--d-hair:initial;--d-wash:initial}
.mo-dpl a{white-space:nowrap}.mo a.mo-ln,.mo-navfoot a{color:var(--mb)}
@media(max-width:900px){.mo-main{height:auto;overflow:visible}.mo-main>.mo-body>.mo-tw{min-height:0}.mo-nav{flex-direction:column!important;flex-wrap:nowrap!important;overflow:visible;padding:8px 0 0}.mo-brand{padding:4px 14px 8px}.mo-srch{display:block!important;margin:0 12px 8px}.mo-srch input{height:38px;font-size:16px}.mo-srch svg{top:11px}.mo-srchres{top:42px}
.mo-nis{display:flex;overflow-x:auto;scrollbar-width:none}.mo-nis::-webkit-scrollbar{display:none}.mo-ni{flex:none;border-left:0;border-bottom:3px solid transparent;padding:10px 14px}.mo-ni.on{border-bottom-color:#2f86ff}
.mo-head{padding:12px 14px 0;flex-wrap:wrap;gap:8px}.mo-tabs{padding:0 14px}.mo-fb{padding:12px 14px}.mo-t td:first-child,.mo-t th:first-child{padding-left:14px}.mo-t .mo-ln{display:inline-block;padding:5px 0}.mo-sumh{flex-wrap:wrap}.mo-seg{flex:none}
.mo{grid-template-columns:minmax(0,1fr)!important}.mo-nav{min-width:0}.mo-pop{position:fixed;top:auto;margin-top:6px;left:14px;right:14px;min-width:0;grid-template-columns:1fr;z-index:80}.mo-pop .pr{display:grid;grid-template-columns:1fr 1fr}.mo-pop .pr div{padding:9px 8px}}
.mo-live.mo-hist{grid-template-columns:1fr 280px}@media(max-width:900px){.mo-live.mo-hist{grid-template-columns:1fr}}
.mo-kv div,.mx-kv div{min-width:0;overflow-wrap:anywhere}.mo-lmap .mo-locs input#mo_loc{width:250px}
.fo-2{display:grid;grid-template-columns:300px 1fr;gap:20px;align-items:center}@media(max-width:900px){.fo-2{grid-template-columns:1fr}}
.mo-spd{width:100%;height:86px;display:block;margin-top:10px}.mo-evmap{height:200px;margin-top:10px;border-radius:6px}
</style>`;

/* ---------- shared bits ---------- */
/* vutil_day rows must come from Motive's v1 utilization (per day); rows shaped like v2 (a rolling 7-day total) are wrong and are left out */
/* Motive gives the same stretch of state miles a new id each time it recounts the day, so copies pile up. A row is left out
   when another row of the same truck, day and state covers its odometer readings. */
const oneIfta=rows=>{const g={},keep=new Set();rows.forEach(x=>{const d=x.d||{},k=[x.vehicle_id,d.date,d.jurisdiction].join("|"),a=d.start_odometer==null?null:Number(d.start_odometer),z=d.end_odometer==null?null:Number(d.end_odometer);(g[k]=g[k]||[]).push({x,a,z,m:Number(d.distance||0)})});
  Object.values(g).forEach(l=>{const got=[];l.sort((p,q)=>(q.z-q.a||q.m)-(p.z-p.a||p.m)).forEach(o=>{if(got.some(k=>o.a==null||o.z==null||k.a==null||k.z==null?k.a===o.a&&k.z===o.z&&k.m===o.m:o.a>=k.a-.01&&o.z<=k.z+.01))return;got.push(o);keep.add(o.x)})});return rows.filter(x=>keep.has(x))};
const R=async(kinds,from,to)=>{const r=await restCall("crm_motive_rec",{p:{kinds,from:from||"",to:to||""}},true)||{};if(r.ifta_trips)r.ifta_trips=oneIfta(r.ifta_trips);if(r.vutil_day)r.vutil_day=r.vutil_day.filter(x=>x.d&&x.d.total_distance==null&&x.d.utilization_percentage==null);return window.FLX&&FLX.rec?FLX.rec(r,kinds,from,to):r};
const mdy=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}):"—";
const mdyN=t=>t?new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"2-digit",day:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit"}).replace(",",""):"—";
const dOnly=d=>d?new Date(String(d).length===10?d+"T12:00:00":d).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric"}):"—";
const dShort=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric"});
const hms=s=>{if(s==null||isNaN(s))return"—";s=Math.round(Number(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return String(h).padStart(2,"0")+"h "+String(m).padStart(2,"0")+"m "+String(x).padStart(2,"0")+"s"};
const hmS=s=>{if(s==null||isNaN(s))return"—";s=Math.round(Number(s)/60);const h=Math.floor(s/60),m=s%60;return h?h+"h "+m+"m":m+"m"};
const n2=v=>v==null||isNaN(v)?"—":Number(v).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const STATES={AL:"Alabama",AK:"Alaska",AZ:"Arizona",AR:"Arkansas",CA:"California",CO:"Colorado",CT:"Connecticut",DE:"Delaware",FL:"Florida",GA:"Georgia",ID:"Idaho",IL:"Illinois",IN:"Indiana",IA:"Iowa",KS:"Kansas",KY:"Kentucky",LA:"Louisiana",ME:"Maine",MD:"Maryland",MA:"Massachusetts",MI:"Michigan",MN:"Minnesota",MS:"Mississippi",MO:"Missouri",MT:"Montana",NE:"Nebraska",NV:"Nevada",NH:"New Hampshire",NJ:"New Jersey",NM:"New Mexico",NY:"New York",NC:"North Carolina",ND:"North Dakota",OH:"Ohio",OK:"Oklahoma",OR:"Oregon",PA:"Pennsylvania",RI:"Rhode Island",SC:"South Carolina",SD:"South Dakota",TN:"Tennessee",TX:"Texas",UT:"Utah",VT:"Vermont",VA:"Virginia",WA:"Washington",WV:"West Virginia",WI:"Wisconsin",WY:"Wyoming"};
const BEH={tailgating:"Close following",close_following:"Close following",unsafe_lane_change:"Unsafe lane change",stop_sign_violation:"Stop sign violation",hard_brake:"Hard brake",hard_accel:"Hard acceleration",hard_corner:"Hard corner",crash:"Collision",speeding:"Speeding",cell_phone:"Cell phone",distraction:"Distraction",seat_belt_violation:"Seat belt violation",drowsiness:"Drowsiness",forward_collision_warning:"Forward collision warning",smoking:"Smoking",obstruction:"Camera obstruction",rolling_stop:"Rolling stop"};
const behName=e=>{const d=e.d||e,b=(Array.isArray(d.primary_behavior)&&d.primary_behavior[0])||d.type;return BEH[b]||nice(b)};
const sevOf=e=>{const d=e.d||e;return String((d.metadata&&d.metadata.severity)||"").toLowerCase()};
const stName=s=>({pending_review:"Pending review",reviewed:"Reviewed",coached:"Coached",coachable:"Needs coaching",dismissed:"Dismissed",invalid:"Dismissed",valid:"Valid",uncoachable:"Uncoachable"}[s]||nice(s||"—"));
const unid=()=>`<span class="mo-unid">Unidentified driver</span>`;
const drvCell=(n,id)=>n?`<a class="mo-ln" data-act="f8drv" data-n="${esc(n)}">${esc(n)}</a>${id?`<small>${esc(id)}</small>`:""}`:unid();
const vehOf=id=>(FL.vs&&FL.vs.vehicles||[]).find(v=>String(v.id)===String(id));
const ymmOf=v=>v?[v.make,v.model].filter(Boolean).join(" ")+(v.year?" "+v.year:""):"";
const vCell=(id,num)=>{const v=vehOf(id);return`<span class="mo-ln" data-act="movp" data-id="${esc(id||"")}">${esc(num||(v&&v.number)||"—")}</span>${v?`<small>${esc(ymmOf(v))}</small>`:""}`};
const empty=(msg,icon)=>`<div class="mo-empty">${moI(icon||"empty")}<div>${esc(msg||"No results found. Try updating your search/filter criteria.")}</div></div>`;
const foot=(n,t)=>`<div class="mo-foot">Showing ${n}${t!=null?" of "+t:" results"}</div>`;
const ring=(val,label,segs)=>{const tot=segs.reduce((a,s)=>a+s[1],0);let acc=0;const g=tot?segs.map(s=>{const a=acc/tot*360,b=(acc+=s[1])/tot*360;return`${s[2]} ${a}deg ${b}deg`}).join(","):"#e5e7eb 0deg 360deg";
  return`<div class="mo-ring" style="background:conic-gradient(${g})"><div>${val}<small>${esc(label)}</small></div></div><div class="mo-leg">${segs.map(s=>`<i style="background:${s[2]}"></i><span>${esc(s[0])}</span><span>${s[3]!=null?s[3]:(tot?Math.round(s[1]/tot*100):0)+"%"}</span><span>${s[1]}</span>`).join("")}</div>`};
const rail=(items,links)=>`<aside class="mo-rail"><h4>Action center</h4>${items&&items.length?items.map(i=>`<div class="ri"><div>${i[2]?`<a class="ql" style="padding:0" data-act="flgo" data-s="${i[2][0]}" data-t="${i[2][1]}">${esc(i[0])}</a>`:esc(i[0])}${i[3]?`<small>${esc(i[3])}</small>`:""}</div><b>${i[1]}</b></div>`).join(""):`<div class="mo-ok">${moI("check")}<b>You're all caught up!</b>There's nothing to review right now.</div>`}
  ${links&&links.length?`<div class="rs"><h4>Quick links</h4>${links.map(l=>l[1].startsWith("http")?`<a class="ql" href="${l[1]}" target="_blank" rel="noopener">${esc(l[0])} ↗</a>`:`<a class="ql" data-act="flgo" data-s="${l[1].split(":")[0]}" data-t="${l[1].split(":")[1]}">${esc(l[0])}</a>`).join("")}</div>`:""}</aside>`;
/* filter state per tab: FL.f[tab] = {...} */
FL.f=FL.f||{};const F=()=>(FL.f[FL.tab]=FL.f[FL.tab]||{});
const pill=(key,label,opts)=>{const v=F()[key]||"";return`<select class="mo-pill${v?" set":""}" data-chg="mof" data-k="${key}"><option value="">${esc(label)}</option>${opts.map(o=>{const[a,b]=Array.isArray(o)?o:[o,o];return`<option value="${esc(a)}" ${String(v)===String(a)?"selected":""}>${esc(label)}: ${esc(b)}</option>`}).join("")}</select>`};
const tog=(key,label)=>`<button class="mo-tog${F()[key]?" on":""}" data-act="motog" data-k="${key}">${esc(label)}</button>`;
const srch=(ph)=>`<input class="mo-inp" data-moq="1" placeholder="${esc(ph)}" value="${esc(F().q||"")}">`;
const sortp=(opts)=>{const v=F().sort||opts[0][0];return`<select class="mo-pill" data-chg="mof" data-k="sort" style="padding-left:30px;background-position:right 9px center,10px center">${opts.map(o=>`<option value="${o[0]}" ${v===o[0]?"selected":""}>⇅ ${esc(o[1])}</option>`).join("")}</select>`};
CHG.mof=el=>{F()[el.dataset.k]=el.value;body().catch(fail)};
ACT.motog=el=>{F()[el.dataset.k]=!F()[el.dataset.k];body().catch(fail)};
let moqT=null;document.addEventListener("input",e=>{if(e.target&&e.target.dataset&&e.target.dataset.moq){const v=e.target.value,pos=e.target.selectionStart;clearTimeout(moqT);moqT=setTimeout(()=>{F().q=v;body().then(()=>{const i=document.querySelector("[data-moq]");if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(_){}}}).catch(fail)},250)}});
const qok=(...parts)=>{const q=String(F().q||"").toLowerCase().trim();return!q||parts.join(" ").toLowerCase().includes(q)};
/* date range pill like Motive's ("Dec 12 – Dec 19"), with presets */
function rng(defDays,endOff){const f=F();if(!f.to){f.to=dshift(today(),-(endOff||0));f.from=dshift(f.to,-(defDays-1))}return[f.from,f.to]}
function drPill(defDays,endOff){const[a,b]=rng(defDays,endOff);const yr=today().slice(0,4),sh=a.slice(0,4)===yr&&b.slice(0,4)===yr?dShort:dOnly,lbl=a===b?sh(a):sh(a)+" – "+sh(b);
  return`<div class="mo-dr"><button class="mo-drb" data-act="modr">${moI("cal")}${esc(lbl)}${moI("chev")}</button></div>`}
ACT.modr=el=>{const host=el.parentNode;const ex=host.querySelector(".mo-pop");if(ex){ex.remove();return}const f=F(),t=today();
  const P=[["Today",t,t],["Yesterday",dshift(t,-1),dshift(t,-1)],["Last 7 days",dshift(t,-6),t],["Last week",dshift(t,-7),dshift(t,-1)],["Last 4 weeks",dshift(t,-27),t],["Last 30 days",dshift(t,-29),t],["This month",t.slice(0,8)+"01",t],["Last 90 days",dshift(t,-89),t]];
  host.insertAdjacentHTML("beforeend",`<div class="mo-pop"><div class="pr">${P.map(p=>`<div data-act="modrp" data-a="${p[1]}" data-b="${p[2]}" class="${f.from===p[1]&&f.to===p[2]?"on":""}">${p[0]}</div>`).join("")}</div>
   <div><label>Start date</label><input type="date" id="mo_da" value="${f.from}"><label>End date</label><input type="date" id="mo_db" value="${f.to}"><button class="mo-hb pri" data-act="modra">Apply</button></div></div>`)};
ACT.modrp=el=>{const f=F();f.from=el.dataset.a;f.to=el.dataset.b;body().catch(fail)};
ACT.modra=()=>{const f=F(),a=$("#mo_da").value,b=$("#mo_db").value;if(!a||!b)return toast("Pick both dates",true);f.from=a<b?a:b;f.to=a<b?b:a;body().catch(fail)};
document.addEventListener("click",e=>{if(!e.target.closest(".mo-dr"))$$(".mo-pop").forEach(p=>p.remove());if(!e.target.closest("[data-act='momenu']"))$$(".mo-menu").forEach(p=>p.remove())});
/* row "..." menus */
ACT.momenu=el=>{$$(".mo-menu").forEach(p=>p.remove());const items=JSON.parse(el.dataset.items||"[]");const r=el.getBoundingClientRect(),host=el.closest(".mo-body")||document.body,hr=host.getBoundingClientRect();
  const m=document.createElement("div");m.className="mo-menu";m.style.top=(r.bottom-hr.top+host.scrollTop+4)+"px";m.innerHTML=items.map(i=>i[1].startsWith("http")?`<div onclick="window.open('${i[1]}','_blank','noopener')">${esc(i[0])} ↗</div>`:`<div data-act="${i[1].split("|")[0]}" data-id="${esc(i[1].split("|")[1]||"")}" data-i="${esc(i[1].split("|")[1]||"")}">${esc(i[0])}</div>`).join("");host.appendChild(m)};
const dots=items=>`<button class="mo-dots" data-act="momenu" data-items='${esc(JSON.stringify(items))}'>${moI("dots")}</button>`;
/* CSV download for Analytics */
ACT.moexp=()=>{const x=FL.exp;if(x)csv(x[0],x[1]())};const expB=(name,rows)=>{FL.exp=[name,rows];return`<button class="mo-hb" data-act="moexp">Export</button>`};
function csv(name,rows){const q=s=>`"${String(s==null?"":s).replace(/"/g,'""')}"`;const t=rows.map(r=>r.map(q).join(",")).join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([t],{type:"text/csv"}));a.download=name+".csv";a.click()}

/* ---------- the shell ---------- */
const SECS2=[
 ["fleet","Fleet View","fleet",[["map","Live"],["history","History"],"|",["vehicles","Vehicles"],["drv","Drivers"],["assets","Assets"],"|",["mtrips","Trips"]],"fleetview/map"],
 ["safety","Safety","safety",[["sover","Overview"],["sdrivers","Drivers"],["sevents","Events"],["speeding","Speeding"],["requests","Requests"]],"safety/overview"],
 ["compliance","Compliance","compliance",[["cover","Overview"],["hos","Logs"],["devents","Driving Events"],["csa","CSA Insights"]],"compliance/overview"],
 ["fuel","Fuel","fuel",[["fover","Overview"],["fdrivers","Drivers"],["fvehicles","Vehicles"],"|",["fevents","Events"],"|",["ifta","IFTA Summary"],["ftrips","Trip Reports"],["fuel","Fuel Purchases"]],"fuel/overview"],
 ["cards","Cards","cards",[["cards","Motive Card"]],"fleet-cards/upsell/benefits"],
 ["maint","Maintenance","maint",[["mover","Overview"],["mhealth","Health"],"|",["dvir","Inspections"],"|",["maint","Services"],["mhist","History"]],"maintenance/overview"],
 ["workforce","Workforce","workforce",[["wover","Overview"],"|",["wdrivers","Drivers"],["walk","Walkthroughs"],["timecards","Timecards"]],"workforce/overview"],
 ["dispatch","Dispatch","dispatch",[["dplan","Plan"],["dprog","In progress"],["ddone","Done"]],"dispatch/manage/list/plan"],
 "-",
 ["perf","Performance","perf",[["coach","Coaching"]],"coaching"],
 ["messages","Messages","messages",[["msgs","Messages"]],"messages"],
 ["documents","Documents","documents",[["doctrip","Trip"],["docveh","Vehicle"],["docasset","Asset"],["docother","Other"],"|",["doctpl","Templates"]],"documents/list/docs/trip"],
 ["analytics","Analytics","analytics",[["reports","Browse"]],"analytics"],
 ["devices","Devices","devices",[["dvover","Overview"],["dvveh","Vehicles"],["dvassets","Assets"],"|",["dvgw","Gateways"],["dvcam","Cameras"],"|",["dvdisc","Disconnects"]],"devices/overview"],
 "-",
 ["crm","CRM tools","crm",[["jobs","GPS vs Billed Hours",1],["trips","GPS by Day"],["geo","Geofences"],["engine","Engine On/Off"]],""]];
/* header buttons per section: [label, kind, target]. kind m = opens that Motive page, a = CRM action, h = CRM route */
const HBTN={fleet:[["Add an entity","m","fleetview/map"],["Create geofence","m","fleetview/map"]],safety:[["Request video","m","safety/requests"]],compliance:[["Send output file","m","compliance/overview"]],
 fuel:[["Add fuel purchase","m","fuel/fuel-purchases"]],cards:[["Apply now","m","fleet-cards/upsell/benefits"]],maint:[["+ Add completed service","a","flsvc"]],workforce:[],dispatch:[["Open CRM Dispatch","h","dispatch"]],
 documents:[["Add document","m","documents/list/docs/trip"],["New template","m","documents/list/docs/trip"]],analytics:[],devices:[["Device status report","m","devices/overview"]],perf:[],messages:[["Open messages in Motive","m","messages"]],crm:[]};
function moHead(sec){const s=FL.st||{},b=(HBTN[sec[0]]||[]).map(x=>x[1]==="m"?`<a class="mo-hb" href="${MO_URL+x[2]}" target="_blank" rel="noopener" title="Opens this in Motive">${esc(x[0])} ${moI("ext")}</a>`
   :x[1]==="a"?`<button class="mo-hb" data-act="${x[2]}">${esc(x[0])}</button>`:`<a class="mo-hb" href="#${x[2]}">${esc(x[0])}</a>`).join("");
  return`<header class="mo-head"><div class="mo-title"><b>${esc(sec[1])}</b></div>${b}${s.admin?`<button class="mo-hb icon" data-act="flsync" title="Ask Motive for fresh data now">⟳</button>`:""}</header>`}
function moTabs(sec){const s=FL.st||{};return`<nav class="mo-tabs">${sec[3].filter(t=>t==="|"||!t[2]||s.admin).map(t=>t==="|"?`<span class="mo-tsep"></span>`:`<span class="mo-tab${t[0]===FL.tab?" on":""}" data-act="fltab2" data-t="${t[0]}">${esc(t[1])}</span>`).join("")}</nav>`}
VIEWS.fleet=async()=>{stopTimer();await Promise.all([loadStatus(),loadVehicles(),loadLive(),window.FLX&&FLX.boot?FLX.boot():null]);
  /* after a reload the same page opens again; the later parts add their pages one by one, so the wish waits for its page */
  if(FL.want){const w=FL.want,z=SECS2.find(x=>x[0]===w.s);if(w.v||z&&z[3].some(t=>t[0]===w.t)){FL.sec=w.s;FL.tab=w.t;if(w.v){FL.vid=w.v;FL.vtab=w.vt||"history";if(w.d)FL.vday=w.d}FL.want=null}}
  const s=FL.st,sec=SECS2.find(x=>x[0]===FL.sec)||SECS2[0];if(FL.sec!==sec[0])FL.sec=sec[0];
  const tabs=sec[3].filter(t=>t!=="|"&&(!t[2]||s.admin));if(!tabs.some(t=>t[0]===FL.tab))FL.tab=tabs[0][0];
  const last=(s.log||[])[0];
  const nav=`<aside class="mo-nav"><div class="mo-brand">Fleet &amp; GPS<small>from Motive</small></div>
    <div class="mo-srch">${moI("search")}<input id="mo_s" placeholder="Search" autocomplete="off"><div class="mo-srchres" id="mo_sr" hidden></div></div>
    <div class="mo-nis">${SECS2.map(x=>x==="-"?`<div class="mo-sep"></div>`:`<a class="mo-ni${x[0]===sec[0]&&!FL.vid?" on":""}" data-act="flsec" data-s="${x[0]}">${moI(x[2])}<span>${esc(x[1])}</span>${x[0]==="alerts"&&FL.x&&FL.x.alerts?`<b class="fx-nb">${FL.x.alerts}</b>`:""}</a>`).join("")}</div>
    <div class="mo-navfoot">Synced from Motive ${ago(s.last_point&&last?last.at:null)}${last&&!last.ok?`<br><span style="color:#f87171">Last update failed</span>`:""}${s.admin?`<br><a href="#motivesetup">Motive key</a>`:""}</div></aside>`;
  const banner=(!s.key_set&&!s.webhook_last)?`<div class="mo-xbanner">Motive is not connected yet.${s.admin?` <a href="#motivesetup">Add the Motive key</a>.`:""}</div>`:"";
  const main=FL.vid?vpShell():moHead(sec)+moTabs(sec)+banner+`<div id="flbody" class="mo-body"><p class="mut" style="padding:20px 26px">Loading…</p></div>`;
  $("#view").innerHTML=css+MOCSS+`<div class="mo">${nav}<section class="mo-main">${main}</section></div>`;
  keepAt();const on=innerWidth<=900&&$(".mo-ni.on");if(on)on.parentNode.scrollLeft=on.offsetLeft-60;
  if(FL.vid)await vpBody();else await body()};
function keepAt(){if(FL.want)return;try{sessionStorage.setItem("fl_at",JSON.stringify({s:FL.sec,t:FL.tab,v:FL.vid||0,vt:FL.vtab,d:FL.vid?FL.vday:""}))}catch(_){}}
try{const w=JSON.parse(sessionStorage.getItem("fl_at")||"null");if(w&&w.s&&w.t)FL.want=w}catch(_){}
/* a click on anything in the page means the person has moved on */document.addEventListener("click",e=>{if(FL.want&&e.target.closest&&e.target.closest("[data-act]"))FL.want=null},true);
ACT.flsec=el=>{FL.sec=el.dataset.s;FL.vid=null;const x=SECS2.find(z=>z!=="-"&&z[0]===FL.sec);FL.tab=x?x[3].find(t=>t!=="|")[0]:"map";stopTimer();VIEWS.fleet().catch(fail)};
ACT.fltab2=el=>{FL.tab=el.dataset.t;keepAt();$$(".mo-tab").forEach(b=>b.classList.toggle("on",b.dataset.t===FL.tab));stopTimer();body().catch(fail)};
ACT.flgo=el=>{FL.sec=el.dataset.s;FL.tab=el.dataset.t;FL.vid=null;FL.mview=null;stopTimer();VIEWS.fleet().catch(fail)};
/* menu search: trucks, drivers, equipment and geofences */
const srFill=async()=>{if(FL.srd)return;FL.srd=1;const g=p=>p.catch(()=>[]);const[d,q,z]=await Promise.all([FL.drvs?FL.drvs:g(M2("drivers")),g(restCall("crm_fleet_book",{p:{action:"assets"}},true)),g(restCall("crm_fleet3",{p:{action:"geo"}},true))]);if(!FL.drvs&&d&&d.length)FL.drvs=d;FL.sre=Array.isArray(q)?q:[];FL.srg=(Array.isArray(z)?z:[]).filter(x=>x.active!==false);srDraw()};
function srDraw(){const i=$("#mo_s"),box=$("#mo_sr");if(!i||!box)return;const q=i.value.toLowerCase().trim();if(!q){box.hidden=true;return}const has=(...p)=>p.join(" ").toLowerCase().includes(q);
  const vs=((FL.vs&&FL.vs.vehicles)||[]).filter(v=>has("truck vehicle",v.number,v.make,v.model,v.vin,v.plate,v.driver_name)).slice(0,8),ds=[...new Set([...(FL.drvs||[]).map(d=>d.name),...((FL.x&&FL.x.drivers)||[]).map(d=>d.d),...((FL.x&&FL.x.movers)||[])].filter(Boolean))].filter(n=>has(n)).slice(0,6),as=(FL.sre||[]).filter(x=>has(x.name,x.tag,x.kind)).slice(0,5),gs=(FL.srg||[]).filter(x=>has(x.name,x.address)).slice(0,5);
  box.innerHTML=[...vs.map(v=>`<div data-act="movp" data-id="${v.id}">Truck ${esc(v.number)}<small style="display:block;color:#6b7280">${esc(ymmOf(v))}</small></div>`),...ds.map(n=>`<div data-act="f8drv" data-n="${esc(n)}">${esc(n)}<small style="display:block;color:#6b7280">Driver</small></div>`),
   ...as.map(x=>`<div data-act="mosrgo" data-s="fleet" data-t="assets" data-q="${esc(x.name)}">${esc(x.name)}<small style="display:block;color:#6b7280">Equipment</small></div>`),...gs.map(x=>`<div data-act="mosrgo" data-s="fleet" data-t="geo" data-g="${esc(x.id)}">${esc(x.name)}<small style="display:block;color:#6b7280">Geofence</small></div>`)].join("")||`<div>${FL.srg?"No match":"Searching…"}</div>`;box.hidden=false}
ACT.mosrgo=el=>{const d=el.dataset;if(d.q){(FL.f[d.t]=FL.f[d.t]||{}).q=d.q}if(d.g)FL.yg=d.g;ACT.flgo(el)};
document.addEventListener("focusin",e=>{if(e.target.id==="mo_s"){srFill().catch(()=>{});srDraw()}});
document.addEventListener("input",e=>{if(e.target&&e.target.id==="mo_s")srDraw()});
document.addEventListener("keydown",e=>{if(!e.target||e.target.id!=="mo_s")return;const box=$("#mo_sr");if(e.key==="Escape"){e.target.value="";box.hidden=true}if(e.key==="Enter"){const x=!box.hidden&&box.querySelector("[data-act]");if(x)x.click()}});
document.addEventListener("click",e=>{const box=$("#mo_sr");if(box&&e.target.id!=="mo_s")setTimeout(()=>{if(box.isConnected)box.hidden=true},0)});

/* ---------- Fleet View > Live: Motive's cards, map and the vehicle panel ---------- */
function liveRows(){const f=F(),srt=f.lsort||"num";
  return(FL.vs.vehicles||[]).filter(v=>{const st=liveOf(v);if(f.status&&st.k!==f.status)return false;if(f.mil&&!Number(v.open_faults))return false;return qok(v.number,v.driver_name,v.last_description,ymmOf(v),addr(v).join(" "))})
   .sort((a,c)=>srt==="num"?String(c.number).localeCompare(String(a.number),undefined,{numeric:true}):new Date(c.last_located_at||0)-new Date(a.last_located_at||0))}
const liveList=()=>(FL.lrows||[]).map(liveCard).join("")||`<p class="mut" style="padding:12px">No vehicles match.</p>`;
async function tabLive(b){stopTimer();const vs=FL.vs.vehicles||[],f=F(),rows=liveRows();
  if(FL.lsel&&!rows.some(x=>x.id===FL.lsel))FL.lsel=null;
  b.innerHTML=`<div class="mo-fb"><button class="mo-hb icon" title="Sort" data-act="molsort">${moI("sort")}</button>${srch("Search by driver, vehicle, asset")}
     ${pill("status","Status",[["mv","Moving"],["id","Idling"],["sp","Stationary"],["st","Stale"]])}${tog("mil","Engine light on")}</div>
   <div class="mo-live"><div class="mo-llist" id="fllist">${FL.lsel?"":(FL.lrows=rows,liveList())}</div>
    <div class="mo-lmap"><div id="flmap" class="fl-map"></div><div class="mo-locs"><input id="mo_loc" placeholder="Location"></div>
     <div class="mo-legend"><button class="mo-hb" data-act="moleg">Legend</button></div><div class="mo-mapbar">${liveN(rows.length)}</div></div></div>`;
  FL.lrows=rows;if(FL.lsel)livePanel(FL.lsel);geoNeed(vs);loadVInfo().then(()=>{if(FL.lsel)livePanel(FL.lsel)}).catch(()=>{});
  try{await leaflet()}catch(e){$("#flmap").innerHTML=`<p class="mut" style="padding:20px">${esc(e.message)}</p>`;return}
  if(!$("#flmap")||$("#flmap")._leaflet_id)return;
  /* a filter or a search keeps the map where the person put it */const keep=FL.mview,m=FL.map=L.map("flmap",{zoomControl:true}).setView(keep?keep.c:[32.68,-117.1],keep?keep.z:10);tiles(m);FL.layer=L.layerGroup().addTo(m);
  moPins(rows,!keep);if(!keep&&FL.lsel)moFocus(FL.lsel);m.on("moveend",()=>{FL.mview={c:m.getCenter(),z:m.getZoom()}});m.on("zoomend",()=>moPins(FL.lrows||[],false));
  stopTimer();FL.timer=setInterval(async()=>{if((location.hash||"").slice(1)!=="fleet"||FL.tab!=="map"||FL.vid){stopTimer();return}
    try{await Promise.all([loadVehicles(),loadLive()]);const l=$("#fllist");if(!l)return;FL.lrows=liveRows();if(!FL.lsel)l.innerHTML=liveList();else livePanel(FL.lsel);const n=$(".mo-mapbar");if(n)n.innerHTML=liveN(FL.lrows.length);moPins(FL.lrows,false);geoNeed(FL.vs.vehicles||[])}catch(_){}},60000)}
ACT.molsort=()=>{const f=F();f.lsort=(f.lsort||"num")==="num"?"recent":"num";toast(f.lsort==="num"?"Sorted by vehicle number":"Sorted by last update");body().catch(fail)};
ACT.moleg=el=>{const h=el.parentNode,ex=h.querySelector(".mo-legbox");if(ex){ex.remove();return}h.insertAdjacentHTML("beforeend",`<div class="mo-legbox"><b>Vehicle status</b><div><i style="background:#16a34a"></i>Moving</div><div><i style="background:#f59e0b"></i>Idling</div><div><i style="background:#3a3d42"></i>Stationary</div><div><i style="background:#c7cbd1"></i>Stale (no update for 36 h)</div></div>`)};
function liveCard(v){const st=liveOf(v),[a1,a2]=addr(v);return`<div class="mo-lc ${st.k}" data-act="molsel" data-id="${v.id}"><div class="t"><b style="font-weight:500">${esc(a1)}</b><span>${cardTime(v.last_located_at)}</span></div>
  <div style="font-size:13px">${esc(a2)}</div><div class="s ${st.k==="st"?"stale":""}">${esc(st.txt)}</div><div class="f">${moI("truck")}<b>${esc(String(v.number||v.id))}</b>${Number(v.open_faults)?`<span class="mo-chip y" style="margin-left:auto">${v.open_faults} fault${v.open_faults>1?"s":""}</span>`:""}</div></div>`}
const liveN=n=>`Showing <b>${n}</b> vehicle${n===1?"":"s"}`;
const moFocus=id=>{const v=vehOf(id);if(FL.map&&v&&v.last_lat!=null)FL.map.setView([v.last_lat,v.last_lon],15)};
function moPins(vs,fit){if(!FL.map)return;FL.layer.clearLayers();const pts=vs.filter(v=>v.last_lat!=null).map(v=>[v.last_lat,v.last_lon]);
  if(fit&&pts.length)FL.map.fitBounds(pts,{padding:[60,60],maxZoom:13});
  /* trucks that stand on top of each other become one pin with a count, like in Motive */const G=[];
  vs.filter(v=>v.last_lat!=null).forEach(v=>{const p=FL.map.latLngToLayerPoint([v.last_lat,v.last_lon]),g=G.find(x=>x.p.distanceTo(p)<35);if(g)g.v.push(v);else G.push({p,v:[v]})});
  G.filter(g=>g.v.length>1).forEach(g=>{const ll=g.v.map(v=>[v.last_lat,v.last_lon]),icon=L.divIcon({className:"",html:`<div style="display:flex;flex-direction:column;align-items:center"><div class="mo-pin" style="background:${g.v.some(v=>liveOf(v).k==="mv")?"#16a34a":"#3a3d42"};color:#fff;font:700 13px Inter,Arial">${g.v.length}</div><div class="mo-plab">${g.v.map(v=>esc(String(v.number||""))).join(", ")}</div></div>`,iconSize:[34,48],iconAnchor:[17,17]});
    L.marker(ll[0],{icon}).on("click",()=>{if(FL.map.getZoom()<17&&FL.map.getBoundsZoom(L.latLngBounds(ll),false,L.point(60,60))>FL.map.getZoom()&&L.latLngBounds(ll).getNorthEast().distanceTo(L.latLngBounds(ll).getSouthWest())>30){FL.map.fitBounds(ll,{padding:[60,60],maxZoom:18});return}
      L.popup().setLatLng(ll[0]).setContent(`<b>${g.v.length} trucks here</b>${g.v.map(v=>`<div style="padding:5px 0"><a class="mo-ln" data-act="molsel" data-id="${v.id}">Truck ${esc(v.number)}</a> · ${esc(liveOf(v).txt)}</div>`).join("")}`).openOn(FL.map)}).addTo(FL.layer)});
  G.filter(g=>g.v.length===1).forEach(g=>{const v=g.v[0],st=liveOf(v),c=st.k==="mv"?"#16a34a":st.k==="id"?"#f59e0b":st.k==="st"?"#9aa1ab":"#3a3d42";
    const icon=L.divIcon({className:"",html:`<div style="display:flex;flex-direction:column;align-items:center"><div class="mo-pin" style="background:${c};transform:rotate(${Number(v.last_bearing||0)}deg)">${st.k==="mv"?'<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 3l7 18-7-4-7 4z"/></svg>':'<svg viewBox="0 0 24 24" fill="#fff"><circle cx="12" cy="12" r="5"/></svg>'}</div><div class="mo-plab">${esc(String(v.number||""))}</div></div>`,iconSize:[34,48],iconAnchor:[17,17]});
    L.marker([v.last_lat,v.last_lon],{icon}).on("click",()=>{FL.lsel=v.id;livePanel(v.id);moFocus(v.id)}).addTo(FL.layer)})}
ACT.molsel=el=>{FL.lsel=Number(el.dataset.id);livePanel(FL.lsel);moFocus(FL.lsel);const l=$("#fllist");if(innerWidth<=900&&l)l.scrollIntoView({block:"start",behavior:"smooth"})};
function livePanel(id){const v=vehOf(id),l=$("#fllist");if(!v||!l)return;const st=liveOf(v),[a1,a2]=addr(v),i=(FL.lrows||[]).findIndex(x=>x.id===v.id);
  const info=(FL.vinfo||{})[v.id]||{},dev=info.eld||{};
  l.className="mo-llist mo-dp";l.style.padding="0";
  l.innerHTML=`<div class="mo-dph"><div class="mo-dpn"><button data-act="molstep" data-n="-1">${moI("left")}</button><button data-act="molstep" data-n="1">${moI("right")}</button><button class="x" data-act="molclose">${moI("x")}</button></div>
    <h2>${esc(String(v.number||v.id))}</h2><div class="ymm">${esc(ymmOf(v))}</div><div style="margin:6px 0 10px">${avChip(info.avail)}</div></div>
   <div class="mo-dpl"><a data-act="movp" data-id="${v.id}" data-t="summary">Summary</a><a data-act="movp" data-id="${v.id}" data-t="history">History</a><a data-act="fyvid" data-v="${v.id}">Request video</a><a data-act="fypic" data-v="${v.id}">Picture now</a></div>
   <div class="mo-dps"><h4>Status <span>${cardTime(v.last_located_at)}</span></h4><div style="display:flex;justify-content:space-between;gap:6px"><div>${esc(a1)}<br>${esc(a2)}</div><button class="mo-dots" title="Copy address" data-act="mocopy" data-v="${esc(a1+", "+a2)}">${moI("copy")}</button></div>
    <div style="margin-top:8px">${esc(st.txt)}</div><div class="mo-cap">Last driver</div><div>${v.driver_name?drvCell(v.driver_name):info.last_driver?`<span class="mo-ln">${esc(info.last_driver)}</span>`:unid()}</div></div>
   <div class="mo-dps"><h4>Telematics <span>${cardTime(v.last_located_at)}</span></h4><div class="mo-tele"><div><small>Speed</small><b>${v.last_speed==null?"Off":Math.round(Number(v.last_speed))+" mph"}</b></div><div><small>Odometer</small><b>${num(v.odometer)}</b></div><div><small>Engine hrs</small><b>${num(v.engine_hours)}</b></div></div>
    <div class="mo-row" data-act="movp" data-id="${v.id}" data-t="health"><span>Fault codes</span><span class="n">${Number(v.open_faults||0)}</span>${moI("right")}</div></div>
   <div class="mo-dps"><h4>Other details</h4><div class="mo-kv"><span>Groups</span><div>0 Groups</div><span>Odometer</span><div>${num(v.odometer)} mi</div><span>Engine hours</span><div>${num(v.engine_hours)}</div><span>VIN</span><div>${esc(v.vin||"—")}</div><span>Make/model</span><div>${esc([v.make,v.model].filter(Boolean).join(" ")||"—")}</div><span>Fuel type</span><div>${esc(nice(info.fuel_type||"")||"—")}</div><span>Data source</span><div>Vehicle Gateway${dev.identifier?`<small style="color:#6b7280;display:block">${esc(dev.identifier)}</small>`:""}</div><span>CRM truck</span><div>${esc(v.truck||"Not linked")}</div></div></div>
   <div class="mo-dps"><button class="mo-hb" data-act="movp" data-id="${v.id}" data-t="history" style="width:100%;justify-content:center">Open vehicle history</button></div>`}
ACT.molstep=el=>{const r=FL.lrows||[];if(!r.length)return;let i=r.findIndex(x=>x.id===FL.lsel);i=(i+Number(el.dataset.n)+r.length)%r.length;FL.lsel=r[i].id;livePanel(FL.lsel);moFocus(FL.lsel)};
ACT.molclose=()=>{FL.lsel=null;const l=$("#fllist");if(!l)return;l.className="mo-llist";l.style.padding="";l.innerHTML=liveList();moPins(FL.lrows||[],true)};
ACT.mocopy=el=>{try{navigator.clipboard.writeText(el.dataset.v);toast("Address copied")}catch(_){}};
document.addEventListener("keydown",async e=>{if(!e.target||e.target.id!=="mo_loc"||e.key!=="Enter")return;const q=e.target.value.trim();if(!q||!FL.map)return;
  try{const r=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q="+encodeURIComponent(q));const j=await r.json();if(j[0])FL.map.setView([Number(j[0].lat),Number(j[0].lon)],14);else toast("Place not found",true)}catch(_){toast("Place search failed",true)}});
/* vehicle extra info (availability, fuel type, ELD device, last named driver) from Motive's vehicle list */
async function loadVInfo(){if(FL.vinfo&&Date.now()-FL.vinfoAt<300000)return;try{const r=await R(["vehicles","eld_devices","driver_performance_events","speeding_events"],dshift(today(),-89),today());FL.vinfo={};
  (r.vehicles||[]).forEach(x=>{const d=x.d||{};FL.vinfo[Number(x.id)]={avail:d.availability_details&&d.availability_details.availability_status,fuel_type:d.fuel_type,eld:d.eld_device||{},ifta:d.ifta,last_driver:nm2(d.current_driver)||nm2(d.permanent_driver)}});
  /* Motive shows the last named driver of each truck; the newest named safety or speeding event stands in for it */[...(r.driver_performance_events||[]),...(r.speeding_events||[])].filter(x=>x.driver&&x.vehicle_id).sort((a,c)=>String(c.at).localeCompare(String(a.at))).forEach(x=>{const o=FL.vinfo[Number(x.vehicle_id)];if(o&&!o.last_driver)o.last_driver=x.driver});
  (r.eld_devices||[]).forEach(x=>{const d=x.d||{},vid=d.vehicle&&d.vehicle.id;if(vid&&FL.vinfo[vid])FL.vinfo[vid].eld=Object.assign({},FL.vinfo[vid].eld,{identifier:d.identifier,model:d.model})});
  /* what the office set in the CRM wins over Motive's own setting */try{const a=(await MXQ("list")).avail||{};Object.keys(a).forEach(k=>{if(a[k]&&a[k].status)(FL.vinfo[Number(k)]=FL.vinfo[Number(k)]||{eld:{}}).avail=a[k].status})}catch(_){}
  try{FL.vt=(await restCall("crm_fleet_team",{p:{action:"trucks"}},true))||{};vtMerge()}catch(_){}
  FL.vinfoAt=Date.now()}catch(_){FL.vinfo=FL.vinfo||{}}}
const nm2=d=>d?[d.first_name,d.last_name].filter(Boolean).join(" ")||null:null;

/* ---------- Fleet View > History: who was near a place ---------- */
async function tabHistory2(b){const f=F();f.hd=f.hd||today();
  b.innerHTML=`<div class="mo-fb"><input class="mo-inp" id="mo_hq" placeholder="Search for a location" style="width:300px!important" value="${esc(f.hq||"")}">
    <span class="mut">within</span><select class="mo-pill" id="flhr">${[0.1,0.25,0.5,1,2,5].map(n=>`<option value="${n}" ${Number(f.hr||0.1)===n?"selected":""}>${n} miles</option>`).join("")}</select>
    <span class="mut">on</span><input type="date" class="mo-pill" id="flhd" value="${f.hd}" style="padding-right:10px;background-image:none">
    <span class="mut">from</span><input type="time" class="mo-pill" id="flhf" value="${f.hf||"18:00"}" style="padding-right:10px;background-image:none"><span class="mut">to</span><input type="time" class="mo-pill" id="flht" value="${f.ht||"21:00"}" style="padding-right:10px;background-image:none">
    <button class="mo-hb pri" data-act="flnear2">${moI("search")}</button><span class="sp"></span></div>
   <div class="mo-live mo-hist"><div class="mo-lmap"><div id="flhmap" class="fl-map"></div><div class="mo-mapbar">Type a place or click the map, then search</div></div><div class="mo-llist" id="flhres" style="background:#fff"><p class="mut" style="padding:14px;font-size:13px">Pick a place to see which trucks were there.</p></div></div>`;
  try{await leaflet()}catch(e){return}
  const m=FL.hmap=L.map("flhmap").setView(FL.hpt||[32.68,-117.1],FL.hpt?15:11);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Imagery &copy; Esri"}).addTo(m);
  L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",{maxZoom:19}).addTo(m);
  FL.hlayer=L.layerGroup().addTo(m);const put=()=>{FL.hlayer.clearLayers();if(!FL.hpt)return;L.marker(FL.hpt).addTo(FL.hlayer);L.circle(FL.hpt,{radius:Number($("#flhr").value||0.1)*1609.34,color:"#1b6fd8",weight:2,fillOpacity:.12}).addTo(FL.hlayer)};
  m.on("click",e=>{FL.hpt=[e.latlng.lat,e.latlng.lng];/* the typed place no longer counts */const q=$("#mo_hq");if(q)q.value="";F().hq="";FL.hptq="";put()});$("#flhr").onchange=put;put()}
ACT.flnear2=async()=>{const f=F();f.hq=($("#mo_hq").value||"").trim();
  if(f.hq&&(!FL.hpt||f.hq!==FL.hptq)){try{const r=await fetch("https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=us&q="+encodeURIComponent(f.hq));const j=await r.json();if(!j[0]){toast("That place was not found. Try the full address, or click the map.",true);return}FL.hpt=[Number(j[0].lat),Number(j[0].lon)];FL.hptq=f.hq;FL.hmap&&FL.hmap.setView(FL.hpt,16)}catch(_){toast("Place search failed. Click the map instead.",true);return}}
  if(!FL.hpt){toast("Type a place or click the map first",true);return}
  f.hr=Number($("#flhr").value);f.hd=$("#flhd").value||today();f.hf=$("#flhf").value||"00:00";f.ht=$("#flht").value||"23:59";
  FL.hlayer&&(FL.hlayer.clearLayers(),L.marker(FL.hpt).addTo(FL.hlayer),L.circle(FL.hpt,{radius:f.hr*1609.34,color:"#1b6fd8",weight:2,fillOpacity:.12}).addTo(FL.hlayer));
  /* the hours are San Diego's; an end before the start means the next morning */const t0=laAt(f.hd,f.hf),t1=laAt(f.ht<=f.hf?dshift(f.hd,1):f.hd,f.ht)+59e3;
  const host=$("#flhres");host.innerHTML='<p class="mut" style="padding:14px">Searching…</p>';
  try{const rows=await M2("near",{lat:FL.hpt[0],lon:FL.hpt[1],mi:f.hr,from_ts:new Date(t0).toISOString(),to_ts:new Date(t1).toISOString()});if(!$("#flhres"))return;
    const C=["#22c55e","#f59e0b","#38bdf8","#e879f9","#f87171","#facc15"];
    host.innerHTML=`<div style="padding:12px 14px;border-bottom:1px solid #eee"><b>${rows.length} vehicle${rows.length===1?"":"s"}</b> <span class="mut sml">within ${f.hr} mi${f.ht<=f.hf?", until "+f.ht+" the next day":""}</span></div>`+
     (rows.map((r,i)=>`<div class="mo-lc" data-act="movp" data-id="${r.vehicle_id}" data-t="history" data-d="${new Date(r.first).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"})}" style="margin:8px;border-left:4px solid ${C[i%6]}"><div class="t"><b style="font-weight:500">Vehicle ${esc(r.number||String(r.vehicle_id))}</b><span>${r.closest_mi} mi</span></div><div class="s">${tm(r.first)} – ${tm(r.last)}</div><div class="f">${moI("truck")}<b>${esc(r.number||"")}</b><span class="mut sml">${r.driver?esc(r.driver):"Unidentified driver"}</span></div></div>`).join("")||'<p class="mut" style="padding:14px;font-size:13px">No vehicles were there in that time.</p>');
    /* the way each truck drove in those hours */const lay=FL.hlayer;
    await Promise.all(rows.slice(0,6).map(async(r,i)=>{try{const p=await M2("trip_track",{vehicle_id:r.vehicle_id,start:new Date(t0).toISOString(),end:new Date(t1).toISOString()}),ll=hclean(p||[]).map(x=>[x[1],x[2]]);if(ll.length>1&&lay===FL.hlayer)L.polyline(ll,{color:C[i%6],weight:4,opacity:.9}).bindTooltip("Vehicle "+esc(r.number||"")).addTo(lay)}catch(_){}}))}
  catch(e){host.innerHTML=`<p class="fl-bad" style="padding:12px">${esc(e.message)}</p>`}};
/* a San Diego day and time as a moment, right also on the days the clocks change */
const laAt=(d,hm)=>{const w=Date.parse(d+"T"+hm+":00Z"),off=t=>{const p=Object.fromEntries(new Intl.DateTimeFormat("en-US",{timeZone:"America/Los_Angeles",hourCycle:"h23",year:"numeric",month:"numeric",day:"numeric",hour:"numeric",minute:"numeric"}).formatToParts(t).map(x=>[x.type,Number(x.value)]));return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-Math.floor(t/6e4)*6e4};let t=w-off(w);return w-off(t)};
document.addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target&&e.target.id==="mo_hq")ACT.flnear2()});

/* ---------- Fleet View > Vehicles ---------- */
async function tabVehicles2(b){const[,ir]=await Promise.all([loadVInfo(),R(["inspection_reports"],dshift(today(),-89),today()).catch(()=>({}))]),bad={};
  (ir.inspection_reports||[]).filter(insOpen).forEach(x=>bad[x.vehicle_id]=(bad[x.vehicle_id]||0)+insDef(x).length);const vs=FL.vs.vehicles||[],tr=FL.vs.trucks||[],ad=isAdmin(),f=F();
  const rows=vs.filter(v=>{if(f.issues==="faults"&&!Number(v.open_faults))return false;if(f.issues==="defects"&&!bad[v.id])return false;if(f.issues==="none"&&(Number(v.open_faults)||bad[v.id]))return false;const av=((FL.vinfo||{})[v.id]||{}).avail||"in_service";if(f.avail&&av!==f.avail)return false;if(f.cdrv==="yes"&&!v.driver_name)return false;if(f.cdrv==="no"&&v.driver_name)return false;return qok(v.number,v.vin)});
  const so=f.sort||"id_az";rows.sort((a,c)=>so==="id_za"?String(c.number).localeCompare(String(a.number),undefined,{numeric:true}):so==="upd"?new Date(c.last_located_at||0)-new Date(a.last_located_at||0):String(a.number).localeCompare(String(c.number),undefined,{numeric:true}));
  b.innerHTML=`<div class="mo-fb">${srch("Search by ID")}${pill("cdrv","Current driver",[["yes","Has driver"],["no","No driver"]])}${pill("issues","Issues",[["defects","Open defects"],["faults","Fault codes"],["none","No issues"]])}${pill("avail","Availability",[["in_service","In service"],["in_shop","In shop"],["out_of_service","Out of service"]])}<span class="sp"></span>${sortp([["id_az","Vehicle ID (A→Z)"],["id_za","Vehicle ID (Z→A)"],["upd","Last updated"]])}${rows.length?expB("vehicles",()=>[["Vehicle","Year","Make/model","VIN","Plate","Driver","Location","Updated","Availability","Open defects","Fault codes","Odometer"],...rows.map(v=>[v.number,v.year,[v.make,v.model].filter(Boolean).join(" "),v.vin,v.plate,v.driver_name||"",addr(v).filter(Boolean).join(", "),mdy(v.last_located_at),(AVN[((FL.vinfo||{})[v.id]||{}).avail]||AVN.in_service)[0],bad[v.id]||0,v.open_faults||0,v.odometer?Math.round(v.odometer):""])]):""}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Vehicle ID / YMM</th><th>Driver name / ID</th><th>Asset ID</th><th>Location / updated (MDY PST)</th><th>Availability</th><th>Defects / faults</th><th>Camera</th>${ad?"<th>CRM truck</th>":""}<th></th></tr></thead><tbody>
   ${rows.map(v=>{const[a1,a2]=addr(v),info=(FL.vinfo||{})[v.id]||{},av=info.avail||"in_service";return`<tr class="ck" data-act="movp" data-id="${v.id}"><td><span class="mo-ln">${esc(String(v.number||v.id))}</span><small>${esc(ymmOf(v))}</small></td>
     <td>${v.driver_name?drvCell(v.driver_name):unid()}</td><td></td><td>${esc(a1)}${a2?", "+esc(a2):""}<small>${mdy(v.last_located_at)}</small></td>
     <td>${avChip(av)}</td>
     <td>${bad[v.id]?`<span class="mo-chip r" data-act="movp" data-id="${v.id}" data-t="health" style="cursor:pointer">${bad[v.id]} open defect${bad[v.id]>1?"s":""}</span> `:""}${Number(v.open_faults)?`<span class="mo-ln" data-act="movp" data-id="${v.id}" data-t="health">${v.open_faults} fault${v.open_faults>1?"s":""}</span>`:""}</td><td><button data-act="flcam" data-id="${v.id}" title="Dash cam events of this truck, last 30 days" style="background:none;border:0;cursor:pointer;padding:4px">${moI("cam","")}</button></td>
     ${ad?`<td onclick="event.stopPropagation()"><select class="mo-pill" data-chg="flmap" data-id="${v.id}"><option value="">Not linked</option>${tr.map(t=>`<option value="${esc(t.id)}" ${t.id===v.resource_id?"selected":""}>${esc(t.name)}</option>`).join("")}</select></td>`:""}
     <td>${dots([["View history","movp|"+v.id],["Update availability...","flav|"+v.id],["Share live location","fyshare|"+v.id],["Open in Motive",MO_URL+"fleetview/vehicles/summary/"+v.id]])}</td></tr>`}).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,vs.length)}`;
  $$("svg",b).forEach(s=>{if(s.closest("td"))s.setAttribute("width","18"),s.setAttribute("height","18")})}

ACT.flcam=el=>{(FL.f=FL.f||{}).sevents={from:dshift(today(),-29),to:today(),veh:el.dataset.id,sev:"all"};ACT.flgo({dataset:{s:"safety",t:"sevents"}})};

/* ---------- Fleet View > Drivers ---------- */
/* somebody who signed in to the Motive app once and never signed out counts as on duty 24 hours a day; that is not a person at work */
const onSince=r=>{if(!/on_duty|driving/.test(String(r.duty||"")))return"";const d=((r.recap||{}).on_duty_duration||[]).filter(x=>x.date<today()).sort((a,b)=>String(b.date).localeCompare(String(a.date)));let n=0;while(n<d.length&&Number(d[n].duration)>=86400-60)n++;return n>1?d[n-1].date:""};
async function tabDrv2(b){const mot=FL.drvs=await M2("drivers"),f=F(),low=s=>String(s||"").trim().toLowerCase(),have=new Set(mot.map(x=>low(x.name)));
  /* people marked in Who drove who have no Motive login */const crm={};((FL.x&&FL.x.drivers)||[]).forEach(d=>{const n=d.d;if(!n||have.has(low(n)))return;const o=crm[low(n)]=crm[low(n)]||{name:n,crm:1};if(!o.at||d.day>o.at){o.at=d.day;o.vid=d.v}});
  const rows0=[...mot.map(r=>({...r,since:onSince(r)})),...Object.values(crm)];
  const rows=rows0.filter(r=>{const on=!r.since&&/on_duty|driving/.test(String(r.duty||""));if(f.duty==="on"&&!on)return false;if(f.duty==="off"&&on)return false;return qok(r.name,r.company_id)});
  const lastAt=r=>String(r.crm?r.at:(r.last_trip||{}).at||"");
  const hrs=(r,from)=>{if(r.crm||r.since||!r.recap)return"";const s=["on_duty_duration","driving_duration"].reduce((a,k)=>a+(r.recap[k]||[]).filter(x=>x.date>=from).reduce((z,x)=>z+Number(x.duration||0),0),0);return hmS(s)};
  const wk0=dshift(today(),-((new Date(today()+"T12:00:00").getDay()+6)%7));
  rows.sort((a,c)=>f.sort==="upd"?lastAt(c).localeCompare(lastAt(a)):f.sort==="za"?String(c.name).localeCompare(String(a.name)):String(a.name).localeCompare(String(c.name)));
  const clk=s=>s==null?"":`<span class="${Number(s)<=0?"mo-zero":""}">${(()=>{const m=Math.round(Number(s)/60);return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0")})()}</span>`;
  b.innerHTML=`<div class="mo-fb">${srch("Search by name or ID")}${pill("duty","Duty status",[["on","On duty"],["off","Off duty"]])}<span class="sp"></span>${sortp([["az","Driver name (A→Z)"],["za","Driver name (Z→A)"],["upd","Last updated"]])}${rows.length?expB("drivers",()=>[["Driver","Last vehicle","Last seen","Where","Hours today","Hours this week"],...rows.map(r=>[r.name,r.crm?(vehOf(r.vid)||{}).number||"":r.vehicle||(r.last_trip||{}).number||"",r.crm?dOnly(r.at):r.last_trip?mdy(r.last_trip.at):"",r.crm?"":(r.last_trip||{}).where||"",hrs(r,today()),hrs(r,wk0)])]):""}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th style="width:60px"></th><th>Driver name / ID</th><th>Last vehicle</th><th>Location / updated (MDY PST)</th><th class="r">Break</th><th class="r">Drive</th><th class="r">Shift</th><th class="r">Cycle</th><th class="r">Hrs today</th><th class="r">Hrs this wk</th><th></th></tr></thead><tbody>
   ${rows.map(r=>{const c=r.since||r.crm?{}:r.clocks||{},on=!r.since&&/on_duty/.test(String(r.duty||"")),dr=/driving/.test(String(r.duty||""));return`<tr><td>${r.crm?"":`<span class="mo-duty ${dr?"d":on?"on":""}">${dr?"D":on?"ON":"OFF"}</span>`}</td>
     <td>${r.name?drvCell(r.name,r.company_id):"—"}${r.crm?'<small>Not in Motive</small>':r.since?`<small style="color:#b45309">Signed in to Motive since ${dOnly(r.since)} or before, never signed out</small>`:""}</td><td>${r.crm?vCell(r.vid):esc(r.vehicle||(r.last_trip&&r.last_trip.number)||"")}</td>
     <td>${r.crm?`<span class="mut">Drove</span><small>${dOnly(r.at)}</small>`:r.last_trip?`${esc(r.last_trip.where||"")}<small>${mdy(r.last_trip.at)}</small>`:""}</td><td class="r">${clk(c.break)}</td><td class="r">${clk(c.drive)}</td><td class="r">${clk(c.shift)}</td><td class="r">${clk(c.cycle)}</td><td class="r">${hrs(r,today())}</td><td class="r">${hrs(r,wk0)}</td>
     <td>${r.crm?"":dots([["Open in Motive",MO_URL+"fleetview/list/drivers"]])}</td></tr>`}).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,rows0.length)}`}

/* ---------- Fleet View > Assets ---------- */
async function tabAssets(b){const f=F();b.innerHTML=`<div class="mo-fb">${srch("Search by asset ID")}${pill("atype","Asset type",["Trailer","Container","Equipment"])}${pill("aavail","Availability",["In service","Out of service"])}</div>${empty("No assets found. Trailers and equipment with Motive asset gateways show here.","truck")}${foot(0,0)}`}

/* ---------- Fleet View > Trips and Compliance > Driving Events ---------- */
const TRCSV=rows=>[["Start","End","From","To","Miles","Minutes","Vehicle","Driver","Notes"],...rows.map(x=>[mdy(x.start),x.end?mdy(x.end):"",x.origin,x.destination,n2(x.miles).replace(/,/g,""),Math.round(Number(x.dur||0)/60),x.number,x.driver||"Unidentified",x.notes||""])];
async function tabTrips2(b,de){const[a,c]=rng(8,0),f=F();const rows0=FL.trows=await M2("trips",{from:a,to:c,vehicle_id:f.veh||""});
  const rows=rows0.filter(r=>{if(f.drv==="unid"&&r.driver)return false;if(f.drv&&f.drv!=="unid"&&r.driver!==f.drv)return false;if(f.asg==="assigned"&&!r.driver)return false;if(f.asg==="unassigned"&&r.driver)return false;if(f.st&&r.status!==f.st)return false;if(f.oth==="notes"&&!r.notes)return false;return qok(r.origin,r.destination,r.notes,r.driver,r.number)});
  if(f.sort==="old")rows.reverse();if(f.sort==="dist")rows.sort((x,y)=>Number(y.miles||0)-Number(x.miles||0));if(f.sort==="long")rows.sort((x,y)=>Number(y.dur||0)-Number(x.dur||0));const vs=FL.vs.vehicles||[],drs=[...new Set(rows0.map(r=>r.driver).filter(Boolean))];
  const place=s=>{const p=String(s||"").split(",");return p.length>2?p.slice(-2).join(",").replace(/\s\d{5}$/,"").trim():s};
  b.innerHTML=`<div class="mo-fb">${drPill(8,0)}${srch("Search by place")}${pill("veh","Vehicle",vs.map(v=>[v.id,v.number]))}${pill("drv","Driver",[["unid","Unidentified"],...drs.map(d=>[d,d])])}${pill("st","Status",[["complete","Complete"],["in_progress","In progress"]])}${pill("asg","Assignment",[["assigned","Assigned"],["unassigned","Unidentified"]])}${pill("oth","Other",[["notes","Has notes"]])}<span class="sp"></span>${sortp([["new","Origin time (latest)"],["old","Origin time (oldest)"],["dist","Distance (longest)"],["long","Duration (longest)"]])}${rows.length?expB("trips",()=>TRCSV(rows)):""}</div>${a<dshift(c,-91)?`<p class="mo-note" style="padding:0 26px;margin:0 0 6px">Trips are shown for at most 92 days at a time: these are the last 92 days of the dates you picked.</p>`:""}
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr>${de?'<th style="width:60px">Type</th>':""}<th>Origin (MDY PST)</th><th>Destination (MDY PST)</th><th class="r">Dist. (mi) / duration</th><th>Vehicle ID / mode</th><th>Driver / ID</th><th>Notes</th><th></th></tr></thead><tbody>
   ${rows.map((r,i)=>`<tr class="ck" data-act="fltrip" data-i="${rows0.indexOf(r)}">${de?'<td><span class="mo-chip" style="background:#16a34a;color:#fff;border-radius:10px;font-weight:700">D</span></td>':""}
     <td>${de?mdyN(r.start):mdy(r.start)}<small>${esc(de?place(r.origin):(r.origin||""))}</small></td><td>${de?mdyN(r.end):mdy(r.end)}<small>${esc(de?place(r.destination):(r.destination||""))}</small></td>
     <td class="r">${n2(r.miles)}<small>${hms(r.dur)}</small></td><td>${vCell(r.vehicle_id,r.number)}<small>${r.type==="driving"?"Regulated":esc(nice(r.type))}</small></td><td>${r.driver?drvCell(r.driver):unid()}</td><td>${r.notes?esc(r.notes):'<span class="mut">—</span>'}</td>
     <td>${dots([["View on map","fltrip|"+rows0.indexOf(r)],["Vehicle history","movp|"+r.vehicle_id],["Set driver...","fxtd|"+rows0.indexOf(r)]])}</td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,null).replace(" results"," results")}`;
  $$("[data-act=momenu]",b).forEach(x=>{const it=JSON.parse(x.dataset.items);x.dataset.items=JSON.stringify(it)})}

/* ---------- vehicle page: Fleet View / Vehicles / 9 (2018 HINO ...) with History, Summary, Health ---------- */
function vpShell(){const v=vehOf(FL.vid)||{};return`<header class="mo-head"><div class="mo-title mo-crumb"><a data-act="flgo" data-s="fleet" data-t="map">Fleet View</a> / <a data-act="flgo" data-s="fleet" data-t="vehicles">Vehicles</a> / <b>${esc(String(v.number||FL.vid))} (${esc([v.year,v.make,v.model].filter(Boolean).join(" "))})</b></div>
  <button class="mo-hb" data-act="movlive">Go to Live</button><a class="mo-hb" href="${MO_URL}fleetview/vehicles/summary/${FL.vid}" target="_blank" rel="noopener">Edit ${moI("ext")}</a></header>
  <nav class="mo-tabs">${[["history","History"],["summary","Summary"],["health","Health"]].map(t=>`<span class="mo-tab${FL.vtab===t[0]?" on":""}" data-act="movtab" data-t="${t[0]}">${t[1]}</span>`).join("")}</nav><div id="flbody" class="mo-body"></div>`}
ACT.movp=el=>{FL.vid=Number(el.dataset.id);FL.vtab=el.dataset.t||"history";if(el.dataset.d)FL.vday=el.dataset.d;stopTimer();VIEWS.fleet().catch(fail)};
ACT.movtab=el=>{FL.vtab=el.dataset.t;keepAt();$$(".mo-tab").forEach(b=>b.classList.toggle("on",b.dataset.t===FL.vtab));vpBody().catch(fail)};
ACT.movlive=()=>{FL.lsel=FL.vid;FL.vid=null;FL.mview=null;FL.sec="fleet";FL.tab="map";VIEWS.fleet().catch(fail)};
async function vpBody(){const b0=$("#flbody");if(!b0)return;FL.tmap=null;
  /* a fresh box each time, so a slow answer for the tab before can't draw over this one */const b=b0.cloneNode(false);b.innerHTML='<p class="mut" style="padding:20px">Loading…</p>';b0.replaceWith(b);try{await ({history:vpHistory,summary:vpSummary,health:vpHealth}[FL.vtab||"history"]||vpHistory)(b)}catch(e){b.innerHTML=`<div class="banner bad" style="margin:20px">${esc(e.message||String(e))}</div>`}}
/* ---------- Truck page > History: Motive's day timeline (drives and stops), route map with arrows, stops, safety and idle marks, and the day bar ---------- */
const H_CSS=`<style id="mohcss">
.mo-vp{height:calc(100vh - 150px)!important;max-height:calc(100vh - 150px);flex:none!important;min-height:520px!important;grid-template-rows:100%}.mo-vpl{min-height:0;overflow:hidden}.mo-vpm{min-height:0}.mo-ht{flex:1;min-height:0;overflow:auto;padding:4px 0 8px}
.mo-hr{display:grid;grid-template-columns:62px 22px 1fr 22px;padding:0 14px 0 8px;cursor:pointer;position:relative;font-size:13px}
.mo-hr:hover{background:#f7f8fa}.mo-hr.on{background:#f3f4f6}
.mo-hr .htt{color:#4b5563;font-size:12px;text-align:right;padding:12px 6px 0 0;white-space:nowrap}
.mo-hr .hln{position:relative}.mo-hr .hln:before{content:"";position:absolute;left:10px;top:0;bottom:0;width:2px;background:#d1d5db}
.mo-hr.dr .hln:before{background:#16a34a}.mo-hr.first .hln:before{top:16px}.mo-hr.last .hln:before{bottom:calc(100% - 18px)}
.mo-hr .hmk{position:absolute;left:6px;top:13px;width:10px;height:10px;border-radius:50%;background:#16a34a}
.mo-hr.st .hmk{left:7px;width:8px;height:8px;border-radius:1px;background:#6b7280}
.mo-hr .hbd{padding:10px 0 12px 4px;border-bottom:1px solid #eef0f3;min-width:0}
.mo-hr .hgr{color:#16a34a;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.mo-hr .hsub{color:#4b5563;font-size:12px;margin-top:4px;display:flex;align-items:center;gap:5px;flex-wrap:wrap}
.mo-hr .hcv{padding-top:11px;color:#6b7280}.mo-hr .hcv svg{width:14px;height:14px}
.mo-hic{display:inline-grid;place-items:center;width:15px;height:15px;border-radius:50%;background:#4b5563;color:#fff}.mo-hic svg{width:9px;height:9px}
.mo-hx .hcap{font-size:10px;letter-spacing:.05em;color:#6b7280;text-transform:uppercase;margin-top:2px}
.mo-hx .had{margin-bottom:8px}.mo-hx .hdl{display:flex;gap:8px;font-size:12px;margin-top:6px}.mo-hx .hdl b{font-weight:500;color:#1b6fd8}
.mo-htot{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid var(--ml);padding:10px 18px;font-size:12px;gap:8px}
.mo-htot small{display:block;color:#6b7280;text-transform:uppercase;font-size:10px;letter-spacing:.04em}
.mo-hm{position:relative;flex:1;min-height:420px}.mo-hm .fl-map{position:absolute;inset:0;height:auto!important}
.mo-hcam{position:absolute;left:18px;bottom:18px;width:178px;z-index:500;background:#2b2d31;color:#fff;border-radius:4px;overflow:hidden;box-shadow:0 2px 8px #0004}
.mo-hcam .hch{display:flex;justify-content:space-between;align-items:center;background:#fff;color:#111;font-size:12.5px;padding:5px 8px;font-weight:500}.mo-hcam .hch span{font-size:10px;color:#4b5563}
.mo-hcam .hci{height:96px;display:grid;place-items:center;font-size:11.5px;font-weight:600}.mo-hcam img{width:100%;height:96px;object-fit:cover;display:block}.mo-hcam .hci{padding:0}.mo-vp{isolation:isolate}.mo-hcam .hcl{position:relative;cursor:pointer;width:100%}.mo-hcam .hpl,.mo-thp{position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}.mo-hcam .hpl svg{width:30px!important;height:30px!important;fill:#fff;stroke:#fff;filter:drop-shadow(0 1px 3px #000a)}.mo-thw{position:relative;display:inline-block}.mo-thp svg{width:18px!important;height:18px!important;fill:#fff;stroke:#fff;filter:drop-shadow(0 1px 2px #000a)}
.mo-hleg{position:absolute;right:12px;bottom:14px;z-index:500}
.mo-hlay{position:absolute;right:12px;top:12px;z-index:500;display:flex;flex-direction:column;gap:6px}
.mo-hlay button{width:32px;height:32px;border-radius:4px;border:0;background:#fff;box-shadow:0 1px 4px #0003;display:grid;place-items:center;cursor:pointer;font-size:12px}
.mo-hbar{border-top:1px solid var(--ml);padding:6px 18px 0;position:relative}
.mo-hseg{position:relative;height:30px;margin:0 6px}
.mo-hseg .htr{position:absolute;left:0;right:0;top:19px;height:4px;background:#d1d5db;border-radius:2px}
.mo-hseg .hss{position:absolute;top:19px;height:4px;background:#16a34a}.mo-hseg .hss.hsi{background:#f5b301}
.mo-hseg .hse{position:absolute;top:0;transform:translateX(-50%);width:15px;height:15px;border-radius:50%;background:#fff;border:1px solid #9ca3af;display:grid;place-items:center;color:#4b5563}.mo-hseg .hse svg{width:9px;height:9px}
.mo-hseg input{position:absolute;left:-6px;right:-6px;top:11px;width:calc(100% + 12px);margin:0;background:transparent;-webkit-appearance:none;appearance:none;height:20px}
.mo-hseg input::-webkit-slider-runnable-track{background:transparent;height:20px}
.mo-hseg input::-webkit-slider-thumb{-webkit-appearance:none;width:16px;height:16px;border-radius:50%;background:#111;border:2px solid #fff;box-shadow:0 0 0 1px #111;margin-top:2px;cursor:pointer}
.mo-hseg input::-moz-range-thumb{width:14px;height:14px;border-radius:50%;background:#111;border:2px solid #fff}
.mo-hseg input::-moz-range-track{background:transparent}
.mo-hticks{display:flex;justify-content:space-between;font-size:10.5px;color:#4b5563;margin:2px 6px 0}
.mo-hpr{display:grid;grid-template-columns:44px 130px 1fr 90px;gap:16px;align-items:center;border-top:1px solid var(--ml);margin-top:8px;padding:8px 0 10px;font-size:12px}
.mo-hpr small{display:block;font-size:9.5px;color:#6b7280;text-transform:uppercase;letter-spacing:.04em}
.mo-hpr .hpb{width:34px;height:34px;border-radius:50%;border:0;background:transparent;display:grid;place-items:center;cursor:pointer;color:#111}.mo-hpr .hpb svg{width:18px;height:18px;fill:#111}
.mo-ha{color:#16a34a;font-size:13px;line-height:1;text-shadow:0 0 2px #fff;font-weight:900}
.mo-hsq{width:12px;height:12px;background:#fff;border:2px solid #4b5563;border-radius:2px;box-sizing:border-box}
.mo-hev{width:20px;height:20px;border-radius:50%;background:#fff;border:1.5px solid #6b7280;display:grid;place-items:center;color:#374151;box-shadow:0 1px 3px #0005}.mo-hev svg{width:11px;height:11px}
.mo-hid{width:20px;height:20px;border-radius:4px;background:#fff;border:1.5px solid #6b7280;display:grid;place-items:center;color:#374151;box-shadow:0 1px 3px #0005}.mo-hid svg{width:11px;height:11px}
.mo-hcur{width:0;height:0;border-left:8px solid transparent;border-right:8px solid transparent;border-bottom:16px solid #16a34a;filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)}
.mo-hst{width:14px;height:14px;border-radius:50%;background:#fff;border:3px solid #16a34a;box-sizing:border-box}
</style>`;
const HSHIELD='<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5z"/></svg>';
const HIDLE='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="4" y="3" width="10" height="18" rx="1"/><path d="M14 8h3l2 3v7a2 2 0 01-4 0v-4h-1"/></svg>';
const HPLAY='<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>',HPAUSE='<svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
/* Motive writes 53m 47s, 2h 15m 18s; miles under 1 with two decimals */
const hdur=s=>{s=Math.max(0,Math.round(Number(s)||0));const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return(h?h+"h ":"")+(h||m?m+"m ":"")+x+"s"};
const hmi=m=>{m=Number(m)||0;return(m<1?m.toFixed(2).replace(/0$/,""):Math.round(m))+" mi"};
const hhm=s=>{s=Math.round((Number(s)||0)/60);const h=Math.floor(s/60),m=s%60;return(h?h+" hr ":"")+m+" min"+(m===1?"":"s")};
const hsplit=a=>{a=String(a||"");const i=a.indexOf(",");return i<0?[a,""]:[a.slice(0,i),a.slice(i+1).trim()]};
/* GPS points Motive sends as 0,0 or as a single jump hundreds of miles away are dropped, so the route only shows where the truck really was */
const hkm=(a,b)=>{const r=Math.PI/180,x=(b[2]-a[2])*r*Math.cos((a[1]+b[1])/2*r),y=(b[1]-a[1])*r;return Math.sqrt(x*x+y*y)*6371};
function hclean(pts){const ok=pts.filter(p=>p&&isFinite(p[1])&&isFinite(p[2])&&Math.abs(p[1])>1&&Math.abs(p[2])>1&&Math.abs(p[1])<=90&&Math.abs(p[2])<=180);
  return ok.filter((p,i)=>{const a=ok[i-1],c=ok[i+1];if(!a||!c)return true;const da=hkm(a,p),dc=hkm(p,c),dt=Math.max(1,p[0]-a[0]);return!(da>50&&dc>50&&hkm(a,c)<50)&&!(da/dt*3600>200&&da>20)})}
const hep=t=>new Date(t).getTime()/1000;
const hday0=d=>{const d0=new Date(d+"T00:00:00Z");const off=new Date(d0.toLocaleString("en-US",{timeZone:"America/Los_Angeles"}))-new Date(d0.toLocaleString("en-US",{timeZone:"UTC"}));return(d0.getTime()-off)/1000};
const hclock=e=>new Date(e*1000).toLocaleTimeString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"2-digit"});
function hbear(a,b){const r=Math.PI/180,y=Math.sin((b[1]-a[1])*r)*Math.cos(b[0]*r),x=Math.cos(a[0]*r)*Math.sin(b[0]*r)-Math.sin(a[0]*r)*Math.cos(b[0]*r)*Math.cos((b[1]-a[1])*r);return(Math.atan2(y,x)/r+360)%360}

async function vpHistory(b){FL.vday=FL.vday||today();const id=FL.vid;if(!$("#mohcss"))document.head.insertAdjacentHTML("beforeend",H_CSS);
  /* like Motive, a trip that started the evening before and ended on this day belongs to this day too, with its whole route */
  const pday=dshift(FL.vday,-1),ld=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
  const [all,pts0,rr]=await Promise.all([M2("trips",{from:pday,to:FL.vday,vehicle_id:id}),M("track",{vehicle_id:id,day:FL.vday}),R(["idle_events","driver_performance_events"],pday,FL.vday).catch(()=>({}))]);
  const trips=(all||[]).filter(r=>ld(r.start)===FL.vday||(r.end&&ld(r.end)===FL.vday));trips.sort((a,c)=>new Date(a.start)-new Date(c.start));
  let pts=hclean(pts0||[]);const early=trips.filter(r=>ld(r.start)<FL.vday);if(early.length){const t0=Math.min(...early.map(r=>hep(r.start)));try{const pv=await M("track",{vehicle_id:id,day:pday});pts=hclean((pv||[]).filter(p=>p[0]>=t0)).concat(pts)}catch(_){}}
  const D0=hday0(FL.vday),D1=D0+86400,NOW=Date.now()/1000,mine=x=>String(x.vehicle_id)===String(id);
  const idl=(rr.idle_events||[]).filter(mine).map(x=>({s:hep(x.d.start_time),e:hep(x.d.end_time||x.d.start_time),lat:x.d.lat,lon:x.d.lon})).filter(x=>x.e>x.s);
  const evs=(rr.driver_performance_events||[]).filter(mine).map(x=>({t:hep(x.d.start_time||x.at),lat:x.d.lat,lon:x.d.lon,x})).filter(x=>x.t>=Math.min(D0,...trips.map(r=>hep(r.start)))&&x.t<D1);
  /* timeline: each drive, then the stop after it (until the next drive, or the end of the day) */
  const items=[];trips.forEach((r,i)=>{const s=hep(r.start),e=hep(r.end||r.start);items.push({k:"d",i,s,e,r,ev:evs.filter(v=>v.t>=s&&v.t<=e).length,idle:idl.reduce((a,x)=>a+Math.max(0,Math.min(x.e,e)-Math.max(x.s,s)),0)});
    const nx=trips[i+1],se=nx?hep(nx.start):Math.min(D1,NOW);if(e<D1&&se>e){const idle=idl.reduce((a,x)=>a+Math.max(0,Math.min(x.e,se)-Math.max(x.s,e)),0);items.push({k:"s",i,s:e,e:se,r,idle,open:!nx})}});
  const drv=trips.reduce((a,r)=>a+Number(r.dur||0),0),mi2=trips.reduce((a,r)=>a+Number(r.miles||0),0),stops=items.filter(x=>x.k==="s"),stT=stops.reduce((a,x)=>a+(x.e-x.s),0);
  FL.hitems=items;FL.vtrips=trips;FL.vpts=pts;FL.hidl=idl;FL.hevs=evs;FL.hD0=D0;FL.hsel=null;
  if(evs.length)moClips({vehicle_id:Number(id),day:FL.vday}).then(()=>{if(FL.vid!==id)return;const cam=$("#mo_hcam"),sl=$("#mo_pr");if(cam)cam.dataset.k="";if(sl)moScrub(Number(sl.value))});
  const row=(x,n)=>{const cls=`mo-hr ${x.k==="d"?"dr":"st"}${n===0?" first":""}${n===items.length-1?" last":""}`;
    if(x.k==="d")return`<div class="${cls}" data-act="mohsel" data-n="${n}"><div class="htt">${hclock(x.s)}</div><div class="hln"><i class="hmk"></i></div><div class="hbd" id="mohb${n}"><div class="hgr">${hdur(x.r.dur)} · ${hmi(x.r.miles)}${x.idle>=60?` · ${Math.round(x.idle/60)}m idle`:""}${x.ev?` · <span class="mo-hic" title="${x.ev} safety event${x.ev>1?"s":""}">${HSHIELD}</span>`:""}</div></div><div class="hcv">${moI("chev")}</div></div>`;
    const[a1,a2]=hsplit(x.r.destination);return`<div class="${cls}" data-act="mohsel" data-n="${n}"><div class="htt">${hclock(x.s)}</div><div class="hln"><i class="hmk"></i></div><div class="hbd"><div>${esc(a1)}</div><div>${esc(a2)}</div>${x.open&&x.e>=NOW-120?"":`<div class="hsub">${hdur(x.e-x.s)}${x.idle>=60?` · ${Math.round(x.idle/60)}m idle · <span class="mo-hic">${HIDLE}</span>`:""}</div>`}</div><div></div></div>`};
  if(!b.isConnected)return;
  b.innerHTML=`<div class="mo-vp"><div class="mo-vpl"><div class="dt"><input type="date" value="${FL.vday}" data-chg="movday"><button class="mo-hb icon" data-act="movdn" data-n="-1">${moI("left")}</button><button class="mo-hb icon" data-act="movdn" data-n="1" ${FL.vday>=today()?"disabled":""}>${moI("right")}</button>${ACT.fyvid?`<button class="mo-hb icon" data-act="mohvid" title="Request the dash cam video of this moment">${moI("cam")}</button>`:""}</div>
    <div class="mo-ht">${items.map(row).join("")||'<p class="mut" style="padding:14px 18px;font-size:13px">No trips this day.</p>'}</div>
    <div class="mo-htot"><div><small>Total driving</small>${hhm(drv)}<br>${Math.round(mi2)} mi</div><div><small>Total stops</small>${hhm(stT)}<br>${stops.length} stop${stops.length===1?"":"s"}</div></div></div>
   <div class="mo-vpm"><div class="mo-hm"><div id="fltmap" class="fl-map"></div>
     <div class="mo-hlay"><button title="Map or satellite" data-act="mohlay">${moI("fleet")}</button><button title="Full screen" data-act="mohfs">⤢</button></div>
     <div class="mo-hcam"><div class="hch">Cameras <span>ROAD</span></div><div class="hci" id="mo_hcam">No image available</div></div>
     <div class="mo-hleg"><button class="mo-hb" data-act="mohleg">Legend</button></div></div>
    <div class="mo-hbar"><div class="mo-hseg" id="mo_hseg"></div><div class="mo-hticks" id="mo_hticks"></div>
     <div class="mo-hpr"><button class="hpb" data-act="moplay">${HPLAY}</button><div><small>Date / time</small><span id="mo_pt">—</span></div><div><small>Location</small><span id="mo_pl">—</span></div><div style="text-align:right"><small>Speed</small><span id="mo_ps">0 mph</span></div></div></div></div></div>`;
  try{await leaflet()}catch(e){return}
  const m=FL.tmap=L.map("fltmap",{zoomControl:false});L.control.zoom({position:"topright"}).addTo(m);
  FL.hsat=L.layerGroup([L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Imagery &copy; Esri"}),L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",{maxZoom:19}),L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,opacity:.7})]).addTo(m);
  FL.hroad=L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:"&copy; OpenStreetMap"});
  /* .mo-hlay sits under the zoom buttons */const zc=m.getContainer().querySelector(".leaflet-top.leaflet-right");if(zc)zc.style.marginTop="86px";
  const ll=pts.map(p=>[p[1],p[2]]);FL.hlayer=L.layerGroup().addTo(m);
  if(ll.length>1){L.polyline(ll,{color:"#22c55e",weight:5,opacity:.95}).addTo(FL.hlayer);
    /* direction arrows along the route, like Motive */let acc=0,last=ll[0];const step=Math.max(1,Math.floor(ll.length/28));for(let i=step;i<ll.length;i+=step){const a=ll[i-step],c=ll[i];if(Math.abs(a[0]-c[0])+Math.abs(a[1]-c[1])<1e-4)continue;
      L.marker(c,{interactive:false,icon:L.divIcon({className:"",html:`<div class="mo-ha" style="transform:rotate(${hbear(a,c)-90}deg)">›</div>`,iconSize:[12,12],iconAnchor:[6,6]})}).addTo(FL.hlayer)}}
  const okp=(a,b)=>a!=null&&b!=null&&Math.abs(a)>1&&Math.abs(b)>1;trips.forEach((r,i)=>{if(i===0&&okp(r.olat,r.olon))L.marker([r.olat,r.olon],{icon:L.divIcon({className:"",html:'<div class="mo-hst"></div>',iconSize:[14,14],iconAnchor:[7,7]})}).bindTooltip("Start "+hclock(hep(r.start))).addTo(FL.hlayer);
    if(okp(r.dlat,r.dlon))L.marker([r.dlat,r.dlon],{icon:L.divIcon({className:"",html:'<div class="mo-hsq"></div>',iconSize:[12,12],iconAnchor:[6,6]})}).bindTooltip(esc(r.destination||"Stop")+"<br>"+hclock(hep(r.end))).addTo(FL.hlayer)});
  evs.filter(v=>okp(v.lat,v.lon)).forEach(v=>L.marker([v.lat,v.lon],{icon:L.divIcon({className:"",html:`<div class="mo-hev">${HSHIELD}</div>`,iconSize:[20,20],iconAnchor:[10,10]})}).bindTooltip(esc(behName(v.x))+" · "+hclock(v.t)+" · click to play").on("click",()=>moClipOpen(v.x)).addTo(FL.hlayer));
  idl.filter(x=>okp(x.lat,x.lon)&&x.e-x.s>=300&&x.e>D0-6*3600).forEach(x=>L.marker([x.lat,x.lon],{icon:L.divIcon({className:"",html:`<div class="mo-hid">${HIDLE}</div>`,iconSize:[20,20],iconAnchor:[10,10]})}).bindTooltip("Idle "+hdur(x.e-x.s)+" · "+hclock(x.s)).addTo(FL.hlayer));
  const v=vehOf(id);FL.pm=L.marker(ll.length?ll[ll.length-1]:v&&v.last_lat!=null?[v.last_lat,v.last_lon]:[32.68,-117.1],{icon:L.divIcon({className:"",html:'<div class="mo-hcur" id="mo_hcur"></div>',iconSize:[16,16],iconAnchor:[8,10]}),zIndexOffset:1000}).addTo(m);
  const fit=()=>{try{m.invalidateSize();if(ll.length>1)m.fitBounds(L.latLngBounds(ll),{padding:[50,50]});else m.setView(FL.pm.getLatLng(),ll.length?15:12)}catch(_){}};fit();setTimeout(fit,250);
  hBar(D0,Math.min(D1,Math.max(NOW,D0+60)),true);moScrub(1e9);
  /* no stored route for a day with drives: ask Motive for that day's GPS points, then draw again */
  const inDay=pts.filter(p=>p[0]>=D0&&p[0]<D1).length,key=id+":"+FL.vday;FL.hreq=FL.hreq||{};
  if((!trips.length||inDay<trips.length*8)&&FL.vday<today()&&!FL.hreq[key]){FL.hreq[key]=1;const note=document.createElement("div");note.className="mo-hcam";note.style.cssText="left:50%;bottom:auto;top:12px;transform:translateX(-50%);width:auto;padding:8px 12px;font-size:12.5px;background:#111";note.textContent="Loading this day's route from Motive…";$(".mo-hm").appendChild(note);
    try{await restCall("crm_motive_fetch_day",{p:{vehicle_id:id,day:FL.vday}},true)}catch(_){}
    setTimeout(()=>{if(FL.vid===id&&key===id+":"+FL.vday&&(FL.vtab||"history")==="history"&&$("#fltmap"))vpBody().catch(fail)},9000)}
  else if(trips.length&&inDay<trips.length*8){const note=document.createElement("div");note.className="mo-hcam";note.style.cssText="left:50%;bottom:auto;top:12px;transform:translateX(-50%);width:auto;padding:8px 12px;font-size:12.5px;background:#111";note.textContent="Motive has no GPS route stored for part of this day.";$(".mo-hm").appendChild(note)}}

/* the bar under the map: driving in green, idling in yellow, safety events above it; a whole day, or one drive once picked */
ACT.mohvid=()=>{const[s,e]=FL.hw||[FL.hD0,FL.hD0],t=Math.min(s+(e-s)*Number(($("#mo_pr")||{}).value||0)/1000,e-60,Date.now()/1000-120),D={timeZone:"America/Los_Angeles"};ACT.fyvid({dataset:{v:FL.vid,d:new Date(t*1000).toLocaleDateString("en-CA",D),t:new Date(t*1000).toLocaleTimeString("en-GB",{...D,hour:"2-digit",minute:"2-digit"})}})};
function hBar(s,e,day){/* the labels show 24 hours, so the bar does too; the slider stops at now */const cap=e;if(day)e=s+86400;FL.hw=[s,e];FL.hmax=day?Math.max(1,Math.min(1000,Math.floor((cap-s)/(e-s)*1000))):1000;const w=e-s||1,P=t=>Math.max(0,Math.min(100,(t-s)/w*100)),el=$("#mo_hseg"),tk=$("#mo_hticks");if(!el)return;
  const segs=(FL.vtrips||[]).map(r=>[hep(r.start),hep(r.end||r.start)]).filter(x=>x[1]>s&&x[0]<e).map(x=>`<i class="hss" style="left:${P(x[0])}%;width:${Math.max(.3,P(x[1])-P(x[0]))}%"></i>`).join("");
  const id=(FL.hidl||[]).filter(x=>x.e>s&&x.s<e).map(x=>`<i class="hss hsi" style="left:${P(x.s)}%;width:${Math.max(.3,P(x.e)-P(x.s))}%"></i>`).join("");
  const ev=(FL.hevs||[]).filter(x=>x.t>=s&&x.t<=e).map(x=>`<i class="hse" style="left:${P(x.t)}%" title="${esc(behName(x.x))} · ${hclock(x.t)}">${HSHIELD}</i>`).join("");
  el.innerHTML=`<div class="htr"></div>${segs}${id}${ev}<input type="range" id="mo_pr" min="0" max="1000" value="1000">`;
  tk.innerHTML=day?"<span>12</span><span>6</span><span>12</span><span>6</span><span>12</span>":`<span>${hclock(s)}</span><span>${hclock(e)}</span>`;
  const sl=$("#mo_pr");sl.oninput=()=>moScrub(Number(sl.value))}

function moScrub(v){const pts=FL.vpts||[],[s,e]=FL.hw||[0,0];v=Math.min(FL.hmax||1000,v);const t=s+(e-s)*v/1000;let p=null;for(const q of pts){if(q[0]<=t)p=q;else break}if(!p&&pts.length)p=pts[0];
  const sl=$("#mo_pr");if(sl&&Number(sl.value)!==v)sl.value=v;
  const a=$("#mo_pt"),bb=$("#mo_pl"),c=$("#mo_ps");
  if(a)a.innerHTML=new Date(Math.min(t,Date.now()/1000)*1000).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric"})+"<br>"+hclock(Math.min(t,Date.now()/1000))+" PST";
  if(!p){if(bb)bb.textContent="—";return}
  const i=pts.indexOf(p),nx=pts[i+1]||p,moving=Number(p[3]||0)>2&&nx!==p;
  if(FL.pm){FL.pm.setLatLng([p[1],p[2]]);const ic=document.getElementById("mo_hcur");if(ic){ic.style.transform=`rotate(${moving?hbear([p[1],p[2]],[nx[1],nx[2]]):0}deg)`;ic.style.borderBottomColor=moving?"#16a34a":"#111"}}
  if(bb)bb.innerHTML=esc(String(p[6]||"").toUpperCase())+`<br>${Number(p[1]).toFixed(5)}, ${Number(p[2]).toFixed(5)}`;if(c)c.textContent=Math.round(Number(p[3]||0))+" mph";
  /* the camera box shows the dashcam picture of a safety event within 2 minutes, when Motive sent one */
  const cam=$("#mo_hcam");if(cam){const ev=(FL.hevs||[]).find(x=>Math.abs(x.t-t)<=120),eid=ev&&String(ev.x.id||ev.x.d.id),c=eid&&FL.clips[eid],pic=clipPic(c),k=c?eid+"|"+(pic||""):"none";
    if(cam.dataset.k!==k){cam.dataset.k=k;cam.innerHTML=c?`<div class="hcl" data-act="moclipev" data-e="${esc(eid)}" title="Play the dashcam clip">${pic?`<img src="${esc(pic)}" alt="">`:'<div style="height:96px;background:#000"></div>'}${clipHasVid(c)?`<span class="hpl">${moI("play")}</span>`:""}</div>`:"No image available"}}}

ACT.moplay=el=>{const sl=$("#mo_pr");if(!sl)return;if(FL.ptimer){clearInterval(FL.ptimer);FL.ptimer=null;el.innerHTML=HPLAY;return}if(Number(sl.value)>=(FL.hmax||1000))sl.value=0;el.innerHTML=HPAUSE;
  FL.ptimer=setInterval(()=>{const s=$("#mo_pr");if(!s){clearInterval(FL.ptimer);FL.ptimer=null;return}const v=Math.min(FL.hmax||1000,Number(s.value)+3);s.value=v;moScrub(v);if(v>=(FL.hmax||1000)){clearInterval(FL.ptimer);FL.ptimer=null;const b2=$(".mo-hpr .hpb");if(b2)b2.innerHTML=HPLAY}},60)};

/* picking a drive opens its origin, destination and driver, zooms the map to it and narrows the bar to it, like Motive; picking a stop zooms to the stop */
ACT.mohsel=el=>{const n=Number(el.dataset.n),x=(FL.hitems||[])[n];if(!x)return;const was=FL.hsel;
  $$(".mo-hr").forEach(r=>r.classList.remove("on"));$$(".mo-hx").forEach(z=>z.remove());$$(".mo-hr .hbd").forEach(z=>z.style.display="");
  if(FL.hseg){FL.hseg.remove();FL.hseg=null}
  if(was===n){FL.hsel=null;const D0=FL.hD0;hBar(D0,Math.min(D0+86400,Math.max(Date.now()/1000,D0+60)),true);moScrub(1000);try{const ll=(FL.vpts||[]).map(p=>[p[1],p[2]]);if(ll.length>1)FL.tmap.fitBounds(L.latLngBounds(ll),{padding:[50,50]})}catch(_){}return}
  FL.hsel=n;el.classList.add("on");
  if(x.k==="d"){const r=x.r,[o1,o2]=hsplit(r.origin),[d1,d2]=hsplit(r.destination),bd=el.querySelector(".hbd");bd.style.display="none";
    bd.insertAdjacentHTML("afterend",`<div class="hbd mo-hx"><div class="hcap">Origin</div><div class="had">${esc(o1)}<br>${esc(o2)}</div><div class="hcap">Destination</div><div class="had">${esc(d1)}<br>${esc(d2)}</div><div class="hsub" style="color:#111">${hdur(r.dur)} · ${hmi(r.miles)}${x.ev?` · <span class="mo-hic">${HSHIELD}</span>`:""}</div><div class="hdl"><b>Driver</b>${r.driver?esc(r.driver):unid()}</div></div>`);
    const seg=(FL.vpts||[]).filter(p=>p[0]>=x.s&&p[0]<=x.e).map(p=>[p[1],p[2]]);
    if(FL.tmap&&seg.length>1){FL.hseg=L.polyline(seg,{color:"#15803d",weight:7,opacity:1}).addTo(FL.tmap);FL.tmap.fitBounds(FL.hseg.getBounds(),{padding:[60,60]})}else if(FL.tmap&&Math.abs(r.olat||0)>1&&Math.abs(r.dlat||0)>1)FL.tmap.fitBounds([[r.olat,r.olon],[r.dlat,r.dlon]],{padding:[60,60]});
    hBar(x.s,x.e,false);moScrub(0)}
  else{const r=x.r;if(FL.tmap&&Math.abs(r.dlat||0)>1)FL.tmap.setView([r.dlat,r.dlon],16);const D0=FL.hD0;hBar(D0,Math.min(D0+86400,Math.max(Date.now()/1000,D0+60)),true);const [s,e]=FL.hw;moScrub(Math.round((x.s-s)/(e-s)*1000)+1)}};
ACT.movtrip=el=>ACT.mohsel(el);
ACT.mohlay=()=>{const m=FL.tmap;if(!m)return;if(m.hasLayer(FL.hsat)){m.removeLayer(FL.hsat);FL.hroad.addTo(m)}else{m.removeLayer(FL.hroad);FL.hsat.addTo(m)}};
ACT.mohfs=()=>{const w=$(".mo-hm");if(!w)return;if(document.fullscreenElement)document.exitFullscreen();else if(w.requestFullscreen)w.requestFullscreen().then(()=>setTimeout(()=>FL.tmap&&FL.tmap.invalidateSize(),200)).catch(()=>{})};
ACT.mohleg=el=>{const h=el.parentNode,ex=h.querySelector(".mo-legbox");if(ex){ex.remove();return}h.insertAdjacentHTML("beforeend",`<div class="mo-legbox" style="bottom:36px;right:0"><b>History</b><div><i style="background:#22c55e"></i>Route (arrows show direction)</div><div><i style="background:#fff;border:2px solid #16a34a;border-radius:50%"></i>Start of day</div><div><i style="background:#fff;border:2px solid #4b5563"></i>Stop</div><div><i style="background:#fff;border:1px solid #6b7280;border-radius:50%"></i>Safety event</div><div><i style="background:#fff;border:1px solid #6b7280"></i>Idling 5 min or more</div><div><i style="background:#f5b301"></i>Idling on the bar</div></div>`)};
CHG.movday=el=>{FL.vday=el.value||today();vpBody().catch(fail)};ACT.movdn=el=>{FL.vday=dshift(FL.vday||today(),Number(el.dataset.n));vpBody().catch(fail)};
async function vpSummary(b){const id=FL.vid,t=today(),from=dshift(t,-29);
  const [r,trips,fl]=await Promise.all([R(["vutil_day","driver_performance_events","inspection_reports","fuel_purchases"],from,t),M2("trips",{from,to:t,vehicle_id:id}),M("faults")]);
  const vu=(r.vutil_day||[]).filter(x=>String(x.vehicle_id)===String(id)),wk={};
  const wkOf=d=>{const x=new Date(d+"T12:00:00");x.setDate(x.getDate()-((x.getDay()+6)%7));return x.toISOString().slice(0,10)};
  vu.forEach(x=>{const k=wkOf(x.d.date);wk[k]=wk[k]||{f:0,m:0};wk[k].f+=Number(x.d.driving_fuel||0)+Number(x.d.idle_fuel||0)});
  trips.forEach(x=>{const d=new Date(x.start).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),k=wkOf(d);wk[k]=wk[k]||{f:0,m:0};wk[k].m+=Number(x.miles||0)});
  const W=Object.keys(wk).sort().map(k=>[k,wk[k].f>1?wk[k].m/wk[k].f:null]).filter(x=>x[1]!=null);const fT=Object.values(wk).reduce((a,x)=>a+x.f,0),mT=Object.values(wk).reduce((a,x)=>a+x.m,0);
  const avg=fT>1?mT/fT:null,dF=vu.reduce((a,x)=>a+Number(x.d.driving_fuel||0),0),iF=vu.reduce((a,x)=>a+Number(x.d.idle_fuel||0),0);
  const ev=(r.driver_performance_events||[]).filter(x=>String(x.vehicle_id)===String(id)),ins=(r.inspection_reports||[]).filter(x=>String(x.vehicle_id)===String(id));
  const of=fl.filter(f=>String(f.vehicle_id)===String(id)&&!/closed|inactive|resolved/i.test(String(f.status||"open")));
  const mx=Math.max(10,...W.map(w=>w[1])),mn=Math.min(7.5,...W.map(w=>w[1]));
  const line=W.length>1?`<svg viewBox="0 0 300 110" style="width:100%;height:120px"><polyline fill="none" stroke="#1b6fd8" stroke-width="1.5" points="${W.map((w,i)=>`${10+i*(280/(W.length-1))},${100-(w[1]-mn)/(mx-mn)*90}`).join(" ")}"/>${W.map((w,i)=>`<circle cx="${10+i*(280/(W.length-1))}" cy="${100-(w[1]-mn)/(mx-mn)*90}" r="3" fill="#fff" stroke="#1b6fd8"/>`).join("")}</svg><div style="display:flex;justify-content:space-between;font-size:10px;color:#6b7280">${W.map(w=>`<span>${dShort(w[0]).toUpperCase()}</span>`).join("")}</div>`:'<p class="mut sml">Not enough driving in 30 days.</p>';
  const A=FL.vsa||"trips",X=window.FLX;let ex=[];
  const none=(n,t)=>`<tr><td colspan="${n}" class="mut">${t}</td></tr>`,T=(h,x,t)=>`<table class="mo-t"><thead><tr>${h.map(z=>`<th>${z}</th>`).join("")}</tr></thead><tbody>${x.join("")||none(h.length,t)}</tbody></table>`;
  if(A==="docs")ex=((await X.fq("docs"))||[]).filter(d=>d.owner==="vehicle"&&String(d.vehicle_id)===String(id));
  if(A==="svc")ex=((await maintData()).svc||[]).filter(s=>String(s.vehicle_id)===String(id)).slice(0,10);
  if(A==="vid")ex=((await X.fq3("requests"))||[]).filter(x=>String(x.vehicle_id)===String(id)).slice(0,10);
  const tx=(r.fuel_purchases||[]).filter(x=>String(x.vehicle_id)===String(id));
  await loadVInfo();if(!b.isConnected)return;const vv=vehOf(id)||{},vi=(FL.vinfo||{})[id]||{},kv=(k,v)=>`<div><small style="display:block;font-size:10.5px;letter-spacing:.04em;text-transform:uppercase;color:#6b7280">${k}</small>${v}</div>`;
  b.innerHTML=`<div class="mo-ov"><div class="mo-ovm"><div class="mo-card" style="margin-bottom:14px;padding:0"><div style="display:flex;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--ml);font-size:13px"><span>${esc(String(vv.number||id))} / ${esc(ymmOf(vv))}</span><span style="color:#6b7280">VIN: ${esc(vv.vin||"—")}</span></div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px 18px;padding:12px 14px;font-size:13px">${kv("Fuel type",esc(nice(vi.fuel_type||"")||"—"))}${kv("IFTA",vi.ifta===true?"Yes":vi.ifta===false?"No":"—")}${kv("Availability",`${avChip(vi.avail)} <a class="mo-ln" style="font-size:12px" data-act="flav" data-id="${id}">Change</a>`)}${kv("License plate",esc(vv.plate||"—"))}${kv("Groups","0 Groups")}${kv("Data source",`<span class="mo-ln">Vehicle Gateway</span>`)}${kv("Gateway",esc((vi.eld&&vi.eld.identifier)||"—"))}${kv("Odometer",vv.odometer!=null?Math.round(vv.odometer).toLocaleString()+" mi":"—")}</div></div>
   <div class="mo-cards">
    <div class="mo-card"><h3>Fuel trend</h3><div class="cap">Last 30 days</div>${line}<div style="display:flex;justify-content:space-between;font-size:13px;margin-top:8px"><b style="font-weight:600">Average MPG</b></div><div style="display:flex;justify-content:space-between;font-size:13px"><span><i style="display:inline-block;width:10px;height:10px;background:#1b6fd8;margin-right:6px"></i>This vehicle</span><b>${avg?avg.toFixed(1):"—"}</b></div></div>
    <div class="mo-card"><h3>Fuel performance</h3><div class="cap">Last 30 days</div>${ring(dF+iF>0?(dF/(dF+iF)*100).toFixed(1)+"%":"0%","",[["Driving",Math.round(dF),"#1b6fd8",n2(dF)+" gal"],["Idling",Math.round(iF),"#e5e7eb",n2(iF)+" gal"]])}</div>
    <div class="mo-card"><h3>Inspections</h3><div class="cap">Last 30 days</div>${ring(ins.length,"",[["No open problem",ins.filter(x=>!insOpen(x)).length,"#1b6fd8"],["Problem open",ins.filter(insOpen).length,"#dc2626"]]).replace("mo-leg","mo-leg\" style=\"margin-top:4px")}</div></div>
   <div class="mo-card" style="padding:0"><div style="padding:14px 16px 0"><h3>Recent activity</h3></div><nav class="mo-tabs" style="margin-top:6px;padding:0 16px">${[["trips","Trips"],["events","Safety Events"],["ins","Inspections"],["docs","Documents"],["tx","Transactions"],["svc","Services"],["vid","Requested videos"]].map(x=>`<span class="mo-tab${A===x[0]?" on":""}" data-act="movsa" data-t="${x[0]}">${x[1]}</span>`).join("")}</nav>
    <div id="mo_va">${A==="trips"?`<table class="mo-t"><thead><tr><th>Date (MDY PST) / origin</th><th>Driver / ID</th><th>Status / type</th><th class="r">Dist. (mi) / duration</th></tr></thead><tbody>${trips.slice(0,10).map(x=>`<tr><td>${mdy(x.start)}<small>${esc(x.origin||"")}</small></td><td>${x.driver?drvCell(x.driver):unid()}</td><td>${esc(nice(x.status))}<small>${x.type==="driving"?"Driving":esc(nice(x.type))}</small></td><td class="r">${n2(x.miles)}<small>${hms(x.dur)}</small></td></tr>`).join("")||'<tr><td colspan="4" class="mut">No trips in 30 days.</td></tr>'}</tbody></table>`
     :A==="events"?`<table class="mo-t"><thead><tr><th>Behavior / severity</th><th>Driver</th><th>Date / location</th><th>Status</th></tr></thead><tbody>${ev.slice(0,10).map(e=>`<tr><td>${esc(behName(e))}<small class="mo-sev ${sevOf(e)==="medium"?"m":sevOf(e)==="low"?"l":""}">${esc(nice(sevOf(e))||"—")}</small></td><td>${e.driver?drvCell(e.driver):unid()}</td><td>${mdy(e.d.start_time)}<small>${esc(e.d.location||"")}</small></td><td><span class="mo-chip y">${esc(stName(e.d.coaching_status))}</span></td></tr>`).join("")||'<tr><td colspan="4" class="mut">No safety events in 30 days.</td></tr>'}</tbody></table>`
     :A==="ins"?T(["Date","Checked by","Type","Problems","Status"],ins.slice(0,10).map(x=>`<tr class="ck" data-act="fxins" data-id="${esc(x.id)}"><td>${mdy(x.at)}</td><td>${x.driver?esc(x.driver):unid()}</td><td>${esc(nice(x.d.type||""))}</td><td>${insDef(x).length}</td><td><span class="mo-chip ${insOpen(x)?"r":"g"}">${insOpen(x)?"Problem open":"OK"}</span></td></tr>`),"No inspections in 30 days.")
     :A==="docs"?T(["Document","Number","Expires"],ex.map(d=>`<tr class="ck" data-act="fxdoc" data-id="${d.id}"><td>${esc(d.type)}</td><td>${esc(d.number||"—")}</td><td>${d.expires_on?`${dOnly(d.expires_on)}${d.expires_on<t?' <span class="mo-chip r">Expired</span>':""}`:"No date"}</td></tr>`),"No documents for this truck.")
     :A==="tx"?T(["Date","Vendor","Gallons","Cost"],tx.slice(0,10).map(x=>`<tr><td>${dOnly(x.at)}</td><td>${esc(x.d.vendor||x.d.merchant_name||"—")}</td><td>${n2(x.d.fuel_quantity||x.d.quantity||0)}</td><td>$${n2(x.d.total_cost||x.d.amount||0)}</td></tr>`),"No fuel logged for this truck in 30 days.")
     :A==="svc"?T(["Date","Service","Odometer","Shop"],ex.map(s=>`<tr class="ck" data-act="flsvc" data-id="${s.id}"><td>${dOnly(s.done_on)}</td><td>${esc((s.services||[]).map(z=>z.name||z).filter(Boolean).join(", ")||s.kind||"—")}</td><td>${s.odometer!=null?num(Math.round(s.odometer))+" mi":"—"}</td><td>${esc(s.vendor||"—")}</td></tr>`),"No service history for this truck.")
     :T(["Asked","Video of","Kind","Status"],ex.map(q=>`<tr class="ck" data-act="flgo" data-s="safety" data-t="requests"><td>${mdy(q.at)}</td><td>${mdy((q.p||{}).start||q.at)}</td><td>${q.kind==="video"?"Video":"Picture"}</td><td>${esc(nice(q.status||""))}</td></tr>`),"No dash cam video was requested for this truck.")}</div></div></div>
   ${rail([["Fault codes",of.length,["maint","mhealth"]]].filter(x=>x[1]),[["Fault codes","maint:mhealth"],["Vehicle Availability","maint:mhealth"],["Vehicle Gateways detail","devices:dvgw"],["Trips","fleet:mtrips"],["Fuel by vehicle","fuel:fvehicles"]])}</div>`;
  $$(".mo-rail h4",b)[1]&&($$(".mo-rail h4",b)[1].textContent="Reports")}
ACT.movsa=el=>{FL.vsa=el.dataset.t;vpBody().catch(fail)};
async function vpHealth(b){const id=FL.vid,[fl,mx,r]=await Promise.all([M("faults"),MXQ("list"),R(["inspection_reports"],dshift(today(),-89),today())]);FL.mx=mx||{};FL.svc=FL.mx.services||[];
  if(!b.isConnected)return;const of=fl.filter(f=>String(f.vehicle_id)===String(id)&&!/closed|inactive|resolved/i.test(String(f.status||"open"))),past=fl.filter(f=>String(f.vehicle_id)===String(id)&&!of.includes(f));
  const ins=(r.inspection_reports||[]).filter(x=>String(x.vehicle_id)===String(id)&&insOpen(x));
  const nup=upcoming(FL.svc,FL.mx.schedules||[]).filter(u=>String(u.s.vehicle_id)===String(id)).sort((a,c)=>(c.over-a.over)||(c.soon-a.soon)||String(a.dueD||"9").localeCompare(String(c.dueD||"9")));
  b.innerHTML=`<div style="background:#f5f6f8;flex:1;overflow:auto;padding:4px 20px"><div class="mo-hl">
   <div class="mo-card"><h3>Open defects <a class="mo-ln" style="font-size:12px;font-weight:400" data-act="flgo" data-s="maint" data-t="dvir">View all inspections</a></h3>${ins.length?ins.map(x=>`<div data-act="fxins" data-id="${esc(x.id)}" style="padding:6px 0;border-top:1px solid #eee;cursor:pointer">${esc(defNames(x))}<small style="display:block;color:#6b7280">${mdy(x.at)}${x.driver?" · "+esc(x.driver):""}</small></div>`).join(""):'<div style="font-size:13px">No open defects</div>'}</div>
   <div class="mo-card"><h3>Active fault codes</h3>${of.length?of.map((f,i)=>`<div style="padding:8px 0;border-top:1px solid #eee;font-size:13px"><div>${esc(f.code||"")} · ${esc(f.description||f.code_label||"")}</div><small style="color:#6b7280">First detected on ${dOnly(f.first_observed_at)}</small>
      <div><a class="mo-ln" style="font-size:12px" onclick="this.nextElementSibling.hidden=!this.nextElementSibling.hidden">Show details ▾</a><div class="mo-kv" hidden style="margin-top:8px;background:#f7f8fa;padding:10px;border-radius:6px">
       <span>Description</span><div>${esc(f.description||"—")}</div><span>Network</span><div>${esc(String(f.network||f.type||"").toUpperCase()||"—")}</div><span>Occurrence count</span><div>${esc(f.occ||"—")}</div><span>Source address</span><div>${esc(f.source||"—")}</div><span>First detected</span><div>${dOnly(f.first_observed_at)}</div><span>Last observed</span><div>${dOnly(f.last_observed_at)}</div><span>Status</span><div>${esc(nice(f.status||"open"))}</div></div></div></div>`).join(""):'<div style="font-size:13px">No active fault codes</div>'}</div>
   ${past.length?`<div class="mo-card"><h3>Past fault codes</h3>${past.slice(0,12).map(f=>`<div style="padding:8px 0;border-top:1px solid #eee;font-size:13px">${esc(f.code||"")} · ${esc(f.description||f.code_label||"")}<small style="display:block;color:#6b7280">${dOnly(f.first_observed_at)} to ${dOnly(f.last_observed_at)}</small></div>`).join("")}</div>`:""}
   <div class="mo-card"><h3>Overdue and upcoming scheduled services <a class="mo-ln" style="font-size:12px;font-weight:400" data-act="flgo" data-s="maint" data-t="maint">View all</a></h3>${nup.length?nup.map(u=>`<div style="padding:6px 0;border-top:1px solid #eee;font-size:13px;display:flex;justify-content:space-between;gap:8px"><div>${esc(u.s.service)}<small style="display:block;color:#6b7280">Due ${dueTxt(u)}</small></div>${stChip(u)}</div>`).join(""):'<div style="font-size:13px">No scheduled services</div>'}<div style="margin-top:8px"><a class="mo-ln" style="font-size:12px" data-act="flsvc" data-id="new:${esc(id)}:">+ Add completed service</a></div></div></div></div>`}

/* ---------- Safety ---------- */
/* Motive marks every one of this account's speeding events "invalid", also the ones it still wants reviewed or coached,
   so that word does not mean dismissed. Only the review status says so. */
const isOff=x=>x.d.coaching_status==="dismissed";
const openEv=x=>x.d.coaching_status==="pending_review"||x.d.coaching_status==="coachable";
const isCrash=x=>x.d.type==="crash"||behName(x)===BEH.crash;
/* a severity word with its color; a collision is always the worst */
const sevCell=(sv,crash)=>`<small class="mo-sev ${crash||sv==="critical"||sv==="high"?"":sv==="medium"?"m":sv==="low"?"l":"n"}">${crash?"Collision":esc(nice(sv)||"Not rated yet")}</small>`;
async function safetyData(from,to){const r=await R(["driver_performance_events","speeding_events","scorecard_4w","scorecard_wk","vehicles"],from,to);return r}
async function tabSOver(b){const t=today(),a=dshift(t,-27),pa=dshift(a,-28),[r,trips,tw]=await Promise.all([safetyData(dshift(t,-90),t),M2("trips",{from:pa,to:t}),restCall("crm_fleet_team",{p:{action:"week",from:a,to:t}},true).catch(()=>null)]);
  const inP=(x,s,e)=>{const d=new Date(x).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});return d>=s&&d<=e};
  const ev=(r.driver_performance_events||[]).filter(x=>!isOff(x)),cur=ev.filter(x=>inP(x.at,a,t)),prev=ev.filter(x=>inP(x.at,pa,dshift(a,-1)));
  const sp=(r.speeding_events||[]).filter(x=>!isOff(x)),spc=sp.filter(x=>inP(x.at,a,t));
  const miC=trips.filter(x=>inP(x.start,a,t)).reduce((s,x)=>s+Number(x.miles||0),0),miP=trips.filter(x=>inP(x.start,pa,dshift(a,-1))).reduce((s,x)=>s+Number(x.miles||0),0);
  const drC=new Set(trips.filter(x=>inP(x.start,a,t)).map(x=>x.driver||"Unidentified")).size;
  const per=miC?cur.length/(miC/1000):0,perP=miP?prev.length/(miP/1000):0,spDist=spc.reduce((s,x)=>s+Number(x.d.speeding_distance_in_km||0)*0.621371,0);
  const chg=(c,p,inv)=>{if(!p)return"";const d=Math.round((c-p)/p*100);if(!d)return"";const up=d>0;return`<em ${inv==null?'style="color:#9ca3af"':`class="${up?"mo-up":"mo-dn"}"`}>${up?"↑":"↓"} ${Math.abs(d)}%</em>`};
  const sco=((tw&&tw.rows)||[]).filter(x=>x.score!=null&&Number(x.miles)>0),scm=sco.reduce((s,x)=>s+Number(x.miles),0),score=scm?Math.round(sco.reduce((s,x)=>s+Number(x.score)*Number(x.miles),0)/scm):null;
  const spP=sp.filter(x=>inP(x.at,pa,dshift(a,-1))).reduce((s,x)=>s+Number(x.d.speeding_distance_in_km||0)*0.621371,0),go=(k,extra)=>`data-act="sogo" data-k="${k}" data-a="${a}" data-b="${t}"${extra||""}`;
  const by={};cur.forEach(x=>{const k=behName(x);by[k]=(by[k]||0)+1});if(spc.length)by.Speeding=(by.Speeding||0)+spc.length;const fac=Object.entries(by).sort((x,y)=>y[1]-x[1]).slice(0,5),fmx=Math.max(1,...fac.map(f=>f[1]));
  const wk=(r.scorecard_wk||[]).reduce((m,x)=>{m[x.d.start]=(m[x.d.start]||0)+Number(x.d.total_kilometers||0)*0.621371;return m},{});const weeks=Object.keys(wk).sort().slice(-12);
  const wev={};ev.forEach(x=>{const d=new Date(x.at);d.setDate(d.getDate()-((d.getDay()+6)%7));const k=d.toISOString().slice(0,10);wev[k]=(wev[k]||0)+1});
  const trend=weeks.map(k=>[k,wk[k]>20?(Object.keys(wev).filter(z=>Math.abs(new Date(z)-new Date(k))<4*86400000).reduce((s,z)=>s+wev[z],0))/(wk[k]/1000):null]);
  const tmx=Math.max(1,...trend.map(x=>x[1]||0));
  const pend=cur.filter(x=>openEv(x)&&(sevOf(x)||isCrash(x))),lastEv=pend[0],spPend=spc.filter(openEv),last5=cur.filter(x=>sevOf(x)||isCrash(x)).slice(0,5);FL.sev=last5;
  b.innerHTML=`<div class="mo-ov"><div class="mo-ovm"><div class="mo-sum"><div class="mo-sumg" style="grid-template-columns:150px repeat(5,1fr)">
     <div class="mo-score"><div><small style="text-decoration:none">SAFETY SCORE</small><div class="big">${score==null?"—":score}</div><small style="text-decoration:none;font-size:10px">${score==null?"Mark who drove":"CRM's own, "+sco.length+" driver"+(sco.length===1?"":"s")}</small></div></div>
     <div><small>Distance driven (mi)</small><b>${miC>=1000?(miC/1000).toFixed(1)+"K":Math.round(miC)}</b>${chg(miC,miP)}</div><div><small>Active drivers</small><b>${drC}</b></div><div><small>Events / 1K mi</small><b>${per.toFixed(1)}</b>${chg(per,perP,true)}</div><div><small>Speeding</small><b>${pct(spDist,miC)}%</b>${chg(miC?spDist/miC:0,miP?spP/miP:0,true)}</div><div><small>Collisions</small><b>${cur.filter(isCrash).length}</b></div></div>
     <div class="mo-sumh" style="border-top:1px solid #34363b;border-bottom:0"><span>${dShort(a)} – ${dShort(t)}, ${t.slice(0,4)} vs. previous period (${dShort(pa)} – ${dShort(dshift(a,-1))})</span></div></div>
   <div class="mo-cards"><div class="mo-card"><h3>Events per 1K mi trend <small>Last 12 weeks</small></h3><div class="mo-bars" style="height:140px;margin-bottom:22px">${trend.map(x=>`<div title="${dShort(x[0])}: ${x[1]==null?"no driving":x[1].toFixed(1)}" style="height:${x[1]==null?0:Math.max(2,x[1]/tmx*100)}%;background:#1b6fd8"><span>${dShort(x[0])}</span></div>`).join("")}</div><p class="mo-note">Motive's own score is worked out inside Motive and isn't sent through its API; this shows the events behind it.</p></div>
    <div class="mo-card"><h3>Safety Score Factors <small>${dShort(a)} – ${dShort(t)}</small></h3><div class="cap">Top 5 behaviors in the last 4 weeks</div><div class="mo-fbar">${fac.map(f=>`<div style="cursor:pointer" ${go(f[0]==="Speeding"?"speeding":"sevents",` data-beh="${esc(f[0])}"`)}><span>${esc(f[0])}</span><i style="width:${f[1]/fmx*100}%"></i><b>${f[1]}</b></div>`).join("")||'<p class="mut sml">No events.</p>'}</div></div></div>
   <div class="mo-card" style="margin-bottom:14px"><h3>Recent events <a class="mo-ln" style="font-size:12px;font-weight:400" ${go("sevents")}>View all</a></h3>${last5.length?`<div style="overflow-x:auto"><table class="mo-t"><tbody>${last5.map((e,i)=>`<tr class="ck" data-act="mosev" data-i="${i}"><td class="mo-tht" data-e="${esc(String(e.id||e.d.id))}" style="padding-left:0;width:100px"><div class="mo-thumb"></div></td><td>${esc(behName(e))}${sevCell(sevOf(e),isCrash(e))}</td><td>${e.driver?drvCell(e.driver):unid()}</td><td>${vCell(e.vehicle_id,e.d.vehicle&&e.d.vehicle.number)}</td><td>${mdy(e.d.start_time||e.at)}<small>${esc(e.d.location||"")}</small></td></tr>`).join("")}</tbody></table></div>`:'<p class="mut sml">No rated events in 4 weeks.</p>'}</div>
   <div class="mo-card" style="overflow-x:auto"><h3>Performance leaderboard</h3><table class="mo-t"><thead><tr><th>Driver</th><th class="r">Total driving (mi)</th><th class="r">Events</th><th class="r">Events / 1K mi</th></tr></thead><tbody>
    ${Object.entries(trips.filter(x=>inP(x.start,a,t)).reduce((m,x)=>{const k=x.driver||"Unidentified";m[k]=m[k]||{mi:0,ev:0};m[k].mi+=Number(x.miles||0);return m},{})).map(([k,v])=>{v.ev=cur.filter(e=>(e.driver||"Unidentified")===k).length;return`<tr><td>${k==="Unidentified"?unid():drvCell(k)}</td><td class="r">${n2(v.mi)}</td><td class="r">${v.ev}</td><td class="r">${v.mi?(v.ev/(v.mi/1000)).toFixed(1):"—"}</td></tr>`}).join("")||'<tr><td colspan="4" class="mut">No driving in 4 weeks.</td></tr>'}</tbody></table></div></div>
   ${rail([["Events to review",pend.length,["safety","sevents"],lastEv?"Last event "+ago(lastEv.at):""],["Speeding events to review",spPend.length,["safety","speeding"]]].filter(x=>x[1]),[["Safety events","safety:sevents"],["Speeding","safety:speeding"],["Video requests","safety:requests"],["Safety settings (Motive)",MO_URL+"safety/overview"]])}</div>`;
  /* the counts open their list with the same days and the same meaning */$$(".mo-rail .ri [data-act=flgo],.mo-rail .ri[data-act=flgo]",b).forEach(x=>{x.dataset.act="sogo";x.dataset.k=x.dataset.t;x.dataset.a=a;x.dataset.b=t;x.dataset.st="open"});thumbsFor(b,last5)}
ACT.sogo=el=>{const d=el.dataset,f={from:d.a,to:d.b};if(d.st)f.st=d.st;if(d.drv)f.drv=d.drv;if(d.beh&&d.k==="sevents"){f.beh=d.beh;f.sev="all"}FL.f[d.k]=f;if(document.querySelector("#modal.open"))closeModal();ACT.flgo({dataset:{s:"safety",t:d.k}})};
/* the dash cam picture of each event in a list */
function thumbsFor(b,rows){const ids=rows.slice(0,300).map(e=>String(e.id||e.d.id));if(ids.length)moClips({ids}).then(by=>{b.querySelectorAll(".mo-tht").forEach(td=>{const c=by[td.dataset.e]||FL.clips[td.dataset.e],u=clipPic(c);if(!c)return;
    td.innerHTML=`<div class="mo-thw">${u?`<img class="mo-thumb" src="${esc(u)}" loading="lazy" alt="">`:'<div class="mo-thumb" style="background:#111"></div>'}${clipHasVid(c)?`<span class="mo-thp">${moI("play")}</span>`:""}</div>`})})}
async function tabSDrivers(b){const t=today(),a=dshift(t,-27),r=await safetyData(a,t),f=F();const sc=r.scorecard_4w||[],ev=r.driver_performance_events||[],sp=(r.speeding_events||[]).filter(x=>!isOff(x));
  const rows=sc.filter(x=>qok(x.driver)).map(x=>{const mi=Number(x.d.total_kilometers||0)*0.621371,k=x.driver==="Unidentified"?null:x.driver,e=ev.filter(z=>(z.driver||null)===k).length,s=sp.filter(z=>(z.driver||null)===k).reduce((q,z)=>q+Number(z.d.speeding_distance_in_km||0)*0.621371,0);return{n:x.driver,mi,e,per:mi?e/(mi/1000):0,spd:pct(s,mi),score:x.d.score}});
  b.innerHTML=`<div class="mo-fb"><button class="mo-drb">${moI("left")} Last 4 weeks ${moI("right")}</button>${pill("drv","Driver",sc.map(x=>x.driver))}${pill("score","Safety Score",["Below 70","70 – 90","Above 90"])}${tog("coach","Coachable behaviors only")}<span class="sp"></span>${sortp([["az","Driver name (A→Z)"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Driver name / ID</th><th>Safety score</th><th>Group rank</th><th class="r">Total driving (mi)</th><th class="r">Events 1K mi</th><th class="r">Speeding</th><th class="r">Collisions</th></tr></thead><tbody>
   ${rows.map(x=>`<tr><td>${x.n==="Unidentified"?'<span style="color:#b42318">Unidentified</span>':drvCell(x.n)}</td><td>${x.score?`<span class="mo-chip o">${x.score}</span>`:'<span class="mut" title="Motive keeps the score in its app">—</span>'}</td><td>—</td><td class="r">${n2(x.mi)}</td><td class="r"><span class="mo-ln" data-act="flgo" data-s="safety" data-t="sevents">${x.per.toFixed(1)}</span></td><td class="r"><span class="mo-ln" data-act="flgo" data-s="safety" data-t="speeding">${x.spd}%</span></td><td class="r">0</td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,null)}`}
/* ============ dashcam clips: videos and pictures of safety events, copied from Motive into the CRM's own private storage (motive-media),
   so they play here without Motive's site. crm_motive_clips lists them; the storage sign endpoint gives links that work for an hour. ============ */
FL.clips=FL.clips||{};const CLIPU={};
async function moSignClips(paths){const need=[...new Set(paths)].filter(p=>!CLIPU[p]||CLIPU[p].exp<Date.now()+120000);
  for(let i=0;i<need.length;i+=100){const part=need.slice(i,i+100);try{const r=await fetch(CFG.url+"/storage/v1/object/sign/motive-media",{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths:part})});
    const j=await r.json();if(Array.isArray(j))j.forEach((x,k)=>{if(x&&x.signedURL)CLIPU[part[k]]={u:CFG.url+"/storage/v1"+x.signedURL,exp:Date.now()+3500000}})}catch(e){console.warn("clips: sign",e)}}
  return Object.fromEntries(paths.map(p=>[p,CLIPU[p]&&CLIPU[p].u]))}
async function moClips(q){let rows=[];try{rows=await restCall("crm_motive_clips",{p:q},true)||[]}catch(e){console.warn("clips",e);return{}}
  const u=await moSignClips(rows.map(r=>r.path)),by={};rows.forEach(r=>{if(u[r.path])(by[r.event_id]=by[r.event_id]||{})[r.kind]={...r,url:u[r.path]}});Object.assign(FL.clips,by);return by}
const CLIPV=[["front_facing","Road-facing"],["dual_facing","Road and driver"],["driver_facing","Driver-facing"]];
const clipPic=c=>c&&((c.front_facing_jpg||c.driver_facing_jpg||{}).url);
const clipHasVid=c=>c&&CLIPV.some(([k])=>c[k+"_plain"]||c[k+"_enhanced"]);
function moClipView(c){if(!c)return"";const vids=CLIPV.map(([k,l])=>[c[k+"_plain"]||c[k+"_enhanced"],c[k+"_jpg"],l]).filter(x=>x[0]);
  if(vids.length)return`<div class="mo-clipg" style="display:grid;grid-template-columns:${vids.length>1?"1fr 1fr":"1fr"};gap:8px">${vids.map(([v,p,l])=>`<figure style="margin:0"><video src="${esc(v.url)}" controls playsinline preload="metadata" onerror="if(!this.dataset.r){this.dataset.r=1;setTimeout(()=>this.load(),1500)}"${p?` poster="${esc(p.url)}"`:""} style="width:100%;aspect-ratio:16/9;border-radius:6px;background:#000;display:block"></video><figcaption style="font-size:12px;color:#6b7280;margin-top:3px">${l}</figcaption></figure>`).join("")}</div>
    ${vids.length>1?`<div style="margin-top:6px"><button class="mo-hb" data-act="moclipboth">${moI("play")} Play both together</button></div>`:""}`;
  const ims=[["front_facing_jpg","Road-facing"],["driver_facing_jpg","Driver-facing"]].filter(([k])=>c[k]);
  return ims.length?`<div style="display:grid;grid-template-columns:${ims.length>1?"1fr 1fr":"1fr"};gap:8px">${ims.map(([k,l])=>`<figure style="margin:0"><img src="${esc(c[k].url)}" alt="" style="width:100%;border-radius:6px;display:block"><figcaption style="font-size:12px;color:#6b7280;margin-top:3px">${l} picture</figcaption></figure>`).join("")}</div>`:""}
ACT.moclipboth=el=>{const vs=[...document.querySelectorAll(".mo-clipg video")];vs.forEach(v=>{try{v.currentTime=0}catch(_){}});vs.forEach(v=>v.play().catch(()=>{}))};
/* fills #mo_clip with the event's clip, or offers to copy it from Motive now */
async function moClipFill(rec){const box=$("#mo_clip");if(!box)return;const id=String(rec.id||rec.d.id);
  let c=FL.clips[id];if(!c){c=(await moClips({ids:[id]}))[id]}
  if(!$("#mo_clip"))return;
  if(c){box.innerHTML=moClipView(c);return}
  const day=String(rec.d.start_time||rec.at||"").slice(0,10),vid=rec.vehicle_id||(rec.d.vehicle&&rec.d.vehicle.id);
  box.innerHTML=`<div class="mo-clipnone" style="background:#f3f4f6;border-radius:6px;padding:22px;text-align:center;color:#374151">${vid&&day?`This clip isn't in the CRM yet.<div style="margin-top:10px"><button class="btn" data-act="moclipget" data-e="${esc(id)}" data-v="${esc(vid)}" data-d="${esc(day)}">Get it from Motive</button></div>`:"No video or picture was saved for this event."}</div>`}
ACT.moclipget=async el=>{const box=$("#mo_clip"),id=el.dataset.e;el.disabled=true;el.textContent="Getting the clip from Motive…";
  try{await restCall("crm_motive_fetch_clips",{p:{vehicle_id:Number(el.dataset.v),day:el.dataset.d}},true)}catch(e){fail(e);el.disabled=false;el.textContent="Get it from Motive";return}
  for(let i=0;i<16;i++){await new Promise(z=>setTimeout(z,8000));if(!$("#mo_clip"))return;const c=(await moClips({ids:[id]}))[id];if(c){$("#mo_clip").innerHTML=moClipView(c);return}}
  if($("#mo_clip"))$("#mo_clip").innerHTML=`<div style="background:#f3f4f6;border-radius:6px;padding:22px;text-align:center;color:#374151">Motive has no video or picture for this event. Its camera may not have saved one.</div>`};
/* the player on its own, opened from the History map, camera box or timeline */
function moClipOpen(rec){if(!rec)return;const d=rec.d||{};if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  modal(`<h2>${esc(behName(rec))}</h2><p class="mut">Vehicle ${esc(d.vehicle&&d.vehicle.number||(vehOf(rec.vehicle_id)||{}).number||"")} · ${mdy(d.start_time||rec.at)}${d.location?" · "+esc(d.location):""}</p>
   <div id="mo_clip"><div style="background:#111;border-radius:6px;height:200px;display:grid;place-items:center;color:#fff">Loading the clip…</div></div>
   <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`,true);moClipFill(rec)}
ACT.moclipev=el=>{const r=(FL.hevs||[]).find(x=>String(x.x.id||x.x.d.id)===String(el.dataset.e));if(r)moClipOpen(r.x)};
async function tabSEvents(b){const[a,c]=rng(7,0),f=F();const r=await safetyData(a,c),vs=FL.vs.vehicles||[];const all=r.driver_performance_events||[];
  /* Motive hides events it has not rated yet; a collision always shows, and the line above the list says how many are hidden */
  const base=e=>{if(f.veh&&String(e.vehicle_id)!==String(f.veh))return false;if(f.st==="open"?!openEv(e):f.st&&e.d.coaching_status!==f.st)return false;if(f.drv==="unid"?e.driver:f.drv&&e.driver!==f.drv)return false;return true};
  const sevOk=e=>{const sv=sevOf(e),cr=isCrash(e);if(f.sev==="na")return!sv&&!cr;if(f.sev==="crash")return cr;if(f.sev&&f.sev!=="all")return sv===f.sev;return f.sev==="all"||!!sv||cr};
  const mine=all.filter(base),rows=mine.filter(e=>sevOk(e)&&(!f.beh||behName(e)===f.beh)),hid=f.sev?0:mine.filter(e=>!sevOk(e)&&(!f.beh||behName(e)===f.beh)).length;
  if(f.sort==="old")rows.reverse();if(f.sort==="sev"){const o=e=>isCrash(e)?0:({critical:1,high:2,medium:3,low:4}[sevOf(e)]||5);rows.sort((x,y)=>o(x)-o(y))}
  const behs=[...new Set([...mine.filter(sevOk).map(behName),...(f.beh?[f.beh]:[])])].sort();FL.sev=rows;
  b.innerHTML=`<div class="mo-fb">${drPill(7,0)}${pill("drv","Driver",[["unid","Unidentified"],...[...new Set([...all.map(e=>e.driver),...(f.drv&&f.drv!=="unid"?[f.drv]:[])].filter(Boolean))].sort()])}${pill("veh","Vehicle",vs.map(v=>[v.id,v.number]))}${pill("sev","Severity",[["crash","Collision"],["critical","Critical"],["high","High"],["medium","Medium"],["low","Low"],["na","Not rated yet"],["all","All"]])}${pill("beh","Behavior",behs)}${pill("st","Status",[["open","Still to review"],["pending_review","Pending review"],["coachable","Needs coaching"],["reviewed","Reviewed"],["coached","Coached"],["dismissed","Dismissed"]])}<span class="sp"></span>${rows.length?'<button class="mo-hb" data-act="sevcsv">Export</button>':""}${sortp([["new","Date (latest)"],["old","Date (oldest)"],["sev","Severity (worst first)"]])}</div>
   ${hid?`<div class="mo-xbanner">${hid} more event${hid===1?" is":"s are"} not rated by Motive yet. <a class="mo-ln" data-act="sevall">Show ${hid===1?"it":"them"}</a></div>`:""}
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Preview</th><th>Behavior / severity</th><th>Driver name / ID</th><th>Vehicle ID / MMY</th><th>Date (MDY PST) / location</th><th>Status</th><th></th></tr></thead><tbody>
   ${rows.map((e,i)=>`<tr class="ck" data-act="mosev" data-i="${i}"><td class="mo-tht" data-e="${esc(String(e.id||e.d.id))}"><div class="mo-thumb"></div></td><td><b style="font-weight:500">${esc(behName(e))}</b>${sevCell(sevOf(e),isCrash(e))}</td>
     <td>${e.driver?drvCell(e.driver):unid()}</td><td>${vCell(e.vehicle_id,e.d.vehicle&&e.d.vehicle.number)}</td><td>${mdy(e.d.start_time)}<small>${esc(e.d.location||"")}</small></td><td><span class="mo-chip ${/dismissed|reviewed/.test(e.d.coaching_status)&&!/pending/.test(e.d.coaching_status)?"k":e.d.coaching_status==="coached"?"g":"y"}">${esc(stName(e.d.coaching_status))}</span></td><td><button class="mo-vd" data-act="mosev" data-i="${i}">View details</button></td></tr>`).join("")}</tbody></table>`:empty("No events found. Try updating your filter/search criteria.","safety")}</div>${foot(rows.length,rows.length)}`;
  thumbsFor(b,rows)}
ACT.sevall=()=>{F().sev="all";body().catch(fail)};
ACT.sevcsv=()=>csv("safety-events",[["Time","Behavior","Severity","Vehicle","Driver","Location","Status","Top mph"],...(FL.sev||[]).map(x=>[mdy(x.d.start_time||x.at),behName(x),isCrash(x)?"Collision":nice(sevOf(x))||"Not rated yet",x.d.vehicle&&x.d.vehicle.number,x.driver||"Unidentified",x.d.location,stName(x.d.coaching_status),x.d.max_speed!=null?mph(x.d.max_speed):""])]);
/* what Motive measured, in words: its speeds come in km/h and sometimes as a whole list */
const inten=d=>{const z=d.event_intensity;if(!z||z.value==null)return"";const u=String(z.unit_type||""),k=/kph/i.test(u);if(Array.isArray(z.value)){const v=z.value.map(Number).filter(isFinite);if(!v.length)return"";return k?mph(Math.min(...v))+" to "+mph(Math.max(...v))+" mph":Math.round(Math.min(...v))+" to "+Math.round(Math.max(...v))+" "+u}
  if(k)return mph(z.value)+" mph";const n=Number(z.value);if(/accel/i.test(u))return n?String(Math.round(n*10)/10):"";return(isFinite(n)?Math.round(n*10)/10:z.value)+" "+(u==="s"?"seconds":u)};
const wind=b=>b==null||isNaN(b)?"":["north","northeast","east","southeast","south","southwest","west","northwest"][Math.round(((Number(b)%360)+360)%360/45)%8];
/* speed before, during and after the event */
function spdLine(d){const v=(Array.isArray(d.m_veh_spd)?d.m_veh_spd:[]).map(x=>Number(x)*0.621371).filter(isFinite);if(v.length<3)return"";const mx=Math.max(10,...v),p=v.map((y,i)=>`${(i/(v.length-1)*400).toFixed(1)},${(76-y/mx*68).toFixed(1)}`).join(" ");
  return`<div class="mut sml" style="margin-top:12px">Speed around the event: from ${Math.round(v[0])} to ${Math.round(v[v.length-1])} mph, top ${Math.round(Math.max(...v))} mph</div><svg class="mo-spd" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true"><line x1="0" y1="76" x2="400" y2="76" stroke="#d6d9de"/><polyline points="${p}" fill="none" stroke="#1b6fd8" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`}
/* a small map with one spot, inside a window */
async function evMap(lat,lon,to){const h=$("#mo_evmap");if(!h)return;if(lat==null||Math.abs(lat)<1){h.remove();return}try{await leaflet();if(!h.isConnected)return;const m=L.map(h,{attributionControl:false}).setView([lat,lon],15);tiles(m);const st={radius:8,color:"#fff",weight:2,fillOpacity:1};L.circleMarker([lat,lon],{...st,fillColor:"#d9534f"}).addTo(m);
  if(to&&to[0]!=null&&Math.abs(to[0])>1){L.circleMarker(to,{...st,fillColor:"#3a3d42"}).addTo(m);L.polyline([[lat,lon],to],{color:"#d9534f",weight:3,dashArray:"6 6"}).addTo(m);m.fitBounds([[lat,lon],to],{padding:[30,30],maxZoom:16})}setTimeout(()=>m.invalidateSize(),200)}catch(_){h.remove()}}
const vidBtn=(v,t)=>{if(!ACT.fyvid||!v||!t)return"";const x=new Date(new Date(t).getTime()-60000),D={timeZone:"America/Los_Angeles"};return`<button class="btn" data-act="fyvid" data-v="${esc(v)}" data-d="${x.toLocaleDateString("en-CA",D)}" data-t="${x.toLocaleTimeString("en-GB",{...D,hour:"2-digit",minute:"2-digit"})}">Request more video</button>`};
ACT.mosev=el=>{const n=Number(el.dataset.i),e=(FL.sev||[])[n];if(!e)return;const d=e.d,it=inten(d),sec=(Array.isArray(d.secondary_behaviors)?d.secondary_behaviors:[]).filter(x=>x&&x!=="no_tag_applies"),tot=(FL.sev||[]).length;
  modal(`${tot>1?`<div style="float:right;display:flex;gap:6px;margin-right:34px"><button class="mo-hb icon" ${n?"":"disabled"} data-act="mosev" data-i="${n-1}" title="Previous event">${moI("left")}</button><button class="mo-hb icon" ${n<tot-1?"":"disabled"} data-act="mosev" data-i="${n+1}" title="Next event">${moI("right")}</button></div>`:""}<h2>${esc(behName(e))} <span class="mo-chip y" style="font-size:12px;vertical-align:middle">${esc(stName(d.coaching_status))}</span></h2><p class="mut">Vehicle ${esc(d.vehicle&&d.vehicle.number||"")} · ${mdy(d.start_time)} · ${esc(d.location||"")}</p>
   <div id="mo_clip"><div style="background:#111;border-radius:6px;height:200px;display:grid;place-items:center;color:#fff">Loading the clip…</div></div>
   <table class="tight" style="margin-top:10px"><tbody><tr><td class="mut">Severity</td><td>${isCrash(e)?"Collision":esc(nice(sevOf(e))||"Not rated by Motive yet")}</td></tr><tr><td class="mut">Speed</td><td>${d.start_speed!=null?mph(d.start_speed)+" to "+mph(d.end_speed)+" mph":"—"}${d.max_speed!=null?" (max "+mph(d.max_speed)+")":""}</td></tr>
    ${it?`<tr><td class="mut">${esc(d.event_intensity.name||"Intensity")}</td><td>${esc(it)}</td></tr>`:""}${Number(d.duration)?`<tr><td class="mut">Lasted</td><td>${Number(d.duration)} seconds</td></tr>`:""}${wind(d.start_bearing)?`<tr><td class="mut">Heading</td><td>${wind(d.start_bearing)}</td></tr>`:""}${sec.length?`<tr><td class="mut">Also seen</td><td>${sec.map(x=>esc(BEH[x]||nice(x))).join(", ")}</td></tr>`:""}
    <tr><td class="mut">Driver</td><td>${e.driver?esc(e.driver):"Unidentified driver"}</td></tr></tbody></table>${spdLine(d)}<div id="mo_evmap" class="mo-evmap"></div>
   <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px">${vidBtn(e.vehicle_id,d.start_time||e.at)}<button class="btn" data-act="closemodal">Close</button></div>`,true);moClipFill(e);evMap(d.lat,d.lon)};
async function tabSpeeding2(b){const[a,c]=rng(30,0),f=F();const r=await safetyData(a,c),vs=FL.vs.vehicles||[];
  const rows=(r.speeding_events||[]).filter(x=>{if(!f.st?isOff(x):f.st==="open"?!openEv(x):f.st!=="all"&&x.d.coaching_status!==f.st)return false;if(f.sev&&String((x.d.metadata||{}).severity)!==f.sev)return false;if(f.veh&&String(x.vehicle_id)!==String(f.veh))return false;if(f.drv==="unid"?x.driver:f.drv&&x.driver!==f.drv)return false;return true});
  if(f.sort==="old")rows.reverse();if(f.sort==="over")rows.sort((x,y)=>Number(y.d.max_over_speed_in_kph||0)-Number(x.d.max_over_speed_in_kph||0));FL.spr=rows;
  b.innerHTML=`<div class="mo-fb">${drPill(30,0)}${pill("drv","Driver",[["unid","Unidentified"],...new Set((r.speeding_events||[]).map(x=>x.driver).filter(Boolean))])}${pill("veh","Vehicle",vs.map(v=>[v.id,v.number]))}${pill("sev","Severity",[["critical","Critical"],["high","High"],["medium","Medium"],["low","Low"]])}${pill("st","Status",[["open","Still to review"],["pending_review","Pending review"],["coachable","Needs coaching"],["coached","Coached"],["reviewed","Reviewed"],["dismissed","Dismissed"],["all","All"]])}<span class="sp"></span>${rows.length?'<button class="mo-hb" data-act="spcsv">Export</button>':""}${sortp([["new","Date (latest)"],["old","Date (oldest)"],["over","Over the limit (most)"]])}${dots([["Open in Motive",MO_URL+"safety/speeding"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Behavior / severity</th><th>Driver name / ID</th><th>Vehicle ID</th><th>Date (MDY PST) / duration</th><th class="r">Max speed / posted</th><th class="r">Over by</th><th>Status</th><th></th></tr></thead><tbody>
   ${rows.map(x=>{const d=x.d,sv=String((d.metadata||{}).severity||"");return`<tr class="ck" data-act="fxsp" data-id="${esc(x.id)}"><td>Speeding${sevCell(sv)}</td><td>${x.driver?drvCell(x.driver):unid()}</td><td>${vCell(x.vehicle_id,d.vehicle&&d.vehicle.number)}</td><td>${mdy(d.start_time)}<small>${hmS(d.duration)}</small></td>
     <td class="r">${mph(d.max_vehicle_speed)} mph<small>${mph(d.max_posted_speed_limit_in_kph)} mph limit</small></td><td class="r" style="color:#b42318">${mph(d.max_over_speed_in_kph)} mph</td><td><span class="mo-chip ${isOff(x)?"k":"y"}">${esc(stName(d.coaching_status))}</span></td><td><button class="mo-vd" data-act="fxsp" data-id="${esc(x.id)}">Review</button></td></tr>`}).join("")}</tbody></table>`:empty("No events found. Try updating your filter/search criteria.","safety")}</div>${rows.length?foot(rows.length,rows.length):""}`}
const SPCSV=rows=>[["Start","Seconds","Vehicle","Driver","Severity","Top mph","Limit mph","Over by mph","Miles speeding","Status","Map"],...rows.map(x=>[mdy(x.d.start_time||x.at),x.d.duration,x.d.vehicle&&x.d.vehicle.number,x.driver||"Unidentified",nice((x.d.metadata||{}).severity||""),mph(x.d.max_vehicle_speed),mph(x.d.max_posted_speed_limit_in_kph),mph(x.d.max_over_speed_in_kph),(Number(x.d.speeding_distance_in_km||0)*0.621371).toFixed(1),stName(x.d.coaching_status),x.d.start_lat!=null?`https://maps.google.com/?q=${x.d.start_lat},${x.d.start_lon}`:""])];
ACT.spcsv=()=>csv("speeding-events",SPCSV(FL.spr||[]));
async function tabRequests(b){const[a,c]=rng(7,0);const rows=await M("events",{kinds:["video_recall%"],days:90});
  b.innerHTML=`<div class="mo-fb">${drPill(7,0)}${pill("drv","Driver",[["unid","Unidentified"]])}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}${pill("asset","Asset",["None"])}${pill("fmt","Format",["Video","Image"])}${tog("conf","Confidential only")}<span class="sp"></span>${sortp([["new","Request date (latest)"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Request date</th><th>Vehicle</th><th>Driver</th><th>Status</th><th></th></tr></thead><tbody>${rows.map(e=>`<tr><td>${mdy(e.at)}</td><td>${esc(e.number||"")}</td><td>${esc(e.driver||"")||unid()}</td><td>${esc(evType(e))}</td><td>${Object.values(e.p||{}).find(v=>/^https?:\/\//.test(String(v)))?`<a class="mo-ln" href="${esc(Object.values(e.p).find(v=>/^https?:\/\//.test(String(v))))}" target="_blank" rel="noopener">Open</a>`:""}</td></tr>`).join("")}</tbody></table>`:empty("No requests found. Try updating your filter/search criteria.","safety")}</div>`}

/* ---------- Compliance ---------- */
async function tabCOver(b){const f=F(),P={TODAY:0,"8D":7,"16D":15,"32D":31,"64D":63},per=f.per||"TODAY",n=P[per],t=today(),a=dshift(t,-n),pa=dshift(a,-(n+1));
  /* the server gives at most 92 days in one go, so the two periods are asked for apart */const [t1,t0,hos,ri]=await Promise.all([M2("trips",{from:a,to:t}),M2("trips",{from:n?pa:dshift(t,-2),to:dshift(a,-1)}),M("hos",{from:a,to:t}),R(["inspection_reports"],a,t)]),trips=[...t1,...t0],ins=ri.inspection_reports||[],insO=ins.filter(insOpen).length;
  const inP=(x,s,e)=>{const d=new Date(x).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});return d>=s&&d<=e};
  const cur=trips.filter(x=>inP(x.start,a,t)),prev=trips.filter(x=>inP(x.start,pa,dshift(a,-1)));
  const hrs=cur.reduce((s,x)=>s+Number(x.dur||0),0)/3600,hrsP=prev.reduce((s,x)=>s+Number(x.dur||0),0)/3600,dist=cur.reduce((s,x)=>s+Number(x.miles||0),0),distP=prev.reduce((s,x)=>s+Number(x.miles||0),0);
  const vC=new Set(cur.map(x=>x.vehicle_id)).size,vP=new Set(prev.map(x=>x.vehicle_id)).size,dC=new Set(cur.map(x=>x.driver).filter(Boolean)).size;
  const chg=(c,p)=>{if(!p&&!c)return"";if(!p)return'<em class="mo-dn">↑ 100%</em>';const d=Math.round((c-p)/p*100);return`<em class="${d>0?"mo-dn":"mo-up"}">${d>0?"↑":"↓"} ${Math.abs(d)}%</em>`};
  const un=cur.filter(x=>!x.driver&&!x.notes),viol=hos.filter(h=>Number(h.violations)),y=dshift(t,-1),yT=trips.filter(x=>inP(x.start,y,y)),yP=trips.filter(x=>inP(x.start,dshift(y,-1),dshift(y,-1)));
  const byV={};yT.forEach(x=>{byV[x.number]=byV[x.number]||{t:0,u:0};byV[x.number].t++;if(!x.driver)byV[x.number].u++});
  const comp=hos.filter(h=>!Number(h.violations)).length;
  b.innerHTML=`<div class="mo-ov"><div class="mo-ovm"><div class="mo-sum"><div class="mo-sumh"><b>Summary</b><span>${per==="TODAY"?dShort(t)+" vs. yesterday":dShort(a)+" – "+dShort(t)+" vs. previous "+(n+1)+" days"}</span><span class="sp"></span><span style="font-size:11px;color:#9ca3af">USA PROPERTY 70/8</span><span class="mo-seg">${Object.keys(P).map(k=>`<span class="${k===per?"on":""}" data-act="mocper" data-p="${k}">${k}</span>`).join("")}</span></div>
     <div class="mo-sumg"><div><small>Event hours</small><b>${Math.round(hrs*10)/10}</b>${chg(hrs,hrsP)}</div><div><small>Event distance (mi)</small><b>${Math.round(dist)}</b>${chg(dist,distP)}</div><div><small>Active drivers</small><b>${dC}</b></div><div><small>Active vehicles</small><b>${vC}</b>${chg(vC,vP)}</div><div><small>HOS violations</small><b>${hos.reduce((s,h)=>s+Number(h.violations||0),0)}</b></div><div><small>F&amp;M errors</small><b>0</b></div></div></div>
   <div class="mo-cards"><div class="mo-card"><h3>Logs</h3>${ring(hos.length,"TOTAL LOGS",[["Compliant logs",comp,"#1b6fd8"],["Non-compliant logs",hos.length-comp,"#dc2626"]]).replace(/<span>\d+%<\/span>/g,"<span></span>")}</div>
    <div class="mo-card"><h3>Events</h3>${ring(cur.length,"TOTAL EVENTS",[["Assigned or annotated",cur.length-un.length,"#1b6fd8"],["Unassigned not annotated",un.length,"#dc2626"]]).replace(/<span>\d+%<\/span>/g,"<span></span>")}</div>
    <div class="mo-card"><h3>Inspections</h3>${ring(ins.length,"INSPECTIONS",[["Closed inspections",ins.length-insO,"#1b6fd8"],["Open inspections",insO,"#dc2626"]]).replace(/<span>\d+%<\/span>/g,"<span></span>")}</div></div>
   <div class="mo-cards"><div class="mo-card"><h3>Top HOS violations</h3>${viol.length?`<table class="mo-t"><tbody>${viol.slice(0,5).map(h=>`<tr><td style="padding-left:0">${drvCell(h.driver)}</td><td>${sdate(h.date)}</td><td class="r">${Number(h.violations)}</td></tr>`).join("")}</tbody></table>`:`<p class="mut sml" style="text-align:center;margin:18px 0">${hos.length?"There were no HOS violations for the selected time period.":"Motive has no driver logs for these days."}</p>`}</div><div class="mo-card"><h3>Top form &amp; manner errors</h3><p class="mut sml" style="text-align:center;margin:18px 0">Form &amp; manner errors appear on the following day's logs.</p></div></div>
   <div class="mo-card"><h3>Highest compliance risk <small>${dShort(y)} vs. previous day</small></h3><div class="mo-cards" style="margin:8px 0 0"><div><div class="cap">Most log issues</div><p class="mut sml">${hos.length?viol.length+" of "+hos.length+" logs have a violation.":"Motive has no driver logs for these days."}</p></div><div><div class="cap">Most reassigned events</div><p class="mut sml">There were no resolved unidentified events for the selected time period.</p></div>
    <div><div class="cap">Most unidentified events</div><table class="mo-t" style="font-size:12px"><thead><tr><th style="padding-left:0">Vehicle</th><th class="r">% Unidentified</th></tr></thead><tbody>${Object.entries(byV).filter(x=>x[1].u).map(([k,v])=>`<tr><td style="padding-left:0"><span class="mo-ln">${esc(k)}</span></td><td class="r">${Math.round(v.u/v.t*100)}% <span style="color:#dc2626">↑ ${v.u}</span></td></tr>`).join("")||'<tr><td colspan="2" class="mut" style="padding-left:0">None yesterday.</td></tr>'}</tbody></table></div></div></div></div>
   ${rail(un.length?[["Unidentified trips to assign",un.length,["compliance","devents"]]]:[],[["Viewing your CSA insights","compliance:csa"],["Assign unidentified trips","compliance:devents"],["Edit your driver's logs",MO_URL+"compliance/logs"],["Automatically annotate yard move",MO_URL+"compliance/overview"],["FMCSA Portal (DataQ)","https://dataqs.fmcsa.dot.gov/"],["Driving Event Details: Personal Conveyance","compliance:devents"],["Logs without vehicle inspection reports","maint:dvir"]])}</div>`;
  /* opens the same trips the number counts */$$(".mo-rail .ri [data-act=flgo],.mo-rail .ri[data-act=flgo]",b).forEach(x=>x.addEventListener("click",()=>{FL.f.devents={from:a,to:t,asg:"unassigned"}},true))}
ACT.mocper=el=>{F().per=el.dataset.p;body().catch(fail)};
async function tabLogs(b){const[a,c]=rng(16,0),f=F();const all=await M("hos",{from:a,to:c}),rows=all.filter(r=>(!f.drv||r.driver===f.drv)&&(!f.logs||Number(r.violations)>0));FL.hosrows=rows;
  b.innerHTML=`<div class="mo-fb">${drPill(16,0)}${pill("drv","Driver",[...new Set(all.map(r=>r.driver))].filter(Boolean))}${pill("logs","Logs",[["viol","With violations"]])}<span class="sp"></span>${sortp([["new","Date (latest)"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Date (MDY)</th><th>Driver name / ID</th><th class="r">Hours worked</th><th class="r">Dist. (mi)</th><th class="r">HOS violations</th></tr></thead><tbody>
   ${rows.map((r,i)=>{const d=durs(r);return`<tr class="ck" data-act="flhos" data-i="${i}"><td>${sdate(r.date)}</td><td>${drvCell(r.driver)}</td><td class="r">${hm(Number(d.on||0)+Number(d.dr||0))}</td><td class="r">${num(r.miles)}</td><td class="r">${r.violations||0}</td></tr>`}).join("")}</tbody></table>`:`<table class="mo-t"><thead><tr><th>Date (MDY)</th><th>Driver name / ID</th><th>Hours worked</th><th>Dist. (mi)</th><th>HOS violations</th></tr></thead></table>`+empty("No logs found. Try updating your search/filter criteria.","compliance")}</div>`}
async function tabCsa(b){b.innerHTML=`<div class="mo-ovm" style="flex:1"><div class="mo-card" style="max-width:820px;margin:0 auto"><h3>All BASIC categories <small>from FMCSA</small></h3>
  <p style="font-size:13px;margin:10px 0">CSA percentiles (Unsafe driving, Crash indicator, HOS compliance, Vehicle maintenance, Controlled substances, Hazardous materials, Driver fitness) come from FMCSA's inspection records. Motive shows them in its app but doesn't send them through its API, so the CRM can't copy them.</p>
  <p style="font-size:13px">In Motive on Dec 19 the November 2026 update showed HOS compliance at 58% and every other category at 0%.</p><div style="display:flex;gap:8px;margin-top:12px"><a class="mo-hb" href="${MO_URL}compliance/csa" target="_blank" rel="noopener">Open CSA Insights in Motive ${moI("ext")}</a><a class="mo-hb" href="https://ai.fmcsa.dot.gov/SMS/" target="_blank" rel="noopener">FMCSA SMS ${moI("ext")}</a></div></div></div>`}

/* ---------- Fuel ---------- */
async function fuelData(a,c){const r=await R(["vutil_day","fuel_purchases","vehicles"],a,c);return r}
/* miles per gallon only from the days on which Motive measured the fuel: a day with miles and no gallons would make it look far too good */
const laD=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
function mpgOf(vu,trips,keep){const g={},o={mi:0,gal:0,df:0,days:0,miss:0};vu.forEach(x=>{const k=x.vehicle_id+"|"+x.d.date,z=g[k]=g[k]||{df:0,i:0,mi:0};z.df+=Number(x.d.driving_fuel||0);z.i+=Number(x.d.idle_fuel||0)});
  trips.forEach(x=>{const k=x.vehicle_id+"|"+laD(x.start);(g[k]=g[k]||{df:0,i:0,mi:0}).mi+=Number(x.miles||0)});
  Object.entries(g).forEach(([k,z])=>{if(keep&&!keep(k))return;if(z.df>0.05&&z.mi>0.5){o.mi+=z.mi;o.gal+=z.df+z.i;o.df+=z.df;o.days++}else if(z.mi>1)o.miss+=z.mi});
  return{...o,mpg:o.gal>.5?o.mi/o.gal:0,mov:o.df>.5?o.mi/o.df:0}}
async function tabFOver(b){const[a,y]=rng(7,0),f=F(),n=Math.round((new Date(y)-new Date(a))/864e5)+1,pa=dshift(a,-n),pb=dshift(a,-1);
  const[r,t1,t0]=await Promise.all([fuelData(pa,y),M2("trips",{from:a,to:y}),M2("trips",{from:pa,to:pb})]);await loadVInfo();const mine=x=>!f.veh||String(x.vehicle_id)===String(f.veh);
  const vu=(r.vutil_day||[]).filter(mine),gal=x=>Number(x.d.driving_fuel||0)+Number(x.d.idle_fuel||0),sum=(l,g)=>l.reduce((s,x)=>s+Number(g(x)||0),0),trips=t1.filter(mine),old=t0.filter(mine);
  const cur=vu.filter(x=>x.d.date>=a&&x.d.date<=y),prev=vu.filter(x=>x.d.date>=pa&&x.d.date<=pb),vol=sum(cur,gal),volP=sum(prev,gal),mi=sum(trips,x=>x.miles);
  const pq=x=>Number(x.d.fuel_quantity||x.d.quantity||0),pc=x=>Number(x.d.total_cost||x.d.amount||0),pur=(r.fuel_purchases||[]).filter(mine).filter(x=>laD(x.at)>=a),spend=sum(pur,pc),price=sum(pur.filter(pc),pq)?spend/sum(pur.filter(pc),pq):0;
  const step=Math.ceil(n/31),days=[...Array(Math.ceil(n/step))].map((_,i)=>[dshift(a,i*step),dshift(a,Math.min(n,(i+1)*step)-1)]),lab=Math.ceil(days.length/8);
  const inD=(l,d)=>l.filter(x=>x.d.date>=d[0]&&x.d.date<=d[1]),bars=(vals,h,tip,color,top)=>{const mx=Math.max(.01,top||0,...vals);return`<div class="mo-bars" style="height:${h}px;margin-bottom:24px">${vals.map((v,i)=>`<div title="${dShort(days[i][0])}: ${tip(v)}" style="height:${v/mx*100}%;background:${color}"><span>${i%lab?"":dShort(days[i][0]).toUpperCase()}</span></div>`).join("")}</div>`};
  const idP=days.map(d=>{const z=inD(cur,d),it=sum(z,x=>x.d.idle_time),dt=sum(z,x=>x.d.driving_time);return it+dt?it/(it+dt)*100:0}),idG=days.map(d=>sum(inD(cur,d),x=>x.d.idle_fuel)),idle=sum(cur,x=>x.d.idle_fuel),idleP=sum(prev,x=>x.d.idle_fuel);
  const byT={};cur.forEach(x=>{const ft=nice(((FL.vinfo||{})[x.vehicle_id]||{}).fuel_type||"Fuel type not set");byT[ft]=(byT[ft]||0)+gal(x)});const C=["#0b2a8a","#1b6fd8","#38bdf8","#93c5fd"],g1=v=>(Math.round(v*10)/10).toLocaleString()+" gal";
  const ids=[...new Set([...trips,...cur].map(x=>String(x.vehicle_id)))],one=id=>k=>k.split("|")[0]===id;
  const perf=ids.map(id=>({id,now:mpgOf(cur,trips,one(id)),was:mpgOf(prev,old,one(id)),ig:sum(cur.filter(x=>String(x.vehicle_id)===id),x=>x.d.idle_fuel),it:sum(cur.filter(x=>String(x.vehicle_id)===id),x=>x.d.idle_time)}));
  const all=mpgOf(cur,trips),was=mpgOf(prev,old),waste=perf.filter(x=>x.ig>.05).sort((x,z)=>z.ig-x.ig).slice(0,5),mpgs=perf.filter(x=>x.now.mpg).sort((x,z)=>z.now.mpg-x.now.mpg);
  const drv={};trips.forEach(x=>{if(x.driver)(drv[x.driver]=drv[x.driver]||new Set()).add(x.vehicle_id+"|"+laD(x.start))});/* the fuel of a day that several people drove can't be split fairly, so that day counts for nobody */const who={};trips.forEach(x=>{const k=x.vehicle_id+"|"+laD(x.start);(who[k]=who[k]||new Set()).add(x.driver||"")});const dp=Object.entries(drv).map(([d,s])=>({d,o:mpgOf(cur,trips.filter(x=>x.driver===d),k=>s.has(k)&&who[k].size===1)})).filter(x=>x.o.mpg).sort((x,z)=>z.o.mpg-x.o.mpg).slice(0,5);
  const chg=(c,p,up)=>{if(!p)return"";const d=Math.round((c-p)/p*100);return d?`<em ${up==null?'style="color:#9ca3af"':`class="${(d>0)===up?"mo-dn":"mo-up"}"`}>${d>0?"↑":"↓"} ${Math.abs(d)}%</em>`:""},ev=`data-act="fevgo" data-a="${a}" data-b="${y}"`;
  b.innerHTML=`<div class="mo-fb">${drPill(7,0)}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}</div><div class="mo-ov"><div class="mo-ovm"><div class="mo-sum"><div class="mo-sumh"><b>Summary</b><span>/ ${dShort(a)} to ${dShort(y)} vs. the ${n} day${n===1?"":"s"} before</span></div>
     <div class="mo-sumg"><div><small>Total fuel spend</small><b>${pur.length?"$"+n2(spend):"—"}</b>${pur.length?"":'<em style="color:#9ca3af">No receipts logged</em>'}</div><div><small>Gallons burned</small><b>${g1(vol)}</b>${chg(vol,volP)}</div><div><small>Miles per gallon</small><b>${all.mpg?all.mpg.toFixed(1):"—"}</b>${all.mpg?chg(all.mpg,was.mpg,true):""}</div><div><small>Avg. price / gallon</small><b>${price?"$"+n2(price):"—"}</b></div><div><small>Fuel cost / mile</small><b>${price&&all.mpg?"$"+n2(price/all.mpg):"—"}</b></div><div><small>Burned while idling</small><b>${g1(idle)}</b>${price?`<em style="color:#9ca3af">about $${n2(idle*price)}</em>`:chg(idle,idleP,false)}</div></div></div>
   <div class="mo-card" style="margin-bottom:14px"><h3>Gallons burned</h3><div class="fo-2"><div>${ring(g1(vol),"BURNED",Object.entries(byT).sort((x,z)=>z[1]-x[1]).map(([k,v],i)=>[k,Math.round(v*10)/10,C[i%4],"gal"]))}</div>${bars(days.map(d=>sum(inD(cur,d),gal)),170,v=>v.toFixed(1)+" gal","#1b6fd8")}</div>${all.miss>1?`<p class="mo-note">${n2(all.miss)} of ${n2(mi)} miles came from trucks or days on which Motive measured no fuel. They are left out of miles per gallon.</p>`:""}</div>
   <div class="mo-cards"><div class="mo-card"><h3>Unproductive idling</h3>${bars(idP,130,v=>v.toFixed(1)+"%","#60a5fa",100)}<p class="mo-note">Share of engine-on time spent idling.</p></div>
    <div class="mo-card"><h3>Fuel waste <a class="mo-ln" style="font-size:12px;font-weight:400" ${ev}>View all</a></h3>${bars(idG,130,v=>v.toFixed(2)+" gal idling","#93c5fd")}${waste.length?`<table class="mo-t"><thead><tr><th style="padding-left:0">Truck</th><th class="r">Idling</th><th class="r">Gallons${price?" / cost":""}</th></tr></thead><tbody>${waste.map(x=>`<tr class="ck" ${ev} data-v="${x.id}"><td style="padding-left:0">${esc((vehOf(x.id)||{}).number||x.id)}</td><td class="r">${hmS(x.it)}</td><td class="r">${n2(x.ig)}${price?`<small>$${n2(x.ig*price)}</small>`:""}</td></tr>`).join("")}</tbody></table>`:'<p class="mo-note">Gallons burned while idling.</p>'}</div></div>
   <div class="mo-cards"><div class="mo-card"><h3>Driver performance <a class="mo-ln" style="font-size:12px;font-weight:400" data-act="flgo" data-s="fuel" data-t="fdrivers">View all</a></h3>${dp.length?`<table class="mo-t"><thead><tr><th style="padding-left:0">Driver</th><th class="r">Miles</th><th class="r">MPG</th></tr></thead><tbody>${dp.map(x=>`<tr><td style="padding-left:0">${drvCell(x.d)}</td><td class="r">${n2(x.o.mi)}</td><td class="r">${x.o.mpg.toFixed(1)}</td></tr>`).join("")}</tbody></table>`:`<p class="mut sml" style="text-align:center;margin:22px 0">Nobody is marked as the driver on days with measured fuel. <a class="mo-ln" data-act="flgo" data-s="fleet" data-t="whod">Mark who drove</a></p>`}</div>
    <div class="mo-card"><h3>Vehicle performance <a class="mo-ln" style="font-size:12px;font-weight:400" data-act="flgo" data-s="fuel" data-t="fvehicles">View all</a></h3><table class="mo-t"><thead><tr><th style="padding-left:0">Vehicle ID / MMY</th><th class="r">MPG</th><th class="r">Days before</th></tr></thead><tbody>${mpgs.map(p=>`<tr><td style="padding-left:0">${vCell(p.id)}</td><td class="r">${p.now.mpg.toFixed(1)}</td><td class="r">${p.was.mpg?p.was.mpg.toFixed(1):"—"}</td></tr>`).join("")||'<tr><td colspan="3" class="mut">No measured fuel in these days.</td></tr>'}</tbody></table></div></div></div>
   ${rail([],[["Driver fuel performance","fuel:fdrivers"],["Vehicle fuel performance","fuel:fvehicles"],["Idling events","fuel:fevents"],["Fuel purchase details","fuel:fuel"],["IFTA summary","fuel:ifta"],["IFTA trips","fuel:ftrips"]])}</div>`}
ACT.fevgo=el=>{FL.f.fevents={from:el.dataset.a,to:el.dataset.b,...(el.dataset.v?{veh:el.dataset.v}:{}),sort:"long"};ACT.flgo({dataset:{s:"fuel",t:"fevents"}})};
async function tabFDrivers(b){b.innerHTML=`<div class="mo-fb">${drPill(7,1)}${pill("drv","Driver",[])}${pill("dist","Distance",["Over 100 mi","Over 500 mi"])}<span class="sp"></span>${sortp([["mpg","Average MPG (highest)"]])}</div>${empty("No drivers have been added yet. Fuel by driver shows once drivers log in to the Motive app; the recent trips are all unidentified.","workforce")}`}
async function tabFVehicles(b){const[a,c]=rng(7,1),f=F();const [r,trips]=await Promise.all([fuelData(a,c),M2("trips",{from:a,to:c})]);await loadVInfo();const vs=FL.vs.vehicles||[];
  const vu=r.vutil_day||[],ids=[...new Set([...vu,...trips].map(x=>String(x.vehicle_id)))];
  let rows=ids.map(id=>{const z=vu.filter(x=>String(x.vehicle_id)===id),df=z.reduce((s,x)=>s+Number(x.d.driving_fuel||0),0),ifu=z.reduce((s,x)=>s+Number(x.d.idle_fuel||0),0),dt=z.reduce((s,x)=>s+Number(x.d.driving_time||0),0),it=z.reduce((s,x)=>s+Number(x.d.idle_time||0),0);
    const mi=trips.filter(x=>String(x.vehicle_id)===id).reduce((s,x)=>s+Number(x.miles||0),0),v=vehOf(id)||{},q=mpgOf(vu,trips,k=>k.split("|")[0]===id);return{id,df,ifu,dt,it,mi,mpg:q.mpg,mov:q.mov,util:dt+it?dt/(dt+it)*100:0,odo:v.odometer,ft:((FL.vinfo||{})[id]||{}).fuel_type}}).filter(x=>x.dt||x.it||x.mi>.5);
  if(f.veh)rows=rows.filter(x=>x.id===String(f.veh));if(f.dist)rows=rows.filter(x=>x.mi>Number(f.dist));rows.sort((x,z)=>f.sort==="dist"?z.mi-x.mi:z.mpg-x.mpg);
  b.innerHTML=`<div class="mo-fb">${drPill(7,1)}${pill("veh","Vehicle",vs.map(v=>[v.id,v.number]))}${pill("dist","Distance",[["100","Over 100 mi"],["500","Over 500 mi"]])}<span class="sp"></span>${sortp([["mpg","Average MPG (highest)"],["dist","Total distance (highest)"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Vehicle ID / MMY</th><th class="r">Avg. / mov. (MPG)</th><th class="r">Util.</th><th class="r">Total dist. (mi)</th><th class="r">Driving (gal) / duration</th><th class="r">Idling (gal) / duration</th><th class="r">Odometer (mi)</th><th class="r">Cost (USD)</th><th>Fuel type</th></tr></thead><tbody>
   ${rows.map(x=>`<tr><td>${vCell(x.id)}</td><td class="r">${x.mpg?n2(x.mpg)+`<small>${n2(x.mov)}</small>`:'<span class="mut" title="Motive measured no fuel for this truck on these days">—</span>'}</td><td class="r">${n2(x.util)}%</td><td class="r">${n2(x.mi)}</td><td class="r">${n2(x.df)}<small>${hmS(x.dt)}</small></td><td class="r">${n2(x.ifu)}<small>${hmS(x.it)}</small></td><td class="r">${n2(x.odo)}</td><td class="r" title="Fuel purchases logged in these days">${(z=>z?"$"+n2(z):"—")((r.fuel_purchases||[]).filter(p=>String(p.vehicle_id)===String(x.id)).reduce((s,p)=>s+Number(p.d.total_cost||0),0))}</td><td>${esc(nice(x.ft||""))}</td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,rows.length)}`}
async function tabFEvents(b){b.innerHTML=`<div class="mo-fb">${drPill(2,0)}${pill("drv","Driver",[])}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}${pill("st","Status",["Pending review","Reviewed"])}<span class="sp"></span>${sortp([["new","Date (latest)"]])}</div>
  <table class="mo-t"><thead><tr><th>Behavior</th><th>Driver name / ID</th><th>Vehicle ID / MMY</th><th>Date (MDY PST) / location / geofence</th><th>Status</th></tr></thead></table>${empty("No results found. Try updating your search/filter criteria.","fuel")}`}
/* Quarterly fuel tax worksheet. IFTA works out gallons used in a state as miles there / (all miles / all gallons bought),
   then takes off the gallons bought in that state. Tax rates change every quarter, so dollars are left to the state's form. */
const quarters=()=>{const t=today();let y=Number(t.slice(0,4)),q=Math.ceil(Number(t.slice(5,7))/3);return Array.from({length:5},()=>{const p=n=>String(n).padStart(2,"0"),a=`${y}-${p(q*3-2)}-01`,c=dshift(q===4?`${y+1}-01-01`:`${y}-${p(q*3+1)}-01`,-1),o={k:y+"-"+q,l:"Q"+q+" "+y,a,c,due:q===4?`January 31, ${y+1}`:["April 30","July 31","October 31"][q-1]+", "+y};if(--q<1){q=4;y--}return o})};
/* Motive files a day's state miles under midnight London time, which is the evening before here: ask from one day earlier and go by the day itself */
const inD=(x,a,c)=>{const d=String(x.d.date||"");return d>=a&&d<=c};
/* DEF is the exhaust fluid, not fuel: its cost counts, its gallons don't */const isDef=x=>/\bdef\b|exhaust/i.test(String(x.d.fuel_type||""));
async function tabIfta2(b){const f=F(),qs=quarters(),q=qs.find(x=>x.k===f.q)||qs[0],r=await R(["ifta_trips","fuel_purchases"],dshift(q.a,-1),q.c),mine=x=>!f.veh||String(x.vehicle_id)===String(f.veh);
  const st={},g=k=>st[k]=st[k]||{k,mi:0,gal:0},tr=(r.ifta_trips||[]).filter(x=>mine(x)&&inD(x,q.a,q.c)),fp=(r.fuel_purchases||[]).filter(x=>mine(x)&&laD(x.at)>=q.a&&laD(x.at)<=q.c&&!isDef(x));
  tr.forEach(x=>g(x.d.jurisdiction||"?").mi+=Number(x.d.distance||0));fp.forEach(x=>g(x.d.jurisdiction||"?").gal+=Number(x.d.fuel_quantity||x.d.quantity||0));
  const rows=Object.values(st).sort((x,y)=>(STATES[x.k]||x.k).localeCompare(STATES[y.k]||y.k)),mi=rows.reduce((s,x)=>s+x.mi,0),gal=rows.reduce((s,x)=>s+x.gal,0),mpg=mi&&gal?mi/gal:0,odd=mpg&&(mpg<4||mpg>14);
  rows.forEach(x=>{x.used=mpg?x.mi/mpg:null;x.net=mpg?x.used-x.gal:null});const first=tr.map(x=>x.d.date).filter(Boolean).sort()[0],nost=fp.filter(x=>!x.d.jurisdiction).length;FL.ifta={q,rows,mpg};
  const big=(v,l)=>`<div><b style="font-size:17px">${v}</b><small style="display:block;color:#6b7280;font-size:12px">${l}</small></div>`,say=t=>`<p class="mo-note" style="margin:0;padding:4px 26px">${t}</p>`;
  b.innerHTML=`<div class="mo-fb"><select class="mo-pill set" aria-label="Quarter" data-chg="mof" data-k="q">${qs.map(x=>`<option value="${x.k}"${x===q?" selected":""}>${x.l}</option>`).join("")}</select>${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}<span class="sp"></span>${rows.length?`<button class="mo-hb" data-act="iftacsv">Download CSV</button>`:""}</div>
   <div style="display:flex;gap:28px;padding:14px 26px 6px;flex-wrap:wrap">${big(n2(mi)+" mi","Total distance")}${big(n2(gal)+" gal","Fuel bought")}${big(mpg?n2(mpg):"—","Miles per gallon")}${big(q.due,"Return is due (next business day if a weekend)")}</div>
   ${mi&&!gal?say("No fuel is logged for this quarter, so gallons per state can't be worked out. Add the receipts in Fuel Purchases."):""}${odd?say(`${n2(mpg)} miles per gallon does not look right for a moving truck, so ${mpg>14?"some fuel receipts are probably missing":"some miles or gallons are probably wrong"}. Check Fuel Purchases before using these numbers.`):""}${nost?say(`${nost} fuel purchase${nost>1?"s have":" has"} no state. Open Fuel Purchases and add it.`):""}${first&&first>dshift(q.a,6)?say(`Motive's miles start on ${dOnly(first)}, so the days before that are not in this total.`):""}
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>State</th><th class="r">Miles driven</th><th class="r">Fuel bought (gal)</th><th class="r">Fuel used (gal)</th><th class="r">Gallons owed or credited</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${x.k==="?"?"No state":esc(STATES[x.k]||x.k)}</td><td class="r">${n2(x.mi)}</td><td class="r">${n2(x.gal)}</td><td class="r">${x.used==null?"—":n2(x.used)}</td><td class="r">${x.net==null?"—":n2(Math.abs(x.net))+" gal"+(Math.abs(x.net)<.005?"":x.net>0?" owed":" credit")}</td></tr>`).join("")}</tbody></table>`:empty()}
   ${say("IFTA is for trucks over 26,000 lb, or with 3 or more axles, that cross state lines. Pick those trucks under Vehicle, and do diesel and gasoline trucks separately. The state's form adds the tax rate for the quarter.")}</div>${foot(rows.length,null)}`}
ACT.iftacsv=()=>{const o=FL.ifta;if(o)csv("ifta-"+o.q.k,[["State","Miles driven","Gallons bought","Gallons used","Net gallons (minus = credit)"],...o.rows.map(x=>[x.k,n2(x.mi).replace(/,/g,""),x.gal.toFixed(2),x.used==null?"":x.used.toFixed(2),x.net==null?"":x.net.toFixed(2)])])};
async function tabFTrips(b){const f=F();if(!f.to){const t=today();f.from=t.slice(0,8)+"01";f.to=t}const r=await R(["ifta_trips"],dshift(f.from,-1),f.to);r.ifta_trips=(r.ifta_trips||[]).filter(x=>inD(x,f.from,f.to));const vs=FL.vs.vehicles||[];
  const byDay={};(r.ifta_trips||[]).forEach(x=>{const d=x.d,k=d.date+"|"+d.jurisdiction+"|"+x.vehicle_id;const o=byDay[k]=byDay[k]||{date:d.date,j:d.jurisdiction,vid:x.vehicle_id,num:d.vehicle&&d.vehicle.number,dist:0,s:Infinity,e:0};o.dist+=Number(d.distance||0);o.s=Math.min(o.s,Number(d.start_odometer||Infinity));o.e=Math.max(o.e,Number(d.end_odometer||0))});
  const every=Object.values(byDay);let rows=every.filter(x=>(!f.veh||String(x.vid)===String(f.veh))&&(!f.jur||x.j===f.jur)).sort((x,y)=>y.date.localeCompare(x.date)||String(x.num).localeCompare(String(y.num)));
  const tot=rows.reduce((s,x)=>s+x.dist,0);
  b.innerHTML=`<div class="mo-fb">${drPill(16,0)}${pill("jur","Jurisdiction",[...new Set(every.map(x=>x.j))].map(k=>[k,STATES[k]||k]))}${pill("veh","Vehicle",vs.map(v=>[v.id,v.number]))}<span class="sp"></span>${sortp([["new","Date (latest)"]])}</div>
   <div style="padding:14px 26px 6px"><b style="font-size:17px">${(Math.round(tot*10)/10).toLocaleString()} mi</b><small style="display:block;color:#6b7280;font-size:12px">Total distance</small></div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Date (MDY)</th><th>Jurisdiction</th><th>Vehicle ID</th><th class="r">Total dist. (mi)</th><th class="r">Odo. start (mi)</th><th class="r">Odo. end (mi)</th><th></th></tr></thead><tbody>
   ${rows.map(x=>`<tr><td>${dOnly(x.date)}</td><td>${esc(STATES[x.j]||x.j)}</td><td>${vCell(x.vid,x.num)}</td><td class="r">${n2(x.dist)}</td><td class="r">${isFinite(x.s)?num(x.s):"—"}</td><td class="r">${num(x.e)}</td><td>${dots([["Vehicle history","movp|"+x.vid]])}</td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,rows.length)}`}
async function tabFuel2(b){const[a,c]=rng(31,0),f=F();const r=await R(["fuel_purchases"],a,c);const rows=r.fuel_purchases||[];const g=rows.reduce((s,x)=>s+Number(x.d.fuel_quantity||x.d.quantity||0),0);
  b.innerHTML=`<div class="mo-fb">${drPill(31,0)}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}${pill("jur","Jurisdiction",[])}${pill("ft","Fuel type",["Diesel","Gasoline"])}${pill("src","Source",["Motive Card","Manual","Upload"])}${pill("data","Data",["Complete","Missing info"])}<span class="sp"></span>${sortp([["new","Date (latest)"]])}</div>
   <div style="display:flex;gap:28px;padding:14px 26px 6px"><div><b style="font-size:17px">${rows.length}</b><small style="display:block;color:#6b7280;font-size:12px">Transactions</small></div><div><b style="font-size:17px">${Math.round(g)} gal</b><small style="display:block;color:#6b7280;font-size:12px">Total fuel</small></div></div>
   <div class="mo-tw"><table class="mo-t"><thead><tr><th>Date (MDY)</th><th>Jurisdiction</th><th>Vehicle ID</th><th>Fuel type</th><th class="r">Volume (gal)</th><th>Currency</th><th class="r">Cost</th><th>Vendor</th><th>Source</th></tr></thead><tbody>
   ${rows.map(x=>{const d=x.d;return`<tr><td>${dOnly(x.at)}</td><td>${esc(d.jurisdiction||"")}</td><td>${vCell(x.vehicle_id,d.vehicle&&d.vehicle.number)}</td><td>${esc(nice(d.fuel_type||""))}</td><td class="r">${n2(d.fuel_quantity||d.quantity)}</td><td>${esc(d.currency||"USD")}</td><td class="r">${n2(d.total_cost||d.amount)}</td><td>${esc(d.vendor||d.merchant_name||"")}</td><td>${esc(nice(d.source||""))}</td></tr>`}).join("")}</tbody></table>${rows.length?"":empty()}</div>`}
async function tabCards(b){b.innerHTML=`<div class="mo-ovm" style="flex:1"><div class="mo-card" style="max-width:720px;margin:30px auto;text-align:center;padding:30px"><div style="font-size:20px;font-weight:650;margin-bottom:8px">Motive Card isn't set up</div><p style="font-size:13px;color:#4b5563">This Motive account doesn't use the Motive Card, so there's no card spend to show. Fuel bought another way can be entered in Motive under Fuel, Add fuel purchase, and it shows on Fuel Purchases here.</p><a class="mo-hb" href="${MO_URL}fleet-cards/upsell/benefits" target="_blank" rel="noopener">Read about it in Motive ${moI("ext")}</a></div></div>`}

/* ---------- Maintenance ---------- */
/* ---------- Maintenance, laid out like Motive's (Overview, Health, Inspections, Services, History, Add service note).
   Completed services, service schedules and each truck's availability live in the CRM (crm_motive_maint); fault codes and inspections come from Motive. ---------- */
const MX_CSS=`<style id="mxcss">
.mx-full{grid-column:1/-1}.mx-ci{display:flex;align-items:center;justify-content:space-between}.mx-ci a{color:#111;cursor:pointer;font-size:18px;line-height:1}
.mx-navi{display:inline-grid;place-items:center;width:15px;height:15px;border-radius:50%;background:#3f4349;margin-top:2px}.mx-navi svg{width:9px!important;height:9px!important;fill:#fff;stroke:none}
.mx-t td,.mx-t th{vertical-align:top}.mx-t .c{text-align:center}
.mx-gray{background:#f5f6f8;min-height:calc(100vh - 220px);display:grid;place-items:center;text-align:center;color:#1f2937;font-size:13.5px}.mx-gray svg{width:44px!important;height:44px!important;stroke-width:1.4;margin-bottom:10px}
.mx-gray .mo-hb{margin-top:10px}
.mx-dw{position:fixed;top:0;right:0;bottom:0;width:430px;max-width:100vw;background:#f5f6f8;z-index:70;box-shadow:-4px 0 18px #0002;display:flex;flex-direction:column}
.mx-dwb{position:fixed;inset:0;background:#0003;z-index:69}
.mx-dwh{background:#fff;padding:14px 18px 10px;border-bottom:1px solid #e5e7eb;display:flex;align-items:flex-start;gap:8px}.mx-dwh b{font-size:17px;font-weight:600;display:block}.mx-dwh small{color:#6b7280;font-size:12px}
.mx-dwh .sp{flex:1}.mx-dwh button{background:none;border:0;cursor:pointer;color:#374151;padding:2px 4px;font-size:16px}
.mx-dwc{overflow:auto;padding:14px;display:flex;flex-direction:column;gap:12px}
.mx-cd{background:#fff;border:1px solid #e5e7eb;border-radius:4px}.mx-cd h5{margin:0;padding:11px 14px;font-size:13.5px;font-weight:600;display:flex;justify-content:space-between;border-bottom:1px solid #eef0f2}.mx-cd h5 a{font-weight:400;font-size:12.5px;color:#1b6fd8;cursor:pointer}
.mx-kv{display:grid;grid-template-columns:120px 1fr;gap:10px 8px;padding:12px 14px;font-size:13px}.mx-kv span{color:#4b5563}
.mx-loc{display:grid;grid-template-columns:1fr 190px;font-size:12.5px}.mx-loc>div:first-child{padding:12px 14px;display:flex;flex-direction:column;gap:12px}.mx-loc .m{height:150px}
.mx-fc{padding:12px 14px;border-top:1px solid #eef0f2;font-size:13px}.mx-fc:first-of-type{border-top:0}.mx-fc .h{display:flex;gap:10px;justify-content:space-between}.mx-fc small{display:block;color:#6b7280;margin-top:3px}
.mx-fc .sd{color:#374151;font-size:12px;cursor:pointer;margin-top:6px;display:inline-block}.mx-fd{margin:8px 0 0 6px;padding-left:8px;border-left:2px solid #e5e7eb;font-size:12px;display:none}.mx-fd.on{display:block}
.mx-fd .g{display:grid;grid-template-columns:repeat(3,1fr);gap:4px 10px;margin-top:6px}.mx-fd .g span{color:#6b7280}
.mx-none{padding:12px 14px;font-size:13px;color:#374151}
.mx-sf{position:absolute;inset:0;z-index:40;background:#f5f6f8;display:flex;flex-direction:column}
.mx-sfh{background:#1b6fd8;color:#fff;display:flex;align-items:center;padding:0 22px;height:50px;flex:none}.mx-sfh b{font-size:16px;font-weight:600}.mx-sfh .sp{flex:1}
.mx-sfh button{border:1px solid #ffffff80;background:none;color:#fff;border-radius:4px;padding:6px 12px;margin-left:8px;cursor:pointer;font-weight:600}.mx-sfh button.pri{background:#fff;color:#111;border-color:#fff}
.mx-sfb{overflow:auto;padding:22px}.mx-sfc{background:#fff;border:1px solid #e5e7eb;border-radius:4px;padding:16px 24px}
.mx-row{display:grid;grid-template-columns:320px 1fr;align-items:start;padding:7px 0;font-size:13.5px}.mx-row>label{padding-top:8px;color:#111}
.mx-row input,.mx-row select,.mx-row textarea{width:100%;border:1px solid #c8ccd1;border-radius:3px;padding:7px 10px;font:inherit;background:#fff}
.mx-row .cur{display:flex}.mx-row .cur select{width:80px;border-right:0;border-radius:3px 0 0 3px}.mx-row .cur input{border-radius:0 3px 3px 0}
.mx-drop{border:1px dashed #c8ccd1;border-radius:4px;padding:16px;text-align:center;font-size:13px}.mx-drop small{display:block;color:#6b7280;font-size:11.5px;margin:2px 0 8px}
.mx-files div{font-size:12.5px;margin-top:6px}.mx-svcs label{display:flex;gap:8px;align-items:center;padding:4px 0;font-size:13px}.mx-svcs input{width:auto!important}
.mx-sched{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.mx-dw svg.mi,.mx-sf svg.mi{width:16px!important;height:16px!important;flex:none}.mx-dwh small svg.mi{width:12px!important;height:12px!important;vertical-align:-2px}
.mx-ci select{width:auto!important;flex:none}.mx-rad{display:flex!important;flex-direction:row!important;gap:10px;align-items:center;justify-content:flex-start;padding:6px 0;margin:0;cursor:pointer}.mx-rad input,.mx-svcs input{width:auto!important;margin:0!important;flex:none}.mx-svcs label{flex-direction:row!important;justify-content:flex-start}.mo-fb select.mo-pill{field-sizing:content;max-width:none}
</style>`;
const NAVI=`<span class="mx-navi"><svg viewBox="0 0 24 24"><path d="M12 2l7 19-7-4-7 4z" transform="rotate(45 12 12)"/></svg></span>`;
const AVN={in_service:["In service","g"],in_shop:["In shop","y"],out_of_service:["Out of service","r"]};
const MXQ=(action,p)=>restCall("crm_motive_maint",{p:{...(p||{}),action}},true);
async function maintData(){if(!$("#mxcss"))document.head.insertAdjacentHTML("beforeend",MX_CSS);
  const [fl,mx,r]=await Promise.all([M("faults"),MXQ("list"),R(["inspection_reports","vehicles"],dshift(today(),-89),today())]);await loadVInfo();
  FL.mx=mx||{};FL.svc=FL.mx.services||[];FL.flt=fl||[];return{fl:fl||[],svc:FL.mx.services||[],sch:FL.mx.schedules||[],av:FL.mx.avail||{},ins:r.inspection_reports||[]}}
const avOf=(av,v)=>(av&&av[v.id]&&av[v.id].status)||((FL.vinfo||{})[v.id]||{}).avail||"in_service";
const avChip=s=>{const a=AVN[s]||AVN.in_service;return`<span class="mo-chip ${a[1]}">${a[0]}</span>`};
const openF=(fl,id)=>fl.filter(f=>String(f.vehicle_id)===String(id)&&!/closed|inactive|resolved/i.test(String(f.status||"open")));
const insDef=x=>(x.d.defects||x.d.defect_list||[]);
const defNames=x=>insDef(x).map(d=>(d.category||d.item||d.name||"Problem")+(d.note||d.notes?": "+(d.note||d.notes):"")).join("; ");
const insMajor=x=>insDef(x).some(d=>/major|unsafe|critical/i.test(JSON.stringify(d)));
const insOpen=x=>insDef(x).length&&!/resolved|corrected|repaired|satisfactory/i.test(String(x.d.status||""));
/* upcoming services: each schedule's next due date and odometer, from the last completed service that ticked it */
function upcoming(svc,sch){const t=today();return sch.map(s=>{const v=vehOf(s.vehicle_id);
  const done=svc.filter(x=>String(x.vehicle_id)===String(s.vehicle_id)&&(x.services||[]).some(z=>String(z.id||z)===String(s.id))).sort((a,b)=>String(b.done_on).localeCompare(String(a.done_on)))[0];
  const baseD=done?done.done_on:(s.start_on||String(s.created_at||t).slice(0,10)),baseM=done&&done.odometer!=null?Number(done.odometer):(s.start_miles!=null?Number(s.start_miles):null);
  const baseH=done&&done.engine_hours!=null?Number(done.engine_hours):(s.start_hours!=null?Number(s.start_hours):null);
  const dueD=s.every_days?dshift(baseD,Number(s.every_days)):null,dueM=s.every_miles&&baseM!=null?baseM+Number(s.every_miles):null,dueH=s.every_hours&&baseH!=null?baseH+Number(s.every_hours):null;
  const noBase=(s.every_miles&&dueM==null)||(s.every_hours&&dueH==null&&!s.start_hours);const odo=v&&v.odometer!=null?Number(v.odometer):null,eh=v&&v.engine_hours!=null?Number(v.engine_hours):null;
  const over=(dueD&&dueD<t)||(dueM!=null&&odo!=null&&odo>=dueM)||(dueH!=null&&eh!=null&&eh>=dueH);
  const soon=!over&&((dueD&&dueD<=dshift(t,30))||(dueM!=null&&odo!=null&&dueM-odo<=1000)||(dueH!=null&&eh!=null&&dueH-eh<=50));
  return{s,v,last:done,dueD,dueM,dueH,odo,over,soon,noBase}})}
const nextOf=(up,id)=>up.filter(u=>String(u.s.vehicle_id)===String(id)).sort((a,b)=>(b.over-a.over)||(b.soon-a.soon)||String(a.dueD||"9").localeCompare(String(b.dueD||"9")))[0];
const dueTxt=u=>[u.dueD?dOnly(u.dueD):"",u.dueM!=null?num(Math.round(u.dueM))+" mi":"",u.dueH!=null?num(Math.round(u.dueH))+" hrs":""].filter(Boolean).join(" or ")||(u.noBase?"Fill in when it was last done":"—");
const stChip=u=>u.over?'<span class="mo-chip r">Overdue</span>':u.soon?'<span class="mo-chip y">Due soon</span>':'<span class="mo-chip g">Upcoming</span>';
const idSort=(a,b)=>Number(a.id)-Number(b.id);

async function tabMOver2(b){const{fl,svc,sch,av,ins}=await maintData(),vs=[...(FL.vs.vehicles||[])].sort(idSort);
  const cnt=k=>vs.filter(v=>avOf(av,v)===k).length,isv=cnt("in_service"),ish=cnt("in_shop"),oos=cnt("out_of_service");
  const dv=vs.filter(v=>ins.some(x=>String(x.vehicle_id)===String(v.id)&&insOpen(x))),dmaj=dv.filter(v=>ins.some(x=>String(x.vehicle_id)===String(v.id)&&insOpen(x)&&insMajor(x))).length;
  const vf=vs.filter(v=>openF(fl,v.id).length),crf=vf.filter(v=>openF(fl,v.id).some(f=>/critical|high/i.test(String(f.severity||"")))).length;
  const up=upcoming(svc,sch),due=up.filter(u=>u.over||u.soon).length;
  const withDef=ins.filter(x=>insDef(x).length&&laD(x.at)>=dshift(today(),-27)),res=withDef.filter(x=>!insOpen(x)).length,unres=withDef.length-res,pc=withDef.length?Math.round(res/withDef.length*100):0;
  const now=new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});
  const crit=vs.map(v=>({v,f:openF(fl,v.id).length,d:ins.filter(x=>String(x.vehicle_id)===String(v.id)&&insOpen(x)).reduce((s,x)=>s+insDef(x).length,0)})).sort((x,y)=>(y.f+y.d)-(x.f+x.d)||idSort(x.v,y.v));
  b.innerHTML=`<div class="mo-ov"><div class="mo-ovm"><div class="mo-sum"><div class="mo-sumh"><b>${now} PST</b><span class="sp"></span></div></div><div id="mx_wo"></div>
   <div class="mo-cards"><div class="mo-card"><h3>Availability</h3>${ring(vs.length,"TOTAL",[["In Service",isv,"#15803d"],["In Shop",ish,"#ca8a04"],["Out of Service",oos,"#b91c1c"]])}</div>
    <div class="mo-card"><h3>Vehicles &amp; assets with defects</h3>${ring(dv.length,"TOTAL",[["Major",dmaj,"#b91c1c"],["Non major",dv.length-dmaj,"#d1d5db"]]).replace(/<span>\d+%<\/span>/g,"<span></span>")}</div>
    <div class="mo-card"><h3>Vehicles with fault codes</h3>${ring(vf.length,"TOTAL",[["Critical",crf,"#b91c1c"],["Other",vf.length-crf,"#d1d5db"]])}</div>
    <div class="mo-card mx-full"><h3 class="mx-ci">Inspections <span style="font-size:12.5px;font-weight:400;color:#6b7280">Last 4 weeks</span></h3>${ring(pc+"%","DEFECTS RESOLVED",[["Resolved",res,"#1b6fd8"],["Unresolved",unres,"#dc2626"]]).replace(/<span>\d+%<\/span>/g,"<span></span>")}</div>
    <div class="mo-card mx-full"><h3 class="mx-ci">Critical issues <a data-act="flgo" data-s="maint" data-t="mhealth" title="Open Health">→</a></h3><table class="mo-t"><thead><tr><th style="padding-left:0">By vehicle or asset</th><th style="width:110px">Availability</th><th class="r" style="width:70px">Defects</th><th class="r" style="width:70px">Faults</th></tr></thead><tbody>
     ${crit.map(x=>`<tr class="ck" data-act="mxdw" data-id="${x.v.id}"><td style="padding-left:0">${vCell(x.v.id)}</td><td>${avChip(avOf(av,x.v))}</td><td class="r">${x.d}</td><td class="r">${x.f?`<span class="mo-chip y">${x.f}</span>`:0}</td></tr>`).join("")}</tbody></table></div></div></div>
   <aside class="mo-rail"><h4>Action center</h4><div class="ri"><a class="ql" style="padding:0" data-act="flgo" data-s="maint" data-t="maint">Upcoming and overdue scheduled services</a><b>${due}</b></div><div class="ri"><a class="ql" style="padding:0" data-act="flgo" data-s="maint" data-t="dvir">Inspections with open defects</a><b style="color:#dc2626">${ins.filter(insOpen).length}</b></div>
    <div class="rs"><h4>Reports</h4><a class="ql" data-act="flgo" data-s="maint" data-t="mhist">Maintenance history detail</a><a class="ql" data-act="flgo" data-s="maint" data-t="maint">Service schedule detail</a><a class="ql" data-act="flgo" data-s="maint" data-t="mhealth">Vehicle and asset availability</a><a class="ql" data-act="flgo" data-s="maint" data-t="mhealth">Fault codes report</a></div>
    <div class="rs"><h4>Quick links</h4><a class="ql" href="${MO_URL}maintenance/overview" target="_blank" rel="noopener">Inspection forms settings ↗</a><a class="ql" data-act="mxsched">Scheduled services settings</a><a class="ql" href="${MO_URL}maintenance/overview" target="_blank" rel="noopener">Maintenance settings ↗</a></div></aside></div>`}

async function tabMHealth(b){const{fl,svc,sch,av,ins}=await maintData(),vs=FL.vs.vehicles||[],f=F(),up=upcoming(svc,sch);
  let rows=vs.map(v=>({v,av:avOf(av,v),f:openF(fl,v.id),d:ins.filter(x=>String(x.vehicle_id)===String(v.id)&&insOpen(x)).reduce((s,x)=>s+insDef(x).length,0),n:nextOf(up,v.id)})).filter(x=>qok(x.v.number,ymmOf(x.v)));
  if(f.av)rows=rows.filter(x=>x.av===f.av);if(f.df==="yes")rows=rows.filter(x=>x.d);if(f.df==="no")rows=rows.filter(x=>!x.d);
  if(f.fc==="yes")rows=rows.filter(x=>x.f.length);if(f.fc==="no")rows=rows.filter(x=>!x.f.length);
  if(f.ss==="over")rows=rows.filter(x=>x.n&&x.n.over);if(f.ss==="soon")rows=rows.filter(x=>x.n&&x.n.soon);if(f.ss==="none")rows=rows.filter(x=>!x.n);
  const AO={in_service:0,in_shop:1,out_of_service:2},s=f.sort||"av";
  rows.sort((a,c)=>s==="fc"?(c.f.length-a.f.length)||idSort(a.v,c.v):s==="df"?(c.d-a.d)||idSort(a.v,c.v):s==="name"?String(a.v.number).localeCompare(String(c.v.number),undefined,{numeric:true}):(AO[a.av]-AO[c.av])||idSort(a.v,c.v));
  FL.mxorder=rows.map(x=>String(x.v.id));
  b.innerHTML=`<div class="mo-fb">${srch("Vehicles, assets")}${pill("av","Availability",[["in_service","In service"],["in_shop","In shop"],["out_of_service","Out of service"]])}${pill("df","Defects",[["yes","Has defects"],["no","No defects"]])}${pill("fc","Fault codes",[["yes","Has fault codes"],["no","No fault codes"]])}${pill("ss","Service status",[["over","Overdue"],["soon","Due soon"],["none","No scheduled services"]])}<span class="sp"></span>${sortp([["av","Availability"],["fc","Fault codes"],["df","Defects"],["name","Vehicle name"]])}</div>
   <div class="mo-tw"><table class="mo-t mx-t"><thead><tr><th style="width:310px">Vehicle or asset</th><th style="width:200px">Availability</th><th class="c" style="width:120px">Defects</th><th class="c" style="width:110px">Fault codes</th><th>Next service</th><th style="width:50px"></th></tr></thead><tbody>
   ${rows.map(x=>`<tr class="ck" data-act="mxdw" data-id="${x.v.id}"><td><div style="display:flex;align-items:flex-start;gap:8px">${NAVI}<span style="color:#6b7280;margin-top:1px">${moI("truck")}</span><div>${vCell(x.v.id)}</div></div></td><td>${avChip(x.av)}</td><td class="c">${x.d}</td><td class="c">${x.f.length?`<span class="mo-chip y">${x.f.length}</span>`:0}</td>
     <td>${x.n?`${esc(x.n.s.service)}<small class="${x.n.over?"mo-zero":""}">${x.n.over?"Overdue · ":""}${dueTxt(x.n)}</small>`:"—"}</td><td>${dots([["View details","mxdw|"+x.v.id],["Update availability status...","mxav|"+x.v.id],["View vehicle summary...","movsum|"+x.v.id]])}</td></tr>`).join("")}</tbody></table></div>${foot(rows.length,vs.length)}`}
ACT.movsum=el=>{const a=document.createElement("a");a.dataset.id=el.dataset.id;a.dataset.t="summary";ACT.movp(a)};

/* the truck's side panel, like Motive's: vehicle, location, fault codes, open defects, scheduled services */
ACT.mxdw=async el=>{if(el.closest&&(el.closest(".mo-dots")||el.closest(".mo-menu"))&&!el.dataset.id)return;const id=String(el.dataset.id);if(!FL.mx)await maintData();
  const v=vehOf(id);if(!v)return;const av=avOf(FL.mx.avail||{},v),fl=openF(FL.flt||[],id),past=(FL.flt||[]).filter(f=>String(f.vehicle_id)===id&&!fl.includes(f)),info=(FL.vinfo||{})[v.id]||{},ins=[],up=upcoming(FL.svc||[],FL.mx.schedules||[]).filter(u=>String(u.s.vehicle_id)===id);
  try{const r=await R(["inspection_reports"],dshift(today(),-89),today());(r.inspection_reports||[]).filter(x=>String(x.vehicle_id)===id&&insOpen(x)).forEach(x=>ins.push(x))}catch(_){}
  const ord=FL.mxorder&&FL.mxorder.length?FL.mxorder:(FL.vs.vehicles||[]).map(x=>String(x.id)),i=ord.indexOf(id),prev=ord[(i-1+ord.length)%ord.length],next=ord[(i+1)%ord.length];
  const ad=GEO[gk(v)],addr=ad?ad.join("<br>"):esc(v.last_description||"—");
  $$(".mx-dw,.mx-dwb").forEach(x=>x.remove());
  document.body.insertAdjacentHTML("beforeend",`<div class="mx-dwb" data-act="mxdwx"></div><div class="mx-dw"><div class="mx-dwh"><div><b>${esc(v.number)}</b><small>${esc(ymmOf(v))} | <a class="mo-ln" data-act="movsum" data-id="${v.id}" title="Open vehicle">${moI("ext")}</a></small></div><span class="sp"></span>
    <button data-act="mxdw" data-id="${prev}" title="Previous">${moI("left")}</button><button data-act="mxdw" data-id="${next}" title="Next">${moI("right")}</button><button data-act="mxdwx" title="Close">${moI("x")}</button></div>
   <div class="mx-dwc">
    <div class="mx-cd"><h5>Vehicle <a data-act="movsum" data-id="${v.id}">View vehicle summary</a></h5><div class="mx-kv"><span>Fuel type</span><div>${esc(nice(info.fuel_type||(v.raw&&v.raw.fuel_type)||"")||"—")}</div><span>Availability</span><div>${avChip(av)} <a class="mo-ln" style="font-size:12px;margin-left:6px" data-act="mxav" data-id="${v.id}">Change</a></div><span>Odometer</span><div>${v.odometer!=null?num(Math.round(v.odometer))+" mi":"—"}</div><span>Engine hours</span><div>${v.engine_hours!=null?Number(v.engine_hours).toFixed(1):"—"}</div></div></div>
    <div class="mx-cd"><h5>Current location <a data-act="movp" data-id="${v.id}" data-t="history">View live · View history</a></h5><div class="mx-loc"><div><div>${addr}</div><div>${esc(v.number)}<br><span style="color:#6b7280">${esc(ymmOf(v).toUpperCase())}</span></div><div style="color:#6b7280">Refreshed ${ago(v.last_located_at)}</div></div><div class="m" id="mx_dwmap"></div></div></div>
    <div class="mx-cd"><h5>Current fault codes</h5>${fl.length?fl.map((f,k)=>`<div class="mx-fc"><div class="h"><div>${esc(f.code_label||f.code||"")} · ${esc(f.description||"")}</div><span class="mo-chip ${/critical|high/i.test(String(f.severity||""))?"r":"y"}" style="height:fit-content">${esc(nice(f.severity||"")||"Unclassified")}</span></div><small>First detected on ${dOnly(f.first_observed_at)}</small>
      <span class="sd" data-act="mxfd" data-k="${k}">Show details ⌄</span> <span class="sd" style="margin-left:12px;color:#1b6fd8" data-act="fxwo" data-src="fault" data-sid="${esc(f.id||"")}" data-v="${v.id}" data-t="${esc((f.code_label||f.code||"")+" "+(f.description||""))}">Create work order</span><div class="mx-fd" id="mx_fd${k}"><div>${esc(f.description||"")}</div><div class="g"><span>Network</span><span>Source address</span><span></span><div>${esc(String(f.network||"").toUpperCase()||"—")}</div><div>${esc(f.source||"—")}</div><div></div></div>
      <div class="g" style="border-top:1px solid #eef0f2;padding-top:6px"><span>First detected</span><span>Last observed</span><span>Occurrence count</span><div>${mdy(f.first_observed_at)}</div><div>${mdy(f.last_observed_at)}</div><div>${esc(f.occ||"")}</div></div></div></div>`).join(""):'<div class="mx-none">No fault codes</div>'}</div>
    <div class="mx-cd"><h5>Open defects <a data-act="mxdwgo" data-t="dvir">View all inspections</a></h5>${ins.length?ins.map(x=>`<div class="mx-fc" data-act="fxins" data-id="${esc(x.id)}" style="cursor:pointer"><div class="h"><div>${esc(defNames(x))}</div><span class="mo-chip ${insMajor(x)?"r":"y"}" style="height:fit-content">${insMajor(x)?"Unsafe":"Minor"}</span></div><small>${mdy(x.at)}${x.driver?" · "+esc(x.driver):""}</small></div>`).join(""):'<div class="mx-none">No open defects</div>'}</div>
    <div id="mx_dwwo"></div>
    ${past.length?`<div class="mx-cd"><h5>Past fault codes</h5>${past.slice(0,10).map(f=>`<div class="mx-fc">${esc(f.code_label||f.code||"")} · ${esc(f.description||"")}<small>${dOnly(f.first_observed_at)} to ${dOnly(f.last_observed_at)}</small></div>`).join("")}</div>`:""}
    <div class="mx-cd"><h5>Overdue and upcoming scheduled services <a data-act="mxdwgo" data-t="maint">View all</a></h5>${up.length?up.map(u=>`<div class="mx-fc"><div class="h"><div>${esc(u.s.service)}</div>${stChip(u)}</div><small>Due ${dueTxt(u)}</small></div>`).join(""):'<div class="mx-none">No scheduled services</div>'}</div>
   </div></div>`);
  try{if(v.last_lat!=null&&window.L){const m=L.map("mx_dwmap",{zoomControl:false,attributionControl:false}).setView([v.last_lat,v.last_lon],15);L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19}).addTo(m);L.circleMarker([v.last_lat,v.last_lon],{radius:7,color:"#fff",weight:2,fillColor:"#1b6fd8",fillOpacity:1}).addTo(m)}}catch(_){}
  if(!ad){geoNeed([v])}};
ACT.mxdwx=()=>$$(".mx-dw,.mx-dwb").forEach(x=>x.remove());
ACT.mxfd=el=>{const d=$("#mx_fd"+el.dataset.k);if(!d)return;d.classList.toggle("on");el.textContent=d.classList.contains("on")?"Hide details ⌃":"Show details ⌄"};
ACT.mxdwgo=el=>{ACT.mxdwx();const a=document.createElement("a");a.dataset.s="maint";a.dataset.t=el.dataset.t;ACT.flgo(a)};
/* availability status kept in the CRM (Motive's own setting stays in Motive) */
ACT.flav=async el=>{$$(".mo-menu").forEach(p=>p.remove());try{if(!FL.mx)await maintData()}catch(e){return fail(e)}ACT.mxav(el)};
ACT.mxav=el=>{const v=vehOf(el.dataset.id);if(!v)return;const cur=avOf((FL.mx||{}).avail||{},v),n=((FL.mx||{}).avail||{})[v.id]||{};ACT.mxdwx();
  modal(`<h2>Update availability status</h2><p class="mut">Vehicle ${esc(v.number)} · ${esc(ymmOf(v))}</p>${Object.entries(AVN).map(([k,a])=>`<label class="mx-rad"><input type="radio" name="mx_av" value="${k}" ${k===cur?"checked":""}> ${avChip(k)}</label>`).join("")}
   <label style="display:block;margin:8px 0 3px"><b>Note</b></label><textarea id="mx_avn" rows="2" style="width:100%">${esc(n.note||"")}</textarea>${n.updated_by?`<p class="mut sml">Last changed by ${esc(n.updated_by)} ${ago(n.updated_at)}</p>`:""}${(l=>l.length?`<div style="margin-top:10px"><b>History</b>${l.slice(0,8).map(h=>`<div style="padding:6px 0;border-top:1px solid var(--line);font-size:13px">${avChip(h.status)} ${mdy(h.at)}${h.by?", "+esc(h.by):""}${h.note?`<div class="mut">${esc(h.note)}</div>`:""}</div>`).join("")}</div>`:"")(((FL.mx||{}).avail_log||[]).filter(h=>String(h.vehicle_id)===String(v.id)))}
   <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button> <button class="btn pri" data-act="mxavsave" data-id="${v.id}">Save</button></div>`)};
ACT.mxavsave=async el=>{const s=(document.querySelector("input[name=mx_av]:checked")||{}).value;el.disabled=true;
  try{await MXQ("avail_save",{vehicle_id:Number(el.dataset.id),status:s,note:$("#mx_avn").value});FL.vinfoAt=0;FL.mx=null;closeModal();toast("Saved");(FL.vid?vpBody:body)().catch(fail)}catch(e){fail(e);el.disabled=false}};

async function tabInspections(b){if(!$("#mxcss"))document.head.insertAdjacentHTML("beforeend",MX_CSS);const[a,c]=rng(15,0),f=F();const r=await R(["inspection_reports"],a,c);let rows=r.inspection_reports||[];
  const dq=String(f.dq||"").toLowerCase(),vq=String(f.vq||"").toLowerCase();
  rows=rows.filter(x=>{const v=vehOf(x.vehicle_id);if(dq&&!String(x.driver||"").toLowerCase().includes(dq))return false;if(vq&&!String(v&&v.number||"").toLowerCase().includes(vq))return false;
    if(f.type&&String(x.d.type||x.d.inspection_type||"").replace(/[-_ ]/g,"").toLowerCase()!==f.type)return false;
    const st=f.st;if(st==="unsafe"&&!/unsafe/i.test(String(x.d.status||"")))return false;if(st==="openmaj"&&!(insOpen(x)&&insMajor(x)))return false;if(st==="open"&&!insOpen(x))return false;
    if(st==="resolved"&&!(insDef(x).length&&!insOpen(x)))return false;if(st==="def"&&!insDef(x).length)return false;if(st==="maj"&&!insMajor(x))return false;return true});
  if(f.sort==="old")rows.reverse();
  b.innerHTML=`<div class="mo-fb">${drPill(15,0)}<input class="mo-inp" placeholder="Drivers, fleet users" value="${esc(f.dq||"")}" data-chg="mof" data-k="dq"><input class="mo-inp" placeholder="Vehicles, assets" value="${esc(f.vq||"")}" data-chg="mof" data-k="vq">${pill("type","Type",[["pretrip","Pre-trip"],["posttrip","Post-trip"],["spot","Spot"]])}${pill("st","Status",[["unsafe","Unsafe"],["openmaj","Open with major defects"],["open","Open"],["resolved","Resolved"],["def","Inspections with defects"],["maj","Inspections with major defects"]])}<span class="sp"></span>${sortp([["new","Date (latest)"],["old","Date (oldest)"]])}</div>
   ${rows.length?`<div class="mo-tw"><table class="mo-t"><thead><tr><th>Date (MDY PST)</th><th>Vehicle or asset</th><th>Driver</th><th>Type</th><th class="r">Defects</th><th>Status</th></tr></thead><tbody>${rows.map(x=>`<tr class="ck" data-act="fxins" data-id="${esc(x.id)}"><td>${mdy(x.at)}</td><td>${x.vehicle_id?vCell(x.vehicle_id):esc(x.d.truck||"—")}</td><td>${x.driver?drvCell(x.driver):unid()}</td><td>${esc(nice(x.d.type||""))}</td><td class="r">${insDef(x).length}</td><td><span class="mo-chip ${insOpen(x)?insMajor(x)?"r":"y":"g"}">${esc(nice(x.d.status||""))}</span></td></tr>`).join("")}</tbody></table></div>${foot(rows.length,null)}`
   :`<div class="mx-gray"><div>${moI("maint")}<div>No inspections found. Movers do them on their phone page (Truck check), or add one here.</div><button class="mo-hb" data-act="fxinsadd">+ Add inspection</button></div></div>`}`}

/* Services: upcoming and overdue scheduled services; Schedules: what is due how often */
async function tabServices(b){const{svc,sch}=await maintData(),f=F();
  if(FL.mxsched)return schedView(b,sch);
  let up=upcoming(svc,sch).filter(u=>qok(u.s.service,u.v&&u.v.number));if(f.st==="over")up=up.filter(u=>u.over);if(f.st==="soon")up=up.filter(u=>u.soon);if(f.veh)up=up.filter(u=>String(u.s.vehicle_id)===String(f.veh));
  up.sort((a,c)=>(c.over-a.over)||(c.soon-a.soon)||String(a.dueD||"9").localeCompare(String(c.dueD||"9")));
  b.innerHTML=sch.length?`<div class="mo-fb">${srch("Search")}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}${pill("st","Status",[["over","Overdue"],["soon","Due soon"]])}<span class="sp"></span><button class="mo-hb" data-act="mxsched">Go to schedules</button></div>
    <div class="mo-tw"><table class="mo-t"><thead><tr><th>Vehicle or asset</th><th>Service</th><th>Due</th><th>Last completed</th><th>Status</th><th></th></tr></thead><tbody>
    ${up.map(u=>`<tr><td>${vCell(u.s.vehicle_id)}</td><td>${esc(u.s.service)}<small>Every ${[u.s.every_miles?num(u.s.every_miles)+" mi":"",u.s.every_days?u.s.every_days+" days":"",u.s.every_hours?num(u.s.every_hours)+" engine hrs":""].filter(Boolean).join(" or ")}</small></td><td>${dueTxt(u)}</td><td>${u.last?dOnly(u.last.done_on)+(u.last.odometer!=null?`<small>${num(Math.round(u.last.odometer))} mi</small>`:""):"—"}</td><td>${stChip(u)}</td>
      <td>${dots([["Mark as completed","flsvc|new:"+u.s.vehicle_id+":"+u.s.id],["Create work order","fxwosvc|"+u.s.id],["Edit schedule","mxschedit|"+u.s.id]])}</td></tr>`).join("")}</tbody></table></div>${foot(up.length,null)}`
   :`<div class="mx-gray"><div>${moI("maint")}<div>Your organization does not have any upcoming services.</div><button class="mo-hb" data-act="fxplan">Set up a service plan</button> <button class="mo-hb" data-act="mxsched">Go to schedules</button></div></div>`}
ACT.mxsched=()=>{FL.mxsched=1;const a=document.createElement("a");a.dataset.s="maint";a.dataset.t="maint";ACT.flgo(a)};
ACT.mxschedx=()=>{FL.mxsched=0;body().catch(fail)};
function schedView(b,sch){b.innerHTML=`<div class="mo-fb"><button class="mo-hb" data-act="mxschedx">${moI("left")} Services</button><b style="font-size:14px;font-weight:600;margin-left:6px">Schedules</b><span class="sp"></span><button class="mo-hb" data-act="fxplan">Set up a service plan</button><button class="mo-hb pri" data-act="mxschedit">+ Add schedule</button></div>
  ${sch.length?`<div class="mo-tw"><table class="mo-t"><thead><tr><th>Vehicle or asset</th><th>Service</th><th class="r">Every (mi)</th><th class="r">Every (days)</th><th class="r">Every (engine hrs)</th><th>Created by</th><th></th></tr></thead><tbody>
   ${sch.map(s=>`<tr class="ck" data-act="mxschedit" data-id="${s.id}"><td>${vCell(s.vehicle_id)}</td><td>${esc(s.service)}</td><td class="r">${s.every_miles?num(s.every_miles):"—"}</td><td class="r">${s.every_days||"—"}</td><td class="r">${s.every_hours?num(s.every_hours):"—"}</td><td>${esc(s.created_by||"")}</td><td>${dots([["Edit","mxschedit|"+s.id],...(isAdmin()?[["Remove","mxschedrm|"+s.id]]:[])])}</td></tr>`).join("")}</tbody></table></div>`
  :`<div class="mx-gray"><div>${moI("maint")}<div>No service schedules yet. Add one to see when each truck's oil change, tires or inspection is due.</div><button class="mo-hb" data-act="fxplan">Set up a service plan</button> <button class="mo-hb" data-act="mxschedit">+ Add schedule</button></div></div>`}`}
ACT.mxschedit=el=>{const s=((FL.mx||{}).schedules||[]).find(x=>x.id===el.dataset.id)||{},vs=[...(FL.vs.vehicles||[])].sort(idSort);
  const f=(l,id,v,t)=>`<div><label style="display:block;margin:8px 0 3px"><b>${l}</b></label><input id="${id}" type="${t||"number"}" value="${esc(v==null?"":v)}" style="width:100%"></div>`;
  modal(`<h2>${s.id?"Edit schedule":"Add schedule"}</h2><label style="display:block;margin:8px 0 3px"><b>Vehicle</b></label><select id="sc_v" style="width:100%">${vs.map(v=>`<option value="${v.id}" ${String(v.id)===String(s.vehicle_id)?"selected":""}>${esc(v.number)} · ${esc(ymmOf(v))}</option>`).join("")}</select>
   <label style="display:block;margin:8px 0 3px"><b>Service</b></label><input id="sc_s" list="sc_sl" value="${esc(s.service||"")}" style="width:100%"><datalist id="sc_sl">${KINDS.map(k=>`<option value="${esc(k)}">`).join("")}</datalist>
   <p class="mut sml" style="margin:10px 0 0">Due every (fill one or more; whichever comes first):</p><div class="mx-sched">${f("Miles","sc_m",s.every_miles)}${f("Days","sc_d",s.every_days)}${f("Engine hours","sc_h",s.every_hours)}</div>
   <div class="mx-sched" style="grid-template-columns:1fr 1fr">${f("Last done on (optional)","sc_sd",s.start_on,"date")}${f("Last done at odometer (empty = the truck's miles now)","sc_sm",s.start_miles)}</div>
   <div style="text-align:right;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button> <button class="btn pri" data-act="mxschedsave" data-id="${esc(s.id||"")}">Save</button></div>`)};
ACT.mxschedsave=async el=>{el.disabled=true;try{await MXQ("schedule_save",{id:el.dataset.id,vehicle_id:Number($("#sc_v").value),service:$("#sc_s").value,every_miles:$("#sc_m").value,every_days:$("#sc_d").value,every_hours:$("#sc_h").value,start_on:$("#sc_sd").value,start_miles:$("#sc_sm").value||($("#sc_m").value&&!el.dataset.id&&(vehOf($("#sc_v").value)||{}).odometer!=null?Math.round(vehOf($("#sc_v").value).odometer):"")});closeModal();toast("Saved");body()}catch(e){fail(e);el.disabled=false}};
ACT.mxschedrm=async el=>{if(!confirm("Remove this schedule?"))return;try{await MXQ("schedule_remove",{id:el.dataset.id});toast("Removed");body()}catch(e){fail(e)}};

async function tabMHist(b){const[a,c]=rng(365,0),{svc:every}=await maintData(),f=F(),ad=isAdmin(),svc=every.filter(s=>s.done_on>=a&&s.done_on<=c);
  const rows=svc.filter(s=>qok(s.kind,s.note,s.work_order,s.created_by,(vehOf(s.vehicle_id)||{}).number)&&(!f.veh||String(s.vehicle_id)===String(f.veh))).sort((x,y)=>f.sort==="cost"?Number(y.cost||0)-Number(x.cost||0):f.sort==="old"?String(x.done_on).localeCompare(String(y.done_on)):String(y.done_on).localeCompare(String(x.done_on)));
  const svcNames=s=>(s.services||[]).map(z=>z.name||z).filter(Boolean).join(", ")||s.kind||"—";FL.mhr=rows;
  const hd=`<thead><tr><th>Date</th><th>Vehicle or asset</th><th>Services</th><th class="r">Odometer</th><th>Done by</th><th class="r">Total cost</th><th>Reference number</th><th>Created by</th><th></th></tr></thead>`;
  b.innerHTML=`${every.length?`<div class="mo-fb">${drPill(365,0)}${srch("Search")}${pill("veh","Vehicle",[...(FL.vs.vehicles||[])].sort(idSort).map(v=>[v.id,v.number]))}<span class="sp"></span>${rows.length?'<button class="mo-hb" data-act="mhcsv">Export</button>':""}${sortp([["new","Date (latest)"],["old","Date (oldest)"],["cost","Cost (highest)"]])}</div>`:""}
   ${rows.length?`<div class="mo-tw"><table class="mo-t">${hd}<tbody>
   ${rows.map(s=>`<tr class="ck" data-act="flsvc" data-id="${s.id}"><td>${dOnly(s.done_on)}</td><td>${vCell(s.vehicle_id)}</td><td>${esc(svcNames(s))}${s.note?`<small>${esc(String(s.note).slice(0,90))}</small>`:""}</td><td class="r">${s.odometer!=null?num(Math.round(s.odometer)):"—"}</td><td>${esc(s.vendor||"—")}</td><td class="r">${s.cost!=null?((s.currency||"USD")==="USD"?"$":esc(s.currency)+" ")+n2(s.cost):"—"}</td><td>${esc(s.work_order||"—")}</td><td>${esc(s.created_by||"")}</td>
     <td>${dots([["View or edit","flsvc|"+s.id],...(ad?[["Remove","flsvcdel|"+s.id]]:[])])}</td></tr>`).join("")}</tbody></table></div>${foot(rows.length,null)}`
   :`<table class="mo-t">${hd}</table><div class="mx-gray" style="background:#fff;min-height:calc(100vh - 260px)"><div>${moI("maint")}<div>${every.length?"No results found. Try updating your search/filter criteria.":"Your organization does not have any maintenance records."}</div></div></div>`}`}

ACT.mhcsv=()=>csv("maintenance-history",[["Date","Vehicle","Services","Note","Odometer","Done by","Cost","Labor","Parts","Tax","Reference","Created by"],...(FL.mhr||[]).map(s=>[s.done_on,(vehOf(s.vehicle_id)||{}).number,(s.services||[]).map(z=>z.name||z).filter(Boolean).join(", ")||s.kind,s.note,s.odometer,s.vendor,s.cost,s.labor_cost,s.part_cost,s.tax,s.work_order,s.created_by])]);
/* Add service note: Motive's full-page form (vehicle, scheduled services done, work order, note, date, odometer, engine hours, costs, attachments) */
ACT.flsvc=async el=>{if(!$("#mxcss"))document.head.insertAdjacentHTML("beforeend",MX_CSS);if(!FL.mx)await maintData();ACT.mxdwx();
  const key=String(el.dataset.id||""),pre=key.startsWith("new:")?key.split(":"):null,r=pre?{}:(FL.svc||[]).find(x=>x.id===key)||{};
  const vs=[...(FL.vs.vehicles||[])].sort(idSort),host=$(".mo-main");if(!host)return;host.style.position="relative";
  FL.mxf={id:r.id||"",vid:pre?pre[1]:r.vehicle_id?String(r.vehicle_id):"",tick:pre&&pre[2]?[pre[2]]:(r.services||[]).map(z=>String(z.id||z)),files:[...(r.files||[])]};
  $$(".mx-sf").forEach(x=>x.remove());
  host.insertAdjacentHTML("beforeend",`<div class="mx-sf"><div class="mx-sfh"><b>${r.id?"Service note":"Add service note"}</b><span class="sp"></span>${r.id&&isAdmin()?`<button data-act="flsvcdel" data-id="${r.id}">Remove</button>`:""}<button data-act="mxsfx">Cancel</button><button class="pri" data-act="flsvcsave">Save</button></div>
   <div class="mx-sfb"><div class="mx-sfc"><div class="mx-row"><label>Entity*</label><select id="sv_e" data-chg="mxsfe"><option value="">Select entity</option><optgroup label="Vehicles">${vs.map(v=>`<option value="${v.id}" ${String(v.id)===FL.mxf.vid?"selected":""}>${esc(v.number)}</option>`).join("")}</optgroup></select></div><div id="mx_sfr"></div></div></div></div>`);
  mxFormRest(r)};
function mxFormRest(r){const box=$("#mx_sfr");if(!box)return;const vid=FL.mxf.vid;if(!vid){box.innerHTML="";return}const v=vehOf(vid)||{},ad=isAdmin(),sch=((FL.mx||{}).schedules||[]).filter(s=>String(s.vehicle_id)===String(vid));
  const row=(l,h)=>`<div class="mx-row"><label>${l}</label><div>${h}</div></div>`,inp=(id,val,ph,t)=>`<input id="${id}" type="${t||"text"}" value="${esc(val==null?"":val)}" placeholder="${esc(ph||"")}">`;
  const same=r.vehicle_id&&String(r.vehicle_id)===String(vid);
  box.innerHTML=row("Services",sch.length?`<div class="mx-svcs">${sch.map(s=>`<label><input type="checkbox" class="sv_sc" value="${s.id}" data-n="${esc(s.service)}" ${FL.mxf.tick.includes(String(s.id))?"checked":""}> ${esc(s.service)}</label>`).join("")}</div>`:`<div style="padding-top:8px;font-weight:600">This vehicle has no maintenance schedule. Create one now by going to <a class="mo-ln" style="color:#1b6fd8;cursor:pointer" data-act="mxsfsched">Schedules</a>.</div>`)
   +row("What was done",inp("sv_k",(r.services||[]).length&&String(r.kind||"")===r.services.map(s=>s.name||s.service||s).join(", ")?"":r.kind,"Empty = the services ticked above, or the note"))+row("Shop or mechanic",inp("sv_v",r.vendor,"Who did it"))
   +row("Work order / Reference",inp("sv_wo",r.work_order,"Enter work order / reference"))
   +row("Note",`<textarea id="sv_n" rows="3" placeholder="Describe maintenance work">${esc(r.note||"")}</textarea>`)
   +row("Date",inp("sv_d",r.done_on||today(),"","date"))
   +row("Odometer",inp("sv_o",same?r.odometer:(v.odometer!=null?Math.round(v.odometer):""),"miles","number"))
   +row("Engine hours",inp("sv_h",same?r.engine_hours:(v.engine_hours!=null?Math.round(v.engine_hours):""),"hours","number"))
   +(ad?row("Labor cost",inp("sv_lc",r.labor_cost,"Enter labor cost","number"))+row("Part cost",inp("sv_pc",r.part_cost,"Enter part cost","number"))+row("Tax",inp("sv_tx",r.tax,"Enter tax amount","number"))
   +row("Miscellaneous",`<div style="padding-top:8px" id="sv_misc">$ 0</div>`)+row("Total Cost",`<div class="cur"><select id="sv_cur">${["USD","CAD","MXN"].map(c=>`<option ${c===(r.currency||"USD")?"selected":""}>${c}</option>`).join("")}</select>${inp("sv_c",r.cost,"Enter total cost","number")}</div>`):"")
   +row("Attachments",`<div class="mx-drop" id="sv_drop">Drag and drop to upload or<small>CSV, JPG, PNG, PDF and TXT files · 5 MB maximum</small><label class="mo-hb" style="cursor:pointer">browse<input type="file" id="sv_f" multiple accept=".csv,.jpg,.jpeg,.png,.pdf,.txt" style="display:none" data-chg="mxsff"></label></div><div class="mx-files" id="sv_fl"></div>`);
  mxMisc();mxFiles();["sv_lc","sv_pc","sv_tx","sv_c"].forEach(i=>{const e=$("#"+i);if(e)e.oninput=mxMisc});
  const dz=$("#sv_drop");if(dz){dz.ondragover=e=>{e.preventDefault();dz.style.background="#eef4ff"};dz.ondragleave=()=>dz.style.background="";dz.ondrop=e=>{e.preventDefault();dz.style.background="";mxUp([...e.dataTransfer.files])}}}
function mxMisc(){const g=i=>Number(($("#"+i)||{}).value||0),m=$("#sv_misc");if(!m)return;const t=g("sv_c"),x=t?t-g("sv_lc")-g("sv_pc")-g("sv_tx"):0;m.textContent="$ "+(x>0?n2(x):"0")}
function mxFiles(){const l=$("#sv_fl");if(!l)return;l.innerHTML=FL.mxf.files.map((f,i)=>`<div>${moI("copy")} <a class="mo-ln" data-act="mxsfopen" data-i="${i}">${esc(f.name)}</a> <span class="mut">(${Math.max(1,Math.round((f.size||0)/1024))} KB)</span> <a class="mo-ln" data-act="mxsfrm" data-i="${i}">remove</a></div>`).join("")}
CHG.mxsfe=el=>{FL.mxf.vid=el.value;FL.mxf.tick=[];mxFormRest({})};
CHG.mxsff=el=>{mxUp([...el.files]);el.value=""};
async function mxUp(files){for(const f of files){if(f.size>5*1024*1024){toast(f.name+" is over 5 MB",true);continue}if(!/\.(csv|jpe?g|png|pdf|txt)$/i.test(f.name)){toast(f.name+": use CSV, JPG, PNG, PDF or TXT",true);continue}
  const path="fleet-service/"+(crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(36).slice(2))+"/"+f.name.replace(/[^\w.\-]+/g,"_");
  try{const r=await fetch(CFG.url+"/storage/v1/object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":f.type||"application/octet-stream"},body:f});
    if(!r.ok)throw new Error("Upload failed ("+r.status+")");FL.mxf.files.push({path,name:f.name,size:f.size,type:f.type});mxFiles()}catch(e){fail(e)}}}
ACT.mxsfrm=el=>{FL.mxf.files.splice(Number(el.dataset.i),1);mxFiles()};
ACT.mxsfopen=async el=>{const f=FL.mxf.files[Number(el.dataset.i)];if(!f)return;try{const r=await fetch(CFG.url+"/storage/v1/object/sign/crm-files/"+f.path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:600})});const j=await r.json();if(j.signedURL)window.open(CFG.url+"/storage/v1"+j.signedURL,"_blank","noopener")}catch(e){fail(e)}};
ACT.mxsfx=()=>{$$(".mx-sf").forEach(x=>x.remove())};
ACT.mxsfsched=()=>{ACT.mxsfx();ACT.mxsched()};
ACT.flsvcsave=async el=>{const vid=FL.mxf&&FL.mxf.vid;if(!vid){toast("Pick a vehicle",true);return}const v=vehOf(vid)||{};
  const tick=[...document.querySelectorAll(".sv_sc:checked")].map(c=>({id:c.value,name:c.dataset.n}));const val=i=>($("#"+i)||{}).value;
  const title=String(val("sv_k")||"").trim();
  const p={id:FL.mxf.id,vehicle_id:Number(vid),truck:"#"+(v.number||""),kind:title||tick.map(t=>t.name).join(", ")||String(val("sv_n")||"").split("\n")[0].slice(0,80)||"Service",services:tick,vendor:val("sv_v"),work_order:val("sv_wo"),note:val("sv_n")||(tick.length?"":title),done_on:val("sv_d"),
    odometer:val("sv_o"),engine_hours:val("sv_h"),files:FL.mxf.files};
  if($("#sv_c")){Object.assign(p,{labor_cost:val("sv_lc"),part_cost:val("sv_pc"),tax:val("sv_tx"),cost:val("sv_c"),currency:val("sv_cur")})}
  else{const old=(FL.svc||[]).find(x=>x.id===FL.mxf.id)||{};Object.assign(p,{labor_cost:old.labor_cost,part_cost:old.part_cost,tax:old.tax,cost:old.cost,currency:old.currency})}
  Object.keys(p).forEach(k=>{if(p[k]==null)p[k]=""});
  el.disabled=true;try{await MXQ("service_save",p);ACT.mxsfx();toast("Saved");body()}catch(e){fail(e);el.disabled=false}};
ACT.flsvcdel=async el=>{if(!confirm("Remove this service record?"))return;try{await MXQ("service_remove",{id:el.dataset.id});ACT.mxsfx();toast("Removed");body()}catch(e){fail(e)}};

/* ---------- Workforce ---------- */
async function tabWOver(b){const d=FL.drvs=await M2("drivers");const now=new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});
  b.innerHTML=`<div class="mo-ov"><div class="mo-ovm"><div class="mo-sum"><div class="mo-sumh"><b>Summary</b><span>/ ${now} PST</span></div><div class="mo-sumg"><div><small>Active drivers</small><b>${d.length}</b></div><div><small>Papers expired or expiring</small><b>${FL.x&&FL.x.docs_due?`<span class="mo-ln" data-act="flgo" data-s="documents" data-t="docexp">${FL.x.docs_due}</span>`:0}</b></div></div></div>
   <div class="mo-card"><h3>Drivers</h3><table class="mo-t"><thead><tr><th style="padding-left:0">Driver name / ID</th><th>Duty status</th><th>ELD mode</th><th>Cycle</th></tr></thead><tbody>${d.map(x=>`<tr><td style="padding-left:0">${drvCell(x.name,x.company_id)}</td><td>${esc(nice(x.duty||""))}</td><td>${esc(nice(x.eld_mode||""))}</td><td>${esc(String(x.cycle_rule||"").replace(/_/g," "))}</td></tr>`).join("")}</tbody></table></div>
   <div class="mo-card" style="margin-top:14px"><h3>Checklists</h3><p class="mo-note">Start and end of day checklists for the movers. <span class="mo-ln" data-act="flgo" data-s="workforce" data-t="walk">Open checklists</span></p></div></div>
   ${rail([],[["Hours worked report","workforce:wdrivers"],["Timecards","workforce:timecards"]])}</div>`}
async function tabWDrivers(b){const d=FL.drvs=await M2("drivers");b.innerHTML=`<div class="mo-fb">${srch("Search by name or ID")}</div><div class="mo-tw"><table class="mo-t"><thead><tr><th>Driver name / ID</th><th>Duty status</th><th>ELD mode</th><th>HOS cycle</th><th>Last trip</th></tr></thead><tbody>
  ${d.filter(x=>qok(x.name,x.company_id)).map(x=>`<tr><td>${drvCell(x.name,x.company_id)}</td><td>${esc(nice(x.duty||""))}</td><td>${esc(nice(x.eld_mode||""))}</td><td>${esc(String(x.cycle_rule||"").replace(/_/g," "))}</td><td>${x.last_trip?mdy(x.last_trip.at):"—"}</td></tr>`).join("")}</tbody></table></div>${foot(d.length,d.length)}`}
async function tabWEmpty(b){const w=FL.tab==="walk";b.innerHTML=`<div class="mo-fb">${srch("Search")}</div><table class="mo-t"><thead><tr>${(w?["Walkthrough name","Drivers assigned"]:["Driver","Date","Clock in","Clock out","Hours","Status"]).map(h=>`<th>${h}</th>`).join("")}</tr></thead></table>${empty(w?"Walkthroughs are set up in Motive and aren't in its API.":"No timecards found. Timecards come from the Motive driver app.","workforce")}`}

/* ---------- Dispatch ---------- */
async function tabDispatch(b){const [d,r]=await Promise.all([M2("drivers"),R(["dispatches"])]);const ds=r.dispatches||[],f=F();
  b.innerHTML=`<div class="mo-fb">${pill("drv","Driver",d.map(x=>x.name))}</div>
   <div class="mo-lanes"><div style="border-right:1px solid #e6e8eb"><h4 style="margin:0 0 8px;font-size:14px">Unassigned</h4><div class="mo-lane"><div>${ds.length?ds.length+" dispatches":"All routes have been assigned."}</div></div></div>
    <div>${d.filter(x=>!f.drv||x.name===f.drv).map(x=>`<div class="mo-lane"><h4>${esc(x.name)}</h4><div>No assigned dispatches.</div></div>`).join("")}<p class="mo-note">Moving jobs are dispatched on the CRM's Dispatch board; this shows dispatches made inside Motive.</p></div></div>`}

/* ---------- Performance > Coaching ---------- */
/* Motive coaches named drivers only: events from unidentified trips are left out, like in Motive */
async function tabCoach(b){const t=today(),r=await R(["driver_performance_events","speeding_events"],dshift(t,-89),t);const ev=(r.driver_performance_events||[]).filter(x=>x.d.coaching_status==="pending_review"&&x.driver);
  const g={};ev.forEach(x=>{const k=(x.driver||"Unidentified")+"|"+behName(x);g[k]=g[k]||{n:x.driver,b:behName(x),c:0,first:x.at};g[k].c++;if(x.at<g[k].first)g[k].first=x.at});
  const rows=Object.values(g).sort((x,y)=>y.c-x.c),drv=new Set(rows.map(x=>x.n||"Unidentified"));
  b.innerHTML=`<div class="mo-ov"><div style="display:flex;flex-direction:column;min-width:0"><div class="mo-fb">${pill("drv","Driver",[...drv])}${pill("beh","Behaviors",[...new Set(rows.map(x=>x.b))])}${pill("hist","Coaching history",["Never coached","Coached in the last 30d"])}${pill("coach","Coach",["None"])}<span class="sp"></span>${sortp([["cnt","Behavior count (highest)"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Driver name / ID · groups</th><th>Safety score</th><th>Behavior</th><th>Coach</th><th>Last coached</th><th>Date added</th><th></th></tr></thead><tbody>
   ${rows.map(x=>`<tr><td>${x.n?drvCell(x.n):unid()}</td><td>—</td><td>${esc(x.b)}${x.c>1?` <small style="display:inline;color:#6b7280">×${x.c}</small>`:""}</td><td style="color:#b42318">None</td><td>—</td><td style="color:#b42318">${ago(x.first)}</td><td><a class="mo-hb" href="${MO_URL}safety/events" target="_blank" rel="noopener">Coach ${moI("ext")}</a></td></tr>`).join("")}</tbody></table>`:empty("No drivers to coach.","perf")}</div>${foot(rows.length,rows.length)}</div>
   <aside class="mo-rail"><div class="ri"><b>Coachable drivers</b><b>${drv.size}</b></div><div class="rs"><h4>Coaching history</h4><div class="ri"><span>Coached in the last 30d</span><b>0</b></div><div class="ri"><span>Never coached</span><b>${drv.size}</b></div></div>
    <div class="rs"><h4>Category</h4><div class="ri"><span>Unsafe behaviors</span><b>${rows.length}</b></div><div class="ri"><span>Positive driving</span><b>0</b></div><div class="ri"><span>HOS violations</span><b>0</b></div><div class="ri"><span>Form &amp; manner errors</span><b>0</b></div><div class="ri"><span>Fuel inefficiency</span><b>0</b></div></div><div class="rs"><h4>Quick links</h4><a class="ql" data-act="flgo" data-s="safety" data-t="sdrivers">Driver safety performance summary</a><a class="ql" href="${MO_URL}coaching" target="_blank" rel="noopener">Safety coaching effectiveness ↗</a><a class="ql" data-act="flgo" data-s="safety" data-t="sover">Fleet safety coaching trend</a></div></aside></div>`}

/* ---------- Messages ---------- */
async function tabMsgs(b){const d=FL.drvs=await M2("drivers");const sel=FL.msel||(d[0]&&d[0].name);const ini=n=>String(n||"").split(" ").map(x=>x[0]).join("").slice(0,2).toUpperCase();
  b.innerHTML=`<div class="mo-msg"><aside>${d.map(x=>`<div class="${x.name===sel?"on":""}" data-act="momsel" data-n="${esc(x.name)}"><span class="mo-av">${esc(ini(x.name))}</span>${esc(x.name)}</div>`).join("")}</aside>
   <div style="display:flex;flex-direction:column"><div style="padding:14px 18px;border-bottom:1px solid #e6e8eb;font-weight:600">${esc(sel||"")}</div><div class="mo-empty">${moI("messages")}<div><b>Messages stay in Motive</b><br>Motive doesn't let other apps read or send driver messages, and the CRM doesn't text drivers.</div><a class="mo-hb" href="${MO_URL}messages" target="_blank" rel="noopener">Open messages in Motive ${moI("ext")}</a></div>
   <div style="border-top:1px solid #e6e8eb;padding:10px 14px"><input class="mo-pill" disabled placeholder="Message ${esc(sel||"")}" style="width:100%!important;background-image:none"></div></div></div>`}
ACT.momsel=el=>{FL.msel=el.dataset.n;body().catch(fail)};

/* ---------- Documents ---------- */
async function tabDocs(b){const r=await R(["documents"]);const k={doctrip:"trip",docveh:"vehicle",docasset:"asset",docother:"other"}[FL.tab];const rows=(r.documents||[]).filter(x=>!k||String(x.d.document_type||x.d.type||"").toLowerCase().includes(k));
  b.innerHTML=`<div class="mo-fb"><select class="mo-pill"><option>Created on</option></select>${drPill(30,0)}${pill("type","Type",["Bill of lading","Receipt","Photo"])}${pill("by","Created by",[])}${tog("rev","Needs review")}${tog("arch","Show archived")}<span class="sp"></span>${sortp([["new","Created at (latest)"]])}</div>
   <table class="mo-t"><thead><tr><th>Type / ref ID</th><th>Created by / on</th><th>Document date</th><th>Last modified by / on</th><th>Shared with</th><th>Status</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(nice(x.d.document_type||x.d.type||"Document"))}<small>${esc(x.id)}</small></td><td>${esc(x.driver||"")}<small>${mdy(x.at)}</small></td><td>${dOnly(x.d.document_date||x.at)}</td><td>${mdy(x.d.updated_at)}</td><td></td><td>${esc(nice(x.d.status||""))}</td></tr>`).join("")}</tbody></table>${rows.length?"":empty("No results found. Try updating your search/filter criteria.","documents")}`}

/* ---------- Analytics: reports as CSV downloads ---------- */
const REPORTS=[["Trips detail","Every trip with origin, destination, miles and time.",["Trips","Vehicles"],"trips"],["Safety events","Harsh driving and AI dash cam events with severity and status.",["Safety","Vehicles","Drivers & Workforce"],"safety"],
 ["Speeding events","Speeding with top speed, posted limit and duration.",["Safety","Vehicles"],"speeding"],["Idling events","Every idle period with where and how long.",["Fuel","Vehicles"],"idle"],["IFTA trips","Miles per state per day for each vehicle.",["Fuel","Vehicles"],"ifta"],
 ["Vehicle fuel performance","Driving and idling fuel per vehicle per day.",["Fuel","Vehicles"],"fuel"],["Fault codes","Engine fault codes with first and last seen.",["Maintenance","Vehicles"],"faults"],["Geofence visits","Every stop inside a geofence: when the truck came, left and how long it stood.",["Trips","Vehicles"],"geo"],["Vehicle and asset availability","Each vehicle's availability, odometer and engine hours.",["Maintenance","Vehicles"],"avail"]];
/* each report gives [heading, ...rows] for the chosen days and truck; it can be read on the screen or downloaded */
const inL=(t,a,c)=>{const d=laD(t);return d>=a&&d<=c},minS=s=>Math.round(Number(s||0)/60),secS=x=>x.d.end_time?(new Date(x.d.end_time)-new Date(x.d.start_time||x.at))/1000:Number(x.d.duration||0);
const REPB={
 trips:async(a,c,V)=>TRCSV((await M2("trips",{from:a,to:c})).filter(V)),
 safety:async(a,c,V)=>[["Time","Behavior","Severity","Vehicle","Driver","Location","Status"],...((await R(["driver_performance_events"],a,c)).driver_performance_events||[]).filter(V).map(x=>[mdy(x.d.start_time||x.at),behName(x),isCrash(x)?"Critical":nice(sevOf(x)),(vehOf(x.vehicle_id)||{}).number||"",x.driver||"Unidentified",x.d.location||"",stName(x.d.coaching_status)])],
 speeding:async(a,c,V)=>SPCSV(((await R(["speeding_events"],a,c)).speeding_events||[]).filter(V)),
 idle:async(a,c,V)=>[["Start","End","Minutes","Vehicle","Driver","Location"],...((await R(["idle_events"],a,c)).idle_events||[]).filter(V).map(x=>[mdy(x.d.start_time||x.at),x.d.end_time?mdy(x.d.end_time):"",minS(secS(x)),(vehOf(x.vehicle_id)||{}).number||"",x.driver||"Unidentified",x.d.location||""])],
 ifta:async(a,c,V)=>[["Date","State","Vehicle","Miles","Odometer start","Odometer end"],...((await R(["ifta_trips"],dshift(a,-1),c)).ifta_trips||[]).filter(x=>V(x)&&inD(x,a,c)).sort((x,y)=>String(y.d.date).localeCompare(String(x.d.date))).map(x=>[dOnly(x.d.date),STATES[x.d.jurisdiction]||x.d.jurisdiction,(vehOf(x.vehicle_id)||{}).number||"",Number(x.d.distance||0).toFixed(1),x.d.start_odometer==null?"":Math.round(x.d.start_odometer),x.d.end_odometer==null?"":Math.round(x.d.end_odometer)])],
 fuel:async(a,c,V)=>[["Date","Vehicle","Driving gallons","Idling gallons","Driving minutes","Idling minutes"],...((await R(["vutil_day"],a,c)).vutil_day||[]).filter(x=>V(x)&&inD(x,a,c)).sort((x,y)=>String(y.d.date).localeCompare(String(x.d.date))).map(x=>[dOnly(x.d.date),(vehOf(x.vehicle_id)||{}).number||"",Number(x.d.driving_fuel||0).toFixed(1),Number(x.d.idle_fuel||0).toFixed(1),minS(x.d.driving_time),minS(x.d.idle_time)])],
 faults:async(a,c,V)=>[["Vehicle","Code","Description","Status","First seen","Last seen"],...(await M("faults")).filter(V).map(x=>[x.number,x.code,x.description,nice(x.status),x.first_observed_at?mdy(x.first_observed_at):"",x.last_observed_at?mdy(x.last_observed_at):""])],
 avail:async(a,c,V)=>{await loadVInfo();return[["Vehicle","Make/model","Year","Availability","Odometer","Engine hours","Last update"],...(FL.vs.vehicles||[]).filter(v=>V({vehicle_id:v.id})).map(v=>[v.number,[v.make,v.model].filter(Boolean).join(" "),v.year,(AVN[((FL.vinfo||{})[v.id]||{}).avail]||AVN.in_service)[0],v.odometer==null?"":Math.round(v.odometer),v.engine_hours==null?"":Math.round(v.engine_hours),mdy(v.last_located_at)])]},
 geo:async(a,c,V)=>[["Vehicle","Geofence","Arrived","Left","Minutes there","Driver"],...((await restCall("crm_fleet3",{p:{action:"geo_visits",from:a,to:c,geo:""}},true))||[]).filter(V).map(x=>[x.number||(vehOf(x.vehicle_id)||{}).number||"",x.name,x.in?mdy(x.in):"Before these days",x.out?mdy(x.out):"Still there",x.in&&x.out?Math.round((new Date(x.out)-new Date(x.in))/6e4):"",x.driver||"Unidentified"])]};
const REPNOW=new Set(["faults","avail","w_eq","w_wo","w_acc","w_pap"]);
async function tabReports(b){const f=F();rng(30,0);const rows=REPORTS.filter(r=>qok(r[0],r[1])&&(!f.cat||r[2].includes(f.cat))).sort((x,y)=>x[0].localeCompare(y[0])*(f.sort==="za"?-1:1));
  b.innerHTML=`<div class="mo-fb">${srch("Search")}${drPill(30,0)}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}${pill("cat","Category",["Trips","Safety","Fuel","Maintenance","Vehicles","Drivers & Workforce"])}<span class="sp"></span>${sortp([["az","Name (A→Z)"],["za","Name (Z→A)"]])}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Name / description</th><th>Category</th><th></th></tr></thead><tbody>${rows.map(r=>`<tr><td><a class="mo-ln" data-act="morepv" data-k="${r[3]}">${esc(r[0])}</a><small>${esc(r[1])}${REPNOW.has(r[3])?" Shows everything, whatever the dates.":""}</small></td><td>${r[2].map(c=>`<span class="mo-chip k" style="margin:0 4px 4px 0">${esc(c)}</span>`).join("")}</td><td style="white-space:nowrap"><button class="mo-vd" data-act="morepv" data-k="${r[3]}">Open</button> <button class="mo-vd" data-act="morep" data-k="${r[3]}">Download CSV</button></td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,REPORTS.length)}`}
async function repRun(k){const f=F(),[a,c]=rng(30,0),v=f.veh,V=x=>!v||String(x.vehicle_id||"")===String(v);const t=await REPB[k](a,c,V);return{t,a,c,name:(REPORTS.find(r=>r[3]===k)||[k])[0],one:v?(vehOf(v)||{}).number:""}}
const repFile=o=>o.name.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-"+o.a+"-to-"+o.c;
ACT.morep=async el=>{el.disabled=true;try{const o=await repRun(el.dataset.k);if(o.t.length<2)toast("Nothing in these days",true);else csv(repFile(o),o.t)}catch(e){fail(e)}el.disabled=false};
ACT.morepv=async el=>{const k=el.dataset.k;el.disabled=true;let o;try{o=await repRun(k)}catch(e){el.disabled=false;return fail(e)}el.disabled=false;FL.rep=o;const[h,...rows]=o.t;
  modal(`<h2>${esc(o.name)}</h2><p class="mut">${REPNOW.has(k)?"All dates":dOnly(o.a)+" to "+dOnly(o.c)}${o.one?", truck "+esc(o.one):""}. ${rows.length} row${rows.length===1?"":"s"}${rows.length>500?", the first 500 are shown":""}.</p><div style="overflow:auto;max-height:62vh">${rows.length?`<table class="tight"><thead><tr>${h.map(x=>`<th>${esc(x)}</th>`).join("")}</tr></thead><tbody>${rows.slice(0,500).map(r=>`<tr>${r.map(x=>/^https:\/\//.test(String(x))?`<td><a href="${esc(x)}" target="_blank" rel="noopener">Map</a></td>`:`<td>${esc(x==null?"":x)}</td>`).join("")}</tr>`).join("")}</tbody></table>`:"<p>Nothing in these days.</p>"}</div>
   <div class="fx-act" style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" data-act="closemodal">Close</button>${rows.length?`<button class="btn pri" data-act="morepd">Download CSV</button>`:""}</div>`,true)};
ACT.morepd=()=>csv(repFile(FL.rep),FL.rep.t);

/* ---------- Devices ---------- */
/* one row for each time a gateway or camera was unplugged: Motive sends one message at the start and one at the end, with the real times inside */
function outages(ev){const g={};[...ev].sort((x,y)=>String(x.at).localeCompare(String(y.at))).forEach(e=>{if(!/disconnect/i.test(e.action))return;const p=e.p||{},cam=/dashcam|camera/i.test(e.action),st=p.start_time||p.disconnected_at||"",end=/ended|reconnect/i.test(e.action);
    const k=(cam?"c":"g")+"|"+(p.id||e.vehicle_id+"|"+(st||e.at)),o=g[k]=g[k]||{cam,vid:e.vehicle_id||(p.vehicle&&p.vehicle.id),number:e.number||(p.vehicle&&p.vehicle.number)||"",a:"",b:"",from:"",to:"",drv:""};
    if(st)o.a=st;else if(!end&&!o.a)o.a=e.at;if(p.end_time)o.b=p.end_time;else if(end&&!o.b)o.b=e.at;o.from=o.from||p.disconnect_location||"";o.to=o.to||p.reconnect_location||"";o.drv=o.drv||nm2(p.current_driver||p.previous_driver||p.driver)||""});
  const l=Object.values(g);/* the end of an outage can come under another number */l.forEach(o=>{if(!o.b){const z=l.find(x=>x!==o&&x.b&&x.cam===o.cam&&String(x.vid)===String(o.vid)&&new Date(x.b)>new Date(o.a)&&new Date(x.a||x.b)<=new Date(new Date(o.a).getTime()+6e4));if(z)o.b=z.b}});
  return l.sort((x,y)=>String(y.a||y.b).localeCompare(String(x.a||x.b)))}
async function devData(){const [r,ev]=await Promise.all([R(["eld_devices","vehicles","driver_performance_events"],dshift(today(),-89),today()),M("events",{kinds:["vehicle_gateway%","dashcam%"],days:90})]);await loadVInfo();return{r,ev,out:outages(ev)}}
const dayN=t=>Math.floor((Date.now()-new Date(t))/864e5);
function devRows(r,out){const vs=FL.vs.vehicles||[],clip={},blk={};(r.driver_performance_events||[]).forEach(x=>{const k=String(x.vehicle_id);if(x.d.camera_media&&(!clip[k]||x.at>clip[k].at))clip[k]=x;if(/cam_obstruction/.test(String(x.d.type))&&(!blk[k]||x.at>blk[k].at))blk[k]=x});
  return vs.map(v=>{const info=(FL.vinfo||{})[v.id]||{},e=info.eld||{},age=v.last_located_at?dayN(v.last_located_at):null,o=(out||[]).find(x=>!x.cam&&!x.b&&String(x.vid)===String(v.id)),co=(out||[]).find(x=>x.cam&&!x.b&&String(x.vid)===String(v.id)),l=clip[v.id],b=blk[v.id];
    const st=o?["un","Unplugged since "+mdy(o.a),"r"]:age==null?["no","Never sent a signal","y"]:age>=3?["no","No signal for "+age+" days","y"]:["ok","Normal","g"],ago2=l?dayN(l.at):null;
    const cs=co?["un","Unplugged since "+mdy(co.a),"r"]:b&&(!l||b.at>=l.at||dayN(b.at)<7)?["bl","Lens blocked "+mdy(b.at),"y"]:!l?["no","No clips in 90 days","y"]:ago2>=30?["no","No clips for "+ago2+" days","y"]:["ok","Sending clips","g"];
    return{v,gw:e.identifier,model:e.model,k:st[0],st:st[1],c:st[2],clip:l,blk:b,ck:cs[0],cs:cs[1],cc:cs[2],avail:info.avail||"in_service"}})}
const dvChip=(t,c)=>`<span class="mo-chip ${c}">${esc(t)}</span>`,DVK=[["ok","Normal"],["un","Unplugged"],["no","No signal"]];
async function tabDvOver(b){const{r,out}=await devData(),rows=devRows(r,out),gws=rows.filter(x=>x.gw),n=(l,k,v)=>l.filter(x=>x[k]===v).length,gw=gws.length,cams=rows.filter(x=>x.clip||x.ck==="un"),bad=rows.filter(x=>x.k!=="ok"),cb=rows.filter(x=>x.ck!=="ok"),t30=out.filter(o=>dayN(o.a||o.b)<30);
  const G=l=>[["Normal",n(l,"k","ok"),"#1b6fd8"],["No signal",n(l,"k","no"),"#f59e0b"],["Unplugged",n(l,"k","un"),"#dc2626"]];
  b.innerHTML=`<div class="mo-ov"><div class="mo-ovm"><div class="mo-sum"><div class="mo-sumh"><b>Summary</b><span>/ ${new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"long",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"})}</span></div><div class="mo-sumg"><div><small>Vehicles</small><b>${rows.length}</b></div><div><small>Gateways</small><b>${gw}</b></div><div><small>Cameras with clips in 90 days</small><b>${cams.length}</b></div></div></div>
   <div class="mo-cards"><div class="mo-card"><h3>Vehicle Gateways</h3>${ring(gw?Math.round(n(gws,"k","ok")/gw*100)+"%":"0%","NORMAL",G(gws))}</div>
    <div class="mo-card"><h3>Cameras</h3>${ring(n(rows,"ck","ok"),"SENDING CLIPS",[["Sending clips",n(rows,"ck","ok"),"#1b6fd8"],["No clips",n(rows,"ck","no"),"#f59e0b"],["Lens blocked",n(rows,"ck","bl"),"#7c3aed"],["Unplugged",n(rows,"ck","un"),"#dc2626"]])}</div></div>
   <div class="mo-card"><h3>Look at these</h3>${bad.length||cb.length?`<div style="overflow-x:auto"><table class="mo-t"><tbody>${rows.filter(x=>x.k!=="ok"||x.ck!=="ok").map(x=>`<tr><td style="padding-left:0">${vCell(x.v.id)}</td><td>${x.k!=="ok"?dvChip("Gateway: "+x.st,x.c):""}</td><td>${x.ck!=="ok"?dvChip("Camera: "+x.cs,x.cc):""}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut sml">Every gateway and camera is working.</p>'}</div></div>
   ${rail([["Gateways to check",bad.length,["devices","dvveh"]],["Cameras to check",cb.length,["devices","dvcam"]],["Unplugged in the last 30 days",t30.length,["devices","dvdisc"]]].filter(x=>x[1]),[["Device status","devices:dvveh"],["Vehicle Gateways detail","devices:dvgw"],["Cameras detail","devices:dvcam"],["Troubleshoot Vehicle Gateway (Motive)",MO_URL+"devices/overview"]])}</div>`}
async function tabDvVeh(b){const f=F(),{r,out}=await devData(),all=devRows(r,out),rows=all.filter(x=>qok(x.v.number,x.gw,x.v.driver_name)&&(!f.st||x.k===f.st)&&(!f.av||x.avail===f.av));
  b.innerHTML=`<div class="mo-fb">${srch("Search by vehicle, driver or device")}${pill("st","Status",DVK)}${pill("av","Availability",[["in_service","In service"],["in_shop","In shop"],["out_of_service","Out of service"]])}</div><div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Vehicle</th><th>Vehicle Gateway</th><th>Status</th><th>Last seen / location</th><th>Driver</th><th>Camera</th><th>Availability</th></tr></thead><tbody>
   ${rows.map(x=>`<tr><td>${vCell(x.v.id)}</td><td>${esc(x.gw||"—")}<small>${esc(String(x.model||"").toUpperCase())}</small></td><td>${dvChip(x.st,x.c)}</td><td>${mdy(x.v.last_located_at)}<small>${esc(addr(x.v).filter(Boolean).join(", "))}</small></td><td>${x.v.driver_name?drvCell(x.v.driver_name):unid()}</td><td>${dvChip(x.cs,x.cc)}</td><td>${avChip(x.avail)}</td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,all.length)}`}
async function tabDvGw(b){const f=F(),{r,out}=await devData(),all=devRows(r,out).filter(x=>x.gw),rows=all.filter(x=>qok(x.gw,x.v.number)&&(!f.st||x.k===f.st));b.innerHTML=`<div class="mo-fb">${srch("Search by serial number")}${pill("st","Status",DVK)}</div><div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Serial number</th><th>Model</th><th>Vehicle</th><th>Status</th><th>Last seen</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${esc(x.gw)}</td><td>${esc(String(x.model||"").toUpperCase())}</td><td>${vCell(x.v.id)}</td><td>${dvChip(x.st,x.c)}</td><td>${mdy(x.v.last_located_at)}</td></tr>`).join("")}</tbody></table>`:empty()}</div>${foot(rows.length,all.length)}`}
async function tabDvCam(b){const f=F(),{r,out}=await devData(),all=devRows(r,out),rows=all.filter(x=>qok(x.v.number)&&(!f.st||x.ck===f.st));b.innerHTML=`<div class="mo-fb">${srch("Search by vehicle")}${pill("st","Status",[["ok","Sending clips"],["no","No clips"],["bl","Lens blocked"],["un","Unplugged"]])}</div><div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Vehicle</th><th>Status</th><th>Last clip</th><th>Lens last blocked</th><th></th></tr></thead><tbody>${rows.map(x=>`<tr><td>${vCell(x.v.id)}</td><td>${dvChip(x.cs,x.cc)}</td><td>${x.clip?mdy(x.clip.at):"More than 90 days ago, or never"}<small>${esc(x.clip?nice(x.clip.d.camera_media.cam_type||""):"")}</small></td><td>${x.blk?`${mdy(x.blk.at)}<small>${/driver_facing/.test(x.blk.d.type)?"The camera that looks at the driver":"The camera that looks at the road"}</small>`:"—"}</td><td><button class="mo-vd" data-act="flcam" data-id="${x.v.id}">Clips</button></td></tr>`).join("")}</tbody></table>`:empty()}<p class="mo-note" style="padding:8px 26px">A camera sends a clip when something happens, so a truck that stands still for weeks sends none.</p></div>${foot(rows.length,all.length)}`}
async function tabDvDisc(b){const f=F(),all=outages(await M("events",{kinds:["vehicle_gateway%","dashcam%"],days:90})),rows=all.filter(o=>(!f.type||o.cam===(f.type==="Camera"))&&(!f.st||!o.b===(f.st==="open"))&&(!f.veh||String(o.vid)===String(f.veh))),len=o=>{if(!o.a)return"—";const m=Math.round((new Date(o.b||Date.now())-new Date(o.a))/6e4);return m>=2880?Math.round(m/1440)+" days":m>=60?Math.floor(m/60)+" h "+m%60+" min":m+" min"};
  b.innerHTML=`<div class="mo-fb">${pill("type","Device",["Gateway","Camera"])}${pill("st","Status",[["open","Still unplugged"],["done","Plugged back in"]])}${pill("veh","Vehicle",(FL.vs.vehicles||[]).map(v=>[v.id,v.number]))}<span class="sp"></span>${rows.length?expB("disconnects",()=>[["Vehicle","Device","Unplugged","Plugged back in","Length","Where unplugged","Where plugged in"],...rows.map(o=>[o.number,o.cam?"Camera":"Vehicle Gateway",o.a?mdy(o.a):"",o.b?mdy(o.b):"Still unplugged",len(o),o.from,o.to])]):""}</div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Vehicle</th><th>Device</th><th>Unplugged</th><th>Plugged back in</th><th>Length</th><th>Status</th></tr></thead><tbody>${rows.map(o=>`<tr><td>${o.vid?vCell(o.vid,o.number):esc(o.number)}</td><td>${o.cam?"Camera":"Vehicle Gateway"}</td><td>${o.a?mdy(o.a):"—"}<small>${esc(o.from)}</small></td><td>${o.b?mdy(o.b):"—"}<small>${esc(o.to)}</small></td><td>${len(o)}</td><td>${o.b?dvChip("Plugged back in","g"):dvChip("Still unplugged","r")}</td></tr>`).join("")}</tbody></table>`:empty("Nothing was unplugged.","devices")}<p class="mo-note" style="padding:8px 26px">The CRM gets these from Motive since December 17, 2026. An older one shows here only if it ended after that day.</p></div>${foot(rows.length,all.length)}`}
async function tabDvAssets(b){b.innerHTML=empty("No asset gateways in this account.","devices")}
async function tabDocTpl(b){b.innerHTML=empty("Document templates are made in Motive.","documents")}

/* CRM tools reuse the earlier screens, inside a padded box */
const pad=fn=>async b=>{b.innerHTML=`<div style="padding:16px 26px;overflow:auto;flex:1" id="mo_pad"></div>`;await fn($("#mo_pad"))};
const MO={map:tabLive,history:tabHistory2,vehicles:tabVehicles2,drv:tabDrv2,assets:tabAssets,mtrips:b=>tabTrips2(b,false),
 sover:tabSOver,sdrivers:tabSDrivers,sevents:tabSEvents,speeding:tabSpeeding2,requests:tabRequests,
 cover:tabCOver,hos:tabLogs,devents:b=>tabTrips2(b,true),csa:tabCsa,
 fover:tabFOver,fdrivers:tabFDrivers,fvehicles:tabFVehicles,fevents:tabFEvents,ifta:tabIfta2,ftrips:tabFTrips,fuel:tabFuel2,cards:tabCards,
 mover:tabMOver2,mhealth:tabMHealth,dvir:tabInspections,maint:tabServices,mhist:tabMHist,
 wover:tabWOver,wdrivers:tabWDrivers,walk:tabWEmpty,timecards:tabWEmpty,dplan:tabDispatch,dprog:tabDispatch,ddone:tabDispatch,coach:tabCoach,msgs:tabMsgs,
 doctrip:tabDocs,docveh:tabDocs,docasset:tabDocs,docother:tabDocs,doctpl:tabDocTpl,reports:tabReports,
 dvover:tabDvOver,dvveh:tabDvVeh,dvassets:tabDvAssets,dvgw:tabDvGw,dvcam:tabDvCam,dvdisc:tabDvDisc,
 jobs:pad(tabJobs),trips:pad(tabTrips),geo:pad(tabGeo),engine:pad(tabWh),hosv:pad(tabWh),drivers:pad(tabWh)};

/* fleet2.js (who drove, coaching, inspections, fuel log, alerts, documents, work orders) works with these */
window.FLX={isOff,openEv,isCrash,mpgOf,laD,vidBtn,evMap,FL,M,M2,R,MO,SECS2,HBTN,KINDS,F,rng,drPill,pill,srch,tog,sortp,dots,qok,empty,foot,rail,vCell,vehOf,ymmOf,drvCell,unid,moI,mdy,dOnly,dShort,num,n2,hmS,nice,ago,tm,today,dshift,body,fail,isAdmin,behName,sevOf,stName,mph,avOf,avChip,insDef,insOpen,insMajor,moClipFill,upcoming,maintData,csv,loadVInfo,stopTimer,MO_URL,STATES,safetyData,leaflet,tiles,REPORTS,REPB,expB,isDef,onSince,vtMerge,mpgDayKey:laD};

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
