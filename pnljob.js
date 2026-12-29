/* ============ Job Profitability tab laid out like SmartMoving's "Profitability" tab, by job.
   1) SmartMoving's own expense lines for the job (read-only copy in sm_profit_exp: payroll, fuel, truck,
      workers' comp, payroll taxes, sales commission, card fees, materials ...), exactly as SM shows them.
   2) The job's share of the P&L (crm_settings 'profit_pl', from the 2026 P&L sheet): for every P&L line,
      that month's amount minus what SmartMoving already counts for the same kind of cost that month,
      split evenly over the jobs done that month. Yearly bills (insurance, taxes & licenses, truck repairs,
      moving equipment, software) are spread evenly over the year first. Months without a P&L use the
      Jan-Oct 2026 totals ÷ the jobs done in those months.
   So the jobs of a month add up to that month's P&L expenses (yearly bills smoothed over the year).
   Admin only. Read-only toward SmartMoving; "Add Expense" saves to the CRM job only (extra.job_expenses,
   the same place profit.js keeps them). Loads after profit.js and falls back to it when SM has no copy. ============ */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined"){console.warn("pnljob.js: main CRM script not found");return}
const prev=window.tabProfit;
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const R=v=>Math.round(N(v)*100)/100;
const M=v=>{const x=R(v);return x<0?"-"+money(-x):money(x)};
const MANUAL=["Claims","Equipment Rental","Parking Fees, Tickets and Tolls","Parking Permits","Per Diem, Hotel, Airfare","Subcontractors","Weight Tickets"];
const S={q:null,d:null,err:null,sort:null,dir:1,open:true,loading:false};

