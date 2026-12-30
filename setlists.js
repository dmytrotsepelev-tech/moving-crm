/* Lists from Settings used on the jobs, and Cancel Job with a reason (Dec 26, 2026).
   Settings let an admin change lost reasons, bad lead reasons, cancellation reasons, parking options, complaint types and discounts,
   but the job screens kept their own fixed lists. crmList() gives the list saved in the CRM, or Smart Moving's list as copied.
   Cancel Job writes extra.cancel_reason, which the Cancellation reports already read. Nothing here texts or emails anyone. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof SET==="undefined")return;
const COPY={"job-attributes":["Piano Move","Repeat Customer","VIP"],"job-cancellation":["Didn't close on house","Unable to confirm move date","Decided to go with another mover"],
 "profitability/manual-expense-categories":["Claims","Equipment Rental","Parking Fees, Tickets and Tolls","Parking Permits","Per Diem, Hotel, Airfare","Subcontractors","Weight Tickets"],
 "time-deduction-reasons":["Clock-out","Lunch break","Other"],
 "parking-options":["Private Driveway","Garage","Street","Other","Parking Lot"],
 "claims/commodities":["HHG","Vehicle","Interior Property","Exterior Property","Miscellaneous"],
 "claims/statuses":["Not Started","Determination of Responsibility","Waiting for information","Offer Made","Negotiation","Awaiting Repairs","Submitted to Insurance","Disputed"],
 "claims/settlement-types":["Insurance","Denied","Repair","Replace","Valuation","Payout","No Claim Filed","Other"],
 "claims/complaint-types":["Customer Complaint","BBB","DOT","County","State","Attorney Letter","Chargeback","Lawsuit","Online Review"]};
const E=v=>esc(v==null?"":String(v));
const saved=r=>{const v=SET["smx:"+r];return Array.isArray(v)?[...new Set(v.filter(x=>x&&!x.deletedAtUtc&&!x.crmDeleted&&x.isActive!==false).map(x=>String(x.name||x.description||"").trim()).filter(Boolean))]:null};
/* Referral sources a person can pick: active ones from Settings, Referral Sources, lead providers that are switched on included. Until that page is saved in the CRM, Smart Moving's list as copied. */
const SRC=["Affiliate","Billy.com","Business Cards","Craigslist","Custom Lead Provider","Equate Media","Facebook","Google Guaranteed","Google Maps","Home Expert","HomeBulletin.Net","Leads Pro","MoveMatcher","Movers.com","Moving.com","MovingCompanyReviews","MyMovingLoads","Network Moving Leads","Other Source","Postcards","Quote Runner","Realtors San Diego","Repeated customer","Test","Thumbtack","Top Leads PRO","Truck","Web site number","Your Website"];
window.crmSources=()=>{const v=(SET["smx:referral-source"]||{})["/settings/referral-sources"],L=Array.isArray(v)?[...new Set(v.filter(x=>x&&!x.deletedAtUtc).map(x=>String(x.description||"").trim()).filter(Boolean))]:[];return (L.length?L:SRC.slice()).sort((a,b)=>a.localeCompare(b))};
/* the status a new lead starts with: the one marked Default in Settings, Lead Statuses */
window.crmLeadDefault=()=>{const v=SET["smx:lead-statuses"],d=Array.isArray(v)&&v.find(x=>x&&x.isDefault&&x.name);return d?d.name:"Haven't spoken day 1"};
/* an emptied list counts as not set, so a pick box is never left without choices */
window.crmList=r=>{const L=saved(r);return L&&L.length?L:(COPY[r]||[]).slice()};
/* the entry marked Default in a list, or "" */
window.crmListDefault=r=>{const v=SET["smx:"+r],d=Array.isArray(v)&&v.find(x=>x&&x.isDefault&&!x.deletedAtUtc&&!x.crmDeleted&&x.isActive!==false);return d?String(d.name||"").trim():""};
/* Settings, Accounting, Gross Profit Targets and Estimated Profitability. Until a page is saved in the CRM, Smart Moving's numbers as copied: 51% on every kind of job.
   crewRate is null until the page is saved, the estimate then keeps its own rate. */
