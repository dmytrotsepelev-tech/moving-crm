/* SmartMoving Accounting records (owner: thread "CRM accounting = SmartMoving", Dec 20 2026).
   Route #smacct. Read-only screens laid out like SmartMoving's Accounting (Jobs | Payroll | Account Balances),
   over the copy in sm_acct_* / sm_payroll_* / sm_crew_members (filled by tools/sm-acct-copy.js), plus Crew History:
   who worked any past job and their phone numbers. Data: RPC crm_smacct. accounting.js is not edited; a
   "SmartMoving records" button is added to the Accounting header by DOM. */
(()=>{
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const st=document.createElement("style");st.textContent=`
.sa-note{font-size:12px;color:var(--muted);margin:-6px 0 10px}
.sa-tiles{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:0 0 16px}
@media(max-width:900px){.sa-tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
.sa-tile{background:var(--panel);border:1px solid var(--line);border-radius:4px;padding:12px 14px;display:flex;justify-content:space-between;align-items:center;gap:8px}
.sa-tile b{font-size:13px;font-weight:600;display:block}.sa-tile small{font-size:10.5px;color:var(--muted)}
.sa-tile span{font-size:18px;font-weight:500;color:#306eba}.sa-tile span.g{color:#3aa76d}.sa-tile span.o{color:#e8833a}
.sa-crumb{display:flex;align-items:center;gap:8px;font-size:20px;margin:4px 0 12px}.sa-crumb a{color:#306eba;cursor:pointer;font-size:16px}
.sa-sec{font-size:15px;font-weight:600;margin:14px 0 6px}
.sa-card{background:var(--panel);border:1px solid var(--line);border-radius:4px;margin-bottom:14px}
.sa-card h3{font-size:14px;margin:0;padding:10px 14px;border-bottom:1px solid var(--line)}
.sa-kv{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px 18px;padding:12px 14px;font-size:13px}
.sa-kv div small{display:block;color:var(--muted);font-size:11px}
.ac-t td.red,.sa-red{color:#e24a4a}.ac-t td.grn{color:#3aa76d}
.sa-stat{display:inline-block;padding:2px 7px;border-radius:3px;font-size:11px;font-weight:600;background:#222;color:#fff}
.sa-stat.c{background:#5cb85c}.sa-open{color:#3aa76d;font-weight:500}.sa-closed{color:var(--muted)}
.sa-ph a{color:#306eba}`;document.head.appendChild(st);

const call=async(action,p={})=>{setBusy(1);try{return await restCall("crm_smacct",{action,p},true)}finally{setBusy(-1)}};
const N=v=>{const n=parseFloat(v);return isFinite(n)?n:0};
const $m=v=>v==null||v===""?"--":money(N(v));
const $z=v=>N(v)?money(N(v)):"--";
const d8=v=>{const s=String(v||"");const x=s.length===8?s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6):s.slice(0,10);return x?sdate(x):"--"};
const dt=v=>v?new Date(v).toLocaleDateString("en-US"):"--";
const hrs=m=>N(m)?(Math.round(N(m)/60*100)/100).toString():"--";
const pct=r=>N(r)?Math.round(N(r)*1000)/10+"%":"--";
const fph=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:(p||"")};
const tel=p=>p?`<a class="sa-ph" href="tel:${esc(String(p).replace(/[^\d+]/g,""))}">${esc(fph(p))}</a>`:"--";
const admin=()=>BOOT&&BOOT.me&&BOOT.me.role==="admin";
const SA={sec:"jobs",tab:"all",q:"",from:"",to:"",off:0,year:"",pstat:"",poff:0,bq:"",boff:0,cq:"",cfrom:"",cto:"",coff:0,v:"list",id:null,per:null,dept:null,emp:null,info:null};
const TABS=[["pf","Pending Finalize"],["pc","Pending Close"],["closed","Closed"],["all","All"]];
const DEPT_LABEL={Foreman:"Crew Foreman",Crew:"Crew Member",Driver:"Driver",Sales:"Sales"};

function top(sec){const T=[["jobs","Jobs"]].concat(admin()?[["payroll","Payroll"]]:[]).concat([["balances","Account Balances"]]).concat(admin()?[["crew","Crew History"]]:[]);
  const I=SA.info;const note=I?`Copy of SmartMoving's Accounting · last copied ${I.last_copy?new Date(I.last_copy).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"--"} · read-only`:"";
  return ph("Accounting · SmartMoving records",(T.find(t=>t[0]===sec)||T[0])[1],`<a href="#accounting" class="btn sm">‹ CRM Accounting</a>`)+`<div class="sa-note">${note}</div><div class="subtabs" role="tablist">${T.map(t=>`<button role="tab" class="${t[0]===sec?"on":""}" data-act="sasec" data-s="${t[0]}">${t[1]}</button>`).join("")}</div>`}