const css=document.createElement("style");
css.textContent=`
.pj{font-size:14px;color:rgba(0,0,0,.87);display:flex;flex-direction:column;gap:16px}
.pj .card{box-shadow:0 2px 2px rgba(0,0,0,.2);border-radius:4px;padding:16px;background:#fff}
.pj .hd{display:flex;align-items:center;gap:10px}.pj .hd .sp{flex:1}
.pj h2.t{font-size:24px;font-weight:400;margin:0}.pj h3{margin:0;font-size:16px;font-weight:400}
.pj .rb{background:#306eba;color:#fff;border:0;border-radius:4px;padding:8px 14px;font-size:14px;cursor:pointer}
.pj .kp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}@media(max-width:800px){.pj .kp{grid-template-columns:1fr}}
.pj .lbl{font-size:10px;font-weight:500;letter-spacing:1.6px;color:rgba(0,0,0,.64);text-transform:uppercase}
.pj .kv{font-size:24px;margin-top:6px;display:flex;align-items:baseline;gap:10px}.pj .kv small{font-size:14px;color:rgba(0,0,0,.6)}
.pj .ks{font-size:12px;color:rgba(0,0,0,.55);margin-top:4px}
.pj .good{color:#2e9d48}.pj .bad{color:#c62828}
.pj .chipb{background:#e1efff;color:#306eba;border-radius:3px;padding:4px 8px;font-size:12px;font-weight:500;border:0;cursor:pointer;display:inline-flex;align-items:center;gap:4px}
.pj .chv{background:none;border:0;cursor:pointer;color:rgba(0,0,0,.6);font-size:16px;padding:2px 6px}
.pj .tw{overflow-x:auto}
.pj table{width:100%;border-collapse:collapse;margin-top:12px;border:1px solid #e3e7ec}
.pj th{font-size:12px;font-weight:500;text-transform:uppercase;text-align:left;padding:10px 8px;border-bottom:1px solid #e3e7ec;white-space:nowrap;cursor:pointer;user-select:none}
.pj th .ar{color:rgba(0,0,0,.4);font-size:11px;margin-left:3px}
.pj td{padding:11px 8px;border-bottom:1px solid #eef1f4;vertical-align:top}
.pj .r{text-align:right;white-space:nowrap}.pj .c{text-align:center}
.pj td.ds{color:rgba(0,0,0,.7);max-width:420px}
.pj tr.pl td{background:#fbfcfe}
.pj tr.tot td{font-weight:600;background:#f6f8fa}
.pj .tg{font-size:10.5px;border-radius:3px;padding:1px 6px;font-weight:600;white-space:nowrap;background:#eef1f4;color:rgba(0,0,0,.6)}
.pj .tg.crm{background:#fff3e0;color:#b45309}
.pj .ok{color:#2e9d48;font-weight:700}
.pj .kb{background:none;border:0;cursor:pointer;font-size:18px;line-height:1;color:rgba(0,0,0,.55);padding:0 6px}
.pj .note{font-size:12.5px;color:rgba(0,0,0,.6);margin:10px 2px 0;line-height:1.5}
.pj .empty{text-align:center;padding:36px 10px;color:rgba(0,0,0,.6)}.pj .empty b{display:block;font-size:16px;font-weight:500;color:rgba(0,0,0,.8);margin:8px 0 4px}
.pj .mt td,.pj .mt th{font-size:12.5px;padding:7px 6px}
.pjp{position:fixed;top:0;right:0;bottom:0;width:380px;max-width:100%;background:#fff;box-shadow:-2px 0 8px rgba(0,0,0,.25);z-index:200;display:flex;flex-direction:column;font-size:14px}
.pjp .ph{background:#306eba;color:#fff;display:flex;align-items:center;padding:14px 16px;font-size:18px}.pjp .ph .sp{flex:1}.pjp .ph button{background:none;border:0;color:#fff;font-size:22px;cursor:pointer}
.pjp .pb{padding:16px;display:flex;flex-direction:column;gap:14px;flex:1;overflow:auto}
.pjp label{display:flex;flex-direction:column;gap:5px;font-size:12px;color:rgba(0,0,0,.64)}
.pjp select,.pjp input,.pjp textarea{font:inherit;font-size:14px;padding:8px;border:1px solid #cfd6de;border-radius:4px}
.pjp .dl{display:flex;align-items:center;border:1px solid #cfd6de;border-radius:4px}.pjp .dl span{padding:0 8px;color:rgba(0,0,0,.55)}.pjp .dl input{border:0;flex:1}
.pjp .pf{display:flex;gap:8px;justify-content:flex-end;padding:12px 16px;border-top:1px solid #e3e7ec}
.pjp .pf button{border-radius:4px;padding:8px 14px;font-size:14px;cursor:pointer;border:1px solid #cfd6de;background:#fff}.pjp .pf .go{background:#306eba;color:#fff;border-color:#306eba}
.pjbg{position:fixed;inset:0;background:rgba(0,0,0,.25);z-index:199}
.pjm{position:relative;display:inline-block}.pjm summary{list-style:none}.pjm summary::-webkit-details-marker{display:none}
.pjm>div{position:absolute;right:0;top:24px;z-index:20;background:#fff;border-radius:4px;box-shadow:0 2px 8px rgba(0,0,0,.35);min-width:120px;padding:4px 0}
.pjm>div button{display:block;width:100%;text-align:left;background:none;border:0;padding:9px 16px;font-size:14px;cursor:pointer;color:rgba(0,0,0,.87)}
#view .pj{gap:24px}#view .pj .kp{gap:24px}#view .pj .kp .card{min-height:107px;padding:20px 24px}#view .pj .card{padding:16px 24px}
#view .pj .kv{font-size:24px;line-height:36px;margin-top:4px}#view .pj .kv small{font-weight:500}#view .pj .hd h3{line-height:30px}
#view .pj .rb{min-height:45px;font-size:16px;font-weight:600;padding:9px 16px;border-radius:3px}
#view .pj table{font-size:14px;line-height:21px}#view .pj thead th{height:35px;padding:0 8px}#view .pj tbody td{height:37px;padding:7px 8px}#view .pj tr.tot td{font-weight:700}
#view .pj .tw{margin-top:12px}#view .pj .tw table{margin-top:0}#view .pj .tw tbody td{padding:7px 12px!important}#view .pj .tw thead th{padding:7px 12px!important}
#view .pj .tw:has(.pjm[open]){overflow:visible}`;
document.addEventListener("click",e=>document.querySelectorAll(".pjm[open]").forEach(d=>{if(!d.contains(e.target))d.open=false}));
document.head.appendChild(css);

function mName(m){const [y,mo]=String(m).split("-");return new Date(+y,+mo-1,15).toLocaleDateString("en-US",{month:"long",year:"numeric"})}
function mShort(m){const [y,mo]=String(m).split("-");return new Date(+y,+mo-1,15).toLocaleDateString("en-US",{month:"short",year:"numeric"})}

