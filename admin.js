/* Moving CRM — Roles & Permissions (the same roles and permission list as Smart Moving) and the Automation Rules editor.
   Roles come from crm_settings "roles_sm" (copied from Smart Moving); edits are saved as "roles_edit".
   A user's role is crm_users.role: admin = everything; sales = "Sales Person"; dispatch = "Dispatch"; any other value is a role name.
   Loads after estimate.js. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;

/* ---------------- permissions ---------------- */
const ROLEMAP={admin:"Admin",sales:"Sales Person",dispatch:"Dispatch"};
const SMR=()=>SET.roles_sm||{perms:[],roles:[]};
const officeRoles=()=>{const ed=SET.roles_edit;return (Array.isArray(ed)?ed:SMR().roles||[]).filter(r=>!r.crew)};
const crewRoles=()=>(SMR().roles||[]).filter(r=>r.crew);
const myRole=()=>{const r=(typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role)||"admin";return ROLEMAP[r]||r};
/* unknown roles keep full access so nobody gets locked out by mistake */
window.can=function(p){const role=myRole();if(role==="Admin")return true;const r=officeRoles().find(x=>x.name===role);return !r||(r.perms||[]).includes(p)};
const canAny=list=>list.some(p=>can(p));
const PAGE={home:["CompanyDashboard"],calendars:["Calendars"],officecal:["Calendars"],rates:["Calendars"],tasks:["Tasks"],tasksdone:["Tasks"],sales:["Sales"],customers:["Customers"],
  dispatch:["Dispatch"],service:["CustomerService"],crewapp:["CrewAppSettings"],storage:["Storage"],accounting:["AccountingJobs","AccountingJobsReadOnly","AccountingPayroll"],
  insights:["ReportSales","ReportOperations","ReportMarketing","ReportAccounting"],settings:["Settings"]};
