/* ============ Customer Service: Tickets (Active / Completed), Edit Ticket panel, Ratings (rankings), Claims portal.
   Built to work like Smart Moving's Customer Service section. Data lives in crm_tickets, crm_ticket_notes, crm_claims, crm_ratings,
   reached through the crm_service database function. This file is owned by the "CRM customer service" chat. ============ */
(function(){
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;
if(!NAV.some(n=>n[0]==="service")){const i=NAV.findIndex(n=>n[0]==="dispatch");NAV.splice(i<0?NAV.length-1:i+1,0,["service","Customer Service","flag"]);}

const SV={mrp:"12m",mrsort:"score",mrall:false,rvpf:"",rvst:"",rvrp:"",rvq:"",rvsel:{},tab:"tickets",view:"active",q:"",type:"",status:"",emp:"",sort:"activity",t:null,users:[]};
ST.svc=SV;
const TYPES=["Claim","Review","Other","Billing","Bad Review"];
const STATUSES=["Not Started","In Progress","Waiting on Customer","Completed"];
const PRIOS=["Not Set","Low","Medium","High","Urgent"];
const CTYPES=["Customer","Residential","Commercial","Storage","Long Distance"];
const CL_STATUS=["New","Waiting for information","In Progress","Negotiation","Offer Made","Settled","Denied","Closed"];
const CL_TYPES=["Damage","Missing Item","Theft / Loss","Property Damage","Overcharge / Refund","Other"];
const PAID_BY=["Company","Cargo insurance","General liability insurance","Storage insurance","Mover (deduction)","Other"];

async function svc(action,p={},fn="crm_service"){
  setBusy(1);
  try{
    if(MODE==="mcp"){
      const u=new TextEncoder().encode(JSON.stringify(p)); let bin=""; for(let i=0;i<u.length;i+=0x8000) bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      if(!/^[a-z_]+$/.test(action)) throw new Error("bad action");
      const query=fn==="crm_service"?"select public.crm_service('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r":"select public."+fn+"(convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
      const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
      const rows=extractRows(res); if(!rows||!rows.length) throw new Error("Unexpected reply from the database."); return rows[0].r;
    }
    return await restCall(fn,fn==="crm_service"?{action,p}:{p},true);
  }finally{setBusy(-1)}
}

/* ---------- styles ---------- */
const css=`
.sv-st{display:inline-block;font-size:11.5px;font-weight:600;border-radius:4px;padding:2px 8px;color:#fff;white-space:nowrap}
.sv-st.ns{background:var(--orange)} .sv-st.ip{background:var(--info)} .sv-st.wc{background:var(--warn)} .sv-st.dn{background:var(--teal)}
.sv-pr{font-weight:600} .sv-pr.High{color:var(--orange)} .sv-pr.Urgent{color:var(--bad)} .sv-pr.Not{color:var(--muted)}
.sv-due{color:var(--bad);font-weight:600}
#svpanel{position:fixed;top:0;right:0;bottom:0;width:min(460px,100%);background:var(--panel);border-left:1px solid var(--line);box-shadow:-10px 0 40px rgba(0,0,0,.25);z-index:70;display:flex;flex-direction:column;transform:translateX(105%);transition:transform .18s ease}
#svpanel.open{transform:none}
#svpanel .hd{background:var(--accent);color:var(--accent-ink,#fff);padding:12px 16px;display:flex;align-items:center;font-weight:600;font-size:15px}
#svpanel .hd .sp{flex:1} #svpanel .hd button{background:none;border:0;color:inherit;font-size:20px;cursor:pointer;line-height:1}
#svpanel .bd{flex:1;overflow:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
#svpanel .ft{border-top:1px solid var(--line);padding:10px 16px;display:flex;gap:8px;justify-content:flex-end}
#svpanel .g2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
#svpanel textarea{min-height:110px}
.sv-notes{border-top:1px solid var(--line);padding-top:10px}
.sv-note{border-left:3px solid var(--line);padding:4px 0 4px 9px;margin:6px 0;font-size:13px;white-space:pre-wrap}
.sv-note.system{border-left-color:var(--info);color:var(--muted)} .sv-note .m{font-size:11.5px;color:var(--muted)}
.sv-claimbox{border:1px solid var(--line);border-radius:8px;padding:10px 12px;background:var(--panel2)}
.sv-bars{display:flex;align-items:flex-end;gap:6px;height:120px;padding-top:8px}
.sv-bars div{flex:1;background:var(--accent);border-radius:3px 3px 0 0;min-height:2px;position:relative}
.sv-bars span{position:absolute;bottom:-18px;left:0;right:0;text-align:center;font-size:10.5px;color:var(--muted)}
.sv-stars{color:#e0a400;letter-spacing:1px;white-space:nowrap}
`;
if(!document.getElementById("svcss")){const st=document.createElement("style");st.id="svcss";st.textContent=css;document.head.appendChild(st)}

const stCls=s=>({"Not Started":"ns","In Progress":"ip","Waiting on Customer":"wc","Completed":"dn","Closed":"dn","Resolved":"dn"}[s]||"ip");
const stB=s=>`<span class="sv-st ${stCls(s)}">${esc(s||"")}</span>`;
const prB=p=>`<span class="sv-pr ${esc(String(p||"Not Set").split(" ")[0])}">${esc(p||"Not Set")}</span>`;
const dt=t=>t?new Date(t).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"numeric"}):"--";
const dtt=t=>t?new Date(t).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"numeric"})+" @ "+new Date(t).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"--";
const stars=n=>`<span class="sv-stars" title="${n} of 5">${"★".repeat(n||0)}${"☆".repeat(5-(n||0))}</span>`;
const tabs=()=>subtabs("svtab",SV.tab,[["tickets","Tickets"],["ratings","Ratings"],["claims","Claims"],["reviews","Reviews & Marketing"]]);
const head=(title)=>ph("Customer Service",title,`<button class="btn pri" data-act="svnew">${ic("plus")}New Ticket</button>`);

VIEWS.service=async()=>{await reboot();
  if(SV.tab==="ratings")return renderRatings();
  if(SV.tab==="claims")return renderClaims();
  if(SV.tab==="reviews")return renderReviews();
  return renderTickets();
};

