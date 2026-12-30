/* ============ Job Profitability tab (Smart Moving's "Profitability" tab, filled out).
   Revenue and job costs come from the job itself (Smart Moving payroll / accounting copy when there is one,
   otherwise the estimate); overhead comes from the P&L (SET.profit_model, built from the 2026 P&L sheet):
   monthly fixed costs and the month's advertising are split over that month's jobs, and yearly costs
   (truck repair, equipment, insurance, taxes & licenses, truck purchases) are spread 1/12 per month.
   Admin only: it shows company costs. Nothing here touches payments or Smart Moving. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined"){console.warn("profit.js: main CRM script not found");return}
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const R=v=>Math.round(N(v)*100)/100;
const M=v=>money(R(v));
const pct=(a,b)=>b?(a/b*100):0;
const PM=()=>(typeof SET!=="undefined"&&SET&&SET.profit_model)||null;
const css=document.createElement("style");
css.textContent=`
.pf{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:16px;align-items:start;font-size:14px}
@media(max-width:1100px){.pf{grid-template-columns:1fr}}
.pf .col{display:flex;flex-direction:column;gap:14px;min-width:0}
.pf .card{box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px;padding:16px}
.pf h2.t{font-size:24px;font-weight:400;margin:0}
.pf .hd{display:flex;align-items:center;gap:10px}.pf .hd .sp{flex:1}.pf .hd h3{margin:0;font-size:16px;font-weight:400}
.pf .kp{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px}@media(max-width:900px){.pf .kp{grid-template-columns:repeat(2,1fr)}}
.pf .kp .card{padding:12px 14px}.pf .lbl{font-size:10px;font-weight:500;letter-spacing:1.6px;color:rgba(0,0,0,.64);text-transform:uppercase}
.pf .kv{font-size:19px;margin-top:6px}.pf .kv small{font-size:12px;color:rgba(0,0,0,.55);margin-left:4px}
.pf .good{color:#2e9d48}.pf .bad{color:#c62828}
.pf table{width:100%;border-collapse:collapse;margin-top:10px}.pf th{font-size:12px;font-weight:500;text-transform:uppercase;text-align:left;padding:8px;border-bottom:1px solid #e3e7ec}
.pf td{padding:9px 8px;border-bottom:1px solid #eef1f4;vertical-align:top}.pf .r{text-align:right;white-space:nowrap}.pf td small{display:block;color:rgba(0,0,0,.55);font-size:12px}
.pf tr.tot td{font-weight:600;background:#f6f8fa}.pf tr.net td{font-weight:700;font-size:15px}
.pf .chip{font-size:10.5px;background:#e1efff;color:#306eba;border-radius:3px;padding:1px 6px;margin-left:6px;font-weight:600;white-space:nowrap}
.pf .chip.est{background:#fff3e0;color:#b45309}
.pf .muted{color:rgba(0,0,0,.55)}.pf .lnk{color:#306eba;cursor:pointer;font-size:13px}
.pf .mt th,.pf .mt td{font-size:12.5px;padding:7px 6px}`;
document.head.appendChild(css);

function monthOf(o){const d=String(o.service_date||"").slice(0,7);return /^\d{4}-\d{2}$/.test(d)?d:new Date().toISOString().slice(0,7)}
function mName(m){const [y,mo]=m.split("-");return new Date(+y,+mo-1,15).toLocaleDateString("en-US",{month:"long",year:"numeric"})}

/* ---------- numbers for one job ---------- */
function jobNumbers(){
  const o=P.opp,X=P.smx||{},A=X.acc,T=(A&&A.totals)||{},jobs=(A&&Array.isArray(A.jobs))?A.jobs:[],pm=PM()||{},D=pm.direct||{};
  const c=(typeof CALC!=="undefined"&&CALC)||{};
  /* revenue */
  let rev,revSrc;
  const smG=T.actGrand??T.estGrand;
  const cf=(P.acctFinal||P.acct_final||{}).final_total;
  if(cf!=null&&cf!==""){rev=N(cf);revSrc="CRM final bill"}
  else if(smG!=null&&N(smG)>0){rev=N(smG);revSrc=T.actGrand!=null?"Smart Moving final bill":"Smart Moving total (job not finalized yet)"}
  else if(o.actual_total!=null&&o.actual_total!==""){rev=N(o.actual_total);revSrc="CRM final bill"}
  else{rev=N(c.total);revSrc="Estimate"}
  const lines=[];
  /* crew */
  const crewW=jobs.reduce((t,j)=>t+N(j.crewWages),0);
  if(crewW>0)lines.push({k:"crew",name:"Crew payroll",amt:crewW,how:"Smart Moving payroll",real:true});
  else{const bill=jobs.reduce((t,j)=>t+N(j.time&&j.time.billable),0)/60,crewN=jobs.reduce((t,j)=>Math.max(t,N(j.act&&j.act.c)||N(j.disp&&j.disp.c)),0);
    if(bill>0&&crewN>0)lines.push({k:"crew",name:"Crew payroll",amt:bill*crewN*N(D.crew_hour||37.67),how:`${crewN} movers × ${R(bill)} h (Smart Moving job time) × ${M(D.crew_hour||37.67)}/h`});
    else{const men=N(c.men)||N(o.crew)||2,hrs=N(c.hours)||N(o.est_hours)||0;lines.push({k:"crew",name:"Crew payroll",amt:men*hrs*N(D.crew_hour||37.67),how:`estimated: ${men} movers × ${R(hrs)} h × ${M(D.crew_hour||37.67)}/h`})}}
  /* sales */
  const salesW=jobs.reduce((t,j)=>t+N(j.salesWages),0);
  const booked=["booked","completed","closed"].includes(o.status);
  if(salesW>0)lines.push({k:"sales",name:"Sales commission",amt:salesW,how:"Smart Moving payroll",real:true});
  else lines.push({k:"sales",name:"Sales commission",amt:rev*N(D.sales_pct??4)/100+(booked?N(D.sales_per_job??4):0),how:`${N(D.sales_pct??4)}% of revenue${booked?" + "+M(D.sales_per_job??4)+" per booked job":""}`});
  /* fuel */
  const L=((o.extra||{}).legs||{}).legs;const mi=N(o.rt_miles)||N((typeof EST!=="undefined"&&EST&&EST.rt_miles)||0)||(L?L.reduce((t,l)=>t+N(l.mi),0):0);
  lines.push({k:"fuel",name:"Fuel",amt:mi*N(D.fuel_mile||0.6),how:`${R(mi)} round-trip miles × ${M(D.fuel_mile||0.6)}/mile (P&L fuel ÷ miles driven)`});
  /* card / bank fees */
  const fees=(X.payments||[]).filter(p=>!p.voided).reduce((t,p)=>t+N(p.fee),0);
  if(fees>0)lines.push({k:"fees",name:"Card & bank fees",amt:fees,how:"Smart Moving payments",real:true});
  else lines.push({k:"fees",name:"Card & bank fees",amt:rev*N(D.card_fee_pct||3.8)/100,how:`${N(D.card_fee_pct||3.8)}% of revenue (P&L processing fees ÷ sales)`});
  /* other Smart Moving expenses (truck, materials …) from the estimated profitability copy, minus crew/sales already counted */
  const ex=X.exp&&X.exp.other;if(Array.isArray(ex)){const o2=ex.filter(x=>!/fuel/i.test(x.name||"")).reduce((t,x)=>t+N(x.total),0);if(o2>0)lines.push({k:"other",name:"Other job costs",amt:o2,how:"Smart Moving estimated expenses (truck, materials)"})}
  /* lead cost */
  const lp=N(((o.extra||{}).lead_price)||((o.extra||{}).xd&&o.extra.xd.lead_price));if(lp>0)lines.push({k:"lead",name:"Lead cost",amt:lp,how:"Lead price"});
  /* job expenses added by hand */
  ((o.extra||{}).job_expenses||[]).forEach((x,i)=>lines.push({k:"man",i,job:x.job,st:x.st,name:x.category||x.name||"Expense",amt:N(x.amount),how:"added by hand"+(x.note?" · "+x.note:""),real:true}));
  /* Settings, Profitability, Automatic Expense Rules: payroll taxes, workers' comp and truck cost, the way Smart Moving adds them to a job. A switched-off rule takes its line away */
  const RU=RULES||{},on=RU.on||{},add=[];
  const OFF={crew:"crewPayroll",sales:"salesCommission",fuel:"fuelCost",fees:"creditCardProcessingFees",lead:"leadCost"};
  for(let i=lines.length-1;i>=0;i--)if(OFF[lines[i].k]&&on[OFF[lines[i].k]]===false)lines.splice(i,1);
  const wage=k=>lines.filter(l=>l.k===k).reduce((t,l)=>t+l.amt,0),W=wage("crew"),SW=wage("sales");
  if(on.payrollTaxes&&N(RU.tax)>0&&W+SW>0)add.push({k:"tax",name:"Payroll taxes",amt:(W+SW)*N(RU.tax)/100,how:`${N(RU.tax)}% of wages and commission`});
  if(on.workersComp&&W*N(RU.wcCrew)+SW*N(RU.wcSales)>0)add.push({k:"wc",name:"Workers' comp",amt:(W*N(RU.wcCrew)+SW*N(RU.wcSales))/100,how:`${N(RU.wcCrew)}% of crew pay, ${N(RU.wcSales)}% of commission`});
  if(on.truckExpenses&&!lines.some(l=>l.k==="other")){const a=mi*N(RU.truckMile)+N(RU.truckFlat);if(a>0)add.push({k:"truck",name:"Truck expenses",amt:a,how:`${R(mi)} round-trip miles × ${M(RU.truckMile)}/mile`})}
  const added=add.reduce((t,l)=>t+l.amt,0),at=lines.findIndex(l=>l.k==="man");lines.splice(at<0?lines.length:at,0,...add);
  const direct=lines.reduce((t,l)=>t+l.amt,0);
  /* overhead share. Insurance, taxes and truck repairs are in the yearly bills too, so what was just counted on the job is taken off there */
  const m=monthOf(o),jm=N((pm.jobs||{})[m]),jobsM=jm>=15?jm:N(pm.jobs_avg||38),ads=N((pm.advertising||{})[m]??pm.advertising_avg),fixed=N(pm.fixed_total),yearly=N(pm.yearly_total)+N(pm.truck_purchases_yearly);
  const oh=[{name:"Office & admin",amt:fixed/jobsM,how:`${M(fixed)} fixed per month ÷ ${R(jobsM)} jobs`},
            {name:"Marketing",amt:ads/jobsM,how:`${M(ads)} advertising ${(pm.advertising||{})[m]!=null?"in "+mName(m):"(monthly average)"} ÷ ${R(jobsM)} jobs`},
            {name:"Trucks, equipment, insurance & licenses",amt:Math.max(0,yearly/12/jobsM-added),how:`${M(yearly)} per year ÷ 12 ÷ ${R(jobsM)} jobs${added?`, minus ${M(added)} already counted on this job`:""}`}];
  const ohT=oh.reduce((t,l)=>t+l.amt,0);
  return {rev,revSrc,lines,direct,gross:rev-direct,oh,ohT,net:rev-direct-ohT,m,jobsM,partial:!(jm>=15)};
}