window.crmProfit={target:t=>{const v=SET["smx:profitability/gross-profit-targets"]||{},k=/inter/i.test(t||"")?"interstate":/intra|long/i.test(t||"")?"intrastate":"local",n=parseFloat(v[k+"ProfitTarget"]);return n>=0&&n<100?n:51},
 crewRate:()=>{const n=parseFloat((SET["smx:profitability/estimated-profitability"]||{}).averageHourlyCrewRate);return n>0?n:null},
 /* the total that would reach the target: fixed costs / (1 - sales share - target) */
 price:(fixed,salesPct,target)=>{const d=1-(num(salesPct)+num(target))/100;return d>0&&fixed>0?Math.ceil(fixed/d):null}};
/* Settings, Estimates, Common, "Default note selection": the note tab an estimate opens on */
window.crmNoteTab=()=>({Internal:"internal",Customer:"customer",CrewNote:"crew",CrewFeedback:"crew_feedback",DispatcherNote:"dispatcher"})[(SET["smx:estimate-common"]||{}).defaultNoteSelection]||"internal";
/* Settings, Tariffs, Deposits: a percentage deposit for a kind of job. null = the flat amount in SET.deposits is used */
window.crmDeposit=(type,total)=>{const L=SET["smx:deposits"],x=Array.isArray(L)&&L.find(y=>y&&y.opportunityType===(type||"Local")),p=x&&x.method==="Percentage"?num(x.percent):0;return p>0&&p<=1&&num(total)>0?Math.round(num(total)*p*100)/100:null};
/* Settings, Dispatch, Common and Arrival Windows. Only what an admin saved in the CRM counts, before that the board keeps its own look.
   labels: names of the three crew roles, off: roles switched off, cards: fields of a job card for a kind of job, hours: length of the working day */