/* ---------- Tickets list ---------- */
async function renderTickets(){
  const d=await svc("list",{view:SV.view,q:SV.q,sort:SV.sort}); SV.users=d.users||[]; const c=d.counts||{};
  let rows=d.rows||[];
  if(SV.type)rows=rows.filter(r=>r.ticket_type===SV.type);
  if(SV.status)rows=rows.filter(r=>r.status===SV.status);
  if(SV.emp)rows=rows.filter(r=>(r.assigned_to||"")===(SV.emp==="(unassigned)"?"":SV.emp));
  const emps=[...new Set([...(SV.users||[]),...(d.rows||[]).map(r=>r.assigned_to).filter(Boolean)])].sort();
  const now=Date.now();
  const th=(l,k)=>k?`<th class="srt" data-act="svsort" data-k="${k}">${l}<i>${SV.sort===k?"▼":"↕"}</i></th>`:`<th>${l}</th>`;
  $("#view").innerHTML=head("Tickets")+tabs()+`
  <div class="filters">
    <select data-chg="svf" data-f="type" aria-label="Type"><option value="">All Types</option>${TYPES.map(t=>`<option ${t===SV.type?"selected":""}>${t}</option>`).join("")}</select>
    <select data-chg="svf" data-f="status" aria-label="Status"><option value="">All Statuses</option>${STATUSES.map(t=>`<option ${t===SV.status?"selected":""}>${t}</option>`).join("")}</select>
    <select data-chg="svf" data-f="emp" aria-label="Employee"><option value="">All Employees</option>${["(unassigned)",...emps].map(t=>`<option ${t===SV.emp?"selected":""}>${esc(t)}</option>`).join("")}</select>
    <input type="search" placeholder="Search tickets, job #, customer…" value="${esc(SV.q)}" data-chg="svf" data-f="q" aria-label="Search tickets" style="min-width:240px;margin-left:auto">
  </div>
  <div class="side"><div class="vlist">
    <button class="${SV.view==="active"?"on":""}" data-act="svview" data-v="active">Active <span class="mut">${c.active??""}</span></button>
    <button class="${SV.view==="completed"?"on":""}" data-act="svview" data-v="completed">Completed <span class="mut">${c.completed??""}</span></button>
    ${SV.view==="active"&&c.overdue?`<p class="mut sml" style="padding:8px 10px 0">${c.overdue} follow-up${c.overdue>1?"s":""} overdue</p>`:""}
  </div>
  <div><div class="tw"><table class="tight"><thead><tr>${th("Job #")}${th("Status")}${th("Ticket Name")}${th("Customer")}${th("Type")}${th("Created","created")}${th("Priority")}${th("Assigned")}${th("Last Activity","activity")}${th("Follow-up","follow")}</tr></thead><tbody>
  ${rows.map(r=>{const due=r.follow_up_at&&new Date(r.follow_up_at).getTime()<now&&SV.view==="active";
    return `<tr class="row" data-act="svopen" data-id="${r.id}">
    <td class="nw">${r.opp_id?`<a href="#" data-act="svjob" data-id="${r.opp_id}" title="Open the job">${esc(r.ticket_no||r.job_no||"")}</a>`:esc(r.ticket_no||"")}</td>
    <td>${stB(r.status)}</td>
    <td class="clip" style="max-width:320px"><a href="#" data-act="svopen" data-id="${r.id}">${esc(r.name)}</a>${r.claim?` <span class="mut sml" title="Claim">· ${esc(r.claim.claim_no)}</span>`:""}</td>
    <td class="clip">${r.opp_id?`<a href="#" data-act="svjob" data-id="${r.opp_id}">${esc(r.customer_name||"")}</a>`:esc(r.customer_name||"")}</td>
    <td>${esc(r.ticket_type||"")}</td><td>${dt(r.created_at)}</td><td>${prB(r.priority)}</td>
    <td class="clip">${esc(r.assigned_to||"--")}</td><td>${dt(r.last_activity_at)}</td>
    <td class="nw ${due?"sv-due":""}">${dtt(r.follow_up_at)}</td></tr>`}).join("")||`<tr><td colspan="10" class="mut">No ${SV.view} tickets${SV.q||SV.type||SV.status||SV.emp?" match these filters":""}.</td></tr>`}
  </tbody></table></div><p class="mut sml" style="margin-top:6px">${rows.length} ticket${rows.length===1?"":"s"}</p></div></div>`;
}

ACT.svtab=el=>{SV.tab=el.dataset.t;route()};
ACT.svview=el=>{SV.view=el.dataset.v;route()};
ACT.svsort=el=>{SV.sort=el.dataset.k;route()};
CHG.svf=el=>{SV[el.dataset.f]=el.value;clearTimeout(CHG.svf.t);CHG.svf.t=setTimeout(route,el.dataset.f==="q"?300:0)};
ACT.svjob=(el,e)=>{e.stopPropagation();openOpp(el.dataset.id)};
ACT.svopen=async(el,e)=>{if(e.target.closest('[data-act="svjob"]'))return;try{openPanel(await svc("ticket",{id:el.dataset.id}))}catch(x){fail(x)}};
ACT.svnew=()=>openPanel(null);