function side(sec,C){if(sec!=="jobs")return `<nav class="ac-side"><button class="on"><span>${sec==="payroll"?"Pay Periods":sec==="balances"?"Account Balances":"Past Jobs' Crews"}</span></button></nav>`;
  return `<nav class="ac-side" aria-label="Jobs">${TABS.map(t=>`<button class="${SA.tab===t[0]?"on":""}" data-act="satab" data-t="${t[0]}"><span>${t[1]}</span>${C&&C[t[0]]!=null?`<i>${Number(C[t[0]]).toLocaleString()}</i>`:""}</button>`).join("")}</nav>`}
const shell=(sec,title,tot,body,C)=>top(sec)+`<div class="ac-wrap">${side(sec,C)}<div class="ac-main"><div class="ac-h"><h2>${title}</h2>${tot!=null?`<span class="ac-tot">${tot}</span>`:""}<span class="sp"></span></div>${body}</div></div>`;
const pager=(act,off,total,size=50)=>total>size?`<div class="ac-pg"><button data-act="${act}" data-d="${-size}" ${off?"":"disabled"}>‹ Previous</button><span>${off+1}–${Math.min(off+size,total)} of ${Number(total).toLocaleString()}</span><button data-act="${act}" data-d="${size}" ${off+size<total?"":"disabled"}>Next ›</button></div>`:"";
const railOn=()=>$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="accounting"));
const V=h=>{$("#view").innerHTML=h};

VIEWS.smacct=async()=>{railOn();if(!SA.info)SA.info=await call("info").catch(()=>null);
  if((SA.sec==="payroll"||SA.sec==="crew")&&!admin())SA.sec="jobs";
  if(SA.v==="job")return job();if(SA.v==="period")return period();if(SA.v==="dept")return dept();if(SA.v==="emp")return emp();if(SA.v==="person")return person();
  if(SA.sec==="payroll")return periods();if(SA.sec==="balances")return balances();if(SA.sec==="crew")return crew();return jobs()};

/* ---------------- Jobs ---------------- */
async function jobs(){const d=await call("jobs",{tab:SA.tab,q:SA.q,from:SA.from,to:SA.to,limit:50,offset:SA.off});
  const bar=`<div class="ac-bar"><label>Job date <input type="date" data-chg="sad" data-f="from" value="${SA.from}"> to <input type="date" data-chg="sad" data-f="to" value="${SA.to}"></label><span class="ac-sb"><input type="search" placeholder="Search jobs..." value="${esc(SA.q)}" data-chg="saq" aria-label="Search jobs"></span></div>`;
  const rows=d.rows.map(j=>`<tr class="rw" data-act="sajob" data-id="${esc(j.id)}"><td><span class="sa-stat ${j.status==="Closed"?"":"c"}">${esc(j.status||"")}</span></td><td class="w">${esc(j.customer||"")}</td><td><a data-act="sajob" data-id="${esc(j.id)}">${esc(j.job_number)}</a></td><td>${esc(j.type||"")}</td><td>${sdate(j.job_date)}</td><td class="r">${$m(j.billed)}</td></tr>`).join("");
  const name=(TABS.find(t=>t[0]===SA.tab)||[0,"All"])[1];
  V(shell("jobs",name==="All"?"Jobs":name+" Jobs",Number(d.total).toLocaleString()+" total",bar+`<div class="ac-tw"><table class="ac-t"><thead><tr><th>Status</th><th>Customer Name</th><th>Job #</th><th>Service Type</th><th>Job Date</th><th class="r">Billed</th></tr></thead><tbody>${rows||`<tr><td colspan="6" class="ac-empty">No jobs match your filters. Try choosing a different filter or changing your search.</td></tr>`}</tbody>${d.rows.length?`<tfoot><tr><td colspan="5">Totals for ${Number(d.total).toLocaleString()} jobs</td><td class="r">${money(N(d.billed))}</td></tr></tfoot>`:""}</table></div>`+pager("sapage",SA.off,d.total),d.counts))}

