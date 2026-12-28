/* Dispatch, Trips tab, laid out like Smart Moving: a trip groups long distance jobs with trucks, drivers and dates.
   Saved by RPC crm_trips (tables crm_trips, crm_trip_jobs). Nothing here contacts a customer or the crew.
   dispatch.js draws the page frame and hands its helpers over in crmTripsView(h). */
(()=>{
let H=null,D=null,AT=0,OPEN=new Set(),ED=null;
const n=v=>Number(v||0),T=()=>D.trips||[],J=()=>D.jobs||[],R=()=>D.res||[];
const jobsOf=id=>J().filter(j=>j.trip===id).sort((a,b)=>n(a.sort)-n(b.sort));
const used=id=>Math.round(jobsOf(id).reduce((a,j)=>a+n(j.volume),0));
const day=v=>v?fdate(v):"--",hr=v=>{if(v==null||v==="")return"";const h=Math.floor(n(v)),m=Math.round((n(v)-h)*60);return ((h%12)||12)+":"+String(m).padStart(2,"0")+(h>=12?" PM":" AM")};
const resName=id=>(R().find(r=>r.id===id)||{}).name||"";
const cap=t=>t.capacity!=null?n(t.capacity):(t.trucks||[]).reduce((a,id)=>a+n((R().find(r=>r.id===id)||{}).cap),0);
const rpc=async(a,p)=>{D=await restCall("crm_trips",{p:{a,...(p||{})}},true);AT=Date.now();return D};
const DOTS='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const CAL='<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" style="vertical-align:-3px;margin-left:4px"><path d="M7 2v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2V2h-2v2H9V2zM5 9h14v11H5z"/></svg>';
const TRASH='<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M9 3v1H4v2h16V4h-5V3zM6 8v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8zm3 2h2v9H9zm4 0h2v9h-2z"/></svg>';
const GRIP='<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true" class="tr-gr"><path d="M9 5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m-6 5.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M9 16a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3m6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3"/></svg>';
const OPENI='<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true" style="vertical-align:-3px;margin-left:4px"><path d="M5 21q-.8 0-1.4-.6T3 19V5q0-.8.6-1.4T5 3h7v2H5v14h14v-7h2v7q0 .8-.6 1.4T19 21zm4.7-5.300-1.400-1.400L17.600 5H14V3h7v7h-2V6.4z"/></svg>';
const SM={pu:["pu_from","pu_to"],de:["de_from","de_to"]};
const sd=v=>{const [,m,d]=String(v).split("-");return +m+"/"+ +d};
const win=(j,k)=>{const a=j.spread[SM[k][0]],b=j.spread[SM[k][1]];return a||b?[a,b].filter(Boolean).filter((x,i,l)=>l.indexOf(x)===i).map(sd).join(" - "):"--"};
const conf=(j,k)=>{const v=j.spread[k+"_conf"],ed=H.canEdit();
  if(ST.trcf===j.id+k)return `<input type="date" class="tr-cf" data-chg="trconf" data-opp="${esc(j.id)}" data-k="${k}" value="${esc(v||"")}" aria-label="Confirmed ${k==="pu"?"pick-up":"delivery"} date">`;
  return ed?`<a href="#" data-act="trcf" data-v="${esc(j.id+k)}">${v?day(v):"Not Set"+CAL}</a>`:v?day(v):"Not Set"};

const css=document.createElement("style");css.textContent=`
.tr-h{display:flex;align-items:center;gap:16px;margin:16px 0 10px}.tr-h h2{margin:0;font-size:24px;font-weight:400;line-height:36px;flex:1}
.tr-s{width:254px;max-width:100%;height:47px;box-sizing:border-box}
.tr-new{background:#65c87a!important;border-color:#65c87a!important;color:#fff!important;height:45px;min-width:125px}
.tr-t td,.tr-t th{white-space:nowrap}.tr-t td.w{white-space:normal;min-width:180px}.tr-t tbody>tr>td{vertical-align:middle!important;height:51px;box-sizing:border-box;padding-top:4px;padding-bottom:4px}
.tr-t th button{all:unset;cursor:pointer;font:inherit}.tr-t th button:focus-visible{outline:2px solid var(--dxb,#306eba)}
.tr-x{background:none;border:0;color:inherit;cursor:pointer;padding:6px 8px 6px 0;font-size:16px;line-height:1;display:inline-block;transition:transform .12s}.tr-x.on{transform:rotate(90deg)}
.tr-d{background:none;border:0;color:inherit;cursor:pointer;padding:6px}
.tr-in{padding:6px 0 14px 24px}.tr-in p{margin:4px 0 8px}
.tr-cf{width:150px;height:36px}
.tr-over{color:#c8453a;font-weight:600}
.tr-ck{display:grid;gap:8px;max-height:210px;overflow:auto;border:1px solid var(--line);border-radius:4px;padding:10px}
.tr-ck label{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-weight:400!important}.tr-ck input{width:auto!important;height:auto!important;flex:none}
.tr-ck small{margin-left:auto;opacity:.7}
.tr-g{display:grid;grid-template-columns:1fr 1fr;gap:22px 15px}.tr-g .f{grid-column:1/-1}
.tr-rw{display:flex;gap:10px;align-items:center;margin-bottom:8px}.tr-rw input{flex:1;min-width:0}.tr-rw button{background:none;border:0;color:var(--muted);cursor:pointer;padding:4px;display:inline-flex}.tr-g .tr-lb{font-size:14px;font-weight:600;margin-bottom:6px;display:block}.tr-g .tr-ad{color:var(--dxb,#306eba);font-size:14px;text-decoration:none}
.tr-u{position:relative}.tr-u input{padding-right:54px!important}.tr-u i{position:absolute;right:14px;bottom:13px;font-style:normal;color:var(--muted);font-size:16px}
#dxdw .tr-ft .btn{height:45px;font-size:16px;border-radius:3px;padding:0 16px}#dxdw .tr-ft .btn:not(.pri){background:none;border:0;color:var(--dxb,#306eba)}#dxdw .tr-ft .pri:disabled{opacity:.5}
.tr-bar{height:11px;margin:18px 0 8px;background:#d9dde2;border-radius:3px;cursor:row-resize;display:flex;align-items:center;justify-content:center;touch-action:none}.tr-bar:before{content:"";width:36px;height:3px;border-top:1px solid #8a94a3;border-bottom:1px solid #8a94a3}:root[data-ui="dark"] .tr-bar{background:var(--panel2)}
.tr-gr{vertical-align:-4px;margin-right:4px;color:var(--muted);cursor:grab}.tr-over-row>td{background:rgba(48,110,186,.12)!important}.tr-q{display:inline-flex;vertical-align:-3px;margin-left:8px;color:var(--muted)}
.tr-pg{display:flex;margin:14px 0 0}.tr-pg button{height:39px;min-width:39px;padding:0 12px;border:1px solid var(--line);margin-left:-1px;background:var(--panel);color:var(--dxb,#306eba);font:inherit;font-size:14px;cursor:pointer}.tr-pg button.on{background:#306eba;color:#fff}.tr-pg button:disabled{color:var(--muted);cursor:default}
@media(max-width:700px){.tr-h{flex-wrap:wrap}.tr-s{width:100%}.tr-g{grid-template-columns:1fr}}
`;document.head.appendChild(css);

const F=[["","Active Trips"],["closed","Closed Trips"],["all","All Trips"]];
const SORT={name:t=>String(t.name||"").toLowerCase(),branch:t=>String(t.branch||"").toLowerCase(),dep:t=>t.departure_date||"",ret:t=>t.return_date||""};
function shown(){
  const f=ST.trf||"",q=String(ST.trq||"").toLowerCase().trim(),s=ST.trs||"",L=T().filter(t=>(f==="all"||(f==="closed"?!t.active:t.active))&&(!ST.dxfb||t.branch===ST.dxfb)
    &&(!q||[t.name,t.route,t.notes,...(t.trucks||[]).map(resName),...(t.drivers||[]).map(d=>d.name),...jobsOf(t.id).flatMap(j=>[j.quote,j.customer])].join(" ").toLowerCase().includes(q)));
  if(s){const k=s.replace("-",""),g=SORT[k];if(g)L.sort((a,b)=>(g(a)<g(b)?-1:g(a)>g(b)?1:0)*(s[0]==="-"?-1:1))}
  return L}
const th=(k,l)=>{const s=ST.trs||"";return `<th aria-sort="${s===k?"ascending":s==="-"+k?"descending":"none"}"><button data-act="trsort" data-k="${k}">${l}${s===k?" ▲":s==="-"+k?" ▼":""}</button></th>`};
const link=j=>`<a href="#" data-act="tropen" data-id="${esc(j.id)}">${esc(j.quote)}</a>`;
function tripRow(t){
  const on=OPEN.has(t.id),c=cap(t),u=used(t.id),ed=H.canEdit();
  const row=`<tr data-trip="${esc(t.id)}"><td><button class="tr-x ${on?"on":""}" data-act="trx" data-id="${esc(t.id)}" aria-expanded="${on}" aria-label="Jobs of ${esc(t.name)}">›</button>${ed?`<a href="#" data-act="tredit" data-id="${esc(t.id)}">${esc(t.name)}</a>`:esc(t.name)}</td><td>${esc(t.branch||"")}</td><td>${esc(t.route||"--")}</td><td class="${c&&u>c?"tr-over":""}">${u} / ${c} cuft</td><td>${day(t.departure_date)}</td><td>${day(t.return_date)}</td><td class="w">${esc(t.notes||"")}</td><td>${ed?`<button class="tr-d" data-act="trmenu" data-id="${esc(t.id)}" aria-label="Options for ${esc(t.name)}">${DOTS}</button>`:""}</td></tr>`;
  if(!on)return row;
  const js=jobsOf(t.id),dr=(t.drivers||[]).map(d=>esc(d.name||resName(d.id))+(d.phone?" "+esc(d.phone):"")).join(", "),tk=(t.trucks||[]).map(resName).filter(Boolean).map(esc).join(", ");
  return row+`<tr><td colspan="8" class="w"><div class="tr-in"><p><b>Leaves</b> ${day(t.departure_date)} ${hr(t.departure_hr)} · <b>Returns</b> ${day(t.return_date)} ${hr(t.return_hr)} · <b>Trucks</b> ${tk||"none"} · <b>Drivers</b> ${dr||"none"}${t.mileage_out!=null||t.mileage_in!=null?` · <b>Mileage</b> ${esc(t.mileage_out??"--")} to ${esc(t.mileage_in??"--")}`:""}</p>
    ${js.length?`<div class="tw"><table><thead><tr><th>Quote #</th><th>Customer Name</th><th>Route</th><th>Volume</th><th>Confirmed Pick-up Date</th><th>Confirmed Delivery Date</th><th>Balance</th><th></th></tr></thead><tbody>${js.map((j,i)=>`<tr><td>${link(j)}</td><td>${esc(j.customer||"")}</td><td>${esc(j.from||"")} → ${esc(j.to||"")}</td><td>${Math.round(n(j.volume)).toLocaleString("en-US")} cuft</td><td>${conf(j,"pu")}</td><td>${conf(j,"de")}</td><td>${money(j.balance)}</td><td>${ed?`<button class="btn sm" data-act="trup" data-id="${esc(t.id)}" data-i="${i}" ${i?"":"disabled"} aria-label="Move up">↑</button> <button class="btn sm" data-act="troff" data-opp="${esc(j.id)}">Remove</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut">No jobs on this trip yet.</p>'}
    ${ed?`<button class="btn sm" style="margin-top:8px" data-act="tradd" data-id="${esc(t.id)}">+ Assign Jobs</button>`:""}</div></td></tr>`}
function rows(){return shown().map(tripRow).join("")||'<tr><td colspan="8" class="mut">No results.</td></tr>'}
const custL=j=>`<a href="#" data-act="tropen" data-id="${esc(j.id)}">${esc(j.customer||"")}</a>`;
const unL=()=>{const q=String(ST.truq||"").toLowerCase().trim();return J().filter(j=>!j.trip&&(!q||[j.quote,j.customer,j.from,j.to].join(" ").toLowerCase().includes(q)))};
function unBody(){const ed=H.canEdit(),un=unL(),per=10,pages=Math.max(1,Math.ceil(un.length/per)),p=Math.min(Math.max(0,ST.trp||0),pages-1);
  return `<div class="tw"><table><thead><tr><th>Quote #</th><th>Opportunity Balance</th><th>Volume (cuft)</th><th>Weight (lbs)</th><th>Customer Name</th><th>Route</th><th>Pick-up Window</th><th>Confirmed Pick-up Date</th><th>Delivery Window</th><th>Confirmed Delivery Date</th><th aria-label="Options"></th></tr></thead><tbody>${un.slice(p*per,p*per+per).map(j=>`<tr ${ed?`draggable="true" data-unj="${esc(j.id)}"`:""}><td>${ed?GRIP:""}<a href="#" data-act="tropen" data-id="${esc(j.id)}">${esc(j.quote)}${OPENI}</a></td><td>${money(j.balance)}</td><td>${Math.round(n(j.volume))}</td><td>${Math.round(n(j.volume)*7)}</td><td>${custL(j)}</td><td>${esc(j.from||"--")} → ${esc(j.to||"--")}</td><td>${win(j,"pu")}</td><td>${conf(j,"pu")}</td><td>${win(j,"de")}</td><td>${conf(j,"de")}</td><td>${ed?`<button class="tr-d" data-act="trumenu" data-opp="${esc(j.id)}" aria-label="Options for ${esc(j.quote)}">${DOTS}</button>`:""}</td></tr>`).join("")||'<tr><td colspan="11" class="mut">No results.</td></tr>'}</tbody></table></div>
   <div class="tr-pg"><button data-act="trpg" data-d="${p-1}" ${p?"":"disabled"}>&lt;&lt; Previous</button>${[...Array(pages)].map((_,i)=>`<button class="${i===p?"on":""}" data-act="trpg" data-d="${i}">${i+1}</button>`).join("")}<button data-act="trpg" data-d="${p+1}" ${p<pages-1?"":"disabled"}>Next &gt;&gt;</button></div>`}
function draw(){
  const ed=H.canEdit(),f=F.find(x=>x[0]===(ST.trf||""));
  $("#view").innerHTML=H.header("Trips",`<a href="#" class="dx-flt" data-act="trfilt">${f[1]}</a>`+H.brNav()+(ed?`<button class="btn tr-new" data-act="tredit" data-id="">+ Create Trip</button>`:""),"trips",null)+
  `<div class="dx dx-tbl tr-t"><div class="tr-h"><h2>Trips</h2><input class="tr-s" id="tr_q" type="search" placeholder="Search..." aria-label="Search trips" value="${esc(ST.trq||"")}"></div>
   <div class="tw tr-top" ${ST.trh?`style="height:${+ST.trh}px;overflow:auto"`:""}><table><thead><tr>${th("name","Name")}${th("branch","Branch")}<th>Route</th><th>Capacity</th>${th("dep","Departure")}${th("ret","Return")}<th>Notes</th><th aria-label="Options"></th></tr></thead><tbody id="tr_b">${rows()}</tbody></table></div>
   <div class="tr-bar" id="tr_bar" role="separator" aria-orientation="horizontal" title="Drag to give one of the lists more room"></div>
   <div class="tr-h"><h2>Unassigned Long Distance Jobs<span class="tr-q" title="Booked long distance jobs that are not on a trip yet. Drag one onto a trip, or use its menu."><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20m0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16m-1-4h2v2h-2zm1-10a4 4 0 0 0-4 4h2a2 2 0 1 1 4 0c0 2-3 1.7-3 5h2c0-2.200 3-2.5 3-5a4 4 0 0 0-4-4"/></svg></span></h2><input class="tr-s" id="tr_uq" type="search" placeholder="Search..." aria-label="Search unassigned jobs" value="${esc(ST.truq||"")}"></div>
   <div id="tr_u">${unBody()}</div></div>`;
  const b=$("#tr_bar"),top=document.querySelector(".tr-top");b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);const y=e.clientY,h=top.offsetHeight;b.onpointermove=m=>{ST.trh=Math.max(96,Math.round(h+m.clientY-y));top.style.cssText=`height:${ST.trh}px;overflow:auto`};b.onpointerup=()=>{b.onpointermove=b.onpointerup=null}};b.ondblclick=()=>{ST.trh=0;top.style.cssText=""}}
/* a waiting job is dragged onto a trip, as in Smart Moving */
let DRG=null;const offRow=()=>document.querySelectorAll(".tr-over-row").forEach(x=>x.classList.remove("tr-over-row"));
document.addEventListener("dragstart",e=>{const r=e.target.closest&&e.target.closest("[data-unj]");DRG=r?r.dataset.unj:null;if(r)e.dataTransfer.effectAllowed="move"});
document.addEventListener("dragover",e=>{if(!DRG)return;const r=e.target.closest("[data-trip]");offRow();if(r){e.preventDefault();r.classList.add("tr-over-row")}});
document.addEventListener("drop",e=>{if(!DRG)return;const r=e.target.closest("[data-trip]"),opp=DRG;DRG=null;offRow();if(r){e.preventDefault();ACT.trtogo({dataset:{id:r.dataset.trip,opp}})}});
document.addEventListener("dragend",()=>{DRG=null;offRow()});
window.crmTripsView=async h=>{H=h;await rpc("list");ST.trcf="";draw();return true};
/* the board marks trucks and drivers that are away; read again after five minutes or a change here */
let WAIT=null;
window.crmTripsOn=async()=>{if(!D||Date.now()-AT>3e5){WAIT=WAIT||rpc("list").finally(()=>{WAIT=null});await WAIT}return T()};
document.addEventListener("input",e=>{if(e.target.id==="tr_uq"){ST.truq=e.target.value;ST.trp=0;$("#tr_u").innerHTML=unBody();return}
  if(e.target.id==="tr_name"){const b=document.querySelector('[data-act="trsave"]');if(b)b.disabled=!e.target.value.trim();return}
  if(e.target.classList&&e.target.classList.contains("tr-tk"))return CHG.trcap();
  if(e.target.classList&&e.target.classList.contains("tr-dn")){const r=R().find(x=>x.kind==="crew"&&x.name===e.target.value.trim()),ph=e.target.parentElement.querySelector(".tr-dp");if(r&&r.phone&&!ph.value)ph.value=r.phone;return}
  if(e.target.id!=="tr_q")return;ST.trq=e.target.value;$("#tr_b").innerHTML=rows()});

const HRS=[["","Not Set"]].concat([...Array(36)].map((_,i)=>{const v=5+i/2;return [String(v),hr(v)]}));
const hsel=(id,v,on)=>`<select id="${id}" aria-label="Time" ${on?"":"disabled"}>${on?HRS.map(([k,t])=>`<option value="${k}" ${String(v??"")===k?"selected":""}>${t}</option>`).join(""):'<option value="">+ Choose a date first</option>'}</select>`;
const bin=`<button type="button" data-act="trrow" aria-label="Remove">${TRASH}</button>`;
const tkRow=v=>`<div class="tr-rw"><input class="tr-tk" list="tr_tl" placeholder="Type to select a truck" aria-label="Truck" data-id="${esc(v||"")}" value="${esc(resName(v))}">${bin}</div>`;
const dvRow=(d,i)=>`<div class="tr-rw"><input class="tr-dn" list="tr_dl" placeholder="Name" aria-label="Driver name" ${i!=null?`data-i="${i}"`:""} value="${esc(d.name||resName(d.id)||"")}"><input class="tr-dp" type="tel" placeholder="Phone" aria-label="Driver phone" value="${esc(d.phone||"")}">${bin}</div>`;
function editor(t){
  const nw=!t;t=t||{trucks:[],drivers:[],branch:ST.dxfb||"San Diego",departure_hr:8,return_hr:17};ED=t;
  const dl=(id,k)=>`<datalist id="${id}">${R().filter(r=>r.kind===k).map(r=>`<option value="${esc(r.name)}">${k==="truck"&&r.cap?n(r.cap)+" cuft":esc(r.type||"")}</option>`).join("")}</datalist>`,dt=(l,a,b,d,h)=>`<label>${l}<input id="${a}" type="date" data-chg="trdate" data-h="${b}" value="${esc(d||"")}"></label><label>&nbsp;${hsel(b,h,!!d)}</label>`;
  H.drawer(nw?"Add Trip":"Edit Trip",`<div class="tr-g">${fld("Name *","tr_name",t.name,"text","f",'maxlength="120"')}${dt("Departure","tr_dd","tr_dh",t.departure_date,t.departure_hr)}${dt("Return","tr_rd","tr_rh",t.return_date,t.return_hr)}
   <div class="f"><span class="tr-lb">Trucks</span><div id="tr_tks">${(t.trucks||[]).filter(resName).map(tkRow).join("")||tkRow("")}</div><a href="#" class="tr-ad" data-act="traddtk">(+) Add Truck</a></div>
   <label class="f tr-u">Capacity<input id="tr_cap" type="number" min="0" value="${esc(t.capacity??"")}"><i>cuft</i></label>${fld("Route","tr_route",t.route,"text","f")}
   <div class="f"><span class="tr-lb">Drivers</span><div id="tr_dvs">${(t.drivers||[]).map(dvRow).join("")||dvRow({})}</div><a href="#" class="tr-ad" data-act="tradddv">(+) Add Driver</a></div>
   ${fld("Mileage Out","tr_mo",t.mileage_out,"number")}${fld("Mileage In","tr_mi",t.mileage_in,"number")}
   <label class="f">Notes<textarea id="tr_notes" rows="3" maxlength="4000">${esc(t.notes||"")}</textarea></label></div>${dl("tr_tl","truck")}${dl("tr_dl","crew")}
   <div class="dx-dwf tr-ft"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="trsave" ${nw?"disabled":""}>${nw?"Add New":"Save"}</button></div>`)}
/* the trip on paper: who drives what, when, and every job on it in order */
function sheet(t){const w=window.open("","_blank");if(!w)return toast("Allow pop-ups to open the document",true);const js=jobsOf(t.id),kv=(a,b)=>`<p><b>${a}</b> ${b||"--"}</p>`;
  w.document.write(`<!doctype html><title>${esc(t.name)}</title><style>body{font:14px system-ui;margin:28px;color:#111}h1{font-size:24px;margin:0 0 12px}p{margin:4px 0}table{border-collapse:collapse;width:100%;margin-top:16px}th,td{border-bottom:1px solid #ccc;padding:7px;text-align:left;vertical-align:top}@media print{button{display:none}}</style><button onclick="print()" style="float:right">Print</button><h1>${esc(t.name)}</h1>${kv("Departure:",day(t.departure_date)+" "+(t.departure_date?hr(t.departure_hr):""))}${kv("Return:",day(t.return_date)+" "+(t.return_date?hr(t.return_hr):""))}${kv("Route:",esc(t.route||""))}${kv("Trucks:",(t.trucks||[]).map(resName).filter(Boolean).map(esc).join(", "))}${kv("Drivers:",(t.drivers||[]).map(d=>esc([d.name||resName(d.id),d.phone].filter(Boolean).join(" "))).join(", "))}${kv("Capacity:",used(t.id)+" / "+cap(t)+" cuft")}${kv("Notes:",esc(t.notes||""))}<table><tr><th>#</th><th>Quote #</th><th>Customer</th><th>Route</th><th>Volume</th><th>Pick-up</th><th>Delivery</th><th>Balance</th></tr>${js.map((j,i)=>`<tr><td>${i+1}</td><td>${esc(j.quote)}</td><td>${esc(j.customer||"")}</td><td>${esc(j.from||"")} to ${esc(j.to||"")}</td><td>${Math.round(n(j.volume))} cuft</td><td>${j.spread.pu_conf?day(j.spread.pu_conf):win(j,"pu")}</td><td>${j.spread.de_conf?day(j.spread.de_conf):win(j,"de")}</td><td>${money(j.balance)}</td></tr>`).join("")||'<tr><td colspan="8">No jobs on this trip yet.</td></tr>'}</table>`);w.document.close()}
const val=id=>{const e=document.getElementById(id);return e?e.value.trim():""};
async function act(a,p,msg){try{await rpc(a,p);ST.trcf="";if((location.hash||"").includes("dispatch")&&ST.disp==="trips")draw();if(msg)toast(msg);return true}catch(e){fail(e);return false}}
function pick(t){const un=J().filter(j=>!j.trip);
  H.drawer("Assign Jobs to "+t.name,`${un.length?`<div class="tr-ck" style="max-height:none">${un.map(j=>`<label><input type="checkbox" data-pick="${esc(j.id)}"> <span>${esc(j.quote)} · ${esc(j.customer||"")}<br><span class="mut sml">${esc(j.from||"")} → ${esc(j.to||"")} · ${day(j.date)}</span></span><small>${Math.round(n(j.volume)).toLocaleString("en-US")} cuft</small></label>`).join("")}</div>`:'<p class="mut">Every booked long distance job is already on a trip.</p>'}
   <div class="dx-dwf"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="trpick" data-id="${esc(t.id)}" ${un.length?"":"disabled"}>Assign</button></div>`)}
const trip=id=>T().find(t=>t.id===id);
Object.assign(ACT,{
  trfilt:(el,e)=>{e&&e.stopPropagation();H.openMenu(el,F.map(f=>[f[1],"trfset",{v:f[0]},"",(ST.trf||"")===f[0]]))},
  trfset:el=>{ST.trf=el.dataset.v||"";document.getElementById("dxmenu")?.remove();draw()},
  trsort:el=>{const k=el.dataset.k;ST.trs=ST.trs===k?"-"+k:k;draw()},
  trpg:el=>{ST.trp=+el.dataset.d;draw()},
  trx:el=>{const i=el.dataset.id;OPEN.has(i)?OPEN.delete(i):OPEN.add(i);draw()},
  tropen:el=>openOpp(el.dataset.id,"sales"),
  tredit:el=>{document.getElementById("dxmenu")?.remove();editor(el.dataset.id?trip(el.dataset.id):null)},
  tradd:el=>{document.getElementById("dxmenu")?.remove();pick(trip(el.dataset.id))},
  trmenu:(el,e)=>{e&&e.stopPropagation();const t=trip(el.dataset.id),id={id:t.id};H.openMenu(el,[["Delete","trdel",id],["Edit","tredit",id],["View Document","trdoc",id],[t.active?"Mark Closed":"Mark Active","tractive",{...id,on:t.active?"":1}],["Assign Jobs","tradd",id]])},
  tractive:async el=>{document.getElementById("dxmenu")?.remove();await act("active",{id:el.dataset.id,on:!!el.dataset.on},el.dataset.on?"Trip reopened":"Trip closed")},
  trdoc:el=>{document.getElementById("dxmenu")?.remove();sheet(trip(el.dataset.id))},
  trrow:el=>{const b=el.closest(".tr-rw");if(b.parentElement.children.length>1)b.remove();else b.querySelectorAll("input").forEach(x=>x.value="");CHG.trcap()},
  traddtk:()=>{const b=$("#tr_tks");b.insertAdjacentHTML("beforeend",tkRow(""));b.lastElementChild.querySelector("input").focus()},
  tradddv:()=>{const b=$("#tr_dvs");b.insertAdjacentHTML("beforeend",dvRow({}));b.lastElementChild.querySelector("input").focus()},
  trumenu:(el,e)=>{e&&e.stopPropagation();const o={opp:el.dataset.opp},L=T().filter(t=>t.active);H.openMenu(el,L.map(t=>["Assign to "+t.name,"trtogo",{id:t.id,...o},t.departure_date?day(t.departure_date):""]).concat(D.hide?[["Remove From List","trhide",o]]:[]).concat(L.length||D.hide?[]:[["+ Create Trip","tredit",{id:""}]]))},
  trhide:async el=>{document.getElementById("dxmenu")?.remove();await act("hide",{opp:el.dataset.opp},"Job removed from this list")},
  trdel:el=>{document.getElementById("dxmenu")?.remove();const t=trip(el.dataset.id),k=jobsOf(t.id).length;modal(`<h2>Delete Trip</h2><p>Delete ${esc(t.name)}?${k?` Its ${k} job${k===1?" goes":"s go"} back to the unassigned list.`:""}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="trdelgo" data-id="${esc(t.id)}">Yes, Delete</button></div>`)},
  trdelgo:async el=>{closeModal();await act("delete",{id:el.dataset.id},"Trip deleted")},
  trsave:async el=>{const p={name:val("tr_name"),branch:ED.branch||"San Diego",route:val("tr_route"),departure_date:val("tr_dd"),departure_hr:val("tr_dh"),return_date:val("tr_rd"),return_hr:val("tr_rh"),capacity:val("tr_cap"),notes:val("tr_notes"),mileage_out:val("tr_mo"),mileage_in:val("tr_mi"),
      trucks:(ED.trucks||[]).filter(id=>!resName(id)),drivers:[]}; /* a truck no longer on the list stays on the trip */
    for(const x of $$("#tr_tks .tr-tk")){const v=x.value.trim();if(!v)continue;const L=R().filter(q=>q.kind==="truck"&&q.name.trim().toLowerCase()===v.toLowerCase()),r=L.find(q=>q.id===x.dataset.id)||L.find(q=>!p.trucks.includes(q.id))||L[0];if(!r){x.focus();return toast("No truck is called "+v+". Pick one from the list.",true)}if(!p.trucks.includes(r.id))p.trucks.push(r.id)}
    $$("#tr_dvs .tr-rw").forEach(w=>{const a=w.querySelector(".tr-dn"),v=a.value.trim(),ph=w.querySelector(".tr-dp").value.trim();if(!v)return;const r=R().find(q=>q.kind==="crew"&&q.name.trim().toLowerCase()===v.toLowerCase()),o=a.dataset.i!=null?(ED.drivers||[])[+a.dataset.i]:null;p.drivers.push(o&&(o.name||resName(o.id))===v?{...o,name:v,phone:ph}:{...(r?{id:r.id}:{}),name:v,phone:ph})});
    if(ED.id)p.id=ED.id;if(!p.name)return toast("Give the trip a name",true);if(p.departure_date&&p.return_date&&p.return_date<p.departure_date)return toast("The return date is before the departure date",true);
    el.disabled=true;if(await act("save",p,ED.id?"Trip saved":"Trip created"))H.closeDrawer();else el.disabled=false},
  trpick:async el=>{const L=$$("#dxdw [data-pick]").filter(x=>x.checked).map(x=>x.dataset.pick);if(!L.length)return toast("Pick at least one job",true);el.disabled=true;
    for(const o of L)if(!await act("assign",{id:el.dataset.id,opp:o})){el.disabled=false;return}
    OPEN.add(el.dataset.id);H.closeDrawer();draw();toast(L.length+" job"+(L.length===1?"":"s")+" assigned")},
  trtogo:async el=>{const {id,opp}=el.dataset;document.getElementById("dxmenu")?.remove();const t=trip(id),j=J().find(x=>x.id===opp),c=cap(t),u=used(id)+n(j.volume);OPEN.add(id);if(await act("assign",{id,opp},"Job "+j.quote+" is on "+t.name)&&c&&u>c)toast(t.name+" is over its capacity: "+Math.round(u)+" of "+c+" cuft",true)},
  troff:async el=>{await act("unassign",{opp:el.dataset.opp},"Job taken off the trip")},
  trup:async el=>{const i=+el.dataset.i,L=jobsOf(el.dataset.id).map(j=>j.id);[L[i-1],L[i]]=[L[i],L[i-1]];await act("order",{id:el.dataset.id,opps:L})},
  trcf:el=>{ST.trcf=el.dataset.v;draw();const i=document.querySelector(".tr-cf");if(i)i.focus()}
});
Object.assign(CHG,{
  trconf:el=>act("confirm",{opp:el.dataset.opp,k:el.dataset.k,date:el.value},el.value?"Date confirmed":"Date cleared"),
  trcap:()=>{const c=$$("#tr_tks .tr-tk").reduce((a,x)=>a+n((R().find(r=>r.kind==="truck"&&r.name===x.value.trim())||{}).cap),0);if(c)$("#tr_cap").value=c},
  trdate:el=>{const h=$("#"+el.dataset.h),l=h.parentElement;h.outerHTML=hsel(el.dataset.h,h.value||(el.dataset.h==="tr_dh"?8:17),!!el.value)}
});
})();