/* ---------- company by month (P&L) ---------- */
function monthTable(){
  return ""; /* removed from the job's Profitability tab at Daniel's request (Dec 13, 2026) */
  const pm=PM();if(!pm||!pm.months)return "";
  const ks=Object.keys(pm.months).sort();
  const rows=ks.map(k=>{const x=pm.months[k],net=x.sales-x.total,mk=pct(x.ads,x.sales);
    return `<tr><td>${mName(k).split(" ")[0]}</td><td class="r">${money0(x.sales)}</td><td class="r">${money0(x.crew)}</td><td class="r">${money0(x.fuel)}</td><td class="r">${money0(x.ads)}</td><td class="r">${mk.toFixed(1)}%</td><td class="r">${money0(x.total-x.crew-x.fuel-x.ads)}</td><td class="r ${net<0?"bad":"good"}">${money0(net)}</td><td class="r">${pct(net,x.sales).toFixed(1)}%</td><td class="r">${x.jobs}</td><td class="r">${x.jobs?money0(net/x.jobs):"—"}</td></tr>`}).join("");
  const S=ks.reduce((a,k)=>{const x=pm.months[k];a.s+=x.sales;a.t+=x.total;a.c+=x.crew;a.f+=x.fuel;a.a+=x.ads;a.j+=x.jobs;return a},{s:0,t:0,c:0,f:0,a:0,j:0}),SN=S.s-S.t;
  return `<div class="card"><div class="hd"><h3>Company profitability by month</h3><span class="sp"></span><span class="muted" style="font-size:12px">from the 2026 P&L sheet · jobs from the CRM</span></div>
   <div style="overflow-x:auto"><table class="mt"><thead><tr><th>Month</th><th class="r">Revenue</th><th class="r">Crew</th><th class="r">Fuel</th><th class="r">Advertising</th><th class="r">Marketing Spend %</th><th class="r">Other costs</th><th class="r">Net</th><th class="r">Net %</th><th class="r">Jobs</th><th class="r">Net / job</th></tr></thead>
   <tbody>${rows}<tr class="tot"><td>Total</td><td class="r">${money0(S.s)}</td><td class="r">${money0(S.c)}</td><td class="r">${money0(S.f)}</td><td class="r">${money0(S.a)}</td><td class="r">${pct(S.a,S.s).toFixed(1)}%</td><td class="r">${money0(S.t-S.c-S.f-S.a)}</td><td class="r">${money0(SN)}</td><td class="r">${pct(SN,S.s).toFixed(1)}%</td><td class="r">${S.j}</td><td class="r">${S.j?money0(SN/S.j):"—"}</td></tr></tbody></table></div></div>`;
}