async function job(){const d=await call("job",{id:SA.id});if(!d){V('<p class="mut">Job not found in the copy.</p>');return}
  const j=d.job,r=d.row||{},x=d.detail||{};let T=d.totals||{};
  if(r.isVersion2===false&&!N(T.actualGrandTotal)&&N(r.invoiceAmount))T={...T,actualSubtotal:r.subtotal,actualGrandTotal:r.invoiceAmount,totalPayments:r.totalPayments,totalTips:r.totalTips,balanceDue:Math.round((N(r.invoiceAmount)-N(r.totalPayments))*100)/100,estimatedSubtotal:T.estimatedSubtotal||null,actualSalesTax:T.actualSalesTax||null};
  const kv=(k,v)=>`<div><small>${k}</small>${v}</div>`;
  const tot=`<div class="sa-card"><h3>Totals</h3><div class="sa-kv">${kv("Estimated Subtotal",$m(T.estimatedSubtotal))}${kv("Actual Subtotal",$m(T.actualSubtotal))}${kv("Sales Tax",$m(T.actualSalesTax??T.estimatedSalesTax))}${kv("Credit Card Fees",$z(T.totalCreditCardFees))}${kv("Tips",$z(T.totalTips??r.totalTips))}${kv("Grand Total",$m(T.actualGrandTotal??T.estimatedGrandTotal))}${kv("Payments",$m(T.totalPayments??r.totalPayments))}${kv("Balance Due",`<b class="${N(T.balanceDue)>0?"sa-red":""}">${$m(T.balanceDue)}</b>`)}</div></div>`;
  const ov=`<div class="sa-card"><h3>Job ${esc(j.job_number)} · ${esc(x.type||r.type||"")}</h3><div class="sa-kv">${kv("Job Date",sdate(j.job_date))}${kv("Status",esc(j.status||""))}${kv("Estimated",`${x.estimatedNumberOfTrucks??"--"} trucks · ${x.estimatedNumberOfCrew??"--"} crew`)}${kv("Dispatched",`${x.dispatchedNumberOfTrucks??"--"} trucks · ${x.dispatchedNumberOfCrew??"--"} crew`)}${kv("Actual",`${x.actualNumberOfTrucks??"--"} trucks · ${x.actualNumberOfCrew??"--"} crew`)}${kv("Hours",esc(String(r.totalHours??"--")))}${kv("Completed",dt(x.completedAtUtc||r.completedAtUtc))}${kv("Closed",dt(x.closedAtUtc||r.closedAtUtc))}${kv("Trucks",esc((x.trucks||[]).map(t=>t.name).join(", ")||"--"))}${kv("Finalized",x.isFinalized?"Yes":"No")}${kv("Billed",$m(r.invoiceAmount))}${kv("Tip",$z(x.tipAmount))}</div></div>`;
  const ch=(x.actualCharges||[]).length?`<div class="sa-card"><h3>Final Charges</h3><div class="ac-tw"><table class="ac-t"><thead><tr><th>Charge</th><th class="r">Subtotal</th><th class="r">Discount</th><th class="r">Total</th></tr></thead><tbody>${x.actualCharges.map(c=>`<tr><td class="w">${esc(c.editableDescription||c.description||"")}</td><td class="r">${$m(c.subtotal)}</td><td class="r">${$z(c.discountAmount)}</td><td class="r">${$m(c.totalCost)}</td></tr>`).join("")}</tbody></table></div></div>`:"";
  const phone={};(d.crew||[]).forEach(c=>{if(c.person_id)phone[c.person_id]=c});
  const wageT=(title,L,tw)=>`<div class="sa-card"><h3>${title} · ${$m(tw)}</h3><div class="ac-tw"><table class="ac-t"><thead><tr><th>Name</th><th>Role</th>${admin()?"<th>Phone</th>":""}<th>Wage</th><th class="r">Hours</th><th class="r">Rate</th><th class="r">Comm Rate</th><th class="r">Eligible</th><th class="r">Amount</th></tr></thead><tbody>${L.length?L.map(c=>{const W=c.wages&&c.wages.length?c.wages:[{}];return W.map((w,i)=>`<tr>${i?`<td></td><td></td>${admin()?"<td></td>":""}`:`<td class="w">${admin()&&c.id?`<a data-act="saperson" data-id="${esc(c.id)}">${esc(c.displayName)}</a>`:esc(c.displayName)}</td><td>${esc(c.roleName||c.accountingDepartment||"")}</td>${admin()?`<td>${tel((phone[c.id]||{}).phone)}</td>`:""}`}<td>${esc(w.description||w.type||"")}</td><td class="r">${hrs(w.minutes)}</td><td class="r">${$z(w.hourlyRate)}</td><td class="r">${pct(w.commissionRate)}</td><td class="r">${$z(w.eligibleAmount)}</td><td class="r">${$m(w.amount)}</td></tr>`).join("")}).join(""):`<tr><td colspan="9" class="ac-empty">None</td></tr>`}</tbody></table></div></div>`;
  const sib=(d.siblings||[]).length>1?`<div class="ac-bar">Jobs on this move: ${d.siblings.map(s=>s.id===j.id?`<b>${esc(s.job_number)}</b>`:`<a data-act="sajob" data-id="${esc(s.id)}">${esc(s.job_number)}</a>`).join(" · ")}</div>`:"";
  const old=admin()&&(d.crew||[]).filter(c=>c.source!=="SmartMoving accounting");
  const oldT=old&&old.length?`<div class="sa-card"><h3>Crew from older records</h3><div class="ac-tw"><table class="ac-t"><thead><tr><th>Name</th><th>Role</th><th>Phone</th><th>Source</th></tr></thead><tbody>${old.map(c=>`<tr><td>${esc(c.name)}</td><td>${esc(c.role||"")}</td><td>${tel(c.phone)}</td><td class="sml">${esc(c.source)}</td></tr>`).join("")}</tbody></table></div></div>`:"";
  V(top("jobs")+`<div class="sa-crumb"><a data-act="saback">‹ Jobs</a><span>${esc(j.customer_name||"")} · Job ${esc(j.job_number)} · Quote #${esc(String(j.quote_number||""))}</span></div>${sib}${ov}${tot}${ch}${wageT("Crew Wages",x.crewMembers||[],x.totalCrewMemberWages)}${oldT}${wageT("Sales Wages",x.salesPeople||[],x.totalSalesPeopleWages)}${x.crewMembers?"":'<p class="mut">This job\'s crew wages are still being copied from SmartMoving.</p>'}`)}