/* ---------- the job's share of the P&L ---------- */
function plShare(pl,months,m){
  const pm=(pl&&pl.months)||{},keys=Object.keys(pm).sort(),lines=(pl&&pl.lines)||[];
  const smCat=(k,cats)=>cats.reduce((t,c)=>t+N(((months[k]||{}).cat||{})[c]),0);
  const avg=L=>keys.length?keys.reduce((t,k)=>t+N(pm[k].pl[L.pl]),0)/keys.length:0;
  const own=!!(pm[m]&&months[m]&&N(months[m].jobs)>0);
  const used=keys.filter(k=>months[k]&&N(months[k].jobs)>0),jobsAll=used.reduce((t,k)=>t+N(months[k].jobs),0);
  const rows=lines.map(L=>{
    const sm=L.sm||[];
    if(own){
      const jobs=N(months[m].jobs),pa=L.spread==="year"?avg(L):N(pm[m].pl[L.pl]),sa=smCat(m,sm);
      return {L,amt:(pa-sa)/jobs,pa,sa,jobs,own:true};
    }
    const pa=used.reduce((t,k)=>t+(L.spread==="year"?avg(L):N(pm[k].pl[L.pl])),0),sa=used.reduce((t,k)=>t+smCat(k,sm),0);
    return {L,amt:jobsAll?(pa-sa)/jobsAll:0,pa,sa,jobs:jobsAll,own:false};
  });
  return {rows,own,range:used.length?mShort(used[0])+" – "+mShort(used[used.length-1]):"",jobs:own?N(months[m].jobs):jobsAll};
}
window.pnlJobShare=plShare;

function descFor(r,m,sh){
  const L=r.L,smTxt=(L.sm||[]).join(", ");
  const base=r.own?(L.spread==="year"?`P&L ${L.pl}, yearly bills spread evenly: ${money0(r.pa)} a month`:`${mName(m)} P&L ${L.pl}: ${money0(r.pa)}`)
                  :`P&L ${sh.range} ${L.pl}: ${money0(r.pa)} total (no P&L for ${mName(m)} yet)`;
  const minus=r.sa?`, minus ${money0(r.sa)} already in SmartMoving's ${smTxt} lines`:"";
  return `${base}${minus}, ÷ ${r.jobs} jobs`;
}

/* ---------- rows ---------- */
function buildRows(d){
  const o=P.opp,j=d.job,m=j.month||String(o.service_date||"").slice(0,7)||new Date().toISOString().slice(0,7);
  const rows=[];
  (j.expenses||[]).forEach(e=>rows.push({src:"sm",cat:e.category||"",st:e.serviceType||"",job:e.jobNumber||"",claim:e.claimNumber||"",desc:e.description||"",auto:!!e.isAutomatedExpense,total:N(e.total)}));
  ((o.extra||{}).job_expenses||[]).forEach((x,i)=>rows.push({src:"crm",i,cat:x.category||x.name||"Expense",st:x.st||"Moving",job:x.job||(o.quote_number+"-1"),claim:"",desc:x.note||"",auto:false,total:N(x.amount)}));
  const sh=plShare(d.pl,d.months||{},m);
  sh.rows.forEach(r=>{if(Math.abs(r.amt)>=0.005)rows.push({src:"pl",cat:r.L.name,st:"",job:"",claim:"",desc:descFor(r,m,sh),auto:true,total:r.amt})});
  return {rows,m,sh};
}
function sorted(rows){
  if(!S.sort)return rows;
  const k=S.sort,dir=S.dir;
  return rows.slice().sort((a,b)=>{const x=a[k],y=b[k];if(typeof x==="number"||typeof x==="boolean")return (Number(x)-Number(y))*dir;return String(x).localeCompare(String(y))*dir});
}

