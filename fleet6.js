/* ============ Fleet & GPS, part 6 (loads after fleet5.js): the last gaps against Motive.
   - Fleet View > Stops: where each truck stood between two trips, next to the geofences and the job addresses.
   - Fuel Purchases: what does not add up, and fill-ups the tank sensor saw that have no receipt.
   - Maintenance > Health: battery voltage. Truck details: tank size.
   - Workforce > Cleared to drive: papers the drivers sent from their phone page (crewpapers.js), waiting for a yes or no.
   - Performance > Week and leaderboard: switch for the Monday summary on the movers' phone page (off until an admin turns it on).
   - Live map: satellite picture, rain radar (Iowa State University, free), and a link to the traffic map.
   Data: database function crm_fleet_more (migration 20261226280000). ============ */
(function(){
if(!window.FLX||!FLX.filesBox)return;const X=window.FLX;
const{FL,MO,SECS2,F,pill,srch,drPill,rng,qok,empty,foot,mdy,dOnly,tm,today,dshift,body,fail,num,cancel,upWait,thumbs,fillTh,vCell,vehOf,isAdmin,csv}=X;
const Q=(action,p)=>restCall("crm_fleet_more",{p:{...(p||{}),action}},true);
const val=id=>{const e=document.getElementById(id);return e?String(e.value||"").trim():""},sec=k=>SECS2.find(x=>x[0]===k),onFleet=()=>(location.hash||"").slice(1)==="fleet";
async function save(el,fn,msg){if(upWait&&upWait())return false;el.disabled=true;try{const r=await fn();closeModal();toast(msg||"Saved");await X.boot();if(onFleet())await VIEWS.fleet();return r||true}catch(e){fail(e);el.disabled=false;return false}}
const span=m=>{m=Math.round(Number(m||0));return m>=2880?Math.round(m/1440)+" days":m>=60?Math.floor(m/60)+"h "+String(m%60).padStart(2,"0")+"m":m+" min"};
const laDay=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),laInput=t=>new Date(t).toLocaleString("sv-SE",{timeZone:"America/Los_Angeles"}).slice(0,16).replace(" ","T");
const gmap=(la,lo)=>`https://www.google.com/maps?q=${Number(la)},${Number(lo)}`;
/* the screen may have changed while the data was on its way */
const here=(tab,b)=>FL.tab===tab&&document.body.contains(b);
document.head.insertAdjacentHTML("beforeend",`<style id="f6css">
.f6-p{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:10px 26px;padding:10px 14px;border:1px solid #f5d6a4;background:#fff9ef;border-radius:8px;font-size:14px;color:#3f2d0c}.f6-p .sp{flex:1}
.f6-fl{display:block;color:#b42318;font-size:12px;white-space:normal;max-width:260px}.f6-h{margin:22px 26px 6px;font-size:15px}
.f6-l{position:absolute;right:10px;top:10px;z-index:500;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}.f6-l .mo-hb{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.18)}.f6-l .mo-hb.on{background:#1f2937;color:#fff}
@media(max-width:700px){.f6-p{margin:10px 12px}.f6-h{margin:20px 12px 6px}.f6-l{top:54px}}
</style>`);

/* ============ stops ============ */
{const s=sec("fleet");if(s){const i=s[3].findIndex(t=>t[0]==="history");s[3].splice(i+1,0,["stops","Stops"])}}
const KD={geo:["k","Geofence"],job:["g","Job"],other:["y","Other place"]};
MO.stops=async b=>{const f=F(),[a,c]=rng(7,0),all=await Q("stops",{from:a,to:c,mins:f.mins||10});
  const rows=FL.f6s=all.filter(x=>(!f.kind||x.kind===f.kind)&&(!f.veh||String(x.vehicle_id)===String(f.veh))&&qok(x.number,x.address,x.driver,x.geo,x.customer,x.quote)),n=k=>all.filter(x=>x.kind===k).length;
  const oth=all.filter(x=>x.kind==="other"&&!x.night&&x.out).reduce((s,x)=>s+x.mins,0);
  b.innerHTML=`<div class="mo-fb">${srch("Search by truck, address or job")}${drPill(7,0)}${pill("kind","Place",[["job","Job"],["geo","Geofence"],["other","Other place"]])}${pill("veh","Truck",((FL.vs&&FL.vs.vehicles)||[]).map(v=>[v.id,v.number]))}${pill("mins","At least",[["5","5 minutes"],["20","20 minutes"],["30","30 minutes"],["60","1 hour"]])}<span class="sp"></span>${rows.length?`<button class="mo-hb" data-act="f6stopcsv">Download CSV</button>`:""}</div>
   <div class="fx-top"><div><b>${n("job")}</b><small>stops at jobs</small></div><div><b>${n("geo")}</b><small>stops at geofences</small></div><div><b>${n("other")}</b><small>stops somewhere else</small></div><div><b>${span(oth)}</b><small>somewhere else, nights not counted</small></div></div>
   <div class="mo-tw">${rows.length?`<table class="mo-t"><thead><tr><th>Truck</th><th>Arrived</th><th>Left</th><th class="r">Stopped for</th><th>Place</th><th>Address</th><th>Driver</th></tr></thead><tbody>${rows.map(x=>`<tr><td>${vCell(x.vehicle_id)}</td><td>${mdy(x.in)}</td><td>${x.out?(laDay(x.out)===laDay(x.in)?tm(x.out):mdy(x.out)):"Still there"}</td><td class="r">${span(x.mins)}${x.night?"<small>overnight</small>":""}</td><td style="white-space:normal"><span class="mo-chip ${KD[x.kind][0]}">${x.kind==="geo"?esc(x.geo):KD[x.kind][1]}</span>${x.kind==="job"?` <button class="mo-ln" style="background:none;border:0;cursor:pointer;font:inherit" data-act="fzjob" data-id="${esc(x.opp)}">${esc(x.quote)}</button><small>${esc(x.stop)}, ${esc(x.customer||"")}</small>`:""}</td><td style="white-space:normal"><a class="mo-ln" href="${gmap(x.lat,x.lon)}" target="_blank" rel="noopener">${esc(x.address||"Open the map")}</a></td><td>${esc(x.driver||"—")}</td></tr>`).join("")}</tbody></table>`:empty("No stops this long in these days.","fleet")}</div>${foot(rows.length,all.length)}
   <p class="mo-note" style="padding:8px 26px">A stop is the time between two trips. It counts as a job when it is on the same street and ZIP code as a job of that day, or of the 3 days before for long moves. "Other place" can be a fuel stop, a meal, storage, or a job address typed differently.</p>`};
ACT.f6stopcsv=()=>csv("stops",[["Truck","Arrived","Left","Minutes","Place","Job","Customer","Address","Driver"],...FL.f6s.map(x=>[x.number,mdy(x.in),x.out?mdy(x.out):"",x.mins,x.geo||KD[x.kind][1],x.kind==="job"?x.quote:"",x.kind==="job"?x.customer:"",x.address,x.driver])]);

/* ============ fuel checks ============ */
const _fuel=MO.fuel;
MO.fuel=async b=>{await _fuel(b);const f=F(),[a,c]=rng(31,0);let r;try{r=await Q("tank",{from:a,to:c})}catch(e){if(here("fuel",b))fail(e);return}if(!here("fuel",b))return;
  b.querySelectorAll('tr[data-act="fxfuel"]').forEach(t=>{const w=r.flags[t.dataset.id];if(w)t.cells[0].insertAdjacentHTML("beforeend",w.map(x=>`<span class="f6-fl">${esc(x)}</span>`).join(""))});
  const ev=FL.f6t=r.events.filter(x=>!f.veh||String(x.v)===String(f.veh));if(!ev.length)return;const no=ev.filter(x=>x.kind==="fill"&&!x.logged).length;
  b.insertAdjacentHTML("beforeend",`<h3 class="f6-h">What the tank sensor saw${no?`: ${no} fill-up${no>1?"s":""} without a receipt`:""}</h3><div class="mo-tw"><table class="mo-t"><thead><tr><th>Truck</th><th>When</th><th>What</th><th class="r">Before</th><th class="r">After</th><th class="r">About</th><th>Where</th><th>Receipt</th></tr></thead><tbody>${ev.map((x,i)=>`<tr><td>${vCell(x.v)}</td><td>${mdy(x.at)}</td><td><span class="mo-chip ${x.kind==="fill"?"g":"r"}">${x.kind==="fill"?"Filled up":"Dropped while parked"}</span></td><td class="r">${num(x.a)}%</td><td class="r">${num(x.b)}%</td><td class="r">${x.gal!=null?num(x.gal)+" gal":"—"}</td><td><a class="mo-ln" href="${gmap(x.lat,x.lon)}" target="_blank" rel="noopener">${esc(x.place||"Map")}</a></td><td>${x.kind!=="fill"?"":x.logged?"Yes":`<button class="mo-vd" data-act="f6fill" data-i="${i}">Add it</button>`}</td></tr>`).join("")}</tbody></table></div>
   <p class="mo-note" style="padding:8px 26px">Only trucks with a tank sensor show here. The sensor can be wrong on a slope, so check before you ask a driver about a drop. Gallons need the tank size: Fleet View, Vehicles, the three dots, Truck details.</p>`)};
ACT.f6fill=el=>{const x=FL.f6t[el.dataset.i];ACT.fxfuel();const s=(id,v)=>{const e=document.getElementById(id);if(e&&v!=null)e.value=v};s("fx_fv",String(x.v));s("fx_fa",laInput(x.at));s("fx_fg",x.gal);s("fx_fj",(String(x.place||"").match(/,\s*([A-Z]{2})\s*$/)||[])[1])};

/* ============ truck details: tank size ============ */
const _tr=ACT.fwtruck,_ok=ACT.fwtrok;let tank0="";
ACT.fwtruck=async el=>{await _tr(el);const at=document.getElementById("fw_bx");if(!at)return;const id=el.dataset.id;let t={};try{t=(await restCall("crm_fleet_team",{p:{action:"trucks"}},true))[id]||{}}catch(e){fail(e);return}
  if(!document.body.contains(at)||document.getElementById("f6_tank"))return;tank0=t.tank_gal==null?"":String(Number(t.tank_gal));at.closest("div").insertAdjacentHTML("afterend",`<div><label class="l">Fuel tank (gallons)</label><input id="f6_tank" type="number" step="any" min="5" max="400" value="${tank0}"></div>`)};
ACT.fwtrok=async el=>{const e=document.getElementById("f6_tank"),v=e?e.value.trim():tank0;if(e&&e.validity&&!e.validity.valid)return toast("The tank size must be between 5 and 400 gallons",true);
  if(v!==tank0){el.disabled=true;try{await Q("tank_save",{vehicle_id:el.dataset.id,tank_gal:v});tank0=v}catch(x){fail(x);return}finally{el.disabled=false}}return _ok(el)};

/* ============ battery ============ */
const _mh=MO.mhealth;
MO.mhealth=async b=>{await _mh(b);let r;try{r=await Q("battery")}catch(e){return}if(!r.length||!here("mhealth",b))return;
  b.insertAdjacentHTML("beforeend",`<h3 class="f6-h">Truck batteries</h3><div class="mo-tw"><table class="mo-t"><thead><tr><th>Truck</th><th>Last reading</th><th class="r">Volts</th><th class="r">Lowest in 14 days</th><th>State</th></tr></thead><tbody>${r.map(x=>{const v=Number(x.low),k=v<12?["r","Low"]:v<12.4?["y","Getting weak"]:["g","Good"];return`<tr><td>${vCell(x.vehicle_id)}</td><td>${mdy(x.at)}</td><td class="r">${Number(x.volts).toFixed(1)}</td><td class="r">${v.toFixed(1)}</td><td><span class="mo-chip ${k[0]}">${k[1]}</span></td></tr>`}).join("")}</tbody></table></div><p class="mo-note" style="padding:8px 26px">For 12 volt trucks. The other trucks do not send their voltage to Motive.</p>`)};

/* ============ papers the drivers sent ============ */
const _q=MO.quals;
MO.quals=async b=>{await _q(b);let r;try{r=FL.f6p=await Q("papers")}catch(e){if(here("quals",b))fail(e);return}if(!r.length||!here("quals",b))return;const at=b.querySelector(".fx-top")||b.firstElementChild;
  at.insertAdjacentHTML("beforebegin",r.map((x,i)=>`<div class="f6-p"><span><b>${esc(x.person)}</b> sent a ${esc(x.type.toLowerCase())}, ${mdy(x.at)}</span><span class="sp"></span><button class="btn pri sm" data-act="f6paper" data-i="${i}">Check it</button></div>`).join(""))};
ACT.f6paper=el=>{const x=FL.f6p[el.dataset.i];modal(`<h2>${esc(x.type)} · ${esc(x.person)}</h2><p class="mut">Sent ${mdy(x.at)}. Compare the date with the picture before you approve.</p>${thumbs(x.files)}<div class="fx-f"><div><label class="l">Expires</label><input id="f6_e" type="date" value="${esc(x.expires_on||"")}"></div><div><label class="l">Number (optional)</label><input id="f6_n" maxlength="60" value="${esc(x.number||"")}"></div><div class="w"><label class="l">If it is not good, what should they fix? They see this on their phone page.</label><input id="f6_w" maxlength="300" placeholder="The picture is blurry"></div></div>
   <div class="fx-act">${cancel}<button class="btn" data-act="f6no" data-id="${x.id}">Send back</button><button class="btn pri" data-act="f6yes" data-id="${x.id}">Approve</button></div>`);fillTh($("#modal"))};
ACT.f6yes=el=>{const e=val("f6_e");if(e&&e<today())return toast("This paper has already expired",true);if(!e&&!confirm("Approve without an expiration date?"))return;save(el,()=>Q("paper_ok",{id:el.dataset.id,expires_on:e,number:val("f6_n")}),"Approved")};
ACT.f6no=el=>{if(!val("f6_w"))return toast("Write what they should fix",true);save(el,()=>Q("paper_no",{id:el.dataset.id,why:val("f6_w")}),"Sent back")};

/* ============ Monday summary ============ */
const _w=MO.week;
MO.week=async b=>{await _w(b);if(!isAdmin())return;let r;try{r=await Q("note_get")}catch(e){return}if(!here("week",b))return;const bar=b.querySelector(".mo-fb");
  if(bar)bar.insertAdjacentHTML("beforeend",`<span class="sp"></span><button class="mo-hb" data-act="f6note" data-on="${r.on?1:""}">Monday summary: ${r.on?"on":"off"}</button>`)};
ACT.f6note=el=>{const on=!!el.dataset.on;modal(`<h2>Monday summary</h2><p>Every Monday morning each driver gets last week's miles, score and events as a message on their phone page. Only drivers marked in "Who drove", with 10 miles or more, get one. Nothing is texted.</p><p class="mut">It is ${on?"on":"off"} now.</p><div class="fx-act">${cancel}<button class="btn pri" data-act="f6noteok" data-on="${on?"":1}">Turn it ${on?"off":"on"}</button></div>`)};
ACT.f6noteok=el=>{const on=!!el.dataset.on;save(el,()=>Q("note_save",{on}),on?"Turned on":"Turned off")};

/* ============ map layers ============ */
const ES="https://server.arcgisonline.com/ArcGIS/rest/services/",LY={sat:()=>L.layerGroup([L.tileLayer(ES+"World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Imagery &copy; Esri"}),L.tileLayer(ES+"Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",{maxZoom:19})]),
  rain:()=>L.tileLayer("https://mesonet.agron.iastate.edu/cache/tile.py/1.0.0/nexrad-n0q-900913/{z}/{x}/{y}.png?t="+Math.floor(Date.now()/3e5),{maxZoom:19,maxNativeZoom:12,opacity:.6,attribution:"Radar: Iowa State University"})};