/* ---------------- Payroll ---------------- */
async function periods(){const d=await call("periods",{year:SA.year,status:SA.pstat,limit:50,offset:SA.poff});
  const yrs=(d.years||[]).sort((a,b)=>b-a);
  const bar=`<div class="ac-bar"><select data-chg="sayear" aria-label="Year"><option value="">All Years</option>${yrs.map(y=>`<option ${String(y)===SA.year?"selected":""}>${y}</option>`).join("")}</select><select data-chg="sapstat" aria-label="Status"><option value="">All</option><option value="open" ${SA.pstat==="open"?"selected":""}>Active</option><option value="closed" ${SA.pstat==="closed"?"selected":""}>Closed</option></select></div>`;
  const rows=d.rows.map(p=>`<tr class="rw" data-act="saper" data-id="${esc(p.id)}"><td class="${p.isClosed?"sa-closed":"sa-open"}">${p.isClosed?"Closed":"Open"}</td><td><a data-act="saper" data-id="${esc(p.id)}">${esc(p.description)}</a></td><td>${p.jobCount??"--"}</td><td>${$z(p.totalRevenue)}</td><td>${$z(p.totalHourlyEarnings)}</td><td>${$z(p.totalCommissions)}</td><td>${$z(p.totalBonuses)}</td><td>${$z(p.totalLumpSumPayments)}</td><td class="red">${$z(p.totalDeductions)}</td><td>${$z(p.netRevenue)}</td></tr>`).join("");
  V(shell("payroll","Payroll",Number(d.total).toLocaleString()+" periods",bar+`<div class="ac-tw"><table class="ac-t"><thead><tr><th>Status</th><th>Period</th><th>Jobs</th><th>Total Revenue</th><th>Hourly Earnings</th><th>Commissions</th><th>Crew Bonuses</th><th>Lump Payments</th><th>Deductions</th><th>Net Revenue</th></tr></thead><tbody>${rows||'<tr><td colspan="10" class="ac-empty">No pay periods.</td></tr>'}</tbody></table></div>`+pager("sappage",SA.poff,d.total)))}

const tile=(t,s,v,c="")=>`<div class="sa-tile"><div><b>${t}</b><small>${s}</small></div><span class="${c}">${v}</span></div>`;
async function period(){const d=await call("period",{id:SA.per});if(!d){V('<p class="mut">Pay period not in the copy yet.</p>');return}
  const p=d.row||{},S=d.stats||p;const D=(d.depts||[]);
  const tiles=`<div class="sa-tiles">${tile("Jobs","Total number of jobs in period",S.jobCount??"--")}${tile("Revenue","Total earned from jobs in period",$z(S.totalRevenue))}${tile("Crew Bonuses","Total Amount Paid in Bonuses",$z(S.totalBonuses),"g")}${tile("Labor","Amount paid to crew members",$z(S.crewDepartmentTotal),"o")}${tile("Sales","Amount paid to sales people",$z(S.salesDepartmentTotal),"g")}</div>`;
  const rows=D.map(x=>`<tr class="${x.hasData?"rw":""}" ${x.hasData?`data-act="sadept" data-d="${esc(x.department)}"`:""}><td>${x.hasData?`<a>${esc(x.departmentLabel||DEPT_LABEL[x.department]||x.department)}</a>`:esc(x.departmentLabel||x.department)}</td><td>${x.numberOfJobs||"--"}</td><td>${hrs(x.totalMinutes)}</td><td>${$z(x.totalHourlyEarnings)}</td><td>${$z(x.totalTips)}</td><td>${$z(x.totalCommissions)}</td><td>${$z(x.totalBonuses)}</td><td>${$z(x.totalLumpSumPayments)}</td><td class="red">${$z(x.totalDeductions)}</td><td>${$z(x.totalDue)}</td><td>${$z(x.totalPaid)}</td><td>${$z(x.balance)}</td></tr>`).join("");
  V(top("payroll")+`<div class="sa-crumb"><a data-act="saback">‹ Payroll</a><span>${esc(p.description||"")}</span>${p.isClosed?'<span class="ac-tot">Closed</span>':""}</div>${tiles}<div class="sa-sec">Department List</div><div class="sa-card"><div class="ac-tw"><table class="ac-t"><thead><tr><th>Department</th><th>Jobs</th><th>Hours</th><th>Hourly Earnings</th><th>Tips</th><th>Commission</th><th>Crew Bonuses</th><th>Lump Sum Payments</th><th>Deductions</th><th>Total Due</th><th>Paid</th><th>Balance</th></tr></thead><tbody>${rows}</tbody></table></div></div>`)}

