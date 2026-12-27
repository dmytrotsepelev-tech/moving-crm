/* Moving CRM — Calendars & Tasks module (owned by the "Calendars / rate overrides" chat).
   Loaded after index.html and sales.js.
   Left rail: Calendars and Tasks open as folders, like Smart Moving:
     Calendars ▸ Job calendar · Office calendar · Rate overrides
     Tasks     ▸ Open tasks · Completed tasks
   Rate overrides: per day and per tariff (Move Rates, Furniture Only, or All tariffs) an admin can
     · close the day for booking (salespeople cannot book a job on that date), or
     · set a special $/cu ft rate (the estimate uses it automatically for that date).
   Stored in crm_settings key "rate_overrides"; office events in "office_events". */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;

const TARIFFS=["Move Rates","Furniture Only"];
const ALL="All tariffs";
const isAdmin=()=>!!(typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin");
const RO=()=>Array.isArray(SET.rate_overrides)?SET.rate_overrides:[];
const OE=()=>Array.isArray(SET.office_events)?SET.office_events:[];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const isFurn=e=>{e=e||{};const t=e.tariff_id&&Array.isArray(SET.tariffs)?SET.tariffs.find(x=>x.id===e.tariff_id):null;return !!(e.furniture_only||(t&&/furniture only/i.test(t.name||"")))};
/* est = the estimate being priced; without it, the one open on the screen, then the saved one */
const oppTariff=(o,est)=>{o=o||{};const x=o.extra||{},live=typeof EST!=="undefined"&&EST&&typeof P!=="undefined"&&P&&P.opp===o?EST:null;return x.tariff||(isFurn(est||live||o.estimate)?"Furniture Only":"Move Rates")};
const forDay=(d,tf)=>RO().filter(r=>r.date===d&&(!tf||tf==="all"||r.tariff===ALL||r.tariff===tf));
const closedFor=(d,tf)=>forDay(d,tf).find(r=>r.type==="closed");
const rateFor=(d,tf)=>{const r=forDay(d,tf).filter(r=>r.type==="rate"&&num(r.rate)>0);return r.find(x=>x.tariff===tf)||r[0]};
async function saveKey(key,value){await api("setting_save",{key,value});SET[key]=value;if(BOOT&&BOOT.settings)BOOT.settings[key]=value}

/* ---------- CSS ---------- */
const css=document.createElement("style");
css.textContent=`
#rail .fold{position:relative}
#rail .fold>a::after{content:"▸";font-size:9px;opacity:.7;margin-top:-2px}
#rail .fold.open>a::after{content:"▾"}
#rail .sub{display:none;background:rgba(0,0,0,.18)}
#rail .fold.open .sub{display:block}
#rail .sub a{padding:7px 2px;text-align:center;font-size:9.5px;font-weight:600;gap:2px}
#rail .sub a svg{width:15px;height:15px}
@media(max-width:900px){#app #rail .sub a.on{background:#fff!important;color:#2d6cc0!important}}
.cx-tag{display:block;border-radius:4px;padding:2px 6px;font-size:11px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cx-closed{background:var(--bad);color:#fff}
.cx-rate{background:var(--info);color:#fff}
.cx-ev{background:var(--teal);color:#fff}
.cx-task{background:var(--orange);color:#fff}
.cj-w{display:inline-flex;margin-left:8px}
.day[data-d]{position:relative}.cj-hv{display:none;position:absolute;left:0;right:0;bottom:0;height:29px;background:var(--panel);z-index:2}.cj-hv button{flex:1;height:29px;border:1px solid #306eba;border-radius:3px;background:var(--panel);color:#306eba;font:inherit;font-size:13.33px;line-height:20px;text-transform:uppercase;cursor:pointer;padding:0}:root[data-ui="dark"] .cj-hv button{color:#5096eb}.cj-hv button+button{border-left:0}
@media(hover:hover) and (min-width:801px){.day:hover .cj-hv,.day:focus-within .cj-hv{display:flex}}
.cx-kv{display:flex;justify-content:space-between;gap:12px;padding:8px 0;border-bottom:1px solid var(--line);font-size:14px}.cx-sw{display:flex!important;flex-direction:row!important;justify-content:flex-start;align-items:center;gap:10px;margin:18px 0;font-size:14px}.cx-sw input{width:20px!important;height:20px!important}
#view .cx-rates tbody tr{height:53px}#view .cx-rates .ro-in{appearance:textfield;-moz-appearance:textfield;width:51px;height:23px!important;min-height:0!important;padding:0 4px!important;text-align:right;font-size:14px;line-height:21px;color:#306eba;border-radius:2px}:root[data-ui="dark"] #view .cx-rates .ro-in{color:#6ba8ef}
.ro-in::-webkit-inner-spin-button{appearance:none;margin:0}.cx-evb{cursor:pointer}
@media print{body:has(.cl-print) :is(#rail,#top,.ph,.subtabs,.cj-fl){display:none!important}}
.cx-legend{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:10px 0;font-size:12.5px}
.cx-legend span{display:inline-flex;align-items:center;gap:6px}
.cx-legend i{width:12px;height:12px;border-radius:3px;display:inline-block}
.cx-list td{vertical-align:middle}
.cl-sw{display:inline-flex;gap:4px;margin-right:8px}.cj-fl{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin-top:12px}.cj-fl label{min-width:220px;flex:0 1 320px}
`;
document.head.appendChild(css);

/* ---------- left rail: folders ---------- */
const FOLDERS={
  calendars:{label:"Calendars",icon:"cal",items:[["calendars","Job calendar","cal"],["officecal","Office calendar","clock"],["rates","Rate overrides","dollar"]]},
  tasks:{label:"Tasks",icon:"tasks",items:[["tasks","Open tasks","check"],["noanswer","Not answered","chat"],["nextstep","No next step","clock"],["missing","Missing details","search"],["pastdate","Past move date","calendar"],["doubles","Double leads","users"],["drafts","Unsent messages","chat"],["tasksdone","Completed","doc"]]},
  marketing:{label:"Marketing",icon:"mkt",items:[["marketing","Marketing report","chart"],["salesreport","Sales report","chart"],["affmap","Affiliates map","pin"],["directmail","Direct mail","mail"],["quoteform","Quote form","chart"],["textresults","Text results","chart"],["emailresults","Email results","chart"],["phonelines","Phone numbers","chart"],["audience","Email lists","users"],["mailchimp","Mailchimp","mail"]]},
  crewapp:{label:"Crew App",icon:"users",items:[["crewapp","Crew App","users"],["training","Training","doc"]]}
};
const ROUTE_FOLDER={calendars:"calendars",officecal:"calendars",rates:"calendars",tasks:"tasks",missing:"tasks",noanswer:"tasks",nextstep:"tasks",pastdate:"tasks",doubles:"tasks",drafts:"tasks",tasksdone:"tasks",marketing:"marketing",salesreport:"marketing",affmap:"marketing",directmail:"marketing",quoteform:"marketing",textresults:"marketing",emailresults:"marketing",phonelines:"marketing",audience:"marketing",mailchimp:"marketing",crewapp:"crewapp",training:"crewapp"};
function folderRail(){
  const rail=document.getElementById("rail"); if(!rail)return; const first=!rail.dataset.cx; rail.dataset.cx="1";
  Object.keys(FOLDERS).forEach(k=>{
    const a=rail.querySelector(`:scope > a[data-r="${k}"]`); if(!a)return; const f=FOLDERS[k];
    const w=document.createElement("div"); w.className="fold"; w.dataset.fold=k;
    w.innerHTML=`<a href="#" data-fold="${k}">${ic(f.icon)}<span>${f.label}</span></a><div class="sub">${f.items.map(i=>`<a href="#${i[0]}" data-r="${i[0]}">${ic(i[2])}<span>${i[1]}</span></a>`).join("")}</div>`;
    a.replaceWith(w);
  });
  if(!first){markRail();return}
  rail.addEventListener("click",e=>{const t=e.target.closest("a[data-fold]");if(!t)return;e.preventDefault();const w=t.parentElement,open=!w.classList.contains("open");
    w.classList.toggle("open",open);if(open){const cur=(location.hash||"").slice(1);if(ROUTE_FOLDER[cur]!==w.dataset.fold)go(FOLDERS[w.dataset.fold].items[0][0])}});
  markRail();
}
function markRail(){
  const r=(location.hash||"#home").slice(1);
  document.querySelectorAll("#rail .fold").forEach(w=>{const on=ROUTE_FOLDER[r]===w.dataset.fold;w.classList.toggle("open",on);w.firstElementChild.classList.toggle("on",on)});
}
const _shell=shell;
shell=function(){_shell.apply(this,arguments);folderRail()};
window.addEventListener("hashchange",()=>setTimeout(markRail,0));
window.cxFolderRail=folderRail;
if(document.getElementById("rail"))folderRail();

/* tabs, with the page's own buttons or totals at the right end of the tab row, as in Smart Moving */
const calTabs=(cur,right)=>subtabs("cxtab",cur,[["calendars","Job Calendar"],["officecal","Office Calendar"],["rates","Rate Overrides"]]).replace(/<\/div>$/,`<span class="tb-r">${right||""}</span></div>`);
const lsel=(act,k,opts,cur)=>`<select class="cj-f" data-chg="${act}" data-k="${k}" aria-label="${esc(opts[0][1])}">${opts.map(o=>`<option value="${esc(o[0])}" ${o[0]===cur?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`;
CHG.cjf=el=>{ST[el.dataset.k]=el.value;route()};
const viewSel=()=>`<select class="cj-f" data-chg="cjview" aria-label="View">${[["month","Summary"],["list","Job List"],["today","Go to Today"]].map(o=>`<option value="${o[0]}" ${(ST.calv||"month")===o[0]?"selected":""}>${o[1]}</option>`).join("")}</select>`;
CHG.cjview=el=>{if(el.value==="today")ST.cal=BOOT.today;else{ST.calv=el.value;ST.calday=null}route()};
ACT.cxtab=el=>go(el.dataset.t);
const taskTabs=cur=>subtabs("cxtab",cur,[["tasks","Open tasks"],["noanswer","Not answered"],["nextstep","No next step"],["missing","Missing details"],["pastdate","Past move date"],["doubles","Double leads"],["drafts","Unsent messages"],["tasksdone","Completed"]]);window.crmTaskTabs=taskTabs;

/* ---------- month grid helper ---------- */
function monthGrid(stKey,cellFn,act){
  const cur=ST[stKey]?pd(ST[stKey]):pd(BOOT.today); cur.setDate(1); ST[stKey]=iso(cur);
  const start=new Date(cur); start.setDate(1-start.getDay()); let cells="";
  const n=Math.ceil((cur.getDay()+new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate())/7)*7;
  for(let i=0;i<n;i++){const d=new Date(start);d.setDate(start.getDate()+i);const k=iso(d),inM=d.getMonth()===cur.getMonth(),c=cellFn(k,inM)||{};
    cells+=`<div class="day ${inM?"":"off"} ${k===BOOT.today?"today":""} ${c.cls||""}" data-act="${act}" data-d="${k}" tabindex="0" data-enter="${act}"><div class="cj-d"><span class="dn">${d.getDate()}</span>${d.getDate()===1?`<span class="cj-m">${d.toLocaleDateString("en-US",{month:"short"})}</span>`:""}<span class="dw">${d.toLocaleDateString("en-US",{weekday:"short"})}</span></div>${c.html||""}</div>`}
  return {cur,start,from:iso(start),to:addDays(iso(start),41),cells};
}
/* month arrows inside the page title, like Smart Moving's calendars */
const titleNav=(act,cur)=>`<span class="cj-nav"><button data-act="${act}" data-d="-1" aria-label="Previous month">‹</button><button data-act="${act}" data-d="1" aria-label="Next month">›</button></span>${cur.toLocaleDateString("en-US",{month:"long",year:"numeric"})}`;
const todayBtn=act=>`<button class="btn sm" data-act="${act}" data-d="0">Today</button>`;
const navBtns=act=>`<button class="btn sm" data-act="${act}" data-d="-1">‹</button><button class="btn sm" data-act="${act}" data-d="0">Today</button><button class="btn sm" data-act="${act}" data-d="1">›</button>`;
const monthNav=(stKey,el)=>{const d=+el.dataset.d,c=pd(ST[stKey]||BOOT.today);if(!d)ST[stKey]=BOOT.today;else{c.setDate(1);c.setMonth(c.getMonth()+d);ST[stKey]=iso(c)}route()};
const tagsFor=(k,tf,noClosed)=>forDay(k,tf).filter(r=>!noClosed||r.type!=="closed").map(r=>r.type==="closed"
  ?`<span class="cx-tag cx-closed" title="${esc(r.tariff)}${r.note?" · "+esc(r.note):""}">Closed · ${esc(r.tariff===ALL?"All":r.tariff)}</span>`
  :`<span class="cx-tag cx-rate" title="${esc(r.tariff)}${r.note?" · "+esc(r.note):""}">$${num(r.rate).toFixed(2)}/cuft · ${esc(r.tariff===ALL?"All":r.tariff)}</span>`).join("");

/* ---------- Job calendar: tabs on top + closed days marked ---------- */
const _jobCal=VIEWS.calendars;
const calSwitch=()=>`<span class="cl-sw" role="group" aria-label="View">${[["month","Month"],["list","List"]].map(x=>`<button class="btn sm ${(ST.calv||"month")===x[0]?"pri":""}" data-act="calview" data-v="${x[0]}" aria-pressed="${(ST.calv||"month")===x[0]}">${x[1]}</button>`).join("")}</span>`;
ACT.calview=el=>{ST.calv=el.dataset.v;route()};
/* Job List, like Smart Moving's: the jobs of the month or of one day, with the trucks and crew assigned to them */
let CL=[];
const jSel=(k,first,L)=>lsel("cjf",k,[["",first],...L.map(x=>[x,x])],ST[k]||"");
const jFilters=()=>jSel("cjb","All Branches",["San Diego"])+jSel("cjt","All Job Types",[...new Set(lines(SET.service_types||"").concat(ST.cjt||[]))])+jSel("cjd","All Distances",["Local","Intrastate","Interstate"])+viewSel();
async function calList(){
  await reboot(); const day=ST.calday,cur=pd(day||ST.cal||BOOT.today);let a=day,b=day;
  if(!day){cur.setDate(1);ST.cal=iso(cur);const last=new Date(cur);last.setMonth(last.getMonth()+1);last.setDate(0);a=iso(cur);b=iso(last)}
  CL=await api("calendar",{from:a,to:b}); if((location.hash||"").slice(1)!=="calendars"||ST.calv!=="list")return;
  $("#view").innerHTML=ph("Job Calendar",day?`<span class="cj-nav"><button data-act="caldaynav" data-d="-1" aria-label="Previous day">‹</button><button data-act="caldaynav" data-d="1" aria-label="Next day">›</button></span>${esc(fdate(day))}`:titleNav("calnav",cur),jFilters())+calTabs("calendars",(day?`<a href="#" data-act="calday" data-d="">Whole month</a>`:"")+`<button class="btn" data-act="calprint">Print</button>`)
   +`<div class="cj-fl cl-print"><label>Show<select data-chg="calf" data-k="st"><option value="job">Booked and done</option><option value="need">Upcoming without a truck or crew</option><option value="all">Everything, also not booked</option></select></label><label>Find<input type="search" data-calq placeholder="Customer, job number, crew or truck" value="${esc(ST.calq||"")}"></label></div><div id="cl_b"></div>`;
  const s=$('[data-chg="calf"]');s.value=ST.calst||"job";$("[data-calq]").addEventListener("input",e=>{ST.calq=e.target.value;calRows()});calRows()}
CHG.calf=el=>{ST.calst=el.value;calRows()};
ACT.calday=el=>{ST.calday=el.dataset.d||null;ST.calv="list";route()};
ACT.caldaynav=el=>{ST.calday=addDays(ST.calday||BOOT.today,+el.dataset.d);ST.cal=ST.calday;route()};
ACT.calprint=()=>window.print();
const names=s=>String(s||"").split(",").map(x=>x.trim()).filter(Boolean),need=j=>j.status==="booked"&&j.service_date>=BOOT.today&&(!names(j.truck_names).length||!names(j.crew_names).length);
function calRows(){const b=$("#cl_b");if(!b)return;const f=ST.calst||"job",q=String(ST.calq||"").trim().toLowerCase();
  const L=CL.filter(j=>(!ST.cjt||j.service_type===ST.cjt)&&(!ST.cjd||(j.move_type||"Local")===ST.cjd)&&(f==="all"||(f==="need"?need(j):j.status!=="opportunity"))&&(!q||[j.customer_name,j.quote_number,j.crew_names,j.truck_names].join(" ").toLowerCase().includes(q)));
  const res=j=>{const t=names(j.truck_names),c=names(j.crew_names),miss=[!t.length&&"truck",!c.length&&"crew"].filter(Boolean);return [t.map(esc).join(", "),c.map(esc).join(", ")].filter(Boolean).join("<br>")+(miss.length?(need(j)?`<div style="color:var(--bad)">No ${miss.join(" or ")}</div>`:t.length||c.length?"":'<span class="mut">--</span>'):"")},ST_={opportunity:"Not booked",booked:"Booked",completed:"Completed",closed:"Closed"};
  b.innerHTML=`<p class="mut sml" style="margin:10px 0">${L.length} ${L.length===1?"job":"jobs"}</p><div class="tw cx-list"><table><thead><tr><th>Date</th><th>Job</th><th>Customer</th><th>Arrival</th><th>From and to</th><th>Size</th><th>Trucks / Crew</th><th>Status</th></tr></thead><tbody>${L.map(j=>`<tr><td class="nw"><a href="#" data-act="day" data-d="${esc(j.service_date)}">${pd(j.service_date).toLocaleDateString("en-US",{weekday:"short",month:"numeric",day:"numeric"})}</a></td><td><a href="#" data-act="open" data-id="${esc(j.id)}">${esc(j.quote_number)}</a></td><td>${esc(j.customer_name||"")}</td><td class="nw">${esc(j.window||"")}</td><td>${esc([j.origin_city,j.dest_city].filter(Boolean).join(" → "))}</td><td>${esc(j.move_size||"")}${num(j.volume)?`<div class="mut sml">${Math.round(num(j.volume)).toLocaleString()} cu ft</div>`:""}</td><td>${res(j)}</td><td>${ST_[j.status]||esc(j.status)}</td></tr>`).join("")||'<tr><td colspan="8" class="mut" style="padding:18px">No jobs here.</td></tr>'}</tbody></table></div>`}
let PCT={},PCTv=0;
/* fills the percent of each day once the board is read; the page does not wait for it */
async function fillPct(from,to,put){const v=++PCTv;if(!window.crmDayPct)return;try{const o=await window.crmDayPct(from,to);if(v!==PCTv)return;PCT=o;Object.entries(o).forEach(([k,m])=>put(k,m))}catch(_){}}
const warnIco=L=>`<span class="cj-w" title="${esc("Blocked for booking: "+L.map(r=>(r.tariff===ALL?"all tariffs":r.tariff)+(r.note?", "+r.note:"")).join("; "))}" aria-label="Blocked for booking"><svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#e37f46"/><path d="M12 6v7.5M12 16.6v1.4" stroke="#fff" stroke-width="2.6"/></svg></span>`;
VIEWS.calendars=async()=>{
  if(ST.calv==="list")return calList();
  await _jobCal(); const v=$("#view"); if(!v||!v.querySelector(".cal-j"))return;
  const ph1=v.querySelector(".ph"); if(ph1){const tot=v.querySelector(".cj-tot");ph1.insertAdjacentHTML("afterend",calTabs("calendars",tot?`<span class="cj-tot">${tot.innerHTML}</span>`:""));if(tot)tot.remove();ph1.insertAdjacentHTML("beforeend",viewSel())}
  const cells=[...v.querySelectorAll(".cal-j .day[data-d]")];
  cells.forEach(c=>{const k=c.dataset.d,cl=forDay(k,"all").filter(r=>r.type==="closed"),top=c.firstElementChild;c.dataset.act="cjday";c.dataset.enter="cjday";
    if(cl.length){const dw=top.querySelector(".dw");dw.insertAdjacentHTML("beforebegin",warnIco(cl))}
    const t=tagsFor(k,"all",1);if(t)top.insertAdjacentHTML("afterend",t);
    c.insertAdjacentHTML("beforeend",`<div class="cj-hv"><button data-act="calday" data-d="${k}">List</button><button data-act="cjday" data-d="${k}">Availability</button></div>`)});
  if(cells.length)fillPct(cells[0].dataset.d,cells[cells.length-1].dataset.d,(k,m)=>{const b=v.querySelector(`.cal-j .day[data-d="${k}"] .cj-b`);if(!b)return;const i=b.querySelector("i");i.style.width=Math.min(100,m.pct)+"%";b.querySelector(".mut").textContent=m.pct+"%";b.title=`${+m.hrs.toFixed(2)} of ${m.cap} hours booked`});
};
/* one day: how full it is, who is free, block it for booking, or open it on the board */
ACT.cjday=el=>{const k=el.dataset.d,m=PCT[k],cl=forDay(k,ALL).find(r=>r.type==="closed"&&r.tariff===ALL),part=forDay(k,"all").filter(r=>r.type==="closed"&&r.tariff!==ALL),kv=(a,b)=>`<div class="cx-kv"><span>${a}</span><b>${b}</b></div>`;
  modal(`<h2>${esc(fdate(k))}</h2>${m?kv("Booked",m.pct+"%")+kv("Hours",`${+m.hrs.toFixed(2)} of ${m.cap}`)+kv("Jobs",`${m.bk}${m.un?` (${m.un} unscheduled)`:""}`)+(k>=BOOT.today?[["Trucks",m.truck],["Drivers",m.dr],["Crew foremen",m.fm],["Crew members",m.mb]].map(x=>kv(x[0]+" free",`${x[1][0]} of ${x[1][1]}`)).join(""):""):'<p class="mut">The board of this day is still loading.</p>'}
   <label class="cx-sw"><input type="checkbox" data-chg="cjblock" data-d="${k}" ${cl?"checked":""} ${isAdmin()&&k>=BOOT.today?"":"disabled"}> Block this day for booking</label>
   <p class="mut sml">${part.length?`Also closed for ${esc(part.map(r=>r.tariff).join(", "))}. `:""}Salespeople cannot book a job on a blocked day. Jobs already booked stay.${isAdmin()?"":" Only an admin can change this."}</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="day" data-d="${k}">View Details</button></div>`)};
CHG.cjblock=async el=>{const k=el.dataset.d,on=el.checked;el.disabled=true;
  const rest=RO().filter(r=>!(r.date===k&&r.type==="closed"&&r.tariff===ALL));
  try{await saveKey("rate_overrides",on?rest.concat([{id:uid(),date:k,tariff:ALL,type:"closed",rate:null,note:"",by:BOOT.me.name||"",at:new Date().toISOString()}]):rest);closeModal();toast(fdate(k)+(on?" is blocked for booking":" is open for booking"));route()}catch(e){el.checked=!on;el.disabled=false;fail(e)}};

/* ---------- Rate overrides ---------- */
ST.rtf=ST.rtf||"all";
VIEWS.rates=async()=>{
  await reboot(true); const tf=ST.rtf, adm=isAdmin();
  const cur=ST.rcal?pd(ST.rcal):pd(BOOT.today); cur.setDate(1); ST.rcal=iso(cur); const g={cur};
  const n=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate(), days=[...Array(n)].map((_,i)=>addDays(iso(cur),i)), nth=x=>x+(x%100>10&&x%100<14?"th":["th","st","nd","rd"][x%10]||"th");
  const rows=days.map(k=>{const d=pd(k),tfx=tf==="all"?ALL:tf;const L=forDay(k,tf),rt=L.filter(r=>r.type!=="closed"),cl=L.find(r=>r.type==="closed");if(ST.rshow==="ov"&&!L.length)return "";
    return `<tr class="row" data-act="rday" data-d="${k}" tabindex="0" data-enter="rday"><td><b>${nth(d.getDate())} - ${d.toLocaleDateString("en-US",{weekday:"long"})}</b>${k===BOOT.today?' <span class="mut sml">Today</span>':""}</td><td><span class="cx-bk" data-pk="${k}"><i><u style="width:0"></u></i><b>--</b></span></td><td class="r">${adm?`${rt.filter(r=>r.tariff!==tfx).map(r=>`<span class="ro-v mut" title="${esc(r.tariff)}">${esc(r.tariff)}: ${num(r.rate).toFixed(2)}</span> `).join("")}<input class="ro-in" type="number" step="0.01" min="0" data-act="ronop" data-chg="rcell" data-d="${k}" data-tf="${esc(tfx)}" value="${(x=>x?num(x.rate).toFixed(2):"")(rt.find(r=>r.tariff===tfx))}" placeholder="${num(SET.tariff.rate_small).toFixed(2)}" aria-label="Rate on ${k}, ${esc(tfx)}">`:rt.length?rt.map(r=>`<span class="ro-v" title="${esc(r.tariff)}${r.note?" · "+esc(r.note):""}">${num(r.rate).toFixed(2)}</span>`).join(" "):'<span class="ro-v mut">--</span>'}</td><td class="r">${cl?`<span class="cx-tag cx-closed" title="${esc(cl.tariff)}${cl.note?" · "+esc(cl.note):""}">Closed</span>`:"Open"}</td></tr>`}).join("");
  const up=RO().filter(r=>r.date>=BOOT.today&&(tf==="all"||r.tariff===ALL||r.tariff===tf)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  $("#view").innerHTML=ph("Rate Overrides",titleNav("rnav",g.cur),lsel("rtf","rtf",[["all","All Tariffs"],...TARIFFS.map(t=>[t,t])],tf)+lsel("rshow","rshow",[["","Show All"],["ov","Days With Overrides"],["today","Go to Today"]],ST.rshow||""))
   +calTabs("rates")
   +`<div class="tw cx-rates"><table><thead><tr><th>Date</th><th>Booking %</th><th class="r">Rate ($ / Cu Ft)</th><th class="r">Booking</th></tr></thead><tbody>${rows}</tbody></table></div>`
   +`<div class="cx-legend"><span><i class="cx-closed"></i>Closed: salespeople cannot book a job on this date</span><span><i class="cx-rate"></i>Special rate: the estimate uses this $/cu ft on this date</span>${adm?`<span class="mut">Click a day to add or remove an override.</span>`:`<span class="mut">Only an admin can change overrides.</span>`}</div>`
   +`<h2 style="margin:18px 0 8px">Upcoming overrides</h2><div class="tw cx-list"><table><thead><tr><th>Date</th><th>Tariff</th><th>Override</th><th>Note</th><th>Set by</th><th></th></tr></thead><tbody>${up.map(r=>`<tr><td class="nw">${fdate(r.date)}</td><td>${esc(r.tariff)}</td><td>${r.type==="closed"?'<span class="cx-tag cx-closed" style="display:inline-block">Closed for booking</span>':`<span class="cx-tag cx-rate" style="display:inline-block">$${num(r.rate).toFixed(2)} / cu ft</span>`}</td><td>${esc(r.note||"")}</td><td class="mut sml">${esc(r.by||"")}</td><td>${adm?`<button class="btn sm bad" data-act="rdel" data-id="${esc(r.id)}">Remove</button>`:""}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No overrides coming up.</td></tr>'}</tbody></table></div>`;
  fillPct(days[0],days[n-1],(k,m)=>{const b=document.querySelector(`[data-pk="${k}"]`);if(!b)return;b.querySelector("u").style.width=Math.min(100,m.pct)+"%";b.querySelector("b").textContent=m.pct+"%"});
};
ACT.ronop=()=>{};
/* a rate typed in the list: a number sets the special rate of that day, empty takes it off */
CHG.rcell=async el=>{const k=el.dataset.d,tf=el.dataset.tf,v=el.value.trim(),rate=num(v),old=RO().find(r=>r.date===k&&r.tariff===tf&&r.type==="rate");
  if(v!==""&&!(rate>0)){el.value=old?num(old.rate).toFixed(2):"";return toast("Enter the $ per cu ft rate",true)}
  const rest=RO().filter(r=>r!==old);el.disabled=true;
  try{await saveKey("rate_overrides",v===""?rest:rest.concat([{id:uid(),date:k,tariff:tf,type:"rate",rate,note:(old||{}).note||"",by:BOOT.me.name||"",at:new Date().toISOString()}]));toast(v===""?"Special rate removed":`$${rate.toFixed(2)} per cu ft on ${fdate(k)}, ${tf}`);route()}catch(e){el.disabled=false;el.value=old?num(old.rate).toFixed(2):"";fail(e)}};
CHG.rshow=el=>{if(el.value==="today")ST.rcal=BOOT.today;else ST.rshow=el.value;route()};
CHG.rtf=el=>{ST.rtf=el.value;route()};
ACT.rnav=el=>monthNav("rcal",el);
ACT.rday=el=>{
  const k=el.dataset.d, list=forDay(k,"all"), adm=isAdmin();
  modal(`<h2>Rate overrides · ${fdate(k)}</h2>
   ${list.length?`<div class="tw" style="box-shadow:none;margin:8px 0"><table><tbody>${list.map(r=>`<tr><td>${esc(r.tariff)}</td><td>${r.type==="closed"?"Closed for booking":"$"+num(r.rate).toFixed(2)+" / cu ft"}</td><td class="mut sml">${esc(r.note||"")}</td><td>${adm?`<button class="btn sm bad" data-act="rdel" data-id="${esc(r.id)}">Remove</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:`<p class="mut">No overrides on this day.</p>`}
   ${adm?`<h3 style="margin:14px 0 8px">Add an override</h3><div class="grid">
     <label>Tariff<select id="ro_tf">${[ALL,...TARIFFS].map(t=>`<option ${t===(ST.rtf!=="all"?ST.rtf:ALL)?"selected":""}>${esc(t)}</option>`).join("")}</select></label>
     <div class="w2 ro-pick"><button type="button" class="ro-opt" data-act="ropick" data-v="closed"><b>🚫 Close this day</b><span>Salespeople cannot book any job on this date</span></button><button type="button" class="ro-opt on" data-act="ropick" data-v="rate"><b>$ Change the price</b><span>Use a special $ per cu ft on this date</span></button><select id="ro_type" hidden><option value="rate">rate</option><option value="closed">closed</option></select></div>
     <label id="ro_rate_w">Rate $ / cu ft<input id="ro_rate" type="number" step="0.01" min="0" placeholder="${SET.tariff.rate_small}"></label>
     ${fld("Note (shown to salespeople)","ro_note","","text","w2",'placeholder="e.g. fully booked, holiday, trucks in the shop"')}
     ${fld("Repeat until (optional)","ro_until","","date")}</div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="radd" data-d="${k}">Save override</button></div>`
   :`<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`}`);
};
CHG.rotype=el=>{const w=$("#ro_rate_w");if(w)w.style.display=el.value==="rate"?"":"none"};
ACT.ropick=el=>{document.querySelectorAll(".ro-opt").forEach(b=>b.classList.toggle("on",b===el));const t=$("#ro_type");t.value=el.dataset.v;CHG.rotype(t);if(el.dataset.v==="rate"){const r=$("#ro_rate");r&&r.focus()}};
(()=>{const st=document.createElement("style");st.textContent=".ro-pick{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:10px}@media(max-width:700px){.ro-pick{grid-column:1/-1}}.ro-opt{display:flex;flex-direction:column;gap:4px;text-align:left;padding:14px;border:2px solid var(--line);border-radius:10px;background:var(--panel);color:var(--text);cursor:pointer;font:inherit}.ro-opt b{font-size:15px}.ro-opt span{font-size:12px;color:var(--muted)}.ro-opt:hover{border-color:var(--link)}.ro-opt.on{border-color:#1f9d55;background:rgba(31,157,85,.10)}.ro-opt.on[data-v=closed]{border-color:#d64545;background:rgba(214,69,69,.10)}.cal .cx-shut{cursor:pointer}";document.head.appendChild(st)})();
ACT.radd=async el=>{
  const k=el.dataset.d,type=$("#ro_type").value,tariff=$("#ro_tf").value,rate=num($("#ro_rate").value),note=$("#ro_note").value.trim(),until=$("#ro_until").value;
  if(type==="rate"&&!(rate>0))return toast("Enter the $ per cu ft rate",true);
  if(until&&until<k)return toast("The repeat date is before this day",true);
  const days=[];for(let d=k;d<=(until||k)&&days.length<366;d=addDays(d,1))days.push(d);
  const keep=RO().filter(r=>!(days.includes(r.date)&&r.tariff===tariff&&r.type===type));
  const add=days.map(d=>({id:uid(),date:d,tariff,type,rate:type==="rate"?rate:null,note,by:BOOT.me.name||"",at:new Date().toISOString()}));
  try{await saveKey("rate_overrides",keep.concat(add).filter(r=>r.date>=addDays(BOOT.today,-60)));closeModal();toast(days.length>1?days.length+" days saved":"Override saved");route()}catch(e){fail(e)}
};
ACT.rdel=async el=>{try{await saveKey("rate_overrides",RO().filter(r=>r.id!==el.dataset.id));closeModal();toast("Override removed");route()}catch(e){fail(e)}};

/* ---------- Office calendar: office events + follow-up tasks + overrides ---------- */
/* movers and trucks with a day off (daysoff.js) */
const offTag=k=>{if(!window.crmDaysOff||ST.ocu||ST.oct)return "";const n=Object.values(window.crmDaysOff(k)).map(x=>x.name).sort();return n.length?`<span class="cx-tag" title="${esc("Off: "+n.join(", "))}">Off: ${esc(n.slice(0,2).join(", "))}${n.length>2?" +"+(n.length-2):""}</span>`:""};
/* minutes since midnight of an event's start: the time field, or an older hand-typed "10:00 AM" */
const evMin=e=>{let m=String(e.start||"").match(/^(\d\d):(\d\d)$/);if(m)return +m[1]*60+ +m[2];m=String(e.time||"").match(/(\d{1,2})(?::(\d\d))?\s*(am|pm)?/i);return m?(+m[1]%12+(/pm/i.test(m[3]||"")?12:0))*60+ +(m[2]||0):-1};
const evT=m=>{const h=Math.floor(m/60)%24;return (h%12||12)+(m%60?":"+String(m%60).padStart(2,"0"):"")+(h>=12?"pm":"am")};
const evTime=e=>{const a=evMin(e);return a<0?(e.time||""):evT(a)+(num(e.dur)?" - "+evT(a+num(e.dur)):"")};
const byTime=(a,b)=>evMin(a)-evMin(b);
const DATED=t=>/^(Survey: |Box delivery)/.test(t.body||"");
VIEWS.officecal=async()=>{
  await reboot(true); let tasks=[]; try{tasks=await api("tasks",{all:true})}catch(_){}
  const users=[...new Set(tasks.map(t=>t.sales_rep).concat(OE().map(e=>e.who)).filter(Boolean))].sort(),okU=u=>!ST.ocu||u===ST.ocu; (BOOT.users||[]).forEach(u=>{const n=typeof u==="string"?u:u.name;if(n&&!users.includes(n))users.push(n)});users.sort(); tasks=tasks.filter(t=>okU(t.sales_rep)&&ST.oct!=="ev");
  const tby={}; tasks.forEach(t=>{if(t.due_at)(tby[t.due_at]=tby[t.due_at]||[]).push(t)});
  const g=monthGrid("ocal",k=>{const ev=OE().filter(e=>e.date===k&&okU(e.who)&&ST.oct!=="task").sort(byTime),ts=tby[k]||[],open=ts.filter(t=>!t.done);
    return {cls:closedFor(k,ALL)?"cx-shut":"",html:ev.map(e=>`<span class="cx-tag cx-ev cx-evb" data-act="oedit" data-id="${esc(e.id)}" title="${esc([evTime(e),e.title,e.who,e.note].filter(Boolean).join(" · "))}">${esc(evTime(e))} ${esc(e.title)}</span>`).join("")
      +open.filter(DATED).map(t=>`<span class="cx-tag cx-ev" title="${esc(t.body)}">${esc(t.customer_name||"")} · ${esc(t.body)}</span>`).join("") /* surveys and box deliveries (jobdates.js) by name */
      +(open.filter(t=>!DATED(t)).length?`<span class="cx-tag cx-task">${open.filter(t=>!DATED(t)).length} open task${open.filter(t=>!DATED(t)).length===1?"":"s"}</span>`:"")+(ts.length-open.length?`<span class="mut">${ts.length-open.length} done</span>`:"")+offTag(k)+tagsFor(k,"all")}},"oday");
  $("#view").innerHTML=ph("Office Calendar",titleNav("onav",g.cur),"")+calTabs("officecal",lsel("cjf","ocu",[["","Any User"],...users.map(u=>[u,u])],ST.ocu||"")+lsel("cjf","oct",[["","Any Type"],["ev","Office Events"],["task","Tasks"]],ST.oct||"")+lsel("cjf","ocb",[["","Any Branch"],["San Diego","San Diego"]],ST.ocb||"")+(isAdmin()?`<button class="btn cx-add" data-act="oedit" data-d="${esc(BOOT.today)}">+ Add Event</button>`:""))
   +`<div class="cal">${g.cells}</div>`
   +`<div class="cx-legend"><span><i class="cx-ev"></i>Office event, survey or box delivery</span><span><i class="cx-task"></i>Follow-up tasks due</span><span><i class="cx-closed"></i>Closed for booking</span><span class="mut">Click a day to see it${isAdmin()?" or add an event":""}.</span></div>`;
  VIEWS.officecal._tby=tby;
};
/* a survey opens on its own form, on the job */
ACT.osurvey=async el=>{closeModal();const id=el.dataset.id;await openOpp(id,"sales");await new Promise(r=>setTimeout(r,250)); /* the page change closes open windows first */
  if(typeof P!=="undefined"&&P&&P.opp&&String(P.opp.id)===id)ACT.sxsurveyform()};
ACT.onav=el=>monthNav("ocal",el);
ACT.oday=el=>{
  const k=el.dataset.d, okU=u=>!ST.ocu||u===ST.ocu, ev=ST.oct==="task"?[]:OE().filter(e=>e.date===k&&okU(e.who)).sort(byTime), ts=(VIEWS.officecal._tby||{})[k]||[], adm=isAdmin();
  modal(`<h2>${fdate(k)}</h2>
   <h3 style="margin:10px 0 6px">Office events</h3>${ev.length?ev.map(e=>`<div class="line" style="display:flex;gap:8px;align-items:center;padding:4px 0"><span class="cx-tag cx-ev" style="display:inline-block">${esc(evTime(e)||"All day")}</span><b>${esc(e.title)}</b><span class="mut sml" style="flex:1">${esc(e.note||"")}${e.who?" · "+esc(e.who):""}</span>${adm?`<button class="btn sm" data-act="oedit" data-id="${esc(e.id)}">Edit</button>`:""}</div>`).join(""):'<p class="mut sml">None.</p>'}
   <h3 style="margin:12px 0 6px">Tasks due</h3>${ts.length?ts.map(t=>`<div class="line" style="padding:4px 0;${t.done?"opacity:.6":""}"><a href="#" data-act="open" data-id="${t.opp_id}">${who(t)}</a> · ${esc(t.body||"")}${t.sales_rep?` <span class="mut sml">(${esc(t.sales_rep)})</span>`:""}${t.done?" ✓":""}${/^survey/i.test(t.body||"")&&!t.done&&ACT.sxsurveyform?` <a href="#" data-act="osurvey" data-id="${esc(t.opp_id)}">Open survey</a>`:""}</div>`).join(""):'<p class="mut sml">None.</p>'}
   ${forDay(k,"all").length?`<h3 style="margin:12px 0 6px">Rate overrides</h3><div class="chips">${tagsFor(k,"all")}</div>`:""}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button>${adm?`<button class="btn pri" data-act="oedit" data-d="${k}">Add Event</button>`:""}</div>`,true);
};
const DURS=[30,60,90,120,150,180,240,300,360,420,480,540,600,660,720],durT=m=>m<60?m+" minutes":+(m/60).toFixed(1)+" hour"+(m===60?"":"s");
ACT.oedit=el=>{const e=OE().find(x=>x.id===el.dataset.id)||{date:el.dataset.d||BOOT.today,start:"09:00",dur:60,who:BOOT.me.name||""},adm=isAdmin(),m=evMin(e),st=m<0?"":String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0"),dur=num(e.dur);
  if(!adm)return ACT.oday({dataset:{d:e.date}});
  const who=[...new Set([...(BOOT.users||[]).map(u=>typeof u==="string"?u:u.name),e.who].filter(Boolean))].sort();
  modal(`<h2>${e.id?"Edit Event":"Add Event"}</h2><div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px"><label style="grid-column:1/-1">Title *<input id="oe_title" value="${esc(e.title||"")}"></label>
    <label>Target User<select id="oe_who"><option value="">Everyone</option>${who.map(u=>`<option ${u===e.who?"selected":""}>${esc(u)}</option>`).join("")}</select></label><label>Date *<input id="oe_date" type="date" value="${esc(e.date)}"></label>
    <label>Start Time<input id="oe_time" type="time" value="${st}"></label><label>Duration<select id="oe_dur">${dur?"":'<option value="">Not set</option>'}${DURS.map(d=>`<option value="${d}" ${d===dur?"selected":""}>${durT(d)}</option>`).join("")}</select></label>
    <label style="grid-column:1/-1">Notes<textarea id="oe_note" rows="3">${esc(e.note||"")}</textarea></label></div>
    <div style="display:flex;gap:8px;margin-top:14px">${e.id?`<button class="btn bad" data-act="odelask" data-id="${esc(e.id)}">Delete</button>`:""}<span style="flex:1"></span><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="oadd" data-id="${esc(e.id||"")}">${e.id?"Save":"Create"}</button></div>`)};
ACT.oadd=async el=>{const g=id=>$("#"+id).value.trim(),title=g("oe_title"),date=g("oe_date");if(!title)return toast("Title is required",true);if(!date)return toast("Date is required",true);
  const old=OE().find(x=>x.id===el.dataset.id),e={...(old||{id:uid(),by:BOOT.me.name||""}),date,title,start:g("oe_time"),time:"",dur:num(g("oe_dur"))||null,who:g("oe_who"),note:g("oe_note")};
  if(e.start)e.time=evT(evMin(e));el.disabled=true;
  try{await saveKey("office_events",OE().filter(x=>x!==old).concat([e]).filter(x=>x.date>=addDays(BOOT.today,-120)));closeModal();toast(old?"Event saved":"Event created");route()}catch(err){el.disabled=false;fail(err)}};
ACT.odelask=el=>{const e=OE().find(x=>x.id===el.dataset.id);if(!e)return;modal(`<h2>Delete event?</h2><p>${esc(e.title)} on ${esc(fdate(e.date))} is removed from the Office Calendar.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="odel" data-id="${esc(e.id)}">Delete</button></div>`)};
ACT.odel=async el=>{try{await saveKey("office_events",OE().filter(e=>e.id!==el.dataset.id));closeModal();toast("Event deleted");route()}catch(e){fail(e)}};

/* ---------- Tasks folder ---------- */
const _tasks=VIEWS.tasks;
VIEWS.tasks=async()=>{await _tasks();const p=$("#view .ph");if(p)p.insertAdjacentHTML("afterend",taskTabs("tasks"))};
VIEWS.tasksdone=async()=>{
  await reboot(); const d=(await api("tasks",{all:true})).filter(t=>t.done).sort((a,b)=>(b.due_at||"")<(a.due_at||"")?-1:1).slice(0,200);
  $("#view").innerHTML=ph("Tasks","Completed tasks")+taskTabs("tasksdone")+`<div class="tw"><table><thead><tr><th>Due</th><th>Task</th><th>Customer</th><th>Phone</th><th>Assigned to</th></tr></thead><tbody>${d.map(x=>`<tr class="row" data-act="open" data-id="${x.opp_id}"><td class="nw">${sdate(x.due_at)}</td><td>${esc(x.task_type?x.task_type[0].toUpperCase()+x.task_type.slice(1)+": ":"")}${esc(x.body||"")}</td><td>${who(x)}</td><td class="nw">${esc(x.phone||"")}</td><td>${esc(x.sales_rep||"")}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">No completed tasks yet.</td></tr>'}</tbody></table></div>`;
};

/* ---------- Booking guard: a closed day cannot be booked by salespeople ---------- */
function blockedMsg(o){
  if(!o||!o.service_date)return null; const tf=oppTariff(o), r=closedFor(o.service_date,tf); if(!r)return null;
  return {r,tf};
}
function showBlocked(b,o){
  modal(`<h2>This date is closed for booking</h2><div class="banner bad" style="margin:10px 0">${fdate(o.service_date)} is closed for <b>${esc(b.tf)}</b>${b.r.tariff===ALL?" (all tariffs)":""}.${b.r.note?" Reason: "+esc(b.r.note):""}</div><p>Pick another move date with the customer${isAdmin()?", or remove the override under Calendars → Rate overrides":", or ask the owner"}.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px">${isAdmin()?`<button class="btn" data-act="cxbookanyway">Book anyway (admin)</button>`:""}<button class="btn pri" data-act="closemodal">OK</button></div>`);
}
/* New Opportunity: say it at once when the chosen move date is blocked */
if(CHG.wzdate){const wz=CHG.wzdate;CHG.wzdate=function(el){const r=wz.apply(this,arguments),c=forDay(el.value,"all").find(x=>x.type==="closed");if(c)toast(fdate(el.value)+" is blocked for booking"+(c.tariff===ALL?"":" ("+c.tariff+")")+(c.note?": "+c.note:""),true);return r}}
let override=false;
["book","bookyes"].forEach(name=>{const orig=ACT[name];if(!orig)return;
  ACT[name]=function(el,e){
    const target=name==="bookyes"?"booked":(el&&el.dataset&&el.dataset.s);
    const o=typeof P!=="undefined"&&P?P.opp:null;
    if(target==="booked"&&!override){const b=blockedMsg(o);if(b){showBlocked(b,o);ACT._cxlast=[orig,el,e];return}}
    override=false; return orig.apply(this,arguments);
  }});
ACT.cxbookanyway=()=>{const l=ACT._cxlast;closeModal();if(!l)return;override=true;l[0](l[1],l[2])};

/* ---------- Special rates feed the estimate automatically ---------- */
if(typeof calcEstimate==="function"){
  const _calc=calcEstimate;
  calcEstimate=function(est,opp,S){
    est=est||{};const o=opp||{};
    if((est.method||"guaranteed")==="guaranteed"&&!num(est.rate_override)&&o.service_date){
      const r=rateFor(o.service_date,oppTariff(o,est));
      if(r){const res=_calc.call(this,Object.assign({},est,{rate_override:num(r.rate)}),opp,S);
        if(res&&Array.isArray(res.warnings))res.warnings.push("Special rate on "+sdate(o.service_date)+": $"+num(r.rate).toFixed(2)+" / cu ft (Calendars → Rate overrides).");
        return res}
    }
    return _calc.apply(this,arguments);
  };
}
if(document.getElementById("view")&&typeof route==="function"&&ROUTE_FOLDER[(location.hash||"").slice(1)])route();
})();