/* ---------- the tab ---------- */
const prevTab=()=>window.tabProfitBasic;
/* the rules live in Smart Moving's copy, a change made in our Settings wins. Read once per visit, the page is drawn again when they are in */
let RULES=null,RUP=null;
const avg=L=>{const v=L.map(N).filter(x=>x>0);return v.length?v.reduce((a,b)=>a+b,0)/v.length:0};
function loadRules(){
  if(RUP)return RUP;const B="profitability/automatic-expense-rules",ed=k=>SET["smx:"+B+(k?"/"+k:"")];
  return RUP=restCall("crm_sm_settings",{keys:["profit:rules","page:"+B]},true).then(d=>{
    const pr=d["profit:rules"]||{},g=k=>ed(k)||pr[k]||{},pg=((d["page:"+B]||{}).data||{})["/settings/"+B]||{},b=avg(Object.values(g("workers-comp-by-branch"))),ro=g("workers-comp-by-role"),wc=x=>!x||x.applyBranch?b:N(x.rate),T=Object.values(g("truck-expenses").trucks||{});
    RULES={on:Object.assign({},pg,ed("")||{}),tax:avg(Object.values(g("payroll-taxes"))),wcCrew:wc(ro.crew),wcSales:wc(ro.sales),truckMile:avg(T.filter(t=>t.type!=="FlatFee").map(t=>t.perMile)),truckFlat:avg(T.filter(t=>t.type==="FlatFee").map(t=>t.flat))};
  }).catch(()=>{RUP=null;RULES=RULES||{}})}