async function dept(){const d=await call("dept",{period:SA.per,dept:SA.dept});if(!d){V('<p class="mut">Not in the copy yet.</p>');return}
  const S=d.stats||{},L=(d.rows||[]).slice().sort((a,b)=>String(a.employeeDisplayName).localeCompare(String(b.employeeDisplayName)));
  const t=k=>L.reduce((a,x)=>a+N(x[k]),0);
  const tiles=`<div class="sa-tiles">${tile("Jobs","Number of jobs worked",S.jobCount??"--")}${tile("Payroll","Total labor, tips, bonuses, commissions, etc.",$z(S.payrollTotal),"g")}${tile("Crew Bonuses","Total Amount Paid in Bonuses",$z(S.bonusesTotal),"g")}${tile("Payments","Total paid out",$z(S.paymentsTotal))}${tile("Balance Due","Amount owed",$z(S.balanceDue),"o")}</div>`;
  const rows=L.map(x=>`<tr class="rw" data-act="saemp" data-id="${esc(x.employeeId)}"><td><a>${esc(x.employeeDisplayName)}</a></td><td>${x.jobCount||"--"}</td><td>${hrs(x.minutes)}</td><td>${$z(x.hourlyEarningsTotal)}</td><td>${$z(x.commissionsTotal)}</td><td>${$z(x.tipsTotal)}</td><td>${$z(x.bonusesTotal)}</td><td>${$z(x.lumpSumPaymentsTotal)}</td><td class="red">${$z(x.deductionsTotal)}</td><td>${$z(x.payrollTotal)}</td><td>${$z(x.balanceDue)}</td><td>${x.lastPaymentDate?d8(x.lastPaymentDate):"--"}</td><td>${esc(x.lastPaymentType||"--")}</td></tr>`).join("");
  V(top("payroll")+`<div class="sa-crumb"><a data-act="saper" data-id="${esc(SA.per)}">‹ ${esc((d.period||{}).description||"Period")}</a><span>${esc(DEPT_LABEL[d.department]||d.department)}</span></div>${tiles}<div class="sa-card"><div class="ac-tw"><table class="ac-t"><thead><tr><th>Name</th><th>Jobs</th><th>Hours</th><th>Hourly Earnings</th><th>Commissions</th><th>Tips</th><th>Crew Bonuses</th><th>Lump Sum Payments</th><th>Deductions</th><th>Total Due</th><th>Balance Due</th><th>Last Payment Date</th><th>Payment Type</th></tr></thead><tbody>${rows}</tbody><tfoot><tr><td>Totals: ${L.length}</td><td></td><td>${hrs(t("minutes"))}</td><td>${$z(t("hourlyEarningsTotal"))}</td><td>${$z(t("commissionsTotal"))}</td><td>${$z(t("tipsTotal"))}</td><td>${$z(t("bonusesTotal"))}</td><td>${$z(t("lumpSumPaymentsTotal"))}</td><td class="red">${$z(t("deductionsTotal"))}</td><td>${$z(t("payrollTotal"))}</td><td>${$z(t("balanceDue"))}</td><td></td><td></td></tr></tfoot></table></div></div>`)}

