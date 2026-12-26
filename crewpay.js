/* Crew pay stubs with plain lines (owner: thread claude/project-thread-ico3ij, "payroll" channel).
   Route #crewpay. Reads and writes the same payroll as Accounting (crm_acct actions period / periods / wage_save / wage_del),
   so nothing here changes accounting.js. Smart Moving can only pay by percent, so a per-cube wage printed as
   "Moving Labor $270.00 x 21%". Here a per-cube wage is its own type, in cents per cubic foot, saved as a
   commission line with rate = dollars per cu ft and the description "Per cube: 270 cu ft × $0.21".
   Percent lines are saved as "Extras: 15% of $143.64", "Fuel: 20% of $80.00", "Materials: ...", "Labor: ...".
   Hourly lines keep hours and rate. Stubs show job numbers only, no customer names.
   Pay rules for the calculator are in crm_settings "payrules_cube" (defaults below = Daniel's Dec 2026 rules). */
(()=>{
"use strict";
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;

async function acct(action,p={}){setBusy(1);try{return await restCall("crm_acct",{action,p},true)}finally{setBusy(-1)}}
const r2=n=>Math.round(num(n)*100)/100;
const usd=n=>"$"+num(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const cents=r=>{const c=r2(num(r)*100);return Number.isInteger(c)?c+"¢":c.toFixed(1)+"¢"};
const hm=h=>{const m=Math.round(num(h)*60),H=Math.floor(m/60),M=m%60;return M?`${H} h ${M} min`:`${H} h`};
const pct=r=>{const v=Math.round(num(r)*1000)/10;return (Number.isInteger(v)?v:v.toFixed(1))+"%"};
const RULE_DEF={two:{driver:21,helper:17},three:{lead:15,driver:13,helper:10},extras_pct:30,fuel2:{driver:20,helper:10},fuel3:{driver:15,other:7.5}};
const RULES=()=>{const s=(typeof SET!=="undefined"&&SET.payrules_cube)||{};return {...RULE_DEF,...s,two:{...RULE_DEF.two,...(s.two||{})},three:{...RULE_DEF.three,...(s.three||{})},fuel2:{...RULE_DEF.fuel2,...(s.fuel2||{})},fuel3:{...RULE_DEF.fuel3,...(s.fuel3||{})}}};

/* Read one wage line into {type, label, how, amount}. Works for the new descriptions and the older imported ones. */
function readLine(l){const d=String(l.description||"").trim(),a=num(l.amount);let m;
  if((m=d.match(/^per cube:?\s*([\d,.]+)\s*cu ?ft\s*[×x@]\s*\$?([\d.]+)/i))||(m=d.match(/^volume pay:?\s*([\d,.]+)\s*cu ?ft\s*@\s*\$?([\d.]+)/i)))
    return {type:"cube",label:"Per cube",how:`${Number(m[1].replace(/,/g,"")).toLocaleString()} cu ft × $${num(m[2]).toFixed(2)} per cu ft`,cuft:Number(m[1].replace(/,/g,"")),amount:a};
  if((m=d.match(/^(extras|fuel|materials|labor|services|stairs|elevator|long walk|bulky items?|[a-z ]+?):\s*([\d.]+)%\s*of\s*\$?([\d,.]+)/i)))
    return {type:"pct",label:cap(m[1]),how:`${m[2]}% of ${usd(m[3].replace(/,/g,""))}`,amount:a};
  if((m=d.match(/^(fuel surcharge|materials|labor|invoice|services|handicap fees)[^$]*\$([\d,.]+).*?@\s*([\d.]+)%/i)))
    return {type:"pct",label:/fuel/i.test(m[1])?"Fuel":/handicap|services/i.test(m[1])?"Extras":cap(m[1]),how:`${m[3]}% of ${usd(m[2].replace(/,/g,""))}`,amount:a};
  if(l.kind==="labor"||l.kind==="travel"||l.kind==="drive"||l.kind==="sales_hourly"){const h=num(l.hours),r=num(l.rate);
    const lab=/travel|trip/i.test(d)?"Travel time":"Hours";const note=d&&!/^hourly wage$/i.test(d)?d.replace(/^hourly (wage|payment)\s*-?\s*/i,""):"";
    return {type:"hours",label:lab,how:h&&r?`${hm(h)} × ${usd(r)} an hour`:"",note,hours:h,amount:a}}
  const K={tip:"Tips",bonus:"Bonus",review_bonus:"Review bonus",flat:"Lump sum",reimbursement:"Reimbursement",deduction:"Deduction",advance:"Advance",commission:"Commission",sales_commission:"Sales commission",sales_per_job:"Sales per job",other:"Other"};
  return {type:"other",label:K[l.kind]||cap(l.kind||"Other"),how:d,amount:a}}
const cap=s=>String(s||"").replace(/^\w/,c=>c.toUpperCase());
const jq=j=>String(j||"").split("-")[0];

const CP={pid:null,d:null,periods:[],tab:"stubs",who:""};
const isCrew=x=>x.mkind!=="sales"&&!String(x.kind||"").startsWith("sales_");

function people(d){const P={};(d.lines||[]).filter(isCrew).forEach(l=>{const x=P[l.mover_id]=P[l.mover_id]||{id:l.mover_id,name:String(l.name||"").trim(),role:l.role,lines:[],total:0,hours:0,cube:0,cuft:0,pctl:0,hourly:0,other:0};
  const r=readLine(l);x.lines.push({...l,r});x.total+=num(l.amount);if(r.type==="hours"){x.hours+=num(l.hours);x.hourly+=r.amount}else if(r.type==="cube"){x.cube+=r.amount;x.cuft+=r.cuft||0}else if(r.type==="pct")x.pctl+=r.amount;else x.other+=r.amount});
  const paid={};(d.payments||[]).forEach(p=>{paid[p.mover_id]=(paid[p.mover_id]||0)+num(p.amount)});
  return Object.values(P).map(x=>({...x,paid:paid[x.id]||0})).sort((a,b)=>b.total-a.total)}

function stubHtml(x,p){const byJob=new Map();[...x.lines].sort((a,b)=>String(a.work_date||"").localeCompare(String(b.work_date||""))||String(a.job_number||"").localeCompare(String(b.job_number||""))||["hours","cube","pct","other"].indexOf(a.r.type)-["hours","cube","pct","other"].indexOf(b.r.type))
   .forEach(l=>{const k=(l.job_number||"")+"|"+(l.work_date||"");if(!byJob.has(k))byJob.set(k,[]);byJob.get(k).push(l)});
  const co=(typeof SET!=="undefined"&&SET.company)||{};
  let rows="";for(const [k,L] of byJob){const [job,dt]=k.split("|"),sub=L.reduce((a,l)=>a+num(l.amount),0);
    L.forEach((l,i)=>{rows+=`<tr${i===0?' class="cp-first"':""}><td>${i===0?sdate(dt):""}</td><td>${i===0?(job?"Job "+esc(job):"No job"):""}</td><td>${esc(l.r.label)}</td><td>${esc(l.r.how||"")}${l.r.note?`<div class="cp-note">${esc(l.r.note)}</div>`:""}</td><td class="r">${usd(l.amount)}</td></tr>`});
    if(L.length>1)rows+=`<tr class="cp-sub"><td></td><td></td><td colspan="2">Job ${esc(job||"")} total</td><td class="r">${usd(sub)}</td></tr>`}
  const sums=[["Hourly pay",x.hourly,x.hours?hm(x.hours):""],["Per cube pay",x.cube,x.cuft?x.cuft.toLocaleString()+" cu ft":""],["Extras, fuel and other %",x.pctl,""],["Other",x.other,""]].filter(s=>Math.abs(s[1])>0.004);
  return `<div class="cp-stub"><div class="cp-hd"><div><img src="${typeof LOGO!=="undefined"?LOGO:""}" alt="" class="cp-logo"></div><div class="cp-co">${esc(co.name||"Elite Furniture Moving")}${co.phone?" · "+esc(co.phone):""}${co.address?`<br>${esc(co.address)}`:""}</div></div>
   <h2 class="cp-name">${esc(x.name)}</h2><div class="cp-per">Pay stub · ${sdate(p.start_date)} – ${sdate(p.end_date)}${p.payday?" · Payday "+sdate(p.payday):""}</div>
   <table class="cp-t"><thead><tr><th>Date</th><th>Job</th><th>Pay</th><th>How it's figured</th><th class="r">Amount</th></tr></thead><tbody>${rows}</tbody>
   <tfoot><tr><td colspan="4"><b>Total pay</b></td><td class="r"><b>${usd(x.total)}</b></td></tr></tfoot></table>
   <div class="cp-sums">${sums.map(s=>`<div><span>${s[0]}${s[2]?` <i>(${s[2]})</i>`:""}</span><b>${usd(s[1])}</b></div>`).join("")}${x.paid?`<div><span>Paid so far</span><b>${usd(x.paid)}</b></div><div><span>Still owed</span><b>${usd(x.total-x.paid)}</b></div>`:""}</div></div>`}

const CSS=`<style id="cp-css">
.cp-wrap{max-width:1000px}.cp-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px}.cp-bar select{margin:0;width:auto}
.cp-tabs{display:flex;gap:4px;border-bottom:1px solid var(--line,#ddd);margin:10px 0 14px}.cp-tabs button{background:none;border:0;border-bottom:3px solid transparent;padding:8px 12px;font:inherit;cursor:pointer;color:inherit}.cp-tabs button.on{border-bottom-color:var(--pri,#1a73e8);font-weight:600}
.cp-sum{width:100%;border-collapse:collapse;font-size:14px}.cp-sum th,.cp-sum td{padding:7px 8px;border-bottom:1px solid var(--line,#e5e5e5);text-align:left}.cp-sum .r,.cp-t .r{text-align:right;white-space:nowrap}.cp-sum tfoot td{font-weight:700;border-top:2px solid #333}
.cp-stub{background:#fff;color:#111;border:1px solid #ddd;border-radius:6px;padding:22px 26px;margin:0 0 18px;break-inside:avoid;page-break-after:always;font-size:14px}
.cp-hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #999;padding-bottom:8px}.cp-logo{height:44px}.cp-co{text-align:right;font-size:12.5px;line-height:1.5}
.cp-name{margin:16px 0 2px;font-size:22px;font-weight:600}.cp-per{color:#444;margin-bottom:12px}
.cp-t{width:100%;border-collapse:collapse}.cp-t th{font-size:12px;text-transform:uppercase;letter-spacing:.03em;color:#1f3b6e;border-bottom:2px solid #1f3b6e;text-align:left;padding:6px 8px}
.cp-t td{padding:6px 8px;border-bottom:1px solid #eee;vertical-align:top}.cp-t tr.cp-first td{border-top:1px solid #ccc}.cp-t tr.cp-sub td{color:#555;font-size:12.5px;background:#f7f8fa}
.cp-t tfoot td{border-top:2px solid #1f3b6e;border-bottom:0;padding-top:9px;font-size:15px}.cp-note{color:#666;font-size:12px}
.cp-sums{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px 22px;margin-top:12px;font-size:13px}.cp-sums div{display:flex;justify-content:space-between;border-bottom:1px dotted #ccc;padding:3px 0}.cp-sums i{color:#666;font-style:normal}
.cp-job{border:1px solid var(--line,#ddd);border-radius:6px;padding:10px 12px;margin:0 0 12px}.cp-job h3{margin:0 0 6px;font-size:15px}
.cp-calc table{width:100%;border-collapse:collapse}.cp-calc td,.cp-calc th{padding:5px 6px;border-bottom:1px solid #eee;text-align:left}
@media print{.cp-stub{border:0;padding:0;margin:0}.cp-stub:last-child{page-break-after:auto;break-after:auto}.cp-hide{display:none!important}}
</style>`;

VIEWS.crewpay=async()=>{$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="accounting"));
  if(!document.getElementById("cp-css"))document.head.insertAdjacentHTML("beforeend",CSS);
  if(!CP.periods.length){const r=await acct("periods",{limit:40,type:"crew_biweekly"});CP.periods=r.rows||[]}
  if(!CP.pid){const today=(typeof BOOT!=="undefined"&&BOOT.today)||new Date().toISOString().slice(0,10);
    const last=CP.periods.find(p=>p.end_date<today)||CP.periods[0];CP.pid=(ST.accPer&&CP.periods.some(p=>p.id===ST.accPer))?ST.accPer:last&&last.id}
  if(!CP.pid){$("#view").innerHTML='<p class="mut">No crew pay periods yet.</p>';return}
  CP.d=await acct("period",{id:CP.pid});render()};

function render(){const d=CP.d,p=d.period,P=people(d),closed=p.status==="closed";const tot=P.reduce((a,x)=>a+x.total,0);
  const per=`<select data-chg="cpper" aria-label="Pay period">${CP.periods.map(x=>`<option value="${x.id}" ${x.id===CP.pid?"selected":""}>${esc(x.label||"")} · payday ${sdate(x.payday)}${x.status==="closed"?" · closed":""}</option>`).join("")}</select>`;
  let body="";
  if(CP.tab==="stubs"){const list=P.filter(x=>!CP.who||x.id===CP.who);
    body=`<div class="cp-bar cp-hide"><select data-chg="cpwho" aria-label="Whose stub"><option value="">Everyone (${P.length})</option>${P.map(x=>`<option value="${x.id}" ${x.id===CP.who?"selected":""}>${esc(x.name)}</option>`).join("")}</select><button class="btn pri" data-act="cpprint">Print ${list.length} pay stub${list.length===1?"":"s"}</button></div>`+list.map(x=>stubHtml(x,p)).join("")}
  else if(CP.tab==="sum"){body=`<table class="cp-sum"><thead><tr><th>Mover</th><th class="r">Hours</th><th class="r">Hourly pay</th><th class="r">Cu ft</th><th class="r">Per cube pay</th><th class="r">Extras, fuel, %</th><th class="r">Other</th><th class="r">Total</th></tr></thead><tbody>
    ${P.map(x=>`<tr><td><a href="#" data-act="cpstub" data-id="${x.id}">${esc(x.name)}</a></td><td class="r">${x.hours?hm(x.hours):"—"}</td><td class="r">${usd(x.hourly)}</td><td class="r">${x.cuft?x.cuft.toLocaleString():"—"}</td><td class="r">${usd(x.cube)}</td><td class="r">${usd(x.pctl)}</td><td class="r">${usd(x.other)}</td><td class="r"><b>${usd(x.total)}</b></td></tr>`).join("")}</tbody>
    <tfoot><tr><td>Total</td><td class="r">${hm(P.reduce((a,x)=>a+x.hours,0))}</td><td class="r">${usd(P.reduce((a,x)=>a+x.hourly,0))}</td><td class="r">${P.reduce((a,x)=>a+x.cuft,0).toLocaleString()}</td><td class="r">${usd(P.reduce((a,x)=>a+x.cube,0))}</td><td class="r">${usd(P.reduce((a,x)=>a+x.pctl,0))}</td><td class="r">${usd(P.reduce((a,x)=>a+x.other,0))}</td><td class="r">${usd(tot)}</td></tr></tfoot></table>`}
  else if(CP.tab==="jobs"){const J=new Map();P.forEach(x=>x.lines.forEach(l=>{const k=l.job_number||"(no job)";if(!J.has(k))J.set(k,{job:k,date:l.work_date,L:[]});J.get(k).L.push({...l,who:x.name})}));
    body=(closed?"":`<div class="cp-bar"><button class="btn pri" data-act="cpcalc">Calculate per-cube crew pay for a job</button><button class="btn" data-act="cpadd" data-t="cube">+ Per cube line</button><button class="btn" data-act="cpadd" data-t="pct">+ Percent line</button><button class="btn" data-act="cpadd" data-t="hours">+ Hours line</button></div>`)+
     [...J.values()].sort((a,b)=>String(a.date||"").localeCompare(String(b.date||""))).map(j=>`<div class="cp-job"><h3>${j.job==="(no job)"?"No job":"Job "+esc(j.job)} · ${sdate(j.date)} · ${usd(j.L.reduce((a,l)=>a+num(l.amount),0))}</h3><table class="cp-sum"><tbody>${j.L.map(l=>`<tr><td>${esc(l.who)}</td><td>${esc(l.r.label)}</td><td>${esc(l.r.how||"")}${l.r.note?" · "+esc(l.r.note):""}</td><td class="r">${usd(l.amount)}</td><td class="r">${closed?"":`<button class="btn sm" data-act="cpdel" data-id="${l.id}" title="Remove this line">✕</button>`}</td></tr>`).join("")}</tbody></table></div>`).join("")}
  else if(CP.tab==="rules"){const r=RULES();body=`<div class="cp-calc"><p class="mut sml">Used by "Calculate per-cube crew pay". Rates are cents per cubic foot; extras and fuel are a percent of what the customer paid for them.</p>
    <div class="grid">${fld("2 movers: driver ¢/cu ft","cr_2d",r.two.driver,"number")}${fld("2 movers: helper ¢/cu ft","cr_2h",r.two.helper,"number")}${fld("3 movers: lead ¢/cu ft","cr_3l",r.three.lead,"number")}${fld("3 movers: driver ¢/cu ft","cr_3d",r.three.driver,"number")}${fld("3 movers: helper ¢/cu ft","cr_3h",r.three.helper,"number")}
    ${fld("Extras (stairs, elevator, long walk) to the crew %, split evenly","cr_ex",r.extras_pct,"number")}${fld("Fuel, 2 movers: driver %","cr_f2d",r.fuel2.driver,"number")}${fld("Fuel, 2 movers: helper %","cr_f2h",r.fuel2.helper,"number")}${fld("Fuel, 3 movers: driver %","cr_f3d",r.fuel3.driver,"number")}${fld("Fuel, 3 movers: each of the other two %","cr_f3o",r.fuel3.other,"number")}</div>
    <div style="margin-top:12px"><button class="btn pri" data-act="cprules">Save pay rules</button></div></div>`}
  $("#view").innerHTML=`<div class="cp-wrap"><div class="cp-bar cp-hide"><a href="#accounting" class="btn sm">‹ Accounting</a><h2 style="margin:0 8px 0 4px;font-size:20px">Crew pay stubs</h2>${per}<span class="mut sml">${P.length} movers · ${usd(tot)} crew pay${closed?" · closed":""}</span></div>
   <div class="cp-tabs cp-hide">${[["stubs","Pay stubs"],["sum","Summary"],["jobs","By job"],["rules","Per-cube pay rules"]].map(t=>`<button class="${t[0]===CP.tab?"on":""}" data-act="cptab" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>${body}</div>`}

const crewMovers=()=>(CP.d.movers||[]).filter(m=>m.kind==="crew");
const moverOpts=sel=>crewMovers().map(m=>`<option value="${m.id}" ${m.id===sel?"selected":""}>${esc(String(m.name).trim())}</option>`).join("");
function addModal(t){const p=CP.d.period;const common=`${fld("Job number","ca_job","","text","",'placeholder="e.g. 17098-1"')}${fld("Date","ca_date",p.start_date,"date")}<label>Mover<select id="ca_mv">${moverOpts("")}</select></label>`;
  const f=t==="cube"?`${fld("Cubic feet","ca_cuft","","number")}${fld("Cents per cu ft","ca_rate","","number")}`:t==="pct"?`<label>What it's a percent of<select id="ca_lab">${["Extras","Fuel","Materials","Labor","Bulky items"].map(x=>`<option>${x}</option>`).join("")}</select></label>${fld("Percent %","ca_pct","","number")}${fld("Of $ (what the customer paid)","ca_base","","number")}`:`${fld("Hours","ca_h","","number")}${fld("Rate $ an hour","ca_r","","number")}${fld("Note (optional)","ca_note","")}`;
  modal(`<h2>${t==="cube"?"Per cube line":t==="pct"?"Percent line":"Hours line"}</h2><div class="grid">${common}${f}</div><p class="mut sml" id="ca_prev"></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="casave" data-t="${t}">Add line</button></div>`)}
function lineFrom(t){const g=id=>($("#"+id)||{}).value||"";const base={period_id:CP.pid,mover_id:g("ca_mv"),job_number:g("ca_job").trim(),work_date:g("ca_date")};
  if(t==="cube"){const cf=num(g("ca_cuft")),c=num(g("ca_rate"));if(!cf||!c)throw new Error("Enter the cubic feet and the cents per cu ft.");return {...base,kind:"commission",rate:String(c/100),amount:String(r2(cf*c/100)),description:`Per cube: ${cf.toLocaleString()} cu ft × $${(c/100).toFixed(2)}`}}
  if(t==="pct"){const pc=num(g("ca_pct")),b=num(g("ca_base"));if(!pc||!b)throw new Error("Enter the percent and the dollar amount.");return {...base,kind:"commission",rate:String(pc/100),amount:String(r2(b*pc/100)),description:`${g("ca_lab")}: ${pc}% of $${b.toFixed(2)}`}}
  const h=num(g("ca_h")),r=num(g("ca_r"));if(!h||!r)throw new Error("Enter the hours and the rate.");return {...base,kind:"labor",hours:String(h),rate:String(r),amount:String(r2(h*r)),description:g("ca_note")?"Hourly Wage - "+g("ca_note"):"Hourly Wage"}}

/* Per-cube calculator: one job, its cubic feet, extras and fuel the customer paid, and the crew with their roles. */
function calcModal(){const rows=[0,1,2].map(i=>`<tr><td><select id="cc_m${i}"><option value="">${i===2?"(no third mover)":"Pick a mover"}</option>${moverOpts("")}</select></td><td><select id="cc_r${i}">${[["driver","Driver"],["lead","Lead"],["helper","Helper"]].map(o=>`<option value="${o[0]}" ${(i===0&&o[0]==="driver")||(i===1&&o[0]==="helper")||(i===2&&o[0]==="helper")?"selected":""}>${o[1]}</option>`).join("")}</select></td></tr>`).join("");
  modal(`<h2>Per-cube crew pay for one job</h2><div class="cp-calc"><div class="grid">${fld("Job number","cc_job","","text","",'placeholder="e.g. 17098-1"')}${fld("Date","cc_date",CP.d.period.start_date,"date")}${fld("Cubic feet billed","cc_cuft","","number")}${fld("Extras $ (stairs, elevator, long walk)","cc_ex","","number")}${fld("Fuel $","cc_fuel","","number")}</div>
   <table><thead><tr><th>Mover</th><th>Role</th></tr></thead><tbody>${rows}</tbody></table><p class="mut sml">2 movers: driver and helper. 3 movers: lead, driver and helper.</p><div id="cc_prev"></div></div>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn" data-act="ccprev">Show the lines</button><button class="btn pri" data-act="ccsave">Add these lines</button></div>`,true)}
function calcLines(){const g=id=>($("#"+id)||{}).value||"",R=RULES();const cf=num(g("cc_cuft")),ex=num(g("cc_ex")),fu=num(g("cc_fuel")),job=g("cc_job").trim(),dt=g("cc_date");
  const crew=[0,1,2].map(i=>({id:g("cc_m"+i),role:g("cc_r"+i)})).filter(c=>c.id);if(!job)throw new Error("Enter the job number.");if(!cf)throw new Error("Enter the cubic feet.");if(crew.length<2)throw new Error("Pick at least two movers.");
  const three=crew.length===3,L=[],nm=id=>String((crewMovers().find(m=>m.id===id)||{}).name||"").trim();
  crew.forEach(c=>{const c2=three?R.three[c.role]:R.two[c.role==="lead"?"driver":c.role];const base={period_id:CP.pid,mover_id:c.id,job_number:job,work_date:dt,who:nm(c.id)};
    if(num(c2))L.push({...base,kind:"commission",rate:String(num(c2)/100),amount:String(r2(cf*num(c2)/100)),description:`Per cube: ${cf.toLocaleString()} cu ft × $${(num(c2)/100).toFixed(2)}`});
    if(ex){const p=num(R.extras_pct)/crew.length;L.push({...base,kind:"commission",rate:String(p/100),amount:String(r2(ex*p/100)),description:`Extras: ${Math.round(p*100)/100}% of $${ex.toFixed(2)}`})}
    if(fu){const p=three?(c.role==="driver"?num(R.fuel3.driver):num(R.fuel3.other)):(c.role==="helper"?num(R.fuel2.helper):num(R.fuel2.driver));if(p)L.push({...base,kind:"commission",rate:String(p/100),amount:String(r2(fu*p/100)),description:`Fuel: ${p}% of $${fu.toFixed(2)}`})}});
  return L}

Object.assign(ACT,{
 cptab:el=>{CP.tab=el.dataset.t;render()},
 cpstub:el=>{CP.who=el.dataset.id;CP.tab="stubs";render()},
 cpprint:()=>window.print(),
 cpadd:el=>addModal(el.dataset.t),
 casave:async el=>{try{const l=lineFrom(el.dataset.t);if(!l.mover_id)return toast("Pick a mover",true);await acct("wage_save",l);closeModal();toast("Line added");VIEWS.crewpay()}catch(e){toast(friendly(e),true)}},
 cpdel:async el=>{if(!confirm("Remove this pay line?"))return;try{await acct("wage_del",{id:el.dataset.id});toast("Line removed");VIEWS.crewpay()}catch(e){toast(friendly(e),true)}},
 cpcalc:()=>calcModal(),
 ccprev:()=>{try{const L=calcLines();$("#cc_prev").innerHTML=`<table><tbody>${L.map(l=>{const r=readLine(l);return `<tr><td>${esc(l.who)}</td><td>${esc(r.label)}</td><td>${esc(r.how)}</td><td class="r">${usd(l.amount)}</td></tr>`}).join("")}<tr><td colspan="3"><b>Crew total</b></td><td class="r"><b>${usd(L.reduce((a,l)=>a+num(l.amount),0))}</b></td></tr></tbody></table>`}catch(e){toast(e.message,true)}},
 ccsave:async()=>{try{const L=calcLines();for(const l of L){const{who,...w}=l;await acct("wage_save",w)}closeModal();toast(L.length+" lines added");VIEWS.crewpay()}catch(e){toast(friendly(e),true)}},
 cprules:async()=>{const g=id=>num(($("#"+id)||{}).value);const v={two:{driver:g("cr_2d"),helper:g("cr_2h")},three:{lead:g("cr_3l"),driver:g("cr_3d"),helper:g("cr_3h")},extras_pct:g("cr_ex"),fuel2:{driver:g("cr_f2d"),helper:g("cr_f2h")},fuel3:{driver:g("cr_f3d"),other:g("cr_f3o")}};
   try{await api("setting_save",{key:"payrules_cube",value:v});SET.payrules_cube=v;toast("Pay rules saved")}catch(e){toast(friendly(e),true)}}
});
Object.assign(CHG,{cpper:el=>{CP.pid=el.value;CP.who="";VIEWS.crewpay()},cpwho:el=>{CP.who=el.value;render()}});
const friendly=e=>(typeof window.friendly==="function"?window.friendly(e):(e&&e.message)||String(e));

/* A "Crew pay stubs" button on Accounting's pay period page and Payroll list (added beside its buttons; accounting.js not edited). */
function addBtn(){if((location.hash||"").slice(1)!=="accper"&&(location.hash||"").slice(1)!=="accounting")return;const anchor=document.querySelector('#view [data-act="perstatus"],#view [data-act="prmodal"]');
  if(!anchor||document.getElementById("cp-open"))return;const b=document.createElement("button");b.id="cp-open";b.className=anchor.className;b.textContent="Crew pay stubs (per cube)";
  b.onclick=e=>{e.preventDefault();CP.pid=ST.accPer||CP.pid;CP.tab="stubs";go("crewpay")};anchor.parentNode.insertBefore(b,anchor)}
new MutationObserver(()=>addBtn()).observe(document.documentElement,{childList:true,subtree:true});
window.crewPayRead=readLine;
})();