const allowed=k=>!PAGE[k]||canAny(PAGE[k]);
function gateNav(){document.querySelectorAll('a[href^="#"]').forEach(a=>{const k=(a.getAttribute("href")||"").slice(1);if(PAGE[k]&&a.closest("nav,aside,#rail,.rail"))a.style.display=allowed(k)?"":"none"})}
Object.keys(PAGE).forEach(k=>{const v=VIEWS[k];if(typeof v!=="function")return;VIEWS[k]=async function(){if(!allowed(k)&&k==="home"){const f=["sales","calendars","dispatch","tasks","customers","accounting","storage","insights","service","settings"].find(x=>allowed(x)&&typeof VIEWS[x]==="function");if(f){location.hash="#"+f;return}}if(!allowed(k)){$("#view").innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>No access</h2><p class="mut">Your role (${esc(myRole())}) does not include this page. Ask an admin to change your role in Settings → Roles &amp; Permissions.</p></div>`;return}const r=await v.apply(this,arguments);gateNav();return r}});
/* estimate editor: read-only without "Estimate editor" */
const estLock=()=>{if(!can("EstimateEditor")){const ob=$("#obody");if(ob){ob.querySelectorAll(".smx .col:first-child input,.smx .col:first-child select,.smx .col:first-child textarea").forEach(i=>i.disabled=true);ob.querySelectorAll('[data-act="smxadd"],[data-act="smxmenu"],[data-act="smxedit"],[data-act="smxauto"],[data-act="smxaddjob"],[data-act="smxjobmenu"]').forEach(b=>{b.style.pointerEvents="none";b.style.opacity=".45"});
  const h=ob.querySelector(".smx .hd");if(h)h.insertAdjacentHTML("afterend",'<div class="warn" data-ro>Read only: your role cannot edit estimates.</div>')}}};
/* the page is drawn again after each change (refreshEst), not only when the tab opens */
["tabEstimate","refreshEst","renderOpp"].forEach(k=>{const f=window[k];window[k]=function(){const r=f.apply(this,arguments);if(!$("#obody .smx [data-ro]"))estLock();return r}});
document.addEventListener("dragstart",e=>{if(e.target.closest&&e.target.closest("#obody .smx")&&!can("EstimateEditor")){e.preventDefault();e.stopPropagation()}},true);
/* the windows save by themselves, so the actions behind their buttons check the role too; a field that was changed is drawn again with its old value */
const EST_CHG=/^(smx(bind|tariff|sp|truckjobs|room)|est(note|f|x))$/;
const gateChg=()=>Object.keys(CHG).filter(k=>(EST_CHG.test(k)||k==="oppf")&&!CHG[k].gated).forEach(k=>{const f=CHG[k],g=function(el){if(!can("EstimateEditor")&&(k!=="oppf"||el&&el.closest&&el.closest(".smx"))){toast("Your role cannot edit estimates",true);return window.refreshEst()}return f.apply(this,arguments)};g.gated=true;CHG[k]=g});
gateChg();window.addEventListener("load",gateChg);
/* deleting opportunities/customers and refunding/deleting payments */
const GATED={EstimateEditor:/^(smx(save|drdel|del|move|autoyes|rerate|rerateyes|ld|tv|volok|spdelgo|jobdelyes|jobdup)|st(opsave|notesgo|distgo|askgo)|sxlegs)$/,DeleteOpportunitiesAndCustomers:/^(delopp|deleteopp|oppdel|custdel|delcust)$/,RefundOrDeletePayment:/^(paydel|delpay|refund|payrefund|p[xy]refund|p[xy]void)$/,UnbookJobs:/^(unbook|sfunbook)$/,CancelJobs:/^(canceljob|cancel_job)$/,
  MovePayment:/^pxmove$/,ResetDocument:/^dpreset(go)?$/,CanRegenerateDocuments:/^dpregen$/,ManageSalesGoals:/^sxgoalsave$/};
/* some payment buttons come from files loaded after this one, so the check is put on again once the page has loaded */
const gateActs=()=>Object.entries(GATED).forEach(([p,re])=>Object.keys(ACT).filter(k=>re.test(k)&&!ACT[k].gated).forEach(k=>{const f=ACT[k],g=function(){if(!can(p))return toast("Your role cannot do this ("+p.replace(/([A-Z])/g," $1").trim().toLowerCase()+").",true);return f.apply(this,arguments)};g.gated=true;ACT[k]=g}));
gateActs();window.addEventListener("load",gateActs);
/* giving leads to someone: from the lists one by one or in bulk. "Grab leads" alone lets a person take a lead for themselves only */
const mine=v=>{const n=String(v||"").trim().toLowerCase(),me=String(((BOOT||{}).me||{}).name||"").trim().toLowerCase();return !!n&&n===me};
const mayAssign=v=>can("ReassignLeads")||can("GrabLeads")&&mine(v)||(toast("Your role cannot give leads to "+(can("GrabLeads")?"someone else":"a salesperson")+". Ask an admin.",true),false);
const wrapOnce=(o,k,test)=>{const f=o[k];if(typeof f!=="function"||f.gated)return;const g=function(el){return test(el)?f.apply(this,arguments):undefined};g.gated=true;o[k]=g};
const gateLeads=()=>{wrapOnce(CHG,"sxassign",el=>{const ok=mayAssign(el.value);if(!ok&&typeof route==="function")route();return ok});
  wrapOnce(ACT,"llbulk",el=>el.dataset.k!=="assign"||can("ReassignLeads")||mayAssign(""));wrapOnce(ACT,"sxfuasg",()=>can("ReassignLeads")||mayAssign(""));
  wrapOnce(ACT,"mlbulk",el=>el.dataset.k!=="sales_rep"||mayAssign(($("#mlb_rep")||{}).value));
  /* the New Leads list needs "View new leads" */
  const f=VIEWS.sales;if(typeof f==="function"&&!f.nl){VIEWS.sales=async function(){if(((ST||{}).sales||{}).tab==="new"&&!can("ViewNewLeads")){ST.sales.tab="my";toast("Your role cannot open New Leads",true)}return f.apply(this,arguments)};VIEWS.sales.nl=true}};
gateLeads();window.addEventListener("load",gateLeads);
/* what the CRM really checks; the rest is shown on the page as not used yet */
const USED=()=>new Set([...Object.values(PAGE).flat(),...Object.keys(GATED),"ReassignLeads","GrabLeads","ViewNewLeads","CanBookBeforeEstimateIsSigned","CanBookOnBlockedOffDay","SyncCalendar"]);
setTimeout(gateNav,500);

/* ---------------- Settings pages ---------------- */
const EVENTS=[["LeadCreated","New lead received"],["LeadAssigned","Lead assigned to a salesperson"],["EstimateSent","Estimate sent to customer"],["Booked","Job booked"],["JobCompleted","Job completed"],["LeadLost","Lead lost"]];
const evName=e=>(EVENTS.find(x=>x[0]===e)||[e,e])[1];
const KINDS=[["call","Call"],["text","Text"],["email","Email"],["cmet","Call + text + email"]];
let RW=null; /* rules being edited */
function rolesPage(adm){
  const used=USED(),perms=SMR().perms||[],roles=officeRoles(),cats=[...new Set(perms.map(p=>p.cat))];
  const head=`<tr><th>Permission</th><th class="c">Admin</th>${roles.map(r=>`<th class="c">${esc(r.name)}</th>`).join("")}</tr>`;
  const rows=cats.map(c=>`<tr><td colspan="${roles.length+2}" style="background:var(--panel2);font-weight:700;text-transform:uppercase;font-size:11px;letter-spacing:.08em">${esc(c)}</td></tr>`+perms.filter(p=>p.cat===c).map(p=>`<tr><td>${esc(p.name)}${used.has(p.p)?"":' <span class="mut sml" title="This box changes nothing in the CRM today">not used yet</span>'}</td><td class="c"><input type="checkbox" checked disabled></td>${roles.map((r,ri)=>`<td class="c"><input type="checkbox" class="rp" data-r="${ri}" data-p="${esc(p.p)}" ${(r.perms||[]).includes(p.p)?"checked":""} ${adm?"":"disabled"}></td>`).join("")}</tr>`).join("")).join("");
  const crew=crewRoles().map(r=>`<tr><td><b>${esc(r.name)}</b></td><td>${(r.perms||[]).map(p=>esc(p.replace(/^CrewCan/,"").replace(/([A-Z])/g," $1").trim())).join(", ")||'<span class="mut">No extra permissions</span>'}</td></tr>`).join("");
  return `<h2>Roles &amp; Permissions</h2><p class="mut sml">Same roles and permissions as Smart Moving. Admin can do everything. Your role: <b>${esc(myRole())}</b>. Pages a role cannot open are hidden from its menu; estimates are read-only without “Estimate editor”; deleting records, refunds, unbooking and cancelling jobs need their own permission.</p>
   <div class="tw" style="margin-top:10px;max-height:70vh;overflow:auto"><table class="roles"><thead style="position:sticky;top:0;background:var(--panel)">${head}</thead><tbody>${rows}</tbody></table></div>
   ${adm?`<div style="margin-top:12px;display:flex;gap:8px"><button class="btn pri" data-act="rpsave">Save changes</button><button class="btn link" data-act="rpreset">Copy again from Smart Moving</button></div>`:'<p class="mut sml">Only an admin can change roles.</p>'}
   <h3 style="margin-top:22px">Crew app roles</h3><div class="tw"><table><tbody>${crew}</tbody></table></div>
   <p class="mut sml" style="margin-top:12px">Give someone a role in Settings → User Management.</p><style>.roles td.c,.roles th.c{text-align:center;width:90px}.roles th{font-size:11.5px}</style>`}
function autoPage(adm){
  RW=RW||JSON.parse(JSON.stringify(Array.isArray(SET.automation)?SET.automation:[]));
  const installed=SET.automation_on!==undefined,on=String(SET.automation_on)!=="false";
  const reps=typeof repNames==="function"?repNames():[];
  const actHtml=(a,ri,ai)=>{
    if(a.type==="followups")return `<div class="card" style="margin:8px 0;padding:10px"><b>Follow-up sequence</b> <label class="chk" style="margin-left:10px"><input type="checkbox" data-chg="aufld" data-r="${ri}" data-a="${ai}" data-f="end_others" ${a.end_others?"checked":""}> End other sequences when this one starts</label>
      <div class="tw" style="box-shadow:none;margin-top:6px"><table><thead><tr><th>#</th><th>Follow-up</th><th>Type</th><th>Wait days</th><th>Wait hours</th><th></th></tr></thead><tbody>${(a.steps||[]).map((s,si)=>`<tr><td>${si+1}</td><td><input data-chg="austep" data-r="${ri}" data-a="${ai}" data-s="${si}" data-f="title" value="${esc(s.title||"")}"></td>
      <td><select data-chg="austep" data-r="${ri}" data-a="${ai}" data-s="${si}" data-f="kind">${KINDS.map(k=>`<option value="${k[0]}" ${s.kind===k[0]?"selected":""}>${k[1]}</option>`).join("")}</select></td>
      <td><input type="number" min="0" style="width:70px" data-chg="austep" data-r="${ri}" data-a="${ai}" data-s="${si}" data-f="days" value="${num(s.days)}"></td><td><input type="number" min="0" style="width:70px" data-chg="austep" data-r="${ri}" data-a="${ai}" data-s="${si}" data-f="hours" value="${num(s.hours)}"></td>
      <td><button class="btn link" data-act="austepdel" data-r="${ri}" data-a="${ai}" data-s="${si}">Remove</button></td></tr>`).join("")}</tbody></table></div><button class="btn sm" data-act="austepadd" data-r="${ri}" data-a="${ai}">${ic("plus")}Add follow-up</button>
      <div class="mut sml" style="margin-top:6px">Each follow-up is created when the one before it is marked done, after the wait. The first one waits from when the rule starts.</div></div>`;
    if(a.type==="route")return `<div class="card" style="margin:8px 0;padding:10px"><b>Assign the lead to</b> <select data-chg="aufld" data-r="${ri}" data-a="${ai}" data-f="to">${opts(reps,(a.to||[])[0]||"")}</select> <span class="mut sml">(only when nobody is assigned yet)</span></div>`;
    if(a.type==="assign")return `<div class="card" style="margin:8px 0;padding:10px"><b>Set ${a.field==="move_coordinator"?"move coordinator":"customer service person"}</b> <input data-chg="aufld" data-r="${ri}" data-a="${ai}" data-f="to" value="${esc((a.to||[])[0]||"")}" style="max-width:220px"></div>`;
    return `<div class="mut sml">${esc(a.type)}</div>`};
  return `<h2>Automation Rules</h2>
   <div class="${installed?"banner ok":"banner warn"}" style="margin:10px 0">${installed?`Rules run for leads handled in the CRM. Leads that Smart Moving still manages are left to Smart Moving's own automations, so nothing is doubled. <label class="chk" style="margin-left:10px"><input type="checkbox" data-chg="auon" ${on?"checked":""} ${adm?"":"disabled"}> Automations on</label>`:"The rules below are copied from Smart Moving. The part that runs them in the database is waiting for Daniel's approval; until then they are saved but do not run."}</div>
   <p class="mut sml">Rules for the same event run top to bottom; a rule with “Stop after this rule” ends the list for that event, like in Smart Moving.</p>
   ${RW.map((r,ri)=>`<div class="card" style="margin:0 0 12px"><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><input data-chg="aur" data-r="${ri}" data-f="name" value="${esc(r.name)}" style="max-width:320px;font-weight:600">
     <label>When <select data-chg="aur" data-r="${ri}" data-f="event">${EVENTS.map(e=>`<option value="${e[0]}" ${r.event===e[0]?"selected":""}>${e[1]}</option>`).join("")}</select></label>
     <label class="chk"><input type="checkbox" data-chg="aur" data-r="${ri}" data-f="on" ${r.on?"checked":""}> On</label><label class="chk"><input type="checkbox" data-chg="aur" data-r="${ri}" data-f="stop" ${r.stop!==false?"checked":""}> Stop after this rule</label>
     <span style="flex:1"></span><button class="btn link" data-act="aumove" data-r="${ri}" data-d="-1">↑</button><button class="btn link" data-act="aumove" data-r="${ri}" data-d="1">↓</button><button class="btn link" data-act="audel" data-r="${ri}" style="color:var(--bad)">Remove</button></div>
     ${(r.actions||[]).map((a,ai)=>actHtml(a,ri,ai)).join("")}</div>`).join("")}
   ${adm?`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="auadd" data-t="followups">${ic("plus")}Add follow-up rule</button><button class="btn" data-act="auadd" data-t="route">${ic("plus")}Add lead routing rule</button><button class="btn pri" data-act="ausave">Save changes</button></div>`:'<p class="mut sml">Only an admin can change rules.</p>'}`}
const _set=VIEWS.settings;
VIEWS.settings=async function(){const r=await _set.apply(this,arguments);const adm=BOOT.me.role==="admin";const host=document.querySelector("#view .setm > .card:last-child");
  if(host&&ST.set==="roles")host.innerHTML=rolesPage(adm);
  if(host&&ST.set==="automation"){RW=null;host.innerHTML=autoPage(adm)}
  if(ST.set==="users"){const sel=$("#u_role");if(sel)sel.innerHTML=`<option value="admin">Admin</option>`+officeRoles().map(r=>`<option value="${esc(r.name)}">${esc(r.name)}</option>`).join("")}
  gateNav();return r};
const redrawAuto=()=>{const host=document.querySelector("#view .setm > .card:last-child");if(host&&ST.set==="automation")host.innerHTML=autoPage(BOOT.me.role==="admin")};
Object.assign(ACT,{
 rpsave:async()=>{const roles=officeRoles().map(r=>({...r,perms:[]}));$$(".rp:checked").forEach(c=>{const r=roles[+c.dataset.r];if(r&&!r.perms.includes(c.dataset.p))r.perms.push(c.dataset.p)});
   try{await api("setting_save",{key:"roles_edit",value:roles});BOOT_AT=0;await reboot(true);toast("Roles saved");route()}catch(e){fail(e)}},
 rpreset:async()=>{try{await api("setting_save",{key:"roles_edit",value:SMR().roles.filter(r=>!r.crew)});BOOT_AT=0;await reboot(true);toast("Copied from Smart Moving");route()}catch(e){fail(e)}},
 austepadd:el=>{const a=RW[+el.dataset.r].actions[+el.dataset.a];a.steps=a.steps||[];a.steps.push({title:"Follow-up call",kind:"call",days:1,hours:0});redrawAuto()},
 austepdel:el=>{RW[+el.dataset.r].actions[+el.dataset.a].steps.splice(+el.dataset.s,1);redrawAuto()},
 aumove:el=>{const i=+el.dataset.r,j=i+ +el.dataset.d;if(j<0||j>=RW.length)return;[RW[i],RW[j]]=[RW[j],RW[i]];redrawAuto()},
 audel:el=>{RW.splice(+el.dataset.r,1);redrawAuto()},
 auadd:el=>{const t=el.dataset.t;RW.push(t==="route"?{name:"New lead routing",event:"LeadCreated",on:false,stop:true,when:{operator:"Always",conditions:[]},actions:[{type:"route",to:[]}]}:{name:"New follow-up rule",event:"LeadAssigned",on:false,stop:true,when:{operator:"Always",conditions:[]},actions:[{type:"followups",end_others:true,steps:[{title:"Call right away",kind:"call",days:0,hours:0}]}]});redrawAuto()},
 ausave:async()=>{try{await api("setting_save",{key:"automation",value:RW});BOOT_AT=0;await reboot(true);RW=null;toast("Automation rules saved");redrawAuto()}catch(e){fail(e)}}
});
Object.assign(CHG,{
 aur:el=>{const r=RW[+el.dataset.r],f=el.dataset.f;r[f]=el.type==="checkbox"?el.checked:el.value},
 aufld:el=>{const a=RW[+el.dataset.r].actions[+el.dataset.a],f=el.dataset.f;a[f]=el.type==="checkbox"?el.checked:(f==="to"?[el.value]:el.value)},
 austep:el=>{const s=RW[+el.dataset.r].actions[+el.dataset.a].steps[+el.dataset.s],f=el.dataset.f;s[f]=(f==="days"||f==="hours")?num(el.value):el.value},
 auon:async el=>{try{await api("setting_save",{key:"automation_on",value:el.checked});BOOT_AT=0;toast(el.checked?"Automations on":"Automations off")}catch(e){fail(e)}}
});
})();