const COMM=[["servicesCommission","Services"],["fuelSurchargeFeesCommission","Fuel Surcharge Fee"],["movingLaborCommission","Moving Labor"],["laborCommission","Labor"],["materialsCommission","Materials"],["packingLaborCommission","Packing Labor"],["truckFeesCommission","Truck Fees"],["tripFeesCommission","Trip Fees"],["travelTimeFeesCommission","Travel Time Fees"],["tripAndTravelCommission","Trip & Travel"],["valuationCommission","Valuation"],["insuranceCommission","Insurance"],["bulkyItemCommission","Bulky Items"],["shuttleFeesCommission","Shuttle Fees"],["transportationCommission","Transportation"],["prepaidStorageCommission","Prepaid Storage"],["storageInTransitCommission","Storage In Transit"],["warehouseHandlingCommission","Warehouse Handling"],["invoiceSubtotalCommission","Invoice Subtotal"],["otherFeeCommissions","Other Fees"]];
async function emp(){const d=await call("emp",{period:SA.per,emp:SA.emp});if(!d){V('<p class="mut">Not in the copy yet.</p>');return}
  const S=d.stats||{},L=(d.rows||[]).slice().sort((a,b)=>N(a.sortOrder)-N(b.sortOrder)||String(a.date).localeCompare(String(b.date)));
  const C=COMM.filter(([k])=>L.some(r=>r[k]&&N(r[k].commissionAmount)));
  const t=k=>L.reduce((a,x)=>a+N(x[k]),0),tc=k=>L.reduce((a,x)=>a+N(x[k]&&x[k].commissionAmount),0),tb=k=>L.reduce((a,x)=>a+N(x[k]&&x[k].baseAmount),0);
  const c=d.contact||{};const OPT=[["tips","Tips"],["crewBonus","Crew Bonus"],["lumpSumPayment","Lump Sum"],["paymentAmount","Payments"]].filter(([k])=>L.some(r=>N(r[k])));
  const rt=r=>N(r.deductions)&&!N(r.hourlyEarnings)&&!N(r.commission)&&N(r.total)>0?-N(r.total):N(r.total);
  const tiles=`<div class="sa-tiles">${tile("Earnings","Wages, tips, bonuses, etc.",$z(S.totalEarnings))}${tile("Crew Bonuses","Total Amount Paid in Bonuses",$z(S.totalBonuses),"g")}${tile("Deductions","Total of all pay deductions",$z(S.totalDeductions),"sa-red")}${tile("Payments","Total of all payments",$z(S.totalPayments))}${tile("Balance","Total balance due",$z(S.balance),"o")}</div>`;
  const rows=L.map(r=>`<tr><td>${d8(r.date)}</td><td class="w">${r.jobId&&!r.isCrewEvent?`<a data-act="sajobn" data-j="${esc(String(r.description||"").replace(/^.*Job\s+/,""))}">${esc(r.description||"")}</a>`:esc(r.description||r.notes||"")}</td>${C.map(([k])=>{const x=r[k]||{};return `<td>${$z(x.baseAmount)}</td><td>${pct(x.rate)}</td><td>${$z(x.commissionAmount)}</td>`}).join("")}<td>${hrs(r.minutes)}</td><td>${$z(r.hourlyRate)}</td><td>${$z(r.hourlyEarnings)}</td>${OPT.slice(0,3).map(([k])=>`<td>${$z(r[k])}</td>`).join("")}<td class="red">${N(r.deductions)?"-"+money(N(r.deductions)):"--"}</td>${OPT.slice(3).map(([k])=>`<td>${$z(r[k])}</td>`).join("")}<td>${money(rt(r))}</td></tr>`).join("");
  V(top("payroll")+`<div class="sa-crumb"><a data-act="saper" data-id="${esc(SA.per)}">‹ ${esc((d.period||{}).description||"Period")}</a><span>${esc(d.name||"")}</span></div>${c.mobile||c.phone?`<div class="ac-bar">${esc(c.role||"")} · ${tel(c.mobile||c.phone)}${c.email?" · "+esc(c.email):""}${c.termination_date?" · ended "+sdate(c.termination_date):""} · <a data-act="saperson" data-id="${esc(SA.emp)}">All jobs worked</a></div>`:""}${tiles}<div class="sa-sec">Activity</div><div class="sa-card"><div class="ac-tw"><table class="ac-t"><thead><tr><th>Date</th><th>Description</th>${C.map(([,l])=>`<th>${esc(l)}</th><th>Comm Rate</th><th>Commission</th>`).join("")}<th>Hours</th><th>Hourly Rate</th><th>Hourly Earnings</th>${OPT.slice(0,3).map(([,l])=>`<th>${l}</th>`).join("")}<th>Deductions</th>${OPT.slice(3).map(([,l])=>`<th>${l}</th>`).join("")}<th>Total</th></tr></thead><tbody>${rows||'<tr><td colspan="20" class="ac-empty">No activity.</td></tr>'}</tbody><tfoot><tr><td></td><td>Totals:</td>${C.map(([k])=>`<td>${$z(tb(k))}</td><td></td><td>${$z(tc(k))}</td>`).join("")}<td>${hrs(t("minutes"))}</td><td></td><td>${$z(t("hourlyEarnings"))}</td>${OPT.slice(0,3).map(([k])=>`<td>${$z(t(k))}</td>`).join("")}<td class="red">${N(t("deductions"))?"-"+money(t("deductions")):"--"}</td>${OPT.slice(3).map(([k])=>`<td>${$z(t(k))}</td>`).join("")}<td>${money(L.reduce((a,r)=>a+rt(r),0))}</td></tr></tfoot></table></div></div>`)}