/* ---------- render ---------- */
/* SmartMoving's rows have a menu with Edit and Delete; a line that is not ours to change shows them switched off, with the reason */
const roMenu=window.pjRoMenu=t=>`<details class="pjm"><summary class="kb" aria-label="Expense menu">⋮</summary><div><button disabled title="${esc(t)}">Edit</button><button disabled title="${esc(t)}">Delete</button></div></details>`;
/* one question at a time for a job; the answer for a job that was left in the meantime is dropped */
function load(q){
  if(S.lq===q&&S.lp)return S.lp;
  S.lq=q;
  const p=S.lp=(async()=>{let d=null,err=null;try{d=await restCall("crm_profit",{p:{q}},true)||{}}catch(e){err=String(e&&e.message||e)}
    if(S.lp===p){S.d=d;S.err=err;S.q=q;S.at=Date.now();S.lp=S.lq=null}})();
  return p;
}
function tabPnlJob(){
  const ob=$("#obody");if(!ob)return;
  const admin=typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin";
  if(!admin){salesMargin(ob);return}
  const o=P.opp,q=+o.quote_number;
  if(S.q!==q||S.lp||!S.d&&(!S.err||Date.now()-S.at>15000)){
    ob.innerHTML=`<div class="pj"><div class="hd"><h2 class="t">Profitability - #${esc(o.quote_number)}</h2></div><div class="card muted">Loading…</div></div>`;
    load(q).then(()=>{if(P&&P.opp&&+P.opp.quote_number===q&&ST.otab==="profit")tabPnlJob()});return;
  }
  if(S.err){ob.innerHTML=`<div class="pj"><div class="hd"><h2 class="t">Profitability - #${esc(o.quote_number)}</h2></div><div class="card">The numbers did not load: ${esc(S.err)} <button class="chipb" data-act="pjrecalc">Try Again</button></div></div>`;return}
  if(!S.d.job){if(typeof prev==="function")return prev();ob.innerHTML=`<div class="card">${esc(S.err||"No Smart Moving profitability for this job yet.")}</div>`;return}
  draw(ob);
}
/* the target is for the job's own costs, so it is compared with the job lines, not with the company's share */
const tgt=o=>window.crmProfit?` · target ${crmProfit.target(o.move_type)}%`:"";
/* sales staff: only this job's profit percentage (crm_job_margin returns the % and nothing else) */
const SM={};
function salesMargin(ob){
  const o=P.opp,q=+o.quote_number;
  const shell=inner=>`<div class="pj"><div class="hd"><h2 class="t">Profitability - #${esc(o.quote_number)}</h2></div><div class="kp"><div class="card"><div class="lbl">Profit margin</div>${inner}</div></div></div>`;
  if(!(q in SM)){ob.innerHTML=shell('<div class="kv">…</div>');
    restCall("crm_job_margin",{p:{q}},true).then(r=>{SM[q]=r&&r.pct!=null?+r.pct:null}).catch(()=>{if(P&&P.opp&&+P.opp.quote_number===q&&ST.otab==="profit")$("#obody").innerHTML=shell('<div class="ks">The number did not load. Open this tab again in a moment.</div>');return 1}).then(e=>{if(!e&&P&&P.opp&&+P.opp.quote_number===q&&ST.otab==="profit")salesMargin($("#obody"))});return}
  const v=SM[q];
  ob.innerHTML=shell(v==null?'<div class="ks">Shown once the job is done and its expenses are in.</div>':`<div class="kv ${v<0?"bad":"good"}">${v.toFixed(1)}%</div><div class="ks">Profit after job costs and this job's share of company costs.</div>`);
}
function draw(ob){
  const o=P.opp,d=S.d,j=d.job,T=j.totals||{},B=buildRows(d),rows=sorted(B.rows);
  const cf=(P.acctFinal||P.acct_final||{}).final_total,rev=cf!=null&&cf!==""?N(cf):N(T.revenue), /* a job finalized in the CRM: its final bill */
        smExp=N(T.expenses),crmExp=B.rows.filter(r=>r.src==="crm").reduce((t,r)=>t+r.total,0),
        plExp=B.rows.filter(r=>r.src==="pl").reduce((t,r)=>t+r.total,0),exp=smExp+crmExp+plExp,profit=rev-exp,pp=rev?profit/rev*100:0;
  const smProfit=N(T.profit),smPct=N(T.profitPercentage);
  const col=(k,l,cls)=>`<th class="${cls||""}" data-act="pjsort" data-k="${k}">${l}<span class="ar">${S.sort!==k?"⇅":S.dir>0?"▲":"▼"}</span></th>`;
  const tr=r=>`<tr class="${r.src==="pl"?"pl":""}"><td>${esc(r.cat)}${r.src==="pl"?' <span class="tg">P&amp;L</span>':r.src==="crm"?' <span class="tg crm">CRM</span>':""}</td><td>${esc(r.st||"--")}</td><td>${esc(r.job||"--")}</td><td>${esc(r.claim||"--")}</td><td class="ds">${esc(r.desc||"--")}</td><td class="c">${r.auto?'<span class="ok">✓</span>':""}</td><td class="r">${M(r.total)}</td><td class="c">${r.src==="crm"?`<details class="pjm"><summary class="kb" aria-label="Expense menu">⋮</summary><div><button data-act="pjadd" data-i="${r.i}">Edit</button><button data-act="pjdel" data-i="${r.i}">Delete</button></div></details>`:r.src==="sm"?roMenu("SmartMoving's own expense, read only here"):""}</td></tr>`;
  const body=B.rows.length?`<div class="tw"><table><thead><tr>${col("cat","Category")}${col("st","Service type")}${col("job","Job #")}${col("claim","Claim #")}${col("desc","Description")}${col("auto",'Auto-generated <span title="The check mark indicates expenses that are automatically created.">ⓘ</span>',"c")}${col("total","Total","r")}<th></th></tr></thead>
     <tbody>${rows.map(tr).join("")}<tr class="tot"><td colspan="6">Total Expenses</td><td class="r">${M(exp)}</td><td></td></tr></tbody></table></div>`
    :`<div class="empty"><b>No expenses, yet.</b>Add expenses to this opportunity to calculate costs.</div>`;
  const zero=(d.pl&&d.pl.lines||[]).filter(L=>L.pl==="Loan Expenses").length?" Truck & loan payments are $0 in the P&L for Jan–Oct 2026, so no line shows for them.":"";
  const note=`Lines marked P&amp;L are this job's share of company costs: ${B.sh.own?`each ${esc(mName(B.m))} P&amp;L line, minus what SmartMoving already counts for that kind of cost, split over the ${B.sh.jobs} jobs done that month`:`no P&amp;L for ${esc(mName(B.m))} yet, so each P&amp;L line uses ${esc(B.sh.range)} minus SmartMoving's own lines, split over the ${B.sh.jobs} jobs done in those months`}. Yearly bills (insurance, taxes & licenses, truck repairs, moving equipment, software) are spread evenly over the year. A minus amount means SmartMoving's automatic estimate for that cost was higher than the real bills.${zero} SmartMoving lines copied ${esc(String(j.synced_at||"").slice(0,10))}.`;
  ob.innerHTML=`<div class="pj">
   <div class="hd"><h2 class="t">Profitability - #${esc(o.quote_number)}</h2><span class="sp"></span><button class="rb" data-act="pjrecalc">Recalculate Expenses</button></div>
   <div class="kp">
    <div class="card"><div class="lbl">Profit</div><div class="kv ${profit<0?"bad":""}">${M(profit)}<small>${pp.toFixed(2)}%</small></div><div class="ks">SmartMoving lines only: ${M(smProfit)} · ${smPct.toFixed(2)}%${tgt(o)}</div></div>
    <div class="card"><div class="lbl">Revenue</div><div class="kv">${M(rev)}</div></div>
    <div class="card"><div class="lbl">Expenses</div><div class="kv">${M(exp)}</div><div class="ks">Job lines ${M(smExp+crmExp)} · P&amp;L share ${M(plExp)}</div></div>
   </div>
   <div class="card"><div class="hd"><h3>Expenses</h3><button class="chipb" data-act="pjadd">Add Expense</button><span class="sp"></span><button class="chv" data-act="pjtoggle" title="Collapse">${S.open?"⌃":"⌄"}</button></div>
    ${S.open?body+`<p class="note">${note}</p>`:""}</div>
  </div>`;
}
window.tabProfit=tabPnlJob;

/* ---------- Add Expense panel (CRM only; nothing goes to SmartMoving) ---------- */
let SAVING=false; /* a double click must not add or delete two */
document.addEventListener("keydown",e=>{if(e.key==="Escape"){document.querySelectorAll(".pjm[open]").forEach(d=>d.open=false);closePanel()}});
function closePanel(){document.querySelectorAll(".pjp,.pjbg").forEach(x=>x.remove())}
async function saveExp(list,log){
  const b=await restCall("crm_sales",{action:"extra_save",p:{id:P.opp.id,key:"job_expenses",value:list,log}},true);
  if(b&&b.opp&&typeof setBundle==="function")setBundle(b);else P.opp.extra=Object.assign({},P.opp.extra,{job_expenses:list});
}
Object.assign(ACT,{
 pjsort:el=>{const k=el.dataset.k;if(S.sort===k)S.dir=-S.dir;else{S.sort=k;S.dir=1}tabPnlJob()},
 pjtoggle:()=>{S.open=!S.open;tabPnlJob()},
 pjrecalc:async el=>{const q=+P.opp.quote_number;if(el)el.disabled=true;await load(q);if(!P||!P.opp||+P.opp.quote_number!==q||ST.otab!=="profit"||!$("#obody"))return;tabPnlJob();if(S.err)toast("The numbers did not load",true);else toast("Expenses recalculated")},
 pjadd:el=>{closePanel();const q=P.opp.quote_number,L=(P.opp.extra||{}).job_expenses||[],ei=el&&el.dataset.i!=null&&el.dataset.i!==""?+el.dataset.i:-1,E=L[ei]||null,ec=E?E.category||E.name||"":"";
   const jobs=[...new Set([q+"-1"].concat(((S.d&&S.d.job||{}).expenses||[]).map(e=>e.jobNumber).filter(Boolean),E&&E.job?[E.job]:[]))].sort();
   let cats=(window.crmList&&window.crmList("profitability/manual-expense-categories"))||MANUAL;if(ec&&!cats.includes(ec))cats=cats.concat(ec);
   document.body.insertAdjacentHTML("beforeend",`<div class="pjbg" data-act="pjclose"></div><div class="pjp"><div class="ph">${E?"Edit":"Add"} Expense<span class="sp"></span><button data-act="pjclose" title="Close">×</button></div>
    <div class="pb"><label>Category *<select id="pj_c"><option value=""></option>${cats.map(c=>`<option ${c===ec?"selected":""}>${esc(c)}</option>`).join("")}</select></label>
     <label>Job Name *<select id="pj_j">${jobs.map(j=>`<option value="${esc(j)}" ${E&&(E.job||q+"-1")===j?"selected":""}>${esc(P.opp.service_type||"Moving")} - ${esc(j)}</option>`).join("")}</select></label>
     <label>Description<textarea id="pj_d" rows="3">${esc(E&&E.note||"")}</textarea></label>
     <label>Total *<div class="dl"><span>$</span><input id="pj_t" type="number" step="0.01" min="0" value="${E?R(E.amount):""}"></div></label></div>
    <div class="pf"><button data-act="pjclose">Cancel</button><button class="go" data-act="pjaddgo" data-i="${E?ei:""}">${E?"Save":"+ Add Expense"}</button></div></div>`)},
 pjclose:()=>closePanel(),
 pjaddgo:async el=>{const c=$("#pj_c").value,jn=$("#pj_j").value,t=N($("#pj_t").value),ds=$("#pj_d").value.trim();
   if(!c||!(t>0))return toast("Pick a category and type a total",true);
   const old=(P.opp.extra||{}).job_expenses||[],i=el.dataset.i===""||el.dataset.i==null?-1:+el.dataset.i,E=old[i];
   const x={...(E||{}),name:c,category:c,job:jn,st:E&&E.st||P.opp.service_type||"Moving",amount:R(t),note:ds};if(E)x.edited_at=new Date().toISOString();else{x.at=new Date().toISOString();x.by=(BOOT.me&&BOOT.me.name)||""}
   const cur=E?old.map((y,k)=>k===i?x:y):old.concat(x);
   if(SAVING)return;SAVING=true;el.disabled=true;
   try{await saveExp(cur,(E?"Expense changed: ":"Expense added: ")+c+" "+money(t));closePanel();tabPnlJob();toast(E?"Expense saved":"Expense added")}catch(e){el.disabled=false;fail(e)}finally{SAVING=false}},
 pjdel:el=>{const i=+el.dataset.i;modal(`<h2>Delete expense</h2><p>Remove this expense from the CRM job? SmartMoving is not changed.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pjdelgo" data-i="${i}">Delete</button></div>`)},
 pjdelgo:async el=>{if(SAVING)return;SAVING=true;el.disabled=true;const i=+el.dataset.i,cur=((P.opp.extra||{}).job_expenses||[]).filter((_,k)=>k!==i);
   try{await saveExp(cur,"Expense removed");closeModal();tabPnlJob()}catch(e){el.disabled=false;fail(e)}finally{SAVING=false}}
});
if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp"&&typeof ST!=="undefined"&&ST.otab==="profit"&&typeof renderOpp==="function"){try{renderOpp()}catch(_){}}
})();