/* ---------- Edit Ticket side panel ---------- */
function panelEl(){let p=$("#svpanel");if(!p){p=document.createElement("div");p.id="svpanel";p.setAttribute("role","dialog");p.setAttribute("aria-label","Edit Ticket");document.body.appendChild(p)}return p}
function closePanel(){const p=$("#svpanel");if(p)p.classList.remove("open");SV.t=null}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&SV.t!==null)closePanel()});
function localParts(t){if(!t)return ["",""];const d=new Date(t);return [iso(d),String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")]}
function openPanel(b){
  SV.t=b; const t=b?b.ticket:{status:"Not Started",priority:"Low",ticket_type:"Claim",customer_type:"Residential"}; const [fd,ft]=localParts(t.follow_up_at);
  const users=[...new Set([...(SV.users||[]),t.assigned_to].filter(Boolean))];
  const o=b&&b.opp, cl=b&&b.claim;
  const p=panelEl();
  p.innerHTML=`<div class="hd">${b?"Edit Ticket":"New Ticket"}<span class="sp"></span><button data-act="svclose" aria-label="Close">×</button></div>
  <div class="bd">
    ${b?`<div class="mut sml">Ticket ${esc(t.ticket_no||"")} · created ${dtt(t.created_at)}${t.created_by?" by "+esc(t.created_by):""}</div>`:""}
    <label>Ticket Name *<input id="sv_name" value="${esc(t.name||"")}" placeholder="Customer - what happened"></label>
    <div class="g2">${sel("Type","sv_type",t.ticket_type,TYPES)}${sel("Status","sv_status",t.status,STATUSES)}</div>
    <div class="g2"><label>Customer<input id="sv_cust" value="${esc(t.customer_name||"")}"></label>
      <label>Job #<input id="sv_job" value="${esc(t.job_no||"")}" ${b&&t.job_no?"disabled":""} placeholder="e.g. 16794" data-chg="svjoblook"></label></div>
    <div class="g2"><label>Phone<input id="sv_phone" value="${esc(t.customer_phone||"")}"></label>${sel("Customer Type","sv_ctype",t.customer_type,CTYPES)}</div>
    <div id="sv_jobinfo" class="mut sml">${o?`${esc(o.customer_name||"")} · ${esc(o.move_type||"")} · move date ${sdate(o.service_date)} · crew: ${esc(o.crew_names||"—")} · ${money(o.total)} <a href="#" data-act="svjob" data-id="${o.id}">Open job</a>`:""}</div>
    <div class="g2">${sel("Priority","sv_prio",t.priority,PRIOS)}${sel("Assigned","sv_assign",t.assigned_to,users)}</div>
    <div class="g2"><label>Follow Up Date<input id="sv_fd" type="date" value="${fd}"></label><label>Follow Up Time<input id="sv_ft" type="time" value="${ft||(fd?"15:00":"")}"></label></div>
    <label>Notes<textarea id="sv_desc" placeholder="What the customer said, photos, the mover's side, the solution…">${esc(t.description||"")}</textarea></label>
    ${b?`<div class="sv-claimbox">${cl?`<div style="display:flex;align-items:center;gap:8px"><b>Claim ${esc(cl.claim_no)}</b> <span class="mut sml">${esc(cl.status||"")}</span><span style="flex:1"></span><button class="btn sm" data-act="svclaim" data-id="${cl.id}">Open claim</button></div>
      <div class="sml" style="margin-top:6px">Requested ${money(cl.amount_requested)} · Offered ${money(cl.amount_offered)} · <b>Paid ${money(cl.amount_paid)}</b>${cl.paid_by?" by "+esc(cl.paid_by):""}</div>`
      :`<div style="display:flex;align-items:center;gap:8px"><span class="mut sml">No claim on this ticket.</span><span style="flex:1"></span><button class="btn sm" data-act="svclaimnew">${ic("plus")}Open a claim</button></div>`}</div>
    <div class="sv-notes"><b>Activity</b>
      <div style="display:flex;gap:6px;margin:8px 0"><input id="sv_note" placeholder="Add a note (call, text, update)…" data-enter="svaddnote"><button class="btn sm" data-act="svaddnote">Add</button></div>
      ${(b.notes||[]).map(n=>`<div class="sv-note ${n.kind==="system"?"system":""}">${esc(n.body)}<div class="m">${dtt(n.created_at)}${n.by_name?" · "+esc(n.by_name):""}</div></div>`).join("")||'<p class="mut sml">No activity yet.</p>'}
    </div>`:""}
  </div>
  <div class="ft">${b&&BOOT.me&&BOOT.me.role==="admin"?`<button class="btn bad sm" data-act="svdel" style="margin-right:auto">Delete</button>`:""}<button class="btn" data-act="svclose">Cancel</button><button class="btn pri" data-act="svsave">${b?"Update":"Create"}</button></div>`;
  p.classList.add("open"); setTimeout(()=>{const f=$("#sv_name");if(f)f.focus()},50);
}
ACT.svclose=()=>closePanel();
CHG.svjoblook=async el=>{const v=el.value.replace(/\D/g,"");const box=$("#sv_jobinfo");if(!v){box.innerHTML="";return}
  try{const o=await svc("job",{job:v});if(!o){box.innerHTML='<span style="color:var(--bad)">No job with that number.</span>';return}
    box.innerHTML=`${esc(o.customer_name||"")} · move date ${sdate(o.service_date)} · crew: ${esc(o.crew_names||"—")}`;
    if(!$("#sv_cust").value)$("#sv_cust").value=o.customer_name||""; if(!$("#sv_phone").value)$("#sv_phone").value=o.phone||"";
    if(!$("#sv_name").value)$("#sv_name").value=(o.customer_name||"")+" - ";}catch(e){fail(e)}};
function followVal(){const d=$("#sv_fd").value;if(!d)return "";const t=$("#sv_ft").value||"15:00";return new Date(d+"T"+t).toISOString()}
ACT.svsave=async()=>{
  const name=$("#sv_name").value.trim(); if(!name){toast("Give the ticket a name",true);return}
  const p={name,ticket_type:$("#sv_type").value,status:$("#sv_status").value,customer_name:$("#sv_cust").value.trim(),customer_phone:$("#sv_phone").value.trim(),
    customer_type:$("#sv_ctype").value,priority:$("#sv_prio").value,assigned_to:$("#sv_assign").value,follow_up_at:followVal(),description:$("#sv_desc").value};
  if(SV.t)p.id=SV.t.ticket.id; else p.job_no=$("#sv_job").value;
  try{const r=await svc("save",p);toast(SV.t?"Ticket updated":"Ticket created");closePanel();if((location.hash||"").slice(1)==="service")route();else location.hash="service"}catch(e){fail(e)}};
ACT.svaddnote=async()=>{const i=$("#sv_note");const body=i.value.trim();if(!body)return;
  try{await svc("note",{id:SV.t.ticket.id,body});openPanel(await svc("ticket",{id:SV.t.ticket.id}));if((location.hash||"").slice(1)==="service")route()}catch(e){fail(e)}};
ACT.svdel=async()=>{const t=SV.t&&SV.t.ticket;if(!t)return;
  modal(`<h2>Delete ticket ${esc(t.ticket_no||"")}?</h2><p>This removes the ticket and its activity. A claim on it stays in the Claims list.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svdelno">Keep it</button><button class="btn bad" data-act="svdelyes">Delete</button></div>`)};
ACT.svdelno=()=>closeModal();
ACT.svdelyes=async()=>{try{await svc("delete",{id:SV.t.ticket.id});closeModal();closePanel();toast("Ticket deleted");route()}catch(e){fail(e)}};

/* ---------- Claims ---------- */
async function renderClaims(){
  const d=await svc("claims"); const T=d.totals||{}; const rows=d.rows||[];
  const bm=(d.by_month||[]).slice(-12), mx=Math.max(1,...bm.map(x=>Number(x.paid)||0));
  const card=(l,v,sub)=>`<div class="card stat"><span class="l">${l}</span><b>${v}</b>${sub?`<span class="mut sml">${sub}</span>`:""}</div>`;
  $("#view").innerHTML=head("Claims")+tabs()+`
  <div class="cards">
    ${card("Paid on claims - all time",money0(T.paid_all),`${T.all||0} claim${T.all===1?"":"s"}`)}
    ${card("Paid this year",money0(T.paid_year))}
    ${card("Paid by the company",money0(T.paid_by_company),"out of pocket")}
    ${card("Paid by insurance",money0(T.paid_by_insurance))}
    ${card("Open claims",T.open||0,`${money0(T.requested_open)} requested`)}
  </div>
  <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-bottom:14px">
    <div class="card"><h3>What we pay for</h3><table class="tight"><thead><tr><th>Claim type</th><th class="r">Claims</th><th class="r">Paid</th></tr></thead><tbody>
      ${(d.by_type||[]).map(x=>`<tr><td>${esc(x.claim_type||"Other")}</td><td class="r">${x.n}</td><td class="r">${money0(x.paid)}</td></tr>`).join("")||'<tr><td colspan="3" class="mut">No claims yet.</td></tr>'}</tbody></table></div>
    <div class="card"><h3>Paid by month</h3>${bm.length?`<div class="sv-bars">${bm.map(x=>`<div style="height:${Math.round((Number(x.paid)||0)/mx*100)}%" title="${esc(x.m)}: ${money0(x.paid)} (${x.n})"><span>${esc(String(x.m).slice(5))}/${esc(String(x.m).slice(2,4))}</span></div>`).join("")}</div><div style="height:18px"></div>`:'<p class="mut sml">No payouts entered yet. Enter the amount paid on each settled claim and it shows here.</p>'}</div>
  </div>
  <div class="filters"><b>All claims</b><button class="btn" style="margin-left:auto" data-act="svclaimnew2">${ic("plus")}New Claim</button></div>
  <div class="tw"><table class="tight"><thead><tr><th>Claim #</th><th>Job #</th><th>Customer</th><th>Type</th><th>Status</th><th>Opened</th><th class="r">Requested</th><th class="r">Offered</th><th class="r">Paid</th><th>Paid by</th><th>Closed</th></tr></thead><tbody>
  ${rows.map(c=>`<tr class="row" data-act="svclaim" data-id="${c.id}"><td><a href="#" data-act="svclaim" data-id="${c.id}">${esc(c.claim_no)}</a></td><td>${c.opp_id?`<a href="#" data-act="svjob" data-id="${c.opp_id}">${esc(c.job_no||"")}</a>`:esc(c.job_no||"")}</td>
    <td class="clip">${esc(c.customer_name||"")}</td><td>${esc(c.claim_type||"")}</td><td>${stB(c.status)}</td><td>${sdate(c.opened_at)}</td>
    <td class="r">${money0(c.amount_requested)}</td><td class="r">${money0(c.amount_offered)}</td><td class="r"><b>${money0(c.amount_paid)}</b></td><td class="clip">${esc(c.paid_by||"")}</td><td>${c.closed_at?sdate(c.closed_at):"--"}</td></tr>`).join("")||'<tr><td colspan="11" class="mut">No claims yet.</td></tr>'}
  </tbody></table></div>`;
}
function claimForm(c,ticket){
  c=c||{}; const v=k=>c[k]??"";
  modal(`<h2>${c.id?"Claim "+esc(c.claim_no):"New Claim"}</h2>
  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">
    ${fld("Claim #","cl_no",v("claim_no"),"text","",c.id?"":'placeholder="auto"')}
    ${fld("Job #","cl_job",v("job_no")||(ticket&&ticket.job_no)||"","text","",c.id?"disabled":"")}
    ${fld("Customer","cl_cust",v("customer_name")||(ticket&&ticket.customer_name)||"")}
    ${sel("Claim type","cl_type",v("claim_type")||"Damage",CL_TYPES)}${sel("Status","cl_status",v("status")||"New",CL_STATUS)}${fld("Valuation","cl_val",v("valuation")||"$0.60 per lb")}
    ${fld("Amount requested $","cl_req",v("amount_requested"),"number")}${fld("Amount offered $","cl_off",v("amount_offered"),"number")}${fld("Amount paid $","cl_paid",v("amount_paid"),"number")}
    ${sel("Paid by","cl_by",v("paid_by"),PAID_BY)}${sel("Settlement","cl_set",v("settlement_type"),["Refund","Check","Repair","Replacement","Credit on invoice","Denied"])}${fld("Paid on","cl_pdate",v("paid_at"),"date")}
    ${fld("Opened","cl_open",v("opened_at"),"date")}${fld("Closed","cl_close",v("closed_at"),"date")}
  </div>
  <label style="margin-top:10px">Items / what happened<textarea id="cl_items" rows="2">${esc(v("items"))}</textarea></label>
  <label style="margin-top:10px">Notes (photos, mover's side, repair quote, value found online)<textarea id="cl_notes" rows="4">${esc(v("notes"))}</textarea></label>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="svclmsave" data-id="${c.id||""}" data-t="${ticket?ticket.id:""}">Save claim</button></div>`,true);
}
ACT.svclmclose=()=>closeModal();
ACT.svclaim=async(el,e)=>{if(e&&e.target.closest('[data-act="svjob"]'))return;try{const d=await svc("claims");claimForm((d.rows||[]).find(x=>x.id===el.dataset.id))}catch(x){fail(x)}};
ACT.svclaimnew=()=>claimForm(null,SV.t&&SV.t.ticket);
ACT.svclaimnew2=()=>claimForm(null,null);
ACT.svclmsave=async el=>{const g=id=>$("#"+id).value;
  const p={claim_no:g("cl_no").trim(),customer_name:g("cl_cust").trim(),claim_type:g("cl_type"),status:g("cl_status"),valuation:g("cl_val"),
    amount_requested:g("cl_req"),amount_offered:g("cl_off"),amount_paid:g("cl_paid"),paid_by:g("cl_by"),settlement_type:g("cl_set"),paid_at:g("cl_pdate"),
    opened_at:g("cl_open"),closed_at:g("cl_close"),items:g("cl_items"),notes:g("cl_notes")};
  if(el.dataset.id)p.id=el.dataset.id; else {p.job_no=g("cl_job");if(el.dataset.t)p.ticket_id=el.dataset.t}
  try{await svc("claim_save",p);closeModal();toast("Claim saved");if(SV.t)openPanel(await svc("ticket",{id:SV.t.ticket.id}));if((location.hash||"").slice(1)==="service")route()}catch(e){fail(e)}};

/* ---------- Ratings: Smart Moving style list of completed jobs to rate, plus mover rankings ---------- */
function rangeFor(k){const t=pd(BOOT.today),y=t.getFullYear(),m=t.getMonth();
  if(k==="last")return [iso(new Date(y,m-1,1)),iso(new Date(y,m,0))];
  if(k==="3m")return [iso(new Date(y,m-2,1)),iso(new Date(y,m+1,0))];
  if(k==="year")return [iso(new Date(y,0,1)),iso(new Date(y,11,31))];
  return [iso(new Date(y,m,1)),iso(new Date(y,m+1,0))]}
function starPick(o){const r=o.rating,v=r?r.rating:0;return `<span class="sv-stars" role="group" aria-label="Rating">${[1,2,3,4,5].map(i=>`<button class="btn link" style="padding:0 1px;color:#e0a400;font-size:16px" title="${i} star${i>1?"s":""}" data-act="svstar" data-n="${i}" data-job="${esc(o.quote_number)}" data-rid="${r?r.id:""}" data-crew="${esc(o.crew_names||"")}">${i<=v?"★":"☆"}</button>`).join("")}</span>`}
async function renderRatings(){
  const [f,t]=rangeFor(SV.rmonth);
  const today=pd(BOOT.today), mrFrom={"12m":iso(new Date(today.getFullYear()-1,today.getMonth(),today.getDate())),"year":iso(new Date(today.getFullYear(),0,1)),"all":""}[SV.mrp];
  const [d,jobs,mr]=await Promise.all([svc("rankings"),svc("",{from:f,to:t,q:SV.rq},"crm_rating_jobs"),svc("",{from:mrFrom},"crm_mover_rankings")]); const S=d.summary||{};
  const card=(l,v,sub)=>`<div class="card stat"><span class="l">${l}</span><b>${v}</b>${sub?`<span class="mut sml">${sub}</span>`:""}</div>`;
  $("#view").innerHTML=head("Ratings")+tabs()+`
  <div class="cards">${card("Average rating",S.avg?S.avg+" / 5":"—",`${S.n||0} ratings`)}${card("5-star ratings",S.five||0)}${card("3 stars or less",S.low||0,"call these customers")}</div>
  <div class="filters"><select data-chg="svrm" aria-label="Period">${[["cur","Current Month"],["last","Last Month"],["3m","Last 3 Months"],["year","This Year"]].map(o=>`<option value="${o[0]}" ${o[0]===SV.rmonth?"selected":""}>${o[1]}</option>`).join("")}</select>
    <input type="search" placeholder="Search job #, customer, crew…" value="${esc(SV.rq)}" data-chg="svrq" aria-label="Search ratings" style="min-width:240px;margin-left:auto"></div>
  <div class="tw" style="margin-bottom:14px"><table class="tight"><thead><tr><th>Job #</th><th>Customer</th><th>Service date</th><th>Job type</th><th>Move size</th><th>Rating</th><th>Crew</th></tr></thead><tbody>
  ${(jobs||[]).map(o=>`<tr><td><a href="#" data-act="svjob" data-id="${o.id}">${esc(o.quote_number)}-1</a></td><td class="clip">${esc(o.customer_name||"")}</td><td>${sdate(o.service_date)}</td><td>${esc(o.job_type||"Moving")}</td><td class="clip">${esc(o.move_size||"")}</td><td class="nw">${starPick(o)}</td><td class="clip" title="${esc(o.crew_names||"")}">${esc(o.crew_names||"—")}</td></tr>`).join("")||'<tr><td colspan="7" class="mut">No completed jobs in this period.</td></tr>'}
  </tbody></table></div>
  <div class="card"><div class="ch"><h3 style="margin:0">Mover rankings</h3><span class="mut sml">movers paid for each job in payroll (dispatch crew when a job has no payroll)</span><span class="sp"></span>
      <select data-chg="mrp" aria-label="Period" style="width:auto">${[["12m","Last 12 months"],["year","This year"],["all","All time"]].map(o=>`<option value="${o[0]}" ${o[0]===SV.mrp?"selected":""}>${o[1]}</option>`).join("")}</select>
      <label class="chk sml"><input type="checkbox" data-chg="mrall" ${SV.mrall?"checked":""}> Show movers under 10 jobs</label></div>
    ${mrTable(mr||[])}
    <p class="mut sml" style="margin-top:8px">Score starts at 100: minus 2 for every complaint ticket or 3★-or-less review per 100 jobs, then plus 10 for each star their Google/Yelp review average is above 4.5★ (minus 10 per star below), and plus or minus 5 per star for the ratings you give on this page. Scores run from 0 to 100. Movers need 10+ jobs to get a score. Claims paid is the money paid on claims for their jobs, split between everyone on the crew.</p></div>
  </div>`;
}
CHG.svrm=el=>{SV.rmonth=el.value;route()};
CHG.mrp=el=>{SV.mrp=el.value;route()};
CHG.mrall=el=>{SV.mrall=el.checked;route()};
ACT.mrsort=el=>{SV.mrsort=el.dataset.k;route()};
function mrTable(rows){
  const k=SV.mrsort, dir={mover:1,problems_per_100:1}[k]?1:-1;
  let r=rows.filter(x=>SV.mrall||x.jobs>=10);
  r.sort((a,b)=>{const va=a[k],vb=b[k];if(va==null&&vb==null)return b.jobs-a.jobs;if(va==null)return 1;if(vb==null)return -1;return (typeof va==="string"?va.localeCompare(vb):va-vb)*dir});
  const th=(l,key,cls)=>`<th class="srt ${cls||""}" data-act="mrsort" data-k="${key}">${l}<i>${k===key?(dir>0?"▲":"▼"):"↕"}</i></th>`;
  const sc=v=>v==null?'<span class="mut">—</span>':`<b style="color:${v>=80?"var(--accent)":v>=60?"inherit":"var(--bad)"}">${v}</b>`;
  return `<div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th>#</th>${th("Mover","mover")}<th>Role</th>${th("Score","score","r")}${th("Jobs","jobs","r")}${th("Reviews","reviews","r")}${th("Review avg","review_avg","r")}${th("3★ or less","bad_reviews","r")}${th("Tickets","tickets","r")}${th("Problems / 100 jobs","problems_per_100","r")}${th("Claims","claims","r")}${th("Claims paid","claims_paid","r")}${th("Your ratings","rating_avg","r")}${th("Last job","last_job")}</tr></thead><tbody>
  ${r.map((x,i)=>`<tr><td>${i+1}</td><td class="clip">${esc(x.mover)}${x.on_payroll?"":' <span class="mut sml" title="Not on payroll - from the dispatch crew">(dispatch)</span>'}</td><td class="mut sml">${esc(x.role||"")}</td><td class="r">${sc(x.score)}</td><td class="r">${x.jobs}</td><td class="r">${x.reviews||"—"}</td>
    <td class="r" style="${x.review_avg!=null&&x.review_avg<4?"color:var(--bad)":""}">${x.review_avg??"—"}</td><td class="r" style="${x.bad_reviews?"color:var(--bad)":""}">${x.bad_reviews||"—"}</td><td class="r">${x.tickets||"—"}</td><td class="r">${x.problems_per_100}</td>
    <td class="r">${x.claims||"—"}</td><td class="r" style="${x.claims_paid?"color:var(--bad)":""}">${x.claims_paid?money0(x.claims_paid):"—"}</td><td class="r">${x.rating_avg!=null?x.rating_avg+" ("+x.ratings+")":"—"}</td><td>${sdate(x.last_job)}</td></tr>`).join("")||'<tr><td colspan="14" class="mut">No movers with 10 or more jobs in this period.</td></tr>'}
  </tbody></table></div>`}
CHG.svrq=el=>{SV.rq=el.value;clearTimeout(CHG.svrq.t);CHG.svrq.t=setTimeout(route,300)};
ACT.svstar=async el=>{const p={job_no:el.dataset.job,rating:el.dataset.n,crew:el.dataset.crew};if(el.dataset.rid)p.id=el.dataset.rid;
  try{await svc("rating_save",p);toast("Rated "+el.dataset.n+" star"+(el.dataset.n>1?"s":""));route()}catch(e){fail(e)}};


/* ---------- Reviews & Marketing (like Smart Moving's Smart Reputation): every Google and Yelp review, who needs a reply,
   movers named in reviews, recent customers to ask for a review, and the Mailchimp audience ---------- */
const REVIEW_URL="https://g.page/r/CfHBZLkNrD3OEBM/review", YELP_URL="https://www.yelp.com/biz/elite-furniture-moving-san-diego-3";
const reviewMsg=name=>{const first=String(name||"").trim().split(/\s+/)[0]||"there";return `Hey, ${first}! Please take a minute to rate the quality of the service by clicking the button below. When you submit your feedback you will be automatically entered into a monthly drawing to win $500. We value your input and will use this feedback to improve our services. \n\nJust a reminder that copy-paste to another platform is perfectly fine.\n${YELP_URL}\n${REVIEW_URL}`};
const pfName=p=>({google:"Google",yelp:"Yelp"}[p]||p);
async function renderReviews(){
  const d=await svc("",{platform:SV.rvpf,stars:SV.rvst,reply:SV.rvrp,q:SV.rvq,limit:150},"crm_reviews"); const T=d.totals||{}, M=d.mailchimp||{};
  SV.rvdata=d;
  const card=(l,v,sub,col)=>`<div class="card stat"><span class="l">${l}</span><b${col?` style="color:${col}"`:""}>${v}</b>${sub?`<span class="mut sml">${sub}</span>`:""}</div>`;
  const avgCol=a=>a==null?"":(a>=4.5?"var(--accent)":a>=4?"inherit":"var(--bad)");
  const mo=d.months||[], mx=Math.max(1,...mo.map(x=>x.n));
  const ask=(d.ask||[]).filter(a=>!a.reviewed);
  $("#view").innerHTML=head("Reviews & Marketing")+tabs()+`
  <div class="cards">
    ${card("All reviews",T.n||0,`${T.avg||"—"} ★ average`)}
    ${card("Google",(T.google_avg||"—")+" ★",`${T.google_n||0} reviews`,avgCol(T.google_avg))}
    ${card("Yelp",(T.yelp_avg||"—")+" ★",`${T.yelp_n||0} reviews`,avgCol(T.yelp_avg))}
    ${card("Last 90 days",(T.d90_avg||"—")+" ★",`${T.d90_n||0} reviews · ${T.low90||0} at 3★ or less`,avgCol(T.d90_avg))}
    ${card("Waiting for our reply",T.no_reply||0,"reviews with no owner reply",T.no_reply?"var(--bad)":"")}
  </div>
  <div style="display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,1fr);gap:12px;margin-bottom:14px">
    <div class="card"><h3>By location</h3><table class="tight"><thead><tr><th>Site</th><th>Location</th><th class="r">Reviews</th><th class="r">Average</th><th class="r">3★ or less</th><th class="r">No reply</th><th>Last review</th></tr></thead><tbody>
      ${(d.locations||[]).map(x=>`<tr><td>${esc(pfName(x.platform))}</td><td class="clip">${esc(x.location_name||"")}</td><td class="r">${x.n}</td><td class="r" style="color:${avgCol(x.avg)}">${x.avg}</td><td class="r">${x.low}</td><td class="r" style="${x.no_reply?"color:var(--bad);font-weight:600":""}">${x.no_reply}</td><td>${dt(x.last)}</td></tr>`).join("")}</tbody></table></div>
    <div class="card"><h3>Reviews per month <span class="mut sml" style="font-weight:400">(last 12 months, average stars on hover)</span></h3>${mo.length?`<div class="sv-bars">${mo.map(x=>`<div style="height:${Math.round(x.n/mx*100)}%;${x.avg<4?"background:var(--bad)":""}" title="${esc(x.m)}: ${x.n} reviews, ${x.avg}★ (Google ${x.g}, Yelp ${x.y})"><span>${esc(String(x.m).slice(5))}</span></div>`).join("")}</div><div style="height:18px"></div><p class="mut sml">Red bars = months averaging under 4 stars.</p>`:'<p class="mut sml">No reviews in the last 12 months.</p>'}</div>
  </div>
  <div class="card" style="margin-bottom:14px"><div class="ch"><h3 style="margin:0">Ask for a review <span class="mut sml" style="font-weight:400">· completed jobs in the last 45 days with no review yet</span></h3><span class="sp"></span>
      <button class="btn sm" data-act="rvall">Select all not asked</button><button class="btn pri sm" data-act="rvsend">${ic("sms")}Text selected (${Object.keys(SV.rvsel).length})</button></div>
    <div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th></th><th>Job #</th><th>Customer</th><th>Move date</th><th>Crew</th><th>Asked</th><th>Open ticket</th></tr></thead><tbody>
    ${ask.map(a=>{const rq=a.review_request;return `<tr><td><input type="checkbox" data-chg="rvpick" data-id="${a.id}" ${SV.rvsel[a.id]?"checked":""} ${a.phone?"":"disabled title='No phone number'"} aria-label="Select ${esc(a.customer_name||"")}"></td>
      <td><a href="#" data-act="svjob" data-id="${a.id}">${esc(a.quote_number)}</a></td><td class="clip">${esc(a.customer_name||"")}${a.phone?"":' <span class="mut sml">(no phone)</span>'}</td><td>${sdate(a.service_date)}</td><td class="clip" title="${esc(a.crew_names||"")}">${esc(a.crew_names||"—")}</td>
      <td>${rq&&rq.at?`<span class="mut sml">${dt(rq.at)}${rq.by?" · "+esc(rq.by):""}</span>`:'<span style="color:var(--orange)">Not yet</span>'}</td><td>${a.open_ticket?'<span style="color:var(--bad)" title="Fix the complaint before asking for a review">Yes - fix first</span>':"—"}</td></tr>`}).join("")||'<tr><td colspan="7" class="mut">Every recent customer has a review or nothing was completed in the last 45 days.</td></tr>'}
    </tbody></table></div>
    <p class="mut sml" style="margin-top:6px">${(d.ask||[]).length-ask.length} of ${(d.ask||[]).length} recent jobs already have a review. Texts go from (619) 731-0745 with Smart Moving's review-survey wording (Yelp and Google links).</p></div>
  <div style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-bottom:14px">
    <div class="card"><h3>Movers named in reviews <span class="mut sml" style="font-weight:400">(reviews matched to a job)</span></h3><table class="tight"><thead><tr><th>#</th><th>Mover</th><th class="r">Reviews</th><th class="r">Average</th><th class="r">3★ or less</th></tr></thead><tbody>
      ${(d.movers||[]).filter(x=>x.n>=2).slice(0,20).map((x,i)=>`<tr><td>${i+1}</td><td>${esc(x.mover)}</td><td class="r">${x.n}</td><td class="r" style="color:${avgCol(x.avg)}">${x.avg}</td><td class="r">${x.low}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">Not enough matched reviews yet.</td></tr>'}</tbody></table>
      <p class="mut sml" style="margin-top:6px">Movers paid for the job in payroll, with 2 or more matched reviews. Full ranking is on the Ratings tab.</p></div>
    <div class="card"><h3>Email marketing (Mailchimp)</h3><table class="tight"><tbody>
      <tr><td>Audience</td><td class="r"><b>${(M.members||0).toLocaleString()}</b></td></tr><tr><td>Subscribed</td><td class="r">${(M.subscribed||0).toLocaleString()}</td></tr>
      <tr><td>Opened at least one email</td><td class="r">${(M.opened||0).toLocaleString()}${M.members?` <span class="mut sml">(${Math.round(M.opened/M.members*100)}%)</span>`:""}</td></tr>
      <tr><td>Clicked at least one link</td><td class="r">${(M.clicked||0).toLocaleString()}</td></tr></tbody></table>
      <p class="mut sml" style="margin-top:6px">Last synced ${M.synced?dtt(M.synced):"—"}. Review links: <a href="${REVIEW_URL}" target="_blank" rel="noopener">Google</a> · <a href="${YELP_URL}" target="_blank" rel="noopener">Yelp</a></p></div>
  </div>
  <div class="filters"><b>All reviews</b>
    <select data-chg="rvf" data-f="rvpf" aria-label="Site"><option value="">All sites</option><option value="google" ${SV.rvpf==="google"?"selected":""}>Google</option><option value="yelp" ${SV.rvpf==="yelp"?"selected":""}>Yelp</option></select>
    <select data-chg="rvf" data-f="rvst" aria-label="Stars"><option value="">All stars</option><option value="low" ${SV.rvst==="low"?"selected":""}>3★ or less</option>${[5,4,3,2,1].map(n=>`<option value="${n}" ${SV.rvst==String(n)?"selected":""}>${n}★</option>`).join("")}</select>
    <select data-chg="rvf" data-f="rvrp" aria-label="Reply"><option value="">Replied or not</option><option value="no" ${SV.rvrp==="no"?"selected":""}>No reply yet</option><option value="yes" ${SV.rvrp==="yes"?"selected":""}>Replied</option></select>
    <input type="search" placeholder="Search reviewer, words, mover…" value="${esc(SV.rvq)}" data-chg="rvf" data-f="rvq" aria-label="Search reviews" style="min-width:240px;margin-left:auto"></div>
  <div class="tw"><table class="tight"><thead><tr><th>Date</th><th>Site</th><th>Stars</th><th>Reviewer</th><th>Review</th><th>Our reply</th><th>Job</th><th></th></tr></thead><tbody>
  ${(d.feed||[]).map(r=>`<tr${r.rating<=3?' style="background:rgba(220,60,60,.06)"':""}><td class="nw">${dt(r.created_at)}</td><td>${esc(pfName(r.platform))}<div class="mut sml clip" style="max-width:130px">${esc(r.location_name||"")}</div></td><td>${stars(Math.round(r.rating))}</td>
    <td class="clip" style="max-width:140px">${esc(r.reviewer_name||"")}</td><td style="white-space:normal;min-width:260px;max-width:420px;font-size:13px">${esc(String(r.comment||"").slice(0,400))}${String(r.comment||"").length>400?"…":""}</td>
    <td style="white-space:normal;max-width:240px;font-size:12.5px" class="${r.reply?"mut":""}">${r.reply?esc(String(r.reply).slice(0,160))+(r.reply.length>160?"…":""):'<span style="color:var(--bad);font-weight:600">No reply</span>'}</td>
    <td class="nw">${r.opp_id?`<a href="#" data-act="svjob" data-id="${r.opp_id}">${esc(r.quote_number)}</a>${r.ticket_no?`<div class="mut sml">ticket ${esc(r.ticket_no)}</div>`:""}`:'<span class="mut">—</span>'}</td>
    <td class="nw">${r.url?`<a class="btn sm" href="${esc(r.url)}" target="_blank" rel="noopener">Open</a> `:""}${r.rating<=3?`<button class="btn sm" data-act="rvticket" data-id="${esc(r.id)}">Ticket</button>`:""}</td></tr>`).join("")||'<tr><td colspan="8" class="mut">No reviews match.</td></tr>'}
  </tbody></table></div>
  <p class="mut sml" style="margin-top:6px">Showing ${(d.feed||[]).length} newest. Reviews last pulled from Google and Yelp ${d.synced?dtt(d.synced):"—"}.</p>`;
}
CHG.rvf=el=>{SV[el.dataset.f]=el.value;clearTimeout(CHG.rvf.t);CHG.rvf.t=setTimeout(route,el.dataset.f==="rvq"?300:0)};
CHG.rvpick=el=>{if(el.checked)SV.rvsel[el.dataset.id]=1;else delete SV.rvsel[el.dataset.id];const b=$('[data-act="rvsend"]');if(b)b.innerHTML=ic("sms")+"Text selected ("+Object.keys(SV.rvsel).length+")"};
ACT.rvall=()=>{SV.rvsel={};((SV.rvdata||{}).ask||[]).filter(a=>!a.reviewed&&a.phone&&!(a.review_request&&a.review_request.at)&&!a.open_ticket).forEach(a=>SV.rvsel[a.id]=1);route()};
ACT.rvsend=()=>{const ids=Object.keys(SV.rvsel);if(!ids.length)return toast("Tick the customers to text first",true);
  modal(`<h2>Text ${ids.length} review request${ids.length>1?"s":""}?</h2><p class="mut sml">Each customer gets this text with their own first name, from (619) 731-0745:</p><pre style="white-space:pre-wrap;background:var(--panel2);padding:10px;border-radius:6px;font-size:12.5px">${esc(reviewMsg("Maria"))}</pre>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="rvsendgo">Send ${ids.length} text${ids.length>1?"s":""}</button></div>`)};
ACT.rvsendgo=async el=>{const all=(SV.rvdata||{}).ask||[];const ids=Object.keys(SV.rvsel);el.disabled=true;let ok=0,bad=0;
  for(const id of ids){const a=all.find(x=>x.id===id);if(!a||!a.phone){bad++;continue}el.textContent=`Sending ${ok+bad+1} of ${ids.length}…`;
    try{await api("sms_send",{opp_id:id,body:reviewMsg(a.customer_name)});await svc("",{id,channel:"text"},"crm_review_mark");ok++}catch(e){console.error(e);bad++}}
  closeModal();SV.rvsel={};toast(`${ok} review request${ok===1?"":"s"} sent${bad?`, ${bad} failed`:""}`,bad>0);route()};
ACT.rvticket=el=>{const r=((SV.rvdata||{}).feed||[]).find(x=>String(x.id)===el.dataset.id);if(!r)return;openPanel(null);
  setTimeout(()=>{$("#sv_name").value=`${r.reviewer_name||"Customer"} - ${pfName(r.platform)} ${Math.round(r.rating)}★ review`;$("#sv_type").value="Review";$("#sv_prio").value="High";$("#sv_cust").value=r.reviewer_name||"";
    $("#sv_desc").value=`${pfName(r.platform)} review (${r.location_name||""}) on ${dt(r.created_at)}, ${r.rating} stars:\n"${r.comment||""}"\n\nCall the customer, try to resolve it and ask them to update or remove the review.`;
    if(r.quote_number){const j=$("#sv_job");j.value=r.quote_number;CHG.svjoblook(j)}},60)};
/* ---------- a ticket button on the job page: list this job's tickets ---------- */
window.svcNewTicketForJob=(job)=>{openPanel(null);setTimeout(()=>{const j=$("#sv_job");if(j){j.value=job;CHG.svjoblook(j)}},60)};

/* if the left menu is already drawn, add just this one link (other add-ons own the rest of the menu) */
function addRailLink(){const rail=$("#rail");if(!rail||rail.querySelector('a[data-r="service"]'))return;
  const a=document.createElement("a");a.href="#service";a.dataset.r="service";a.innerHTML=ic("flag")+"<span>Customer Service</span>";
  const d=rail.querySelector('a[data-r="dispatch"]');const after=d?(d.closest(".fold")||d):null;
  if(after&&after.parentElement===rail)after.after(a);else rail.appendChild(a);
  a.classList.toggle("on",(location.hash||"").slice(1)==="service")}
addRailLink();
new MutationObserver(addRailLink).observe(document.getElementById("root")||document.body,{childList:true});
if((location.hash||"").slice(1)==="service"&&$("#view"))route();
})();