/* ---------------- Account Balances ---------------- */
async function balances(){const d=await call("balances",{q:SA.bq,limit:50,offset:SA.boff});
  const rows=d.rows.map(b=>`<tr><td class="w">${esc(b.customerName||"")}</td><td><a data-act="sajobq" data-q="${esc(String(b.quoteNumber))}">${esc(String(b.quoteNumber))}</a></td><td>${d8(b.serviceDate)}</td><td>${b.invoiceSentAtUtc?dt(b.invoiceSentAtUtc):"--"}</td><td>${$m(b.amount)}</td><td>${$m(b.payments)}</td><td>${$m(b.balance)}</td></tr>`).join("");
  V(shell("balances","Account Balances",Number(d.total).toLocaleString()+" total",`<div class="ac-bar"><span class="ac-sb"><input type="search" placeholder="Search" value="${esc(SA.bq)}" data-chg="sabq"></span></div><div class="ac-tw"><table class="ac-t"><thead><tr><th>Customer</th><th>Quote #</th><th>Service Date</th><th>Invoice Sent At</th><th>Amount</th><th>Payments</th><th>Balance</th></tr></thead><tbody>${rows||'<tr><td colspan="7" class="ac-empty">No balances.</td></tr>'}</tbody><tfoot><tr><td colspan="6">Total balance</td><td>${money(N(d.sum))}</td></tr></tfoot></table></div>`+pager("sabpage",SA.boff,d.total)))}

/* ---------------- Crew History ---------------- */
async function crew(){const d=SA.cq||SA.cfrom||SA.cto?await call("crew",{q:SA.cq,from:SA.cfrom,to:SA.cto,limit:100,offset:SA.coff}):{rows:[],total:0};
  const bar=`<div class="ac-bar"><span class="ac-sb"><input type="search" placeholder="Job #, quote #, customer, crew name or phone" value="${esc(SA.cq)}" data-chg="sacq" style="min-width:300px"></span><label>Job date <input type="date" data-chg="sacd" data-f="cfrom" value="${SA.cfrom}"> to <input type="date" data-chg="sacd" data-f="cto" value="${SA.cto}"></label></div>`;
  const rows=d.rows.map(c=>`<tr><td>${sdate(c.job_date)}</td><td><a data-act="sajobn" data-j="${esc(c.job_number)}">${esc(c.job_number)}</a></td><td class="w">${esc(c.customer_name||"")}</td><td>${c.person_id&&/^[0-9a-f-]{36}$/.test(c.person_id)?`<a data-act="saperson" data-id="${esc(c.person_id)}" data-n="${esc(c.name)}">${esc(c.name)}</a>`:esc(c.name)}</td><td>${esc(c.role||"")}</td><td>${tel(c.phone)}</td><td>${c.active?'<span class="grn">Active</span>':c.termination_date?"Ended "+sdate(c.termination_date):"--"}</td><td class="r">${$z(c.wages)}</td><td class="sml">${esc(c.source)}</td></tr>`).join("");
  V(shell("crew","Crew History",d.total?Number(d.total).toLocaleString()+" rows":null,bar+(SA.cq||SA.cfrom||SA.cto?`<div class="ac-tw"><table class="ac-t"><thead><tr><th>Job Date</th><th>Job #</th><th>Customer</th><th>Worker</th><th>Role</th><th>Phone</th><th>Status</th><th class="r">Wages</th><th>Source</th></tr></thead><tbody>${rows||'<tr><td colspan="9" class="ac-empty">Nobody found for that search.</td></tr>'}</tbody></table></div>`+pager("sacpage",SA.coff,d.total,100):`<p class="mut" style="padding:0 18px">Search a job number, quote number, customer or worker name, or part of a phone number, or pick dates, to see who worked each job and how to reach them.</p>`)))}

async function person(){const d=await call("person",{id:SA.pid,name:SA.pname});const c=d.contact||{};
  const rows=(d.jobs||[]).map(j=>`<tr><td>${sdate(j.job_date)}</td><td><a data-act="sajobn" data-j="${esc(j.job_number)}">${esc(j.job_number)}</a></td><td class="w">${esc(j.customer_name||"")}</td><td>${esc(j.role||"")}</td><td class="r">${$z(j.wages)}</td><td class="sml">${esc(j.source)}</td></tr>`).join("");
  const per=(d.periods||[]).map(p=>`<tr class="rw" data-act="saemp2" data-p="${esc(p.period)}" data-id="${esc(SA.pid)}"><td><a>${esc(p.description)}</a></td><td>${$z((p.stats||{}).totalEarnings)}</td><td>${$z((p.stats||{}).totalPayments)}</td><td>${$z((p.stats||{}).balance)}</td></tr>`).join("");
  V(top("crew")+`<div class="sa-crumb"><a data-act="saback">‹ Back</a><span>${esc(c.display_name||SA.pname||"")}</span></div><div class="sa-card"><div class="sa-kv"><div><small>Mobile</small>${tel(c.mobile)}</div><div><small>Phone</small>${tel(c.phone)}</div><div><small>Email</small>${esc(c.email||"--")}</div><div><small>Role</small>${esc(c.role||"--")}</div><div><small>Hired</small>${c.hire_date?sdate(c.hire_date):"--"}</div><div><small>Ended</small>${c.termination_date?sdate(c.termination_date):c.id?"Active":"--"}</div><div><small>Jobs worked</small>${(d.jobs||[]).length}</div><div><small>Pay periods</small>${(d.periods||[]).length}</div></div></div><div class="sa-sec">Jobs worked</div><div class="sa-card"><div class="ac-tw"><table class="ac-t"><thead><tr><th>Job Date</th><th>Job #</th><th>Customer</th><th>Role</th><th class="r">Wages</th><th>Source</th></tr></thead><tbody>${rows||'<tr><td colspan="6" class="ac-empty">None found.</td></tr>'}</tbody></table></div></div>${per?`<div class="sa-sec">Pay periods</div><div class="sa-card"><div class="ac-tw"><table class="ac-t"><thead><tr><th>Period</th><th>Earnings</th><th>Payments</th><th>Balance</th></tr></thead><tbody>${per}</tbody></table></div></div>`:""}`)}