function tabProfitPL(){
  const ob=$("#obody");if(!ob)return;
  const admin=typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin";
  if(!admin||!PM()){if(typeof prevTab()==="function")return prevTab()();ob.innerHTML='<div class="card">Profitability is shown to admins only.</div>';return}
  if(!RULES){const id=P.opp.id;ob.innerHTML='<div class="pf"><div class="card muted">Loading…</div></div>';loadRules().then(()=>{if(P&&P.opp&&P.opp.id===id&&ST.otab==="profit")tabProfitPL()});return}
  const o=P.opp,J=jobNumbers(),pm=PM(),D=pm.direct||{};
  const kp=(l,v,sub,cls)=>`<div class="card"><div class="lbl">${l}</div><div class="kv ${cls||""}">${v}${sub?`<small>${sub}</small>`:""}</div></div>`;
  const CAT={crew:"Payroll",sales:"Sales Commission",fuel:"Fuel Cost",fees:"Card & Bank Fees",other:"Other Job Costs",lead:"Lead Cost",tax:"Payroll Taxes",wc:"Workers' Comp",truck:"Truck Expenses"},jn=o.quote_number+"-1",svc=o.service_type||"Moving",how=l=>l.how+(l.real||/^estimated/.test(l.how)?"":" (estimate)");
  const CK='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" aria-label="Yes"><path d="M5 13l5 5 9-11"/></svg>';
  ob.innerHTML=`<div class="pf"><div class="col">
   <div class="hd"><h2 class="t">Profitability - #${o.quote_number}</h2><span class="sp"></span><button class="btn pri" data-act="pfrecalc">Recalculate Expenses</button></div>
   <div class="kp">${kp("Profit",M(J.gross),pct(J.gross,J.rev).toFixed(1)+"%",J.gross<0?"bad":"good")}${kp("Revenue",M(J.rev),"","")}${kp("Expenses",M(J.direct),"","")}</div>
   <div class="card pf-x"><div class="hd"><h3 title="Revenue: ${esc(J.revSrc)}">Expenses</h3><button class="btn sm" data-act="pjadd">Add Expense</button><span class="sp"></span><button class="pf-fold" data-act="pftoggle" aria-label="${OPEN?"Collapse":"Expand"}" aria-expanded="${OPEN}">${OPEN?"⌃":"⌄"}</button></div>
    ${OPEN?`<div class="tw"><table><thead><tr>${["Category","Service Type","Job #","Claim #","Description"].map(h=>`<th class="thsort">${h}</th>`).join("")}<th>Auto-generated <span title="The check mark indicates expenses that are automatically created.">ⓘ</span></th><th class="r thsort">Total</th><th></th></tr></thead><tbody>
    ${J.lines.map(l=>`<tr><td>${esc(CAT[l.k]||l.name)}</td><td>${esc(l.k==="man"?l.st||"--":svc)}</td><td>${esc(l.k==="man"?l.job||"--":jn)}</td><td>--</td><td>${esc(l.k==="man"?l.how.replace(/^added by hand( · )?/,"")||"--":how(l))}</td><td>${l.k==="man"?"":CK}</td><td class="r" data-s="${R(l.amt)}">${M(l.amt)}</td><td class="r">${l.k==="man"?`<details class="pjm"><summary class="kb" aria-label="Expense menu">⋮</summary><div><button data-act="pjadd" data-i="${l.i}">Edit</button><button data-act="pjdel" data-i="${l.i}">Delete</button></div></details>`:window.pjRoMenu?pjRoMenu("Calculated automatically"):""}</td></tr>`).join("")}</tbody>
    <tfoot><tr class="tot"><td colspan="6">Total Expenses</td><td class="r">${M(J.direct)}</td><td></td></tr></tfoot></table></div>`:""}</div>
  </div><details class="pf-m"><summary>Overhead and net profit</summary><div class="col">
   <div class="card"><div class="hd"><h3>Overhead share · ${mName(J.m)}</h3><span class="sp"></span><span class="muted" style="font-size:12px">${J.partial?"month not finished: using the average of "+R(pm.jobs_avg)+" jobs/month":R(J.jobsM)+" jobs done that month"}</span></div>
    <table><tbody>${J.oh.map(l=>`<tr><td>${esc(l.name)}</td><td class="muted">${esc(l.how)}</td><td class="r">${M(l.amt)}</td></tr>`).join("")}
    <tr class="tot"><td>Overhead share</td><td></td><td class="r">${M(J.ohT)}</td></tr>
    <tr class="net"><td>Net profit</td><td class="muted">${pct(J.net,J.rev).toFixed(1)}% of revenue</td><td class="r ${J.net<0?"bad":"good"}">${M(J.net)}</td></tr></tbody></table></div>
   ${monthTable()}
   <div class="card"><div class="hd"><h3>Assumptions</h3><span class="sp"></span><a class="lnk" data-act="pfedit">Edit</a></div>
    <table><tbody>
     <tr><td>Crew cost per mover-hour</td><td class="r">${M(D.crew_hour)}</td></tr>
     <tr><td>Fuel per mile</td><td class="r">${M(D.fuel_mile)}</td></tr>
     <tr><td>Sales commission</td><td class="r">${N(D.sales_pct)}% + ${M(D.sales_per_job)}</td></tr>
     <tr><td>Card & bank fees</td><td class="r">${N(D.card_fee_pct)}%</td></tr>
     <tr><td>Fixed costs per month</td><td class="r">${money0(pm.fixed_total)}</td></tr>
     <tr><td>Yearly costs</td><td class="r">${money0(pm.yearly_total)}</td></tr>
     <tr><td>Truck purchases per year</td><td class="r">${money0(pm.truck_purchases_yearly||0)}</td></tr>
     <tr><td>Advertising per month (avg)</td><td class="r">${money0(pm.advertising_avg)}</td></tr></tbody></table>
    <p class="muted" style="font-size:12px;margin:10px 0 0">${esc(pm.notes||"")} Source: ${esc(pm.source||"P&L")}.</p></div>
   <div class="card"><div class="hd"><h3>What goes where</h3></div><p class="muted" style="font-size:12.5px;margin:8px 0 0">
    <b>Per job:</b> crew, sales commission, fuel, card fees, lead cost, payroll taxes, workers' comp, truck cost (rates in Settings, Automatic Expense Rules), extra expenses you add.<br><b>Every month:</b> rent & office, utilities, software, office/sales hourly staff, travel, uniforms, dump fees, plus that month's advertising, split over the month's jobs.<br><b>Every year:</b> truck repairs, moving equipment, insurance, taxes & licenses and truck purchases, spread 1/12 per month.</p></div>
  </div></details></div>`;
}
window.tabProfit=tabProfitPL;
let OPEN=true; /* the Expenses card is unfolded */
let SAVING=false; /* a double click must not add or delete two */

