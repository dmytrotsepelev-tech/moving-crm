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
.day.cx-shut{background:repeating-linear-gradient(135deg,transparent 0 8px,rgba(201,57,47,.08) 8px 16px)}
.cx-legend{display:flex;gap:14px;flex-wrap:wrap;align-items:center;margin:10px 0;font-size:12.5px}
.cx-legend span{display:inline-flex;align-items:center;gap:6px}
.cx-legend i{width:12px;height:12px;border-radius:3px;display:inline-block}
.cx-list td{vertical-align:middle}
.cl-sw{display:inline-flex;gap:4px;margin-right:8px}.cl-f{display:flex;flex-wrap:wrap;gap:12px;align-items:end;margin-top:12px}.cl-f label{min-width:220px;flex:0 1 320px}
`;
document.head.appendChild(css);

/* ---------- left rail: folders ---------- */
const FOLDERS={
  calendars:{label:"Calendars",icon:"cal",items:[["calendars","Job calendar","cal"],["officecal","Office calendar","clock"],["rates","Rate overrides","dollar"]]},
  tasks:{label:"Tasks",icon:"tasks",items:[["tasks","Open tasks","check"],["noanswer","Not answered","chat"],["nextstep","No next step","clock"],["missing","Missing details","search"],["pastdate","Past move date","calendar"],["doubles","Double leads","users"],["tasksdone","Completed","doc"]]},
  marketing:{label:"Marketing",icon:"mkt",items:[["marketing","Marketing report","chart"],["salesreport","Sales report","chart"],["affmap","Affiliates map","pin"],["directmail","Direct mail","mail"],["quoteform","Quote form","chart"],["textresults","Text results","chart"],["emailresults","Email results","chart"],["phonelines","Phone numbers","chart"],["audience","Email lists","users"],["mailchimp","Mailchimp","mail"]]},
  crewapp:{label:"Crew App",icon:"users",items:[["crewapp","Crew App","users"],["training","Training","doc"]]}
};
const ROUTE_FOLDER={calendars:"calendars",officecal:"calendars",rates:"calendars",tasks:"tasks",missing:"tasks",noanswer:"tasks",nextstep:"tasks",pastdate:"tasks",doubles:"tasks",tasksdone:"tasks",marketing:"marketing",salesreport:"marketing",affmap:"marketing",directmail:"marketing",quoteform:"marketing",textresults:"marketing",emailresults:"marketing",phonelines:"marketing",audience:"marketing",mailchimp:"marketing",crewapp:"crewapp",training:"crewapp"};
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
CHG.cjview=el=>{if(el.value==="today")ST.cal=BOOT.today;else ST.calv=el.value;route()};
ACT.cxtab=el=>go(el.dataset.t);
const taskTabs=cur=>subtabs("cxtab",cur,[["tasks","Open tasks"],["noanswer","Not answered"],["nextstep","No next step"],["missing","Missing details"],["pastdate","Past move date"],["doubles","Double leads"],["tasksdone","Completed"]]);window.crmTaskTabs=taskTabs;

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
const tagsFor=(k,tf)=>forDay(k,tf).map(r=>r.type==="closed"
  ?`<span class="cx-tag cx-closed" title="${esc(r.tariff)}${r.note?" · "+esc(r.note):""}">Closed · ${esc(r.tariff===ALL?"All":r.tariff)}</span>`
  :`<span class="cx-tag cx-rate" title="${esc(r.tariff)}${r.note?" · "+esc(r.note):""}">$${num(r.rate).toFixed(2)}/cuft · ${esc(r.tariff===ALL?"All":r.tariff)}</span>`).join("");

/* ---------- Job calendar: tabs on top + closed days marked ---------- */
const _jobCal=VIEWS.calendars;
const calSwitch=()=>`<span class="cl-sw" role="group" aria-label="View">${[["month","Month"],["list","List"]].map(x=>`<button class="btn sm ${(ST.calv||"month")===x[0]?"pri":""}" data-act="calview" data-v="${x[0]}" aria-pressed="${(ST.calv||"month")===x[0]}">${x[1]}</button>`).join("")}</span>`;
ACT.calview=el=>{ST.calv=el.dataset.v;route()};
/* List view, like Smart Moving's job calendar list: every job of the month with the trucks and crew assigned to it */
let CL=[];
async function calList(){
  await reboot(); const cur=ST.cal?pd(ST.cal):pd(BOOT.today); cur.setDate(1); ST.cal=iso(cur);
  const last=new Date(cur);last.setMonth(last.getMonth()+1);last.setDate(0);
  CL=await api("calendar",{from:iso(cur),to:iso(last)}); if((location.hash||"").slice(1)!=="calendars"||ST.calv!=="list")return;
  $("#view").innerHTML=ph("Job Calendar",cur.toLocaleDateString("en-US",{month:"long",year:"numeric"}),calSwitch()+navBtns("calnav"))+calTabs("calendars")
   +`<div class="cl-f"><label>Show<select data-chg="calf" data-k="st"><option value="job">Booked and done</option><option value="need">Upcoming without a truck or crew</option><option value="all">Everything, also not booked</option></select></label><label>Find<input type="search" data-calq placeholder="Customer, job number, crew or truck" value="${esc(ST.calq||"")}"></label></div><div id="cl_b"></div>`;
  const s=$('[data-chg="calf"]');s.value=ST.calst||"job";$("[data-calq]").addEventListener("input",e=>{ST.calq=e.target.value;calRows()});calRows()}
CHG.calf=el=>{ST.calst=el.value;calRows()};
const names=s=>String(s||"").split(",").map(x=>x.trim()).filter(Boolean),need=j=>j.status==="booked"&&j.service_date>=BOOT.today&&(!names(j.truck_names).length||!names(j.crew_names).length);
function calRows(){const b=$("#cl_b");if(!b)return;const f=ST.calst||"job",q=String(ST.calq||"").trim().toLowerCase();
  const L=CL.filter(j=>(f==="all"||(f==="need"?need(j):j.status!=="opportunity"))&&(!q||[j.customer_name,j.quote_number,j.crew_names,j.truck_names].join(" ").toLowerCase().includes(q)));
  const cell=(s,j)=>names(s).length?names(s).map(esc).join("<br>"):need(j)?'<span style="color:var(--bad)">Not assigned</span>':'<span class="mut">--</span>',ST_={opportunity:"Not booked",booked:"Booked",completed:"Completed",closed:"Closed"};
  b.innerHTML=`<p class="mut sml" style="margin:10px 0">${L.length} ${L.length===1?"job":"jobs"}</p><div class="tw cx-list"><table><thead><tr><th>Date</th><th>Job</th><th>Customer</th><th>Arrival</th><th>From and to</th><th>Size</th><th>Trucks</th><th>Crew</th><th>Status</th></tr></thead><tbody>${L.map(j=>`<tr><td class="nw"><a href="#" data-act="day" data-d="${esc(j.service_date)}">${pd(j.service_date).toLocaleDateString("en-US",{weekday:"short",month:"numeric",day:"numeric"})}</a></td><td><a href="#" data-act="open" data-id="${esc(j.id)}">${esc(j.quote_number)}</a></td><td>${esc(j.customer_name||"")}</td><td class="nw">${esc(j.window||"")}</td><td>${esc([j.origin_city,j.dest_city].filter(Boolean).join(" → "))}</td><td>${esc(j.move_size||"")}${num(j.volume)?`<div class="mut sml">${Math.round(num(j.volume)).toLocaleString()} cu ft</div>`:""}</td><td>${cell(j.truck_names,j)}</td><td>${cell(j.crew_names,j)}</td><td>${ST_[j.status]||esc(j.status)}</td></tr>`).join("")||'<tr><td colspan="9" class="mut" style="padding:18px">No jobs here.</td></tr>'}</tbody></table></div>`}
VIEWS.calendars=async()=>{
  if(ST.calv==="list")return calList();
  await _jobCal(); const v=$("#view"); if(!v)return;
  const ph1=v.querySelector(".ph"); if(ph1){const tot=v.querySelector(".cj-tot");ph1.insertAdjacentHTML("afterend",calTabs("calendars",tot?`<span class="cj-tot">${tot.innerHTML}</span>`:""));if(tot)tot.remove();ph1.insertAdjacentHTML("beforeend",viewSel())}
  v.querySelectorAll(".day[data-d]").forEach(c=>{const k=c.dataset.d,t=tagsFor(k,"all");if(!t)return;
    if(closedFor(k,ALL))c.classList.add("cx-shut");const top=c.firstElementChild;if(top)top.insertAdjacentHTML("afterend",t)});
};

/* ---------- Rate overrides ---------- */
ST.rtf=ST.rtf||"all";
VIEWS.rates=async()=>{
  await reboot(true); const tf=ST.rtf, adm=isAdmin();
  const cur=ST.rcal?pd(ST.rcal):pd(BOOT.today); cur.setDate(1); ST.rcal=iso(cur); const g={cur};
  const n=new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate(), days=[...Array(n)].map((_,i)=>addDays(iso(cur),i)), cu={};
  let jobs=null; try{jobs=await api("calendar",{from:days[0],to:days[n-1]})}catch(_){} /* the list still works without the booking % */
  (jobs||[]).forEach(x=>{if(x.status!=="opportunity")cu[x.service_date]=(cu[x.service_date]||0)+num(x.volume)});
  const cap=truckList().reduce((a,t)=>a+t.cuft,0)||1, nth=x=>x+(x%100>10&&x%100<14?"th":["th","st","nd","rd"][x%10]||"th");
  const rows=days.map(k=>{const p=Math.round((cu[k]||0)/cap*100),d=pd(k);const L=forDay(k,tf),rt=L.filter(r=>r.type!=="closed"),cl=L.find(r=>r.type==="closed");if(ST.rshow==="ov"&&!L.length)return "";
    return `<tr class="row" data-act="rday" data-d="${k}" tabindex="0" data-enter="rday"><td><b>${nth(d.getDate())} - ${d.toLocaleDateString("en-US",{weekday:"long"})}</b>${k===BOOT.today?' <span class="mut sml">Today</span>':""}</td><td>${jobs?`<span class="cx-bk"><i><u style="width:${Math.min(100,p)}%"></u></i><b>${p}%</b></span>`:"--"}</td><td class="r">${rt.length?rt.map(r=>`<span class="ro-v" title="${esc(r.tariff)}${r.note?" · "+esc(r.note):""}">${num(r.rate).toFixed(2)}</span>`).join(" "):'<span class="ro-v mut">--</span>'}</td><td class="r">${cl?`<span class="cx-tag cx-closed" title="${esc(cl.tariff)}${cl.note?" · "+esc(cl.note):""}">Closed</span>`:"Open"}</td></tr>`}).join("");
  const up=RO().filter(r=>r.date>=BOOT.today&&(tf==="all"||r.tariff===ALL||r.tariff===tf)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
  $("#view").innerHTML=ph("Rate Overrides",titleNav("rnav",g.cur),lsel("rtf","rtf",[["all","All Tariffs"],...TARIFFS.map(t=>[t,t])],tf)+lsel("rshow","rshow",[["","Show All"],["ov","Days With Overrides"],["today","Go to Today"]],ST.rshow||""))
   +calTabs("rates")
   +`<div class="tw cx-rates"><table><thead><tr><th>Date</th><th>Booking %</th><th class="r">Rate ($ / Cu Ft)</th><th class="r">Booking</th></tr></thead><tbody>${rows}</tbody></table></div>`
   +`<div class="cx-legend"><span><i class="cx-closed"></i>Closed: salespeople cannot book a job on this date</span><span><i class="cx-rate"></i>Special rate: the estimate uses this $/cu ft on this date</span>${adm?`<span class="mut">Click a day to add or remove an override.</span>`:`<span class="mut">Only an admin can change overrides.</span>`}</div>`
   +`<h2 style="margin:18px 0 8px">Upcoming overrides</h2><div class="tw cx-list"><table><thead><tr><th>Date</th><th>Tariff</th><th>Override</th><th>Note</th><th>Set by</th><th></th></tr></thead><tbody>${up.map(r=>`<tr><td class="nw">${fdate(r.date)}</td><td>${esc(r.tariff)}</td><td>${r.type==="closed"?'<span class="cx-tag cx-closed" style="display:inline-block">Closed for booking</span>':`<span class="cx-tag cx-rate" style="display:inline-block">$${num(r.rate).toFixed(2)} / cu ft</span>`}</td><td>${esc(r.note||"")}</td><td class="mut sml">${esc(r.by||"")}</td><td>${adm?`<button class="btn sm bad" data-act="rdel" data-id="${esc(r.id)}">Remove</button>`:""}</td></tr>`).join("")||'<tr><td colspan="6" class="mut">No overrides coming up.</td></tr>'}</tbody></table></div>`;
};
CHG.rshow=el=>{if(el.value==="today")ST.rcal=BOOT.today;else ST.rshow=el.value;route()};
CHG.rtf=el=>{ST.rtf=el.value;route()};
ACT.rnav=el=>monthNav("rcal",el);
ACT.rday=el=>{
  const k=el.dataset.d, list=forDay(k,"all"), adm=isAdmin();
  modal(`<h2>Rate overrides · ${fdate(k)}</h2>
   ${list.length?`<div class="tw" style="box-shadow:none;margin:8px 0"><table><tbody>${list.map(r=>`<tr><td>${esc(r.tariff)}</td><td>${r.type==="closed"?"Closed for booking":"$"+num(r.rate).toFixed(2)+" / cu ft"}</td><td class="mut sml">${esc(r.note||"")}</td><td>${adm?`<button class="btn sm bad" data-act="rdel" data-id="${esc(r.id)}">Remove</button>`:""}</td></tr>`).join("")}</tbody></table></div>`:`<p class="mut">No overrides on this day.</p>`}
   ${adm?`<h3 style="margin:14px 0 8px">Add an override</h3><div class="grid">
     <label>Tariff<select id="ro_tf">${[ALL,...TARIFFS].map(t=>`<option ${t===(ST.rtf!=="all"?ST.rtf:ALL)?"selected":""}>${esc(t)}</option>`).join("")}</select></label>
     <div class="w2 ro-pick"><button type="button" class="ro-opt on" data-act="ropick" data-v="closed"><b>🚫 Close this day</b><span>Salespeople cannot book any job on this date</span></button><button type="button" class="ro-opt" data-act="ropick" data-v="rate"><b>$ Change the price</b><span>Use a special $ per cu ft on this date</span></button><select id="ro_type" hidden><option value="closed">closed</option><option value="rate">rate</option></select></div>
     <label id="ro_rate_w" style="display:none">Rate $ / cu ft<input id="ro_rate" type="number" step="0.01" min="0" placeholder="${SET.tariff.rate_small}"></label>
     ${fld("Note (shown to salespeople)","ro_note","","text","w2",'placeholder="e.g. fully booked, holiday, trucks in the shop"')}
     ${fld("Repeat until (optional)","ro_until","","date")}</div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="radd" data-d="${k}">Save override</button></div>`
   :`<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`}`);
};
CHG.rotype=el=>{const w=$("#ro_rate_w");if(w)w.style.display=el.value==="rate"?"":"none"};
ACT.ropick=el=>{document.querySelectorAll(".ro-opt").forEach(b=>b.classList.toggle("on",b===el));const t=$("#ro_type");t.value=el.dataset.v;CHG.rotype(t);if(el.dataset.v==="rate"){const r=$("#ro_rate");r&&r.focus()}};
(()=>{const st=document.createElement("style");st.textContent=".ro-pick{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ro-opt{display:flex;flex-direction:column;gap:4px;text-align:left;padding:14px;border:2px solid var(--line);border-radius:10px;background:var(--panel);color:var(--text);cursor:pointer;font:inherit}.ro-opt b{font-size:15px}.ro-opt span{font-size:12px;color:var(--muted)}.ro-opt:hover{border-color:var(--link)}.ro-opt.on{border-color:#1f9d55;background:rgba(31,157,85,.10)}.ro-opt.on[data-v=closed]{border-color:#d64545;background:rgba(214,69,69,.10)}.cal .cx-shut{cursor:pointer}";document.head.appendChild(st)})();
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
const DATED=t=>/^(Survey: |Box delivery)/.test(t.body||"");
VIEWS.officecal=async()=>{
  await reboot(true); let tasks=[]; try{tasks=await api("tasks",{all:true})}catch(_){}
  const users=[...new Set(tasks.map(t=>t.sales_rep).concat(OE().map(e=>e.who)).filter(Boolean))].sort(),okU=u=>!ST.ocu||u===ST.ocu; tasks=tasks.filter(t=>okU(t.sales_rep)&&ST.oct!=="ev");
  const tby={}; tasks.forEach(t=>{if(t.due_at)(tby[t.due_at]=tby[t.due_at]||[]).push(t)});
  const g=monthGrid("ocal",k=>{const ev=OE().filter(e=>e.date===k&&okU(e.who)&&ST.oct!=="task"),ts=tby[k]||[],open=ts.filter(t=>!t.done);
    return {cls:closedFor(k,ALL)?"cx-shut":"",html:ev.map(e=>`<span class="cx-tag cx-ev" title="${esc(e.title)}${e.note?" · "+esc(e.note):""}">${e.time?esc(e.time)+" ":""}${esc(e.title)}</span>`).join("")
      +open.filter(DATED).map(t=>`<span class="cx-tag cx-ev" title="${esc(t.body)}">${esc(t.customer_name||"")} · ${esc(t.body)}</span>`).join("") /* surveys and box deliveries (jobdates.js) by name */
      +(open.filter(t=>!DATED(t)).length?`<span class="cx-tag cx-task">${open.filter(t=>!DATED(t)).length} open task${open.filter(t=>!DATED(t)).length===1?"":"s"}</span>`:"")+(ts.length-open.length?`<span class="mut">${ts.length-open.length} done</span>`:"")+offTag(k)+tagsFor(k,"all")}},"oday");
  $("#view").innerHTML=ph("Office Calendar",titleNav("onav",g.cur),"")+calTabs("officecal",lsel("cjf","ocu",[["","Any User"],...users.map(u=>[u,u])],ST.ocu||"")+lsel("cjf","oct",[["","Any Type"],["ev","Office Events"],["task","Tasks"]],ST.oct||"")+lsel("cjf","ocb",[["","Any Branch"],["San Diego","San Diego"]],ST.ocb||"")+(isAdmin()?`<button class="btn cx-add" data-act="oday" data-d="${esc(BOOT.today)}">+ Add Event</button>`:""))
   +`<div class="cal">${g.cells}</div>`
   +`<div class="cx-legend"><span><i class="cx-ev"></i>Office event, survey or box delivery</span><span><i class="cx-task"></i>Follow-up tasks due</span><span><i class="cx-closed"></i>Closed for booking</span><span class="mut">Click a day to see it${isAdmin()?" or add an event":""}.</span></div>`;
  VIEWS.officecal._tby=tby;
};
ACT.onav=el=>monthNav("ocal",el);
ACT.oday=el=>{
  const k=el.dataset.d, ev=OE().filter(e=>e.date===k), ts=(VIEWS.officecal._tby||{})[k]||[], adm=isAdmin();
  modal(`<h2>${fdate(k)}</h2>
   <h3 style="margin:10px 0 6px">Office events</h3>${ev.length?ev.map(e=>`<div class="line" style="display:flex;gap:8px;align-items:center;padding:4px 0"><span class="cx-tag cx-ev" style="display:inline-block">${esc(e.time||"All day")}</span><b>${esc(e.title)}</b><span class="mut sml" style="flex:1">${esc(e.note||"")}${e.who?" · "+esc(e.who):""}</span>${adm?`<button class="btn sm bad" data-act="odel" data-id="${esc(e.id)}">Remove</button>`:""}</div>`).join(""):'<p class="mut sml">None.</p>'}
   <h3 style="margin:12px 0 6px">Tasks due</h3>${ts.length?ts.map(t=>`<div class="line" style="padding:4px 0;${t.done?"opacity:.6":""}"><a href="#" data-act="open" data-id="${t.opp_id}">${who(t)}</a> · ${esc(t.body||"")}${t.sales_rep?` <span class="mut sml">(${esc(t.sales_rep)})</span>`:""}${t.done?" ✓":""}</div>`).join(""):'<p class="mut sml">None.</p>'}
   ${forDay(k,"all").length?`<h3 style="margin:12px 0 6px">Rate overrides</h3><div class="chips">${tagsFor(k,"all")}</div>`:""}
   ${adm?`<h3 style="margin:14px 0 8px">Add an office event</h3><div class="grid">${fld("What","oe_title","","text","w2",'placeholder="e.g. Sales meeting, in-home estimate, Eugene off"')}${fld("Time","oe_time","","text","",'placeholder="10:00 AM"')}${fld("Who","oe_who","")}${fld("Note","oe_note","","text","w2")}</div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="oadd" data-d="${k}">Add event</button></div>`
   :`<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`}`,true);
};
ACT.oadd=async el=>{const title=$("#oe_title").value.trim();if(!title)return toast("Type what the event is",true);
  const e={id:uid(),date:el.dataset.d,title,time:$("#oe_time").value.trim(),who:$("#oe_who").value.trim(),note:$("#oe_note").value.trim(),by:BOOT.me.name||""};
  try{await saveKey("office_events",OE().concat([e]).filter(x=>x.date>=addDays(BOOT.today,-120)));closeModal();toast("Event added");route()}catch(err){fail(err)}};
ACT.odel=async el=>{try{await saveKey("office_events",OE().filter(e=>e.id!==el.dataset.id));closeModal();toast("Event removed");route()}catch(e){fail(e)}};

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