const re=()=>VIEWS.smacct();const BK=[];const push=()=>BK.push({v:SA.v,id:SA.id,per:SA.per,dept:SA.dept,emp:SA.emp,pid:SA.pid,pname:SA.pname,sec:SA.sec});
Object.assign(ACT,{
  smacct:()=>{SA.v="list";go("smacct")},
  sasec:el=>{SA.sec=el.dataset.s;SA.v="list";BK.length=0;re()},
  satab:el=>{SA.tab=el.dataset.t;SA.off=0;SA.v="list";re()},
  sapage:el=>{SA.off=Math.max(0,SA.off+ +el.dataset.d);re()},
  sappage:el=>{SA.poff=Math.max(0,SA.poff+ +el.dataset.d);re()},
  sabpage:el=>{SA.boff=Math.max(0,SA.boff+ +el.dataset.d);re()},
  sacpage:el=>{SA.coff=Math.max(0,SA.coff+ +el.dataset.d);re()},
  sajob:el=>{push();SA.v="job";SA.id=el.dataset.id;re()},
  sajobn:async el=>{const r=await call("jobs",{q:el.dataset.j,limit:1});const j=r.rows&&r.rows.find(x=>x.job_number===el.dataset.j)||r.rows[0];if(!j)return toast("That job isn't in the SmartMoving copy",true);push();SA.v="job";SA.id=j.id;re()},
  sajobq:async el=>{const r=await call("jobs",{q:el.dataset.q,limit:5});const j=r.rows&&r.rows[0];if(!j)return toast("That job isn't in the SmartMoving copy",true);push();SA.v="job";SA.id=j.id;re()},
  saper:el=>{push();SA.v="period";SA.per=el.dataset.id;re()},
  sadept:el=>{push();SA.v="dept";SA.dept=el.dataset.d;re()},
  saemp:el=>{push();SA.v="emp";SA.emp=el.dataset.id;re()},
  saemp2:el=>{push();SA.sec="payroll";SA.v="emp";SA.per=el.dataset.p;SA.emp=el.dataset.id;re()},
  saperson:el=>{push();SA.v="person";SA.pid=el.dataset.id||null;SA.pname=el.dataset.n||null;re()},
  saback:()=>{const b=BK.pop();if(b)Object.assign(SA,b);else SA.v="list";re()}
});
Object.assign(CHG,{
  saq:el=>{SA.q=el.value.trim();SA.off=0;re()},sad:el=>{SA[el.dataset.f]=el.value;SA.off=0;re()},
  sayear:el=>{SA.year=el.value;SA.poff=0;re()},sapstat:el=>{SA.pstat=el.value;SA.poff=0;re()},
  sabq:el=>{SA.bq=el.value.trim();SA.boff=0;re()},sacq:el=>{SA.cq=el.value.trim();SA.coff=0;re()},sacd:el=>{SA[el.dataset.f]=el.value;SA.coff=0;re()}
});
window.crmCrewHistory=q=>{SA.sec="crew";SA.v="list";SA.cq=q||"";go("smacct")};

/* "SmartMoving records" button in the CRM Accounting header (accounting.js untouched) */
function addBtn(){if((location.hash||"").slice(1)!=="accounting")return;const tabs=document.querySelector("#view .subtabs");if(!tabs||tabs.querySelector(".sa-go"))return;
  const b=document.createElement("button");b.className="sa-go";b.textContent="SmartMoving records";b.title="Every SmartMoving accounting record: jobs, payroll, balances, and who worked each job";b.style.cssText="margin-left:auto;color:#306eba";b.onclick=e=>{e.preventDefault();SA.v="list";go("smacct")};tabs.appendChild(b)}
new MutationObserver(()=>addBtn()).observe(document.documentElement,{childList:true,subtree:true});
})();