Object.assign(ACT,{
 pftoggle:()=>{OPEN=!OPEN;tabProfitPL()},
 pfrecalc:()=>{RULES=RUP=null;tabProfitPL();toast("Expenses recalculated")},
 pfaddexp:()=>modal(`<h2>Add expense</h2><p class="mut sml" style="margin:0 0 10px">A cost for this job only (materials, tolls, parking, extra helper …).</p><label>Name<input id="pf_n" placeholder="e.g. Parking ticket"></label><label>Amount $<input id="pf_a" type="number" step="0.01" min="0"></label><label>Note<input id="pf_note"></label>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pfaddexpgo">Add</button></div>`),
 pfaddexpgo:async el=>{const n=$("#pf_n").value.trim(),a=N($("#pf_a").value);if(!n||!(a>0))return toast("Type a name and an amount",true);if(SAVING)return;SAVING=true;if(el)el.disabled=true;
   const cur=((P.opp.extra||{}).job_expenses||[]).concat({name:n,amount:R(a),note:$("#pf_note").value.trim(),at:new Date().toISOString(),by:(BOOT.me&&BOOT.me.name)||""});
   try{const b=await restCall("crm_sales",{action:"extra_save",p:{id:P.opp.id,key:"job_expenses",value:cur,log:"Expense added: "+n+" "+money(a)}},true);if(b&&b.opp)setBundle(b);else{P.opp.extra=Object.assign({},P.opp.extra,{job_expenses:cur})}closeModal();tabProfitPL();toast("Expense added")}catch(e){if(el)el.disabled=false;fail(e)}finally{SAVING=false}},
 pfdelexp:async el=>{if(SAVING)return;SAVING=true;const i=+el.dataset.i,cur=((P.opp.extra||{}).job_expenses||[]).filter((_,k)=>k!==i);
   try{const b=await restCall("crm_sales",{action:"extra_save",p:{id:P.opp.id,key:"job_expenses",value:cur,log:"Expense removed"}},true);if(b&&b.opp)setBundle(b);else{P.opp.extra=Object.assign({},P.opp.extra,{job_expenses:cur})}tabProfitPL()}catch(e){fail(e)}finally{SAVING=false}},
 pfedit:()=>{const pm=PM(),D=pm.direct||{};const f=(id,l,v,st)=>`<label>${l}<input id="${id}" type="number" step="${st||"0.01"}" value="${esc(v)}"></label>`;
   modal(`<h2>Profitability assumptions</h2><p class="mut sml" style="margin:0 0 10px">Used for jobs without Smart Moving payroll. Built from the 2026 P&L; change them any time.</p>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${f("pf_ch","Crew cost per mover-hour $",D.crew_hour)}${f("pf_fm","Fuel per mile $",D.fuel_mile)}${f("pf_sp","Sales commission %",D.sales_pct,"0.1")}${f("pf_sj","Sales $ per booked job",D.sales_per_job)}${f("pf_cf","Card & bank fees %",D.card_fee_pct,"0.1")}${f("pf_tp","Truck purchases per year $",pm.truck_purchases_yearly||0,"1")}${f("pf_fx","Fixed costs per month $",pm.fixed_total,"1")}${f("pf_ad","Advertising per month (avg) $",pm.advertising_avg,"1")}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pfeditgo">Save</button></div>`)},
 pfeditgo:async()=>{const pm=JSON.parse(JSON.stringify(PM()));const g=id=>N($("#"+id).value);
   pm.direct=Object.assign({},pm.direct,{crew_hour:g("pf_ch"),fuel_mile:g("pf_fm"),sales_pct:g("pf_sp"),sales_per_job:g("pf_sj"),card_fee_pct:g("pf_cf")});
   pm.truck_purchases_yearly=g("pf_tp");pm.fixed_total=g("pf_fx");pm.advertising_avg=g("pf_ad");pm.edited_at=new Date().toISOString();
   try{await api("setting_save",{key:"profit_model",value:pm});SET.profit_model=pm;closeModal();tabProfitPL();toast("Saved")}catch(e){fail(e)}}
});
if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp"&&typeof ST!=="undefined"&&ST.otab==="profit"&&typeof renderOpp==="function"){try{renderOpp()}catch(_){}}
})();