/* geofences are lines the CRM knows; they stay the same while the map refreshes */
let GEO=null;const geoLay=async()=>{const m=FL.map;if(!m)return;if(!on.geo){if(m._f6g){m._f6g.remove();m._f6g=null}return}if(m._f6g)return;
  try{GEO=GEO||(await restCall("crm_fleet3",{p:{action:"geo"}},true)).filter(g=>g.active);if(m!==FL.map||!on.geo||m._f6g||!m.getContainer().isConnected)return;m._f6g=L.layerGroup(GEO.map(g=>{const st={color:"#2f7de1",weight:2,fillOpacity:.13};return(g.radius?L.circle([g.lat,g.lon],{radius:g.radius,...st}):L.polygon((g.points||[]).map(p=>[p.lat,p.lon]),st)).bindTooltip(esc(g.name))})).addTo(m);if(!GEO.length)toast("No geofences yet")}catch(e){X.fail(e)}};
ACT.f6geo=el=>{on.geo=!on.geo;GEO=null;el.classList.toggle("on",on.geo);geoLay()};
let on={};const _map=MO.map;
const lay=(k,v)=>{const m=FL.map;if(!m||!window.L)return;if(v){(m._f6=m._f6||{})[k]=m._f6[k]||LY[k]();m._f6[k].addTo(m);if(k==="sat"&&on.rain&&m._f6.rain){m._f6.rain.remove();m._f6.rain.addTo(m)}}else if(m._f6&&m._f6[k])m._f6[k].remove()};
MO.map=async b=>{await _map(b);const w=b.querySelector(".mo-lmap");if(!w||!FL.map||w.querySelector(".f6-l"))return;
  w.insertAdjacentHTML("beforeend",`<div class="f6-l"><button class="mo-hb${on.sat?" on":""}" data-act="f6lay" data-k="sat">Satellite</button><button class="mo-hb${on.rain?" on":""}" data-act="f6lay" data-k="rain">Rain</button><button class="mo-hb${on.geo?" on":""}" data-act="f6geo">Geofences</button><button class="mo-hb" data-act="f6traf">Traffic</button></div>`);
  ["sat","rain"].forEach(k=>on[k]&&lay(k,true));if(on.geo)geoLay()};
ACT.f6lay=el=>{const k=el.dataset.k;on[k]=!on[k];el.classList.toggle("on",on[k]);lay(k,on[k])};
ACT.f6traf=()=>{if(!FL.map)return;const c=FL.map.getCenter();window.open(`https://www.google.com/maps/@${c.lat.toFixed(5)},${c.lng.toFixed(5)},${FL.map.getZoom()}z/data=!5m1!1e1`,"_blank","noopener")};
if(onFleet()&&document.querySelector(".mo-nav"))VIEWS.fleet().catch(fail);
})();