window.crmDisp={get v(){return SET["smx:dispatch-common"]||{}},
 labels(){const v=this.v,o={};["crewLabel","foremanLabel","driverLabel"].forEach(k=>{const t=String(v[k]||"").trim();if(t)o[k]=t});return o},
 off(role){const v=this.v;if((role==="dr"||role==="fm")&&v.assignCrewToDifferentRoles===false)return true;const k={dr:"isDriverLabelEnabled",fm:"isForemanLabelEnabled"}[role];return !!k&&v[k]===false},
 /* one slot a day for a truck or a person, when "Allow Multiple Truck and Crew Assignments" is off */
 once(){return this.v.allowMultipleDispatchAssignments===false},
 /* hours before the first job the crew has to be there; 15 minutes until the page is saved */
 before(){const h=parseFloat(this.v.hoursBefore);return h>=0&&h<=4?h:.25},
 /* label color of a role: "" until the page is saved, then the board keeps its plain labels */
 color(role){const c=this.v[{dr:"driverColor",fm:"foremanColor"}[role]];return /^#[0-9a-f]{6}$/i.test(c||"")?c:""},
 cards(type){const c=this.v.jobCardDisplaySettings;if(!c||!c.enabled)return null;const f=c[/inter/i.test(type||"")?"interstate":/intra/i.test(type||"")?"intrastate":"local"]||{};
  return [["crewTruckArrival","window"],["moveSize","size"],["volumeWeight","volume"],["cityToCity","places"],["originZip","zip"],["destinationZip","zip"],["crewTruckArrival","crew"],["totalEstimatedTime","crew"]].filter(x=>f[x[0]]).map(x=>x[1]).filter((x,i,a)=>a.indexOf(x)===i)},
 hours(){const a=(SET["smx:arrival-windows"]||{}).availability||{},h=num(a.endHour)-num(a.startHour);return h>0&&h<=24?h:10}};
/* Settings, Service Types: the active types in their order, and the colors of the job cards. null until that page is saved in the CRM */
window.crmServices=()=>{const v=SET["smx:service-types"],L=Array.isArray(v)?v.filter(x=>x&&x.name&&x.isActive!==false&&!x.crmDeleted).sort((a,b)=>num(a.sortOrder)-num(b.sortOrder)).map(x=>String(x.name).trim()):[];return L.length?[...new Set(L)]:null};
window.crmServiceColor=t=>{const v=SET["smx:service-types"],x=Array.isArray(v)&&v.find(y=>y&&y.jobType===t);return x&&/^#[0-9a-f]{6}$/i.test(x.color||"")?String(x.color).toLowerCase():""};
/* Settings, Accounting, Common, "Default Opportunity Invoice Date": the date on a job's invoice as YYYY-MM-DD, "" = the day it is made */
window.crmInvDate=o=>{const k=(SET["smx:accounting-common"]||{}).defaultOpportunityInvoiceDate;if(!o||!k||k==="CurrentDate")return "";const d=[String(o.service_date||"").slice(0,10)];
 if(k==="LastJobDate"){((o.estimate||{}).jobs||[]).forEach(j=>d.push(String((j&&(j.end_date||j.date))||"").slice(0,10)));d.push(String((o.extra||{}).end_date||"").slice(0,10))}
 return d.filter(x=>/^\d{4}-\d\d-\d\d$/.test(x)).sort().pop()||""};
/* reasons come from the database (Smart Moving's copy); a list changed in Settings wins */
const real=restCall;
restCall=async function(fn,b){const res=await real.apply(this,arguments);
  if(fn==="crm_sales"&&b&&b.action==="lost_reasons"&&res&&typeof res==="object"){const l=saved("lead-lost-reasons"),x=saved("bad-lead-reasons");if(l&&l.length)res.lost=l;if(x&&x.length)res.bad=x}
  return res};

/* ---------- Cancel Job ---------- */
function ask(){const o=P.opp,paid=num(o.payments_total),L=window.crmList("job-cancellation");
  modal(`<h2>Cancel this job?</h2><p>#${E(o.quote_number)} ${E(o.customer_name)}${o.service_date?", move date "+sdate(o.service_date):""}. It leaves the calendars and the dispatch board.</p>
   ${paid>0?`<div class="banner warn" style="margin:10px 0">The customer paid ${money(paid)}. Cancelling does not refund it.</div>`:""}
   <label>Reason<select id="cj_r"><option value="">Pick a reason…</option>${L.map(x=>`<option>${E(x)}</option>`).join("")}<option value="*">Another reason</option></select></label>
   <label style="display:block;margin-top:8px">Note (optional)<input id="cj_n" maxlength="300" placeholder="What the customer said"></label>
   <p class="mut sml">The customer and the crew are not told. Contact them yourself.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Keep the job</button><button class="btn bad" data-act="cjgo">Cancel job</button></div>`)}
ACT.cjopen=()=>{if(typeof can==="function"&&!can("CancelJobs"))return toast("Your role cannot do this. Ask an admin.",true);if(P&&P.opp)ask()};
ACT.cjgo=async el=>{const s=$("#cj_r").value,n=$("#cj_n").value.trim(),why=s==="*"?n:s;
  if(!s)return toast("Pick a reason",true);if(!why)return toast("Type the reason in the note",true);
  const id=P.opp.id;el.disabled=true;
  try{const b=await api("save_opp",{id,patch:{status:"cancelled",extra:{...(P.opp.extra||{}),cancel_reason:why,cancel_note:s==="*"?"":n,cancel_by:BOOT.me.name||"",cancel_at:new Date().toISOString()}}});
    closeModal();if(P&&P.opp&&P.opp.id===id)setBundle(b);BOOT_AT=0;toast("Job cancelled");
    try{const c=await api("activity_add",{opp_id:id,kind:"note",body:"Job cancelled: "+why+(s!=="*"&&n?". "+n:"")});if(P&&P.opp&&P.opp.id===id)setBundle(c)}catch(_){/* the reason is saved on the job either way */}
    if(P&&P.opp&&P.opp.id===id)renderOpp()}
  catch(e){el.disabled=false;fail(e)}};
/* the Status box on the job asks for the reason too */
const _f=CHG.oppf;
if(_f)CHG.oppf=function(el){if(el.dataset.f==="status"&&el.value==="cancelled"&&P&&P.opp&&P.opp.status==="booked"){el.value=P.opp.status;return ask()}return _f.apply(this,arguments)};

/* ---------- Discounts from Settings, for the Discount panel ---------- */
const DISC=[{name:"Local Coupon",amount:50,discountType:"Amount"},{name:"Long Distance coupon",amount:100,discountType:"Amount"}];
const discs=()=>{const v=SET["smx:discounts"],L=v&&Array.isArray(v.list)?v.list:DISC,t=BOOT.today;return L.filter(x=>x&&num(x.amount)>0&&!(x.expiresAtUtc&&String(x.expiresAtUtc).slice(0,10)<t))};
window.crmDiscounts=discs; /* the Discount panel is in esttotal.js */
})();
