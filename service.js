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
/* the lists an admin edits under Settings, Claims (setlists.js) */
const setList=r=>window.crmList?window.crmList(r):[];
const CL_TYPES=["Damage","Missing Item","Theft / Loss","Property Damage","Overcharge / Refund","Other"];
const PAID_BY=["Company","Cargo insurance","General liability insurance","Storage insurance","Mover (deduction)","Other"];

const rc=(fn,action,p)=>restCall(fn,{action,p:p||{}},true);
const REASONS=["Bill higher than quote","Damage","Missing item","Property damage","Late arrival","Delivery delay","Storage","Crew behavior","Sales promise not kept","Bad review - customer declined to resolve","Other"];
async function svc(action,p={},fn="crm_service"){
  setBusy(1);
  try{
    if(MODE==="mcp"){
      const u=new TextEncoder().encode(JSON.stringify(p)); let bin=""; for(let i=0;i<u.length;i+=0x8000) bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      if(fn==="crm_service"&&!/^[a-z_]+$/.test(action)) throw new Error("bad action");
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
.sv-bulk{display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:8px 10px;margin-bottom:8px}.sv-bulk select{width:auto}
.sv-steps label{display:flex;gap:9px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--line);font-size:13.5px;cursor:pointer}.sv-steps label:last-child{border-bottom:0}.sv-steps input{margin-top:3px}.sv-steps .dn{color:var(--muted);text-decoration:line-through}
.sv-chip{display:inline-block;border:1px solid var(--line);border-radius:12px;padding:2px 10px;font-size:12px;margin:0 6px 6px 0}.sv-chip.bad{border-color:var(--bad);color:var(--bad);font-weight:600}.sv-chip.ok{border-color:var(--accent);color:var(--accent)}
.qc-sc button{width:34px;height:32px;border:1px solid var(--line);background:none;color:inherit;border-radius:6px;cursor:pointer;font-weight:600;margin-right:4px}.qc-sc button.on{background:var(--accent);border-color:var(--accent);color:#fff}.qc-sc button.on.low{background:var(--bad);border-color:var(--bad)}
.qc-q{margin:12px 0 4px;font-weight:600;font-size:13.5px}
.sv-cnt{display:inline-block;min-width:18px;padding:0 5px;border-radius:9px;background:var(--bad);color:#fff;font-size:11px;font-weight:700;line-height:17px;text-align:center}
#rail a[data-r="service"] .sv-cnt{margin-left:auto}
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
#svcover{position:fixed;inset:0;background:rgba(0,0,0,.4);z-index:69}:root[data-ui="dark"] #svcover{background:rgba(0,0,0,.67)}
.sv-menu{position:fixed;z-index:95;min-width:150px;background:var(--panel);color:var(--text);box-shadow:0 2px 8px rgba(0,0,0,.4);border-radius:4px;padding:6px 0}.sv-menu button{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;font:inherit;font-size:14px;padding:9px 16px;cursor:pointer}.sv-menu button:hover,.sv-menu button:focus{background:var(--panel2);outline:0}.sv-menu button.bad{color:var(--bad)}.sv-menu button:disabled{opacity:.5;cursor:default}
.sv-ok{color:#1f8f3a;font-weight:700}:root[data-ui="dark"] .sv-ok{color:#7edc92}.sv-no{color:var(--bad);font-weight:700}
#view .sv-tn{max-width:579px}#view .sv-tq{padding-right:34px!important;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23b0b0b0' stroke-width='2'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='M20 20l-4-4'/%3E%3C/svg%3E")!important;background-repeat:no-repeat!important;background-position:right 10px center!important;background-size:16px!important}
@media(max-width:900px){#view .side.side:has([data-act=svview]) .vlist{padding-top:0}}
#view .sv-k{gap:16px;margin-bottom:24px}#view .sv-k[hidden]{display:none}#view .sv-k .stat{min-height:118px;box-sizing:border-box}#view .sv-k .stat .sv-i{top:24px;margin-top:0}
#view .cl-pg.cl-pg{padding:0}#view .cl-pg.cl-pg .card h3{font-size:20px!important;font-weight:400;line-height:30px}#view .cl-pg .cl-f :is(select,input){width:100%}#view .cl-pen{border:0;background:none;color:var(--link);cursor:pointer;padding:4px;min-height:0}
#view .cl-hd.cl-hd{padding-right:560px}#view .cl-saved{font-size:13px;color:#1f8f3a;white-space:nowrap}:root[data-ui="dark"] #view .cl-saved{color:#7edc92}#view .cl-saved.bad{color:var(--bad)}#view .cl-next{font-size:13px;max-width:230px;line-height:18px;text-align:right}#view .cl-next b{display:block;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media(max-width:1200px){#view .cl-hd.cl-hd{padding-right:0}#view .cl-ac.cl-ac{position:static;margin-top:10px;flex-wrap:wrap}#view .cl-next{text-align:left}}
#view .cl-cnt{display:inline-block;min-width:22px;padding:0 6px;border-radius:11px;background:var(--panel2);font-size:13px;line-height:22px;text-align:center;vertical-align:2px}#view .cl-chev{border:0;background:none;color:var(--text);cursor:pointer;min-height:0;padding:4px 8px;font-size:15px}
#view .cl-two{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr);gap:12px}@media(max-width:800px){#view .cl-two{grid-template-columns:minmax(0,1fr)}}
#view .cl-it td{white-space:nowrap;vertical-align:top}#view .cl-it td.wr{white-space:normal;min-width:90px;max-width:220px}#view .cl-it .sv-kb{color:var(--muted)}#view .cl-it th,#view .cl-it td{padding-left:8px;padding-right:8px}
#view table[data-sk] td:last-child,#view .cl-it tbody td:last-child{position:sticky;right:0;background:var(--panel)}#view table[data-sk] tr.row:hover td:last-child,#view .cl-it tr.row:hover td:last-child{background:var(--panel2)}
/* the claims pages at Smart Moving's sizes */
@media(min-width:801px){#view#view .sv-k .stat{min-height:118px}#view .sv-k:has(~.filters [data-chg=cff]){margin-bottom:41px}#view .filters.filters:has([data-chg=cff]){margin-bottom:32px}}
@media(min-width:901px){#modal .mbox.nl-side.cl-w4{width:480px}}
#view .sv-k .stat .sv-i{color:var(--muted)}#view .cf-sv:disabled{opacity:.5;cursor:default}#view table[data-sk] thead th:last-child,#view .cl-it thead th:last-child{position:sticky;right:0}
#view .cl-bk.cl-bk{font-size:10px;font-weight:500;line-height:20px;letter-spacing:1.6px;text-transform:uppercase}
#view .cl-pg.cl-pg .cl-f>div>div.mut{font-size:10px!important;font-weight:500!important;line-height:20px;letter-spacing:1.6px!important;text-transform:uppercase!important;color:var(--text);opacity:.85}#view .cl-pg .cl-next>.mut{font-size:10px;font-weight:500;letter-spacing:1.6px;text-transform:uppercase;color:var(--text)}
#view#view .cl-pg .cl-f :is(select,input){border:1px solid transparent;background-color:transparent;box-shadow:none;height:28px;min-height:0;padding:0 4px;margin-left:-5px;font-size:16px;line-height:24px;width:auto;max-width:100%;border-radius:3px}#view#view .cl-pg .cl-f select{appearance:none;field-sizing:content;padding-right:24px;cursor:pointer;text-overflow:ellipsis;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23808080' stroke-width='2.500'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 4px center;background-size:14px}#view#view .cl-pg .cl-f :is(select,input):hover,#view#view .cl-pg .cl-f :is(select,input):focus{border-color:var(--line)}
#view .cl-dts>div{position:relative;padding-left:34px}#view .cl-tk{position:absolute;left:0;top:50%;margin-top:-10px;width:20px;height:20px;box-sizing:border-box;border:1px solid var(--muted);border-radius:50%;font:700 12px/18px sans-serif;text-align:center;color:#fff}#view .cl-tk.on{background:#1f8f3a;border-color:#1f8f3a}
#view .cl-la{display:flex;align-items:center;gap:8px;font-size:14px;margin-bottom:14px}#view .cl-la button{margin-left:auto;border:0;background:none;color:var(--link);cursor:pointer;padding:4px;min-height:0}
#view .cl-tot{display:flex;justify-content:flex-end;flex-wrap:wrap;gap:8px 32px;margin-top:14px;text-align:right}#view .cl-tot small{display:block;font-size:10px;font-weight:500;line-height:20px;letter-spacing:1.6px;text-transform:uppercase}#view .cl-tot b{font-size:16px;font-weight:600}
#modal .cl-na{font-size:12px;line-height:16px;color:var(--muted);margin-top:4px}#modal .cl-na[hidden]{display:none}#modal .tn-add.off{opacity:.5;pointer-events:none}
#modal .cl-al{padding:4px 0 20px}#modal .cl-al>div{display:grid;grid-template-columns:130px 1px minmax(0,1fr);gap:16px;padding-bottom:22px;font-size:14px;line-height:20px;overflow-wrap:anywhere}#modal .cl-al>div>i{position:relative;background:var(--line);margin-bottom:-22px}#modal .cl-al>div:last-child>i{margin-bottom:0}#modal .cl-al>div>i:before{content:"";position:absolute;left:-5px;top:5px;width:11px;height:11px;box-sizing:border-box;border:2px solid #306eba;border-radius:50%;background:var(--panel)}#modal .cl-al small{display:block;color:var(--muted)}
@media(max-width:800px){#view .cl-pg .cl-mn>div{right:auto;left:-132px}}@media(max-width:600px){#modal .cl-al>div{grid-template-columns:96px 1px minmax(0,1fr);gap:12px}}
.sv-drop{display:flex;align-items:center;justify-content:center;min-height:96px;border:2px dashed var(--line);border-radius:4px;cursor:pointer;color:var(--muted);margin-top:8px;text-align:center}.sv-drop:hover{border-color:var(--link)}.sv-tl{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}
#modal .nc-i{display:inline-flex;align-items:center;justify-content:center;flex:0 0 32px;height:32px;border-radius:50%;background:#306eba;color:#fff;font-style:normal;font-size:13px;font-weight:600}#modal .nc-r{display:flex;align-items:center;gap:8px;font-weight:400;padding:4px 0}#modal .tn-f .nc-r input{width:auto;height:auto}
.sv-stars{color:#e0a400;letter-spacing:1px;white-space:nowrap}.filters:has(+.sv-rate){margin-top:9px}.sv-rate .sv-stars button{font-size:14px;line-height:20px;height:auto;min-height:0;border:0}@media(max-width:760px){.sv-rate .sv-stars button{font-size:19px;padding:6px 2px!important}}
/* tickets: side panel, small cards, crew list */
#svpanel.svpanel .bd{gap:18px}#svpanel .bd :is(input:not([type=checkbox]),select,textarea){width:100%}#svpanel .g2{gap:15px}#svpanel .g2>*{min-width:0}#svpanel textarea#sv_desc{height:240px}#svpanel.svpanel .ft{justify-content:center}#svpanel .ft .btn:disabled{opacity:.5;cursor:default}
.sv-l{color:var(--muted);font-size:14px;font-weight:600;line-height:20px;letter-spacing:.32px}.sv-add{display:flex;align-items:center;min-height:47px;font-size:16px;font-weight:400;color:var(--link);text-decoration:none}
.sv-pk{display:flex;align-items:center;gap:8px;min-height:47px;box-sizing:border-box;margin-top:4px;padding:6px 10px;border-radius:4px;background:var(--panel2);font-size:14px;line-height:18px}.sv-pk>i{display:flex;align-items:center;justify-content:center;flex:0 0 32px;height:32px;border-radius:50%;background:#306eba;color:#fff;font-style:normal;font-size:12px;font-weight:600}.sv-pk>span{flex:1;min-width:0}.sv-pk :is(b,small){display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sv-pk b{font-weight:500}.sv-pk small{font-size:12px;color:var(--muted)}.sv-pk a{color:var(--link);text-decoration:none}.sv-pk .x{padding:6px 4px}
#sv_find{border:1px solid var(--line);border-radius:4px;padding:10px;margin-top:-8px}#sv_find a{display:block;padding:9px 4px;border-bottom:1px solid var(--line);color:var(--text);text-decoration:none;font-size:14px;line-height:18px}#sv_find a small{display:block;font-size:12px;color:var(--muted)}#sv_find a:hover{background:var(--panel2)}
.sv-md summary{cursor:pointer;color:var(--link);font-size:14px}.sv-md>div{display:flex;flex-direction:column;gap:18px;margin-top:14px}
.sv-menu.sv-crew{width:199px;min-width:0;box-sizing:border-box;padding:8px 0}.sv-crew div{padding:5px 16px;font-size:14px;line-height:21px}
#view .sv-rd{display:inline-flex;align-items:center;gap:6px}#view .sv-rd input{width:142px;min-width:142px;height:34px;min-height:0;font-size:14px;padding:4px 8px}
@media(min-width:801px){#view .ph .btn[data-act=svnew]{padding-left:6px;padding-right:6px}}
@media(max-width:600px){#svpanel.svpanel .ft{padding:16px 8px;gap:6px}#svpanel.svpanel .ft .btn{padding:9px 10px;font-size:15px}}
`;
if(!document.getElementById("svcss")){const st=document.createElement("style");st.id="svcss";st.textContent=css;document.head.appendChild(st)}

const stCls=s=>({"Not Started":"ns","In Progress":"ip","Waiting on Customer":"wc","Completed":"dn","Closed":"dn","Resolved":"dn"}[s]||"ip");
const stB=s=>`<span class="sv-st ${stCls(s)}">${esc(s||"")}</span>`;
const prB=p=>`<span class="sv-pr ${esc(String(p||"Not Set").split(" ")[0])}">${esc(p||"Not Set")}</span>`;
const dt=t=>t?new Date(t).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"numeric"}):"--";
const dtt=t=>t?new Date(t).toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"numeric"})+" @ "+new Date(t).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):"--";
const stars=n=>`<span class="sv-stars" title="${n} of 5">${"★".repeat(n||0)}${"☆".repeat(5-(n||0))}</span>`;
/* Smart Moving's three tabs first, then our own two. Our extra numbers (averages, rankings, what we pay for) stay behind "More numbers", so the page opens like Smart Moving's. */
if(!IC.info)IC.info="M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M12 11v6M12 7.500v.5";
const moreOn=()=>{try{return localStorage.getItem("crm_sv_more")==="1"}catch(_){return false}};
const tabs=()=>subtabs("svtab",SV.tab,[["tickets","Tickets"],["ratings","Ratings"],["claims","Claims"],["qc","QC Calls"],["reviews","Reviews & Marketing"]])
  .replace(/<\/div>$/,["tickets","ratings","claims"].includes(SV.tab)?`<span class="tb-r keep"><button class="ac-lnk" data-act="svmore" aria-expanded="${moreOn()}">${moreOn()?"Hide our numbers":"More numbers"}</button></span></div>`:"</div>");
ACT.svmore=()=>{const on=!moreOn();try{localStorage.setItem("crm_sv_more",on?"1":"0")}catch(_){}
  document.querySelectorAll("#view .sv-more,#view .ckc").forEach(x=>{x.hidden=!on});const b=$('[data-act="svmore"]');if(b){b.textContent=on?"Hide our numbers":"More numbers";b.setAttribute("aria-expanded",on)}
  if(on){const m=$("#view .sv-more");if(m)m.scrollIntoView({behavior:"smooth",block:"start"})}};
const head=(title)=>ph("Customer Service",title,title==="Claims"?`<button class="btn pri" data-act="clnew">New Claim</button>`:title==="Ratings"?"":`<button class="btn pri" data-act="svnew">+ New Ticket</button>`);

VIEWS.service=async()=>{await reboot();loadCounts(true);
  if(SV.tab==="qc")return renderQC();
  if(SV.tab==="ratings")return renderRatings();
  if(SV.tab==="claims")return renderClaims();
  if(SV.tab==="reviews")return renderReviews();
  return renderTickets();
};

/* ---------- Tickets list ---------- */
const popI='<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';
async function renderTickets(){
  const [d,M]=await Promise.all([svc("list",{view:SV.view,q:SV.q,sort:SV.sort}),MODE==="rest"?rc("crm_cs_tickets","meta").catch(()=>({})):{}]); SV.users=d.users||[]; const c=d.counts||{};
  SV.meta=M; const RS=M.reasons||{}, K=M.kpi||{}; SV.pick=SV.pick||{}; const npick=Object.keys(SV.pick).length;
  let rows=d.rows||[];
  if(SV.type)rows=rows.filter(r=>r.ticket_type===SV.type);
  if(SV.status)rows=rows.filter(r=>r.status===SV.status);
  if(SV.emp)rows=rows.filter(r=>(r.assigned_to||"")===(SV.emp==="(unassigned)"?"":SV.emp));
  if(SV.od&&SV.view==="active")rows=rows.filter(r=>r.follow_up_at&&new Date(r.follow_up_at).getTime()<Date.now());
  const emps=[...new Set([...(SV.users||[]),...(d.rows||[]).map(r=>r.assigned_to).filter(Boolean)])].sort();
  const now=Date.now();
  const th=(l,k)=>k?`<th class="srt" data-act="svsort" data-k="${k}">${l}<i>${SV.sort===k?"▼":"↕"}</i></th>`:`<th>${l}</th>`;
  $("#view").innerHTML=head("Tickets")+tabs()+`  <div class="side"><div class="vlist">
    <button class="${SV.view==="active"?"on":""}" data-act="svview" data-v="active" title="${c.active??""} active">Active</button>
    <button class="${SV.view==="completed"?"on":""}" data-act="svview" data-v="completed" title="${c.completed??""} completed">Completed</button>
  </div>
  <div><div class="filters">
    <select class="cj-f" data-chg="svf" data-f="type" aria-label="Type"><option value="">All Types</option>${TYPES.map(t=>`<option ${t===SV.type?"selected":""}>${t}</option>`).join("")}</select>
    <select class="cj-f" data-chg="svf" data-f="status" aria-label="Status"><option value="">All Statuses</option><option value="__od" ${SV.od?"selected":""}>Overdue (${c.overdue||0})</option>${STATUSES.filter(t=>(stCls(t)==="dn")===(SV.view==="completed")).map(t=>`<option ${t===SV.status?"selected":""}>${t}</option>`).join("")}</select>
    <select class="cj-f" data-chg="svf" data-f="emp" aria-label="Employee"><option value="">All Employees</option>${["(unassigned)",...emps].map(t=>`<option ${t===SV.emp?"selected":""}>${esc(t)}</option>`).join("")}</select>
    <input type="search" placeholder="Search..." value="${esc(SV.q)}" data-chg="svf" data-f="q" aria-label="Search tickets" title="Search tickets, job # or customer" class="sv-tq" style="margin-left:auto">
  </div>${npick?`<div class="sv-bulk"><b>${npick} selected</b>
      <select data-chg="svbulkasg" aria-label="Assign to"><option value="">Assign to…</option>${emps.map(t=>`<option>${esc(t)}</option>`).join("")}</select>
      <select data-chg="svbulkrsn" aria-label="Set reason"><option value="">Set reason…</option>${REASONS.map(t=>`<option>${esc(t)}</option>`).join("")}</select>
      <button class="btn sm" data-act="svbulkclose">Close these tickets…</button><button class="btn sm link" data-act="svbulknone">Clear</button></div>`:""}
  <div class="tw"><table class="tight" data-sk="tickets"><thead><tr><th class="ckc" ${moreOn()||npick?"":"hidden"}><input type="checkbox" data-act="svpickall" aria-label="Select all" ${rows.length&&rows.every(r=>SV.pick[r.id])?"checked":""}></th>${["Job #","Status","Ticket Name"].map(x=>`<th class="thsort">${x}</th>`).join("")}<th>Customer</th>${["Type","Created","Priority","Assigned","Last Activity","Follow-up"].map(x=>`<th class="thsort">${x}</th>`).join("")}<th></th></tr></thead><tbody>
  ${rows.map(r=>{const due=r.follow_up_at&&new Date(r.follow_up_at).getTime()<now&&SV.view==="active";
    return `<tr class="row" data-act="svopen" data-id="${r.id}">
    <td class="ckc" ${moreOn()||npick?"":"hidden"}><input type="checkbox" data-act="svpick" data-id="${r.id}" ${SV.pick[r.id]?"checked":""} aria-label="Select ticket"></td>
    <td class="nw">${r.opp_id?`<a href="#" data-act="svjob" data-id="${r.opp_id}" title="Open the job">${esc(r.ticket_no||r.job_no||"")} ${popI}</a>`:esc(r.ticket_no||"")}</td>
    <td>${stB(r.status)}</td>
    <td class="clip sv-tn"><a href="#" data-act="svopen" data-id="${r.id}">${esc(r.name)}</a>${r.claim?` <span class="mut sml" title="Claim">· ${esc(r.claim.claim_no)}</span>`:""}</td>
    <td class="clip">${r.opp_id?`<a href="#" data-act="svjob" data-id="${r.opp_id}">${esc(r.customer_name||"")} ${popI}</a>`:esc(r.customer_name||"")}</td>
    <td title="${esc(RS[r.id]||"")}">${esc(r.ticket_type||"")}</td><td>${dt(r.created_at)}</td><td data-s="${{Low:1,Medium:2,High:3,Urgent:4}[String(r.priority||"").split(" ")[0]]||0}">${esc(r.priority||"Not Set")}</td>
    <td class="clip">${esc(r.assigned_to||"--")}</td><td>${dt(r.last_activity_at)}</td>
    <td class="nw ${due?"sv-due":""}">${dtt(r.follow_up_at)}</td><td class="r"><button class="sv-kb" data-act="svrow" data-id="${r.id}" aria-haspopup="menu" aria-label="Menu for ticket ${esc(r.ticket_no||"")}">${dots}</button></td></tr>`}).join("")||`<tr><td colspan="12" class="mut">No ${SV.view} tickets${SV.q||SV.type||SV.status||SV.emp?" match these filters":""}.</td></tr>`}
  </tbody></table></div><p class="mut sml sv-more" ${moreOn()?"":"hidden"} style="margin-top:6px">${rows.length} ticket${rows.length===1?"":"s"}${K.tickets_12m!=null?` · last 12 months: ${K.tickets_12m} tickets on ${K.jobs_12m} completed jobs (${K.jobs_12m?Math.round(K.tickets_12m/K.jobs_12m*100):0} per 100 jobs) · a ticket takes ${K.median_close_days??"—"} days to close (middle value) · ${K.open} open now, ${K.avg_open_days??"—"} days old on average`:""}</p>
  ${(M.by_reason||[]).length?`<div class="card sv-more" ${moreOn()?"":"hidden"} style="margin-top:12px;max-width:640px"><h3>Why customers complain <span class="mut sml" style="font-weight:400">· tickets opened in the last 12 months</span></h3>
    ${(()=>{const mx=Math.max(1,...M.by_reason.map(x=>x.n));return M.by_reason.map(x=>`<div style="display:grid;grid-template-columns:230px 1fr 70px;gap:8px;align-items:center;font-size:13px;margin:4px 0"><span class="clip ${x.reason.startsWith("(")?"mut":""}">${esc(x.reason)}</span><span style="background:var(--panel2);border-radius:4px;height:12px"><span style="display:block;height:12px;border-radius:4px;background:${x.reason.startsWith("(")?"var(--muted)":"var(--bad)"};width:${Math.round(x.n/mx*100)}%"></span></span><span class="r">${x.n}${x.open?` <span class="mut sml">(${x.open} open)</span>`:""}</span></div>`).join("")})()}
    <p class="mut sml" style="margin-top:8px">Set the reason in a ticket, or tick several tickets and use "Set reason".</p></div>`:""}</div></div><div id="cs_score" class="sv-more" ${moreOn()?"":"hidden"} style="margin-top:24px"></div>`;
  SV.tkrows=d.rows||[];reSort("tickets");
}
ACT.svrow=(el,e)=>{e.stopPropagation();const t=(SV.tkrows||[]).find(x=>x.id===el.dataset.id);if(!t)return;const shut=stCls(t.status)==="dn";
  const nojob=t.job_no?"":"This ticket is not linked to a job";
  rowMenu(el,[{l:"Edit",go:()=>ACT.svopen(el,{target:document.body})},isAdmin()&&{l:"Delete",go:()=>svDelAsk(t.id,t.ticket_no)},{l:"Create Claim",go:()=>window.crmNewClaim({ticket:t})},{l:"Send Claim Form",dis:nojob,go:()=>ACT.cllink({dataset:{kind:"form",job:t.job_no}})},
    t.claim&&t.claim.id&&{l:"Open Claim",go:()=>ACT.svclaim({dataset:{id:t.claim.id}})},shut?{l:"Reopen",go:()=>svSet(t,"In Progress","reopened")}:{l:"Mark Completed",go:()=>svSet(t,"Completed","completed")},t.opp_id&&{l:"Open Job",go:()=>openOpp(t.opp_id)}])};
async function svSet(t,status,word){try{await svc("save",{id:t.id,status});toast("Ticket "+word);loadCounts(true);route()}catch(e){fail(e)}}
ACT.svpick=(el,e)=>{e.stopPropagation();if(el.checked)SV.pick[el.dataset.id]=1;else delete SV.pick[el.dataset.id];route()};
ACT.svpickall=el=>{SV.pick={};if(el.checked)document.querySelectorAll('[data-act="svpick"]').forEach(x=>SV.pick[x.dataset.id]=1);route()};
ACT.svbulknone=()=>{SV.pick={};route()};
async function bulk(p,msg){try{const r=await rc("crm_cs_tickets","bulk",Object.assign({ids:Object.keys(SV.pick)},p));SV.pick={};closeModal();toast(`${r.n} ticket${r.n===1?"":"s"} ${msg}`);loadCounts(true);route()}catch(e){fail(e)}}
CHG.svbulkasg=el=>{if(el.value)bulk({assigned_to:el.value},"assigned to "+el.value)};
CHG.svbulkrsn=el=>{if(el.value)bulk({reason:el.value},"updated")};
ACT.svbulkclose=()=>{const n=Object.keys(SV.pick).length;modal(`<h2>Close ${n} ticket${n===1?"":"s"}?</h2>
  <label>Reason<select id="bk_reason"><option value="">(keep as is)</option>${REASONS.map(t=>`<option>${esc(t)}</option>`).join("")}</select></label>
  <label style="display:block;margin-top:8px">Closing note (saved on every ticket)<textarea id="bk_note" style="min-height:70px;width:100%">Customer declined to resolve it. Nothing more we can do.</textarea></label>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="svbulkclosego">Close ${n} ticket${n===1?"":"s"}</button></div>`)};
ACT.svbulkclosego=()=>bulk({complete:true,reason:$("#bk_reason").value,note:$("#bk_note").value.trim()},"closed");

ACT.svtab=el=>{SV.tab=el.dataset.t;route()};
ACT.svview=el=>{SV.view=el.dataset.v;SV.od=false;SV.status="";route()};
ACT.svod=()=>{SV.tab="tickets";SV.view="active";SV.od=true;SV.sort="follow";route()};
window.svcShowOverdue=()=>{SV.tab="tickets";SV.view="active";SV.od=true;SV.sort="follow";if((location.hash||"").slice(1)==="service")route();else location.hash="service"};
ACT.svsort=el=>{SV.sort=el.dataset.k;route()};
CHG.svf=el=>{if(el.dataset.f==="status"){SV.od=el.value==="__od";if(SV.od)SV.view="active";SV.status=SV.od?"":el.value}else SV[el.dataset.f]=el.value;clearTimeout(CHG.svf.t);CHG.svf.t=setTimeout(route,el.dataset.f==="q"?300:0)};
ACT.svjob=(el,e)=>{e.stopPropagation();clFlush();closePanel();openOpp(el.dataset.id)};
ACT.svopen=async(el,e)=>{if(e.target.closest('[data-act="svjob"]'))return;try{openPanel(await svc("ticket",{id:el.dataset.id}))}catch(x){fail(x)}};
ACT.svnew=()=>openPanel(null);

/* ---------- Edit Ticket side panel ---------- */
function panelEl(){let p=$("#svpanel");if(!p){p=document.createElement("div");p.id="svpanel";p.setAttribute("role","dialog");p.className="svpanel";document.body.appendChild(p)}return p}
const panelOpen=()=>{const p=$("#svpanel");return !!p&&p.classList.contains("open")};
function closePanel(){const p=$("#svpanel");if(p)p.classList.remove("open");const c=$("#svcover");if(c)c.remove();SV.t=null}
/* the first Escape closes a question on top of the panel, the next one the panel */
document.addEventListener("keydown",e=>{const m=$("#modal");if(e.key==="Escape"&&panelOpen()&&!document.querySelector(".sv-menu")&&!(m&&m.classList.contains("open")))closePanel()},true);
window.addEventListener("hashchange",closePanel);
/* people and reasons, also when the panel is opened from a page that is not the Tickets list */
async function panelLists(p){if((SV.users||[]).length&&SV.meta)return;
  const [l,m]=await Promise.all([svc("list",{view:"active",limit:1}).catch(()=>null),MODE==="rest"&&!SV.meta?rc("crm_cs_tickets","meta").catch(()=>null):SV.meta||{}]);if(l&&l.users)SV.users=l.users;if(m)SV.meta=m;
  if($("#sv_name")!==p)return;const a=$("#sv_assign"),r=$("#sv_reason"),t=SV.t&&SV.t.ticket;
  if(a){const v=a.value;(SV.users||[]).filter(u=>![...a.options].some(o=>o.value===u||o.text===u)).forEach(u=>a.add(new Option(u,u)));a.value=v}
  if(r&&t&&!r.value){const v=((SV.meta||{}).reasons||{})[t.id];if(v){if(![...r.options].some(o=>o.value===v||o.text===v))r.add(new Option(v,v));const same=svSnap===JSON.stringify(svForm());r.value=v;if(same)svSnap=JSON.stringify(svForm());svReady()}}}
function localParts(t){if(!t)return ["",""];const d=new Date(t);return [iso(d),String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")]}
const actList=L=>(L||[]).map(n=>`<div class="sv-note ${n.kind==="system"?"system":""}">${esc(n.body)}<div class="m">${dtt(n.created_at)}${n.by_name?" · "+esc(n.by_name):""}</div></div>`).join("")||'<p class="mut sml">No activity yet.</p>';
/* customer and job as small cards. A picked job fills in the customer, and the other way round. */
let PK={},svSnap="",svSeq=0;
const svForm=()=>{const v=i=>($("#"+i)||{}).value||"";return {name:v("sv_name").trim(),ticket_type:v("sv_type"),status:v("sv_status"),customer_name:PK.cust||"",customer_phone:v("sv_phone").trim(),customer_type:v("sv_ctype"),priority:v("sv_prio"),assigned_to:v("sv_assign"),follow_up_at:followVal(),description:v("sv_desc"),job_no:String(PK.job||""),reason:v("sv_reason")}};
function svReady(){const f=svForm(),off=!f.name||!!SV.t&&JSON.stringify(f)===svSnap;document.querySelectorAll("#svpanel [data-act=svsave],#svpanel [data-act=svsaveadd]").forEach(b=>b.disabled=off)}
function pkDraw(){const c=$("#sv_cusb"),j=$("#sv_jobb"),o=PK.opp||{};if(!c||!j)return;
  c.innerHTML=PK.cust?`<div class="sv-pk"><i>${esc(ncIni(PK.cust))}</i><span><b title="${esc(PK.cust)}">${esc(PK.cust)}</b><small>${esc($("#sv_phone").value)}</small></span><a href="#" class="x" data-act="svpkx" data-k="cust" aria-label="Remove customer">✕</a></div>`:'<a href="#" class="sv-add" data-act="svpkfind" data-k="cust">+ Add a customer</a>';
  j.innerHTML=PK.job?`<div class="sv-pk"><span><b>${o.id?`<a href="#" data-act="svjob" data-id="${esc(o.id)}" title="Open the job">Quote ${esc(PK.job)}</a>`:"Quote "+esc(PK.job)}</b><small>${esc(o.move_type||o.service_type||"")}</small></span><a href="#" class="x" data-act="svpkx" data-k="job" aria-label="Remove job">✕</a></div>`:'<a href="#" class="sv-add" data-act="svpkfind" data-k="job">+ Add a job</a>';
  $("#sv_jobinfo").textContent=PK.job&&o.id?["Move date "+sdate(o.service_date),"crew: "+(o.crew_names||"--"),o.total!=null?money(o.total):""].filter(Boolean).join(" · "):"";svReady()}
ACT.svpkx=el=>{SV.typed=true;if(el.dataset.k==="cust")PK.cust="";else{PK.job="";PK.opp=null}pkDraw()};
ACT.svpkfind=el=>{const b=$("#sv_find"),shut=!b.hidden&&PK.k===el.dataset.k;PK.k=el.dataset.k;PK.res=[];b.hidden=shut;if(shut)return;b.innerHTML=`<input type="search" id="sv_pq" autocomplete="off" placeholder="${PK.k==="cust"?"Search Customer: name, phone or number":"Search Job: number, name or phone"}" aria-label="Search"><div id="sv_pr"></div>`;$("#sv_pq").focus()};
async function svpkLook(q){q=q.trim();const n=++svSeq,cu=PK.k==="cust",box=()=>n===svSeq&&$("#sv_pr");if(q.length<2){box().innerHTML="";return}
  await new Promise(r=>setTimeout(r,300));if(!box())return;
  try{const d=await api("opps",{view:"all",q,limit:8,offset:0});if(!box())return;PK.res=d.rows||[];
    box().innerHTML=PK.res.map((o,i)=>`<a href="#" data-act="svpkgo" data-i="${i}">${cu?esc(ncName(o)):"Quote "+esc(o.quote_number)}<small>${[cu?o.phone:ncName(o),cu?o.quote_number:o.move_type,o.service_date&&sdate(o.service_date)].filter(Boolean).map(esc).join(" · ")}</small></a>`).join("")+(cu?`<a href="#" data-act="svpkgo" data-n="${esc(q)}">Use the name "${esc(q)}"<small>not linked to a job</small></a>`:PK.res.length?"":'<p class="mut sml">No match.</p>')}catch(e){fail(e)}}
const pkJob=o=>{PK.job=String(o.quote_number);PK.opp=o;if(!PK.cust)PK.cust=ncName(o);if(!$("#sv_phone").value)$("#sv_phone").value=o.phone||""};
ACT.svpkgo=el=>{SV.typed=true;if(el.dataset.n)PK.cust=el.dataset.n;else{const o=PK.res[+el.dataset.i];if(PK.k==="cust"){PK.cust=ncName(o);$("#sv_phone").value=o.phone||""}if(!PK.job||PK.k==="job")pkJob(o)}$("#sv_find").hidden=true;pkDraw()};
ACT.svaddtime=()=>{$("#sv_ftb").innerHTML='<input id="sv_ft" type="time" value="15:00" aria-label="Follow Up Time">';SV.typed=true;$("#sv_ft").focus();svReady()};
/* b: a saved ticket; pre: what a new ticket starts with */
function openPanel(b,pre){
  SV.t=b; const t=b?b.ticket:Object.assign({status:"Not Started",priority:"Low",ticket_type:"Claim",customer_type:"Residential"},pre); const [fd,ft]=localParts(t.follow_up_at);
  const users=[...new Set([...(SV.users||[]),t.assigned_to].filter(Boolean))], rsn=b?((SV.meta||{}).reasons||{})[t.id]:"";
  const o=b&&b.opp, cl=b&&b.claim;
  PK={cust:t.customer_name||"",job:t.job_no||"",opp:o||null};
  const p=panelEl();p.setAttribute("aria-label",b?"Edit Ticket":"Add Ticket");
  p.innerHTML=`<div class="hd">${b?"Edit Ticket":"Add Ticket"}<span class="sp"></span><button data-act="svclose" aria-label="Close">×</button></div>
  <div class="bd">
    <label>Ticket Name *<input id="sv_name" value="${esc(t.name||"")}"></label>
    <div class="g2">${sel("Type","sv_type",t.ticket_type,TYPES)}${sel("Status","sv_status",t.status,STATUSES)}</div>
    <div class="g2"><div><span class="sv-l">Customer</span><div id="sv_cusb"></div></div><div><span class="sv-l">Job</span><div id="sv_jobb"></div></div></div>
    <div id="sv_find" hidden></div>
    <div class="g2">${sel("Priority","sv_prio",t.priority,PRIOS)}${sel("Assigned","sv_assign",t.assigned_to,users)}</div>
    <div class="g2"><label>Follow Up Date<input id="sv_fd" type="date" value="${fd}"></label><div><span class="sv-l">Follow Up Time</span><div id="sv_ftb" style="margin-top:4px">${ft?`<input id="sv_ft" type="time" value="${ft}" aria-label="Follow Up Time">`:'<a href="#" class="sv-add" data-act="svaddtime">+ Add Time</a>'}</div></div></div>
    <label>Note<textarea id="sv_desc">${esc(t.description||"")}</textarea></label>
    <details class="sv-md"><summary>More details</summary><div>
      <div class="g2"><label>Phone<input id="sv_phone" value="${esc(t.customer_phone||"")}"></label>${sel("Customer Type","sv_ctype",t.customer_type,CTYPES)}</div>
      <label>Reason for the complaint<select id="sv_reason"><option value="">(not set)</option>${[...new Set([...REASONS,rsn].filter(Boolean))].map(x=>`<option ${rsn===x?"selected":""}>${esc(x)}</option>`).join("")}</select></label>
      <div id="sv_jobinfo" class="mut sml"></div>
      ${b?`<div class="mut sml">Ticket ${esc(t.ticket_no||"")} · created ${dtt(t.created_at)}${t.created_by?" by "+esc(t.created_by):""}</div>`:""}
      ${b&&isAdmin()?`<div><button class="btn bad sm" data-act="svdel">Delete</button></div>`:""}
    </div></details>
    ${b&&t.opp_id?`<div><button class="btn sm" data-act="cstpl" data-src="ticket">Message templates</button> <span class="mut sml">ready-made text or email to the customer</span></div>`:""}
    ${b?`<div class="sv-claimbox">${cl?`<div style="display:flex;align-items:center;gap:8px"><b>Claim ${esc(cl.claim_no)}</b> <span class="mut sml">${esc(cl.status||"")}</span><span style="flex:1"></span><button class="btn sm" data-act="svclaim" data-id="${cl.id}">Open claim</button></div>
      <div class="sml" style="margin-top:6px">Requested ${money(cl.amount_requested)} · Offered ${money(cl.amount_offered)} · <b>Paid ${money(cl.amount_paid)}</b>${cl.paid_by?" by "+esc(cl.paid_by):""}</div>`
      :`<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="mut sml">No claim on this ticket.</span><span style="flex:1"></span>${t.job_no?`<button class="btn sm" data-act="cllink" data-kind="form" data-job="${esc(t.job_no)}">Send Claim Form</button>`:""}<button class="btn sm" data-act="svclaimnew">Create Claim</button></div>`}</div>
    <div class="sv-files" data-kind="ticket" data-id="${t.id}"></div>
    <div class="sv-notes"><b>Activity</b>
      <div style="display:flex;gap:6px;margin:8px 0"><input id="sv_note" placeholder="Add a note (call, text, update)…" data-enter="svaddnote"><button class="btn sm" data-act="svaddnote">Add</button></div>
      <div id="sv_acts">${actList(b.notes)}</div>
    </div>`:""}
  </div>
  <div class="ft"><button class="btn" data-act="svclose">Cancel</button><button class="btn pri" data-act="svsave">${b?"Update":"Create"}</button>${b?"":'<button class="btn pri" data-act="svsaveadd">Create and Add Another</button>'}</div>`;
  p.classList.add("open");p.oninput=e=>{if(e.target.id==="sv_pq")return svpkLook(e.target.value);SV.typed=true;if(e.target.id==="sv_phone")pkDraw();else svReady()};SV.typed=false;
  if(!$("#svcover")){const c=document.createElement("div");c.id="svcover";c.addEventListener("click",()=>SV.typed?toast("Save the ticket or press Cancel first",true):closePanel());document.body.appendChild(c)}
  svSnap=JSON.stringify(svForm());pkDraw();
  panelLists($("#sv_name")); setTimeout(()=>{const f=$("#sv_name");if(f&&!f.value)f.focus()},50);
  if(b)drawFiles($(".sv-files",p),"ticket",t.id,t.files||[]);else if(PK.job)svJobLook(PK.job);
}
ACT.svclose=()=>closePanel();
async function svJobLook(v){const my=PK;try{const o=await svc("job",{job:String(v).replace(/\D/g,"")});if(PK!==my||!$("#sv_name"))return;if(!o||!o.customer_name){if(!o){PK.job="";toast("No job with that number.",true);pkDraw()}return}
  pkJob(Object.assign({},o,{quote_number:v}));if(!$("#sv_name").value)$("#sv_name").value=(o.customer_name||"")+" - ";pkDraw()}catch(e){fail(e)}}
function followVal(){const d=$("#sv_fd").value;if(!d)return "";const t=($("#sv_ft")||{}).value||"15:00";return new Date(d+"T"+t).toISOString()}
ACT.svsave=async(el,_e,more)=>{
  const {reason:rsn,job_no,...p}=svForm(),was=SV.t&&SV.t.ticket; if(!p.name){toast("Give the ticket a name",true);return}
  if(was)p.id=was.id;const jc=was&&job_no!==String(was.job_no||"");if(!was||jc&&job_no)p.job_no=job_no;else if(jc)p.job_clear=true;
  if(el)el.disabled=true;
  try{const r=await svc("save",p);const rid=(was&&was.id)||(r&&(r.id||(r.ticket&&r.ticket.id)));
    if(rid&&MODE==="rest"&&rsn!==((((SV.meta||{}).reasons||{})[rid])||""))await rc("crm_cs_tickets","reason",{id:rid,reason:rsn}).catch(()=>{});
    const lost=jc&&String((((await svc("ticket",{id:rid}).catch(()=>null))||{}).ticket||{}).job_no||"")!==job_no;
    toast(lost?"Ticket updated, but the job could not be changed":was?"Ticket updated":"Ticket created",!!lost);closePanel();loadCounts(true);if(onSvc())route();if(more)openPanel(null)}catch(e){if(el)el.disabled=false;fail(e)}};
ACT.svsaveadd=el=>ACT.svsave(el,null,true);
/* a note is saved at once. Only the Activity list is drawn again, what is typed in the ticket stays. */
let svNoting=false;
ACT.svaddnote=async()=>{const i=$("#sv_note"),b=SV.t;if(!i||!b||svNoting)return;const body=i.value.trim();if(!body)return;svNoting=true;
  try{await svc("note",{id:b.ticket.id,body});if(i.value.trim()===body)i.value="";const n=await svc("ticket",{id:b.ticket.id});if(SV.t===b){b.notes=n.notes;const x=$("#sv_acts");if(x)x.innerHTML=actList(n.notes)}if(onSvc()&&SV.tab==="tickets")route()}catch(e){fail(e)}finally{svNoting=false}};
let SVD=null;
function svDelAsk(id,no){SVD=id;
  modal(`<h2>Delete ticket ${esc(no||"")}?</h2><p>This removes the ticket and its activity. A claim on it stays in the Claims list.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svdelno">Keep it</button><button class="btn bad" data-act="svdelyes">Delete</button></div>`)}
ACT.svdel=()=>{const t=SV.t&&SV.t.ticket;if(t)svDelAsk(t.id,t.ticket_no)};
ACT.svdelno=()=>closeModal();
ACT.svdelyes=async el=>{el.disabled=true;try{await svc("delete",{id:SVD});closeModal();closePanel();toast("Ticket deleted");if(onSvc())route()}catch(e){el.disabled=false;fail(e)}};

/* ---------- Claims: list with Smart Moving's numbers and filters, and a full claim page ---------- */
const CL_LIFE=["Closed","New","Open"];
const CL_AGENCY=["Unregulated","Alabama","Alaska","American Samoa","Arizona","Arkansas","California","Colorado","Connecticut","Delaware","District of Columbia","Florida","Georgia","Guam","Hawaii","Idaho","Illinois","Indiana","Iowa","Kansas","Kentucky","Louisiana","Maine","Maryland","Massachusetts","Michigan","Minnesota","Mississippi","Missouri","Montana","Nebraska","Nevada","New Hampshire","New Jersey","New Mexico","New York","North Carolina","North Dakota","Northern Mariana Islands","Ohio","Oklahoma","Oregon","Pennsylvania","Puerto Rico","Rhode Island","South Carolina","South Dakota","Tennessee","Texas","Utah","Vermont","Virgin Islands","Virginia","Washington","West Virginia","Wisconsin","Wyoming"];
const SETTLE=["Repair","Replace","Cash","Credit on invoice","Denied"];
const lifeB=l=>`<span class="sv-st ${l==="New"?"ns":l==="Open"?"ip":"dn"}">${esc(l)}</span>`;
/* the entry marked Default under Settings, Claims */
const setDef=(r,fb)=>{const v=SET["smx:claims/"+r],d=Array.isArray(v)&&v.find(x=>x&&x.isDefault&&!x.crmDeleted&&!x.deletedAtUtc&&x.isActive!==false&&x.name);return d?String(d.name).trim():fb};
/* options: the Settings list first, our own extra words after it, and always the word the claim has now */
const lopts=(list,more,cur)=>{const L=[...new Set(list)],M=[...new Set(more||[])].filter(x=>!L.includes(x)),o=x=>`<option ${x===cur?"selected":""}>${esc(x)}</option>`;
  return (cur&&!L.includes(cur)&&!M.includes(cur)?o(cur):"")+L.map(o).join("")+(M.length?`<optgroup label="More">${M.map(o).join("")}</optgroup>`:"")};
async function claimsApi(action,p={}){setBusy(1);try{
  if(MODE==="mcp"){const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query:"select public.crm_claims_api('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r"},{cache:false});
    const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r}
  return await restCall("crm_claims_api",{action,p},true)}finally{setBusy(-1)}}
const isAdmin=()=>!!(BOOT.me&&BOOT.me.role==="admin"),onSvc=()=>(location.hash||"").slice(1)==="service";
const oldDb=e=>/Unknown action/i.test(String((e&&e.message)||e));

/* small menu under the three dots or the gear of a row: [{l,go,dis,bad}] */
function rowMenu(at,L){const was=document.querySelector(".sv-menu"),same=was&&was.at===at;if(was)was.remove();if(same)return;
  const m=document.createElement("div");m.className="sv-menu";m.at=at;m.setAttribute("role","menu");
  L.filter(Boolean).forEach(x=>{const b=document.createElement("button");b.type="button";b.setAttribute("role","menuitem");b.textContent=x.l;if(x.bad)b.className="bad";if(x.dis){b.disabled=true;b.title=x.dis}
    b.addEventListener("click",e=>{e.stopPropagation();m.remove();x.go()});m.appendChild(b)});
  document.body.appendChild(m);const r=at.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight;
  m.style.left=Math.max(8,Math.min(r.right-w,innerWidth-w-8))+"px";m.style.top=(r.bottom+h+6>innerHeight?Math.max(8,r.top-h-2):r.bottom+2)+"px";const f=m.querySelector("button:not([disabled])");if(f)f.focus()}
window.crmRowMenu=rowMenu;
document.addEventListener("click",e=>{const m=document.querySelector(".sv-menu");if(m&&!m.contains(e.target)&&!m.at.contains(e.target))m.remove()},true);
document.addEventListener("keydown",e=>{if(e.key==="Escape"){const m=document.querySelector(".sv-menu");if(m){m.remove();e.stopImmediatePropagation()}}},true);
window.addEventListener("scroll",()=>{const m=document.querySelector(".sv-menu");if(m)m.remove()},true);
const dots='<span aria-hidden="true">⋮</span>';

SV.cf={branch:"",life:"",status:"",assigned:"",ack:"",q:""}; SV.claim=null;
const pctS=v=>v?(Math.round(v*100)/100)+"%":"0%";
async function renderClaims(){
  if(SV.claim)return renderClaimPage(SV.claim);
  const d=await claimsApi("list"); const K=d.kpi||{}, F=SV.cf; SV.clrows=d.rows||[];
  let rows=d.rows||[];
  const branch=()=>BRANCH;
  if(F.branch)rows=rows.filter(r=>branch(r)===F.branch);
  if(F.life)rows=rows.filter(r=>r.lifecycle===F.life);
  if(F.status)rows=rows.filter(r=>r.status===F.status);
  if(F.assigned)rows=rows.filter(r=>(r.assigned_to||"")===(F.assigned==="(nobody)"?"":F.assigned));
  if(F.ack)rows=rows.filter(r=>F.ack==="yes"?!!r.acknowledged_at:!r.acknowledged_at);
  if(F.q){const q=F.q.toLowerCase();rows=rows.filter(r=>[r.claim_no,r.job_no,r.customer_name,r.complaint_type,r.claim_type,r.ticket_no].join(" ").toLowerCase().includes(q))}
  /* Smart Moving's rules: this calendar year, from the Claims Start Date in Settings. Our own 12-month numbers are under More numbers. */
  const yr=K.from!=null, n12=K.jobs_12m?(K.claims_12m/K.jobs_12m*100):0, l12=K.revenue_12m?(K.paid_12m/K.revenue_12m*100):0, prem=Number(K.premium)||0, paid=Number(yr?K.paid:K.paid_12m)||0;
  const ratio=yr?(K.jobs?K.claims/K.jobs*100:0):n12, loss=prem>0?paid/prem*100:0, bal=(Number(K.valuation_sold)||0)-paid, since=yr?"since "+sdate(K.from):"last 12 months";
  const card=(l,v,tip)=>`<div class="card stat"><span class="l">${l}</span><b>${v}</b><i class="sv-i" title="${esc(tip)}">${ic("info")}</i></div>`, own=(l,v,sub)=>`<div class="card stat"><span class="l">${l}</span><b>${v}</b><span class="mut sml">${sub}</span></div>`;
  const inUse=[...new Set((d.rows||[]).map(r=>r.status).filter(Boolean))].sort(), statuses=[...new Set([...setList("claims/statuses"),...inUse])], users=[...new Set([...(d.users||[]),...(d.rows||[]).map(r=>r.assigned_to).filter(Boolean)])].sort();
  const opt=(v,cur,l)=>`<option value="${esc(v)}" ${v===cur?"selected":""}>${esc(l||v)}</option>`;
  const h=head("Claims")+tabs()+`
  <div class="cards sv-k">
    ${card("Total open claims",K.open||0,`Claims that are not closed. ${K.unacknowledged||0} not acknowledged`)}
    ${card("Claims ratio",pctS(ratio),`Claims received divided by completed jobs, ${since}: ${(yr?K.claims:K.claims_12m)||0} claims / ${(yr?K.jobs:K.jobs_12m)||0} jobs`)}
    ${card("Loss ratio",pctS(loss),prem>0?`Claims paid divided by the Total Annual Insurance Premium, ${since}: ${money(paid)} / ${money(prem)}`:"Claims paid divided by the Total Annual Insurance Premium. It stays 0% until the premium is entered in Settings, Claims, General Settings")}
    ${card("Valuation balance total",yr?money(bal):money(0),`Valuation sold minus settlements paid, ${since}: ${money(K.valuation_sold)} - ${money(paid)}. It can go below zero`)}
    ${card("Claims paid",money(paid),`Paid on claims, ${since}`)}
  </div>
  <div class="cards sv-k sv-more" ${moreOn()?"":"hidden"}>
    ${own("Claims ratio, 12 months",n12.toFixed(2)+"%",`${K.claims_12m||0} claims / ${K.jobs_12m||0} jobs`)}
    ${own("Loss against job income",l12.toFixed(2)+"%",`${money0(K.paid_12m)} paid / ${money0(K.revenue_12m)} revenue, 12 months`)}
    ${own("Most we could owe",money0(K.valuation_open),"$0.60/lb limit on open claims' items")}
    ${own("Asked on open claims",money0(K.requested_open),"what the customers ask for")}
    ${own("Paid, 12 months",money0(K.paid_12m),`${money0(K.paid_all)} all time`)}
  </div>
  <div class="filters">
    <select class="cj-f" data-chg="cff" data-f="branch" aria-label="Branch"><option value="">All Branches</option>${[...new Set([BRANCH,"San Jose",...(d.rows||[]).map(branch)])].sort().map(x=>opt(x,F.branch)).join("")}</select>
    <select class="cj-f" data-chg="cff" data-f="life" aria-label="Lifecycle"><option value="">All Lifecycles</option>${CL_LIFE.map(x=>opt(x,F.life)).join("")}</select>
    <select class="cj-f" data-chg="cff" data-f="status" aria-label="Status"><option value="">All Statuses</option>${statuses.map(x=>opt(x,F.status)).join("")}</select>
    <select class="cj-f" data-chg="cff" data-f="assigned" aria-label="Assigned"><option value="">All Assigned</option>${["(nobody)",...users].map(x=>opt(x,F.assigned)).join("")}</select>
    <select class="cj-f" data-chg="cff" data-f="ack" aria-label="Acknowledged"><option value="">Any Acknowledgements</option>${opt("yes",F.ack,"Acknowledged")}${opt("no",F.ack,"Not Acknowledged")}</select><button class="ac-lnk cf-sv" data-act="cfsave" ${cfKey(F)===cfKey(cfGet())?"disabled":""}>Save Filters</button>
    <input type="search" placeholder="Search Claim Number or Claimant Name" value="${esc(F.q)}" data-chg="cff" data-f="q" aria-label="Search claims" class="cl-q" style="margin-left:auto"></div>
  <div class="tw"><table class="tight" data-sk="claims"><thead><tr><th class="thsort">Claim Number</th><th>Lifecycle</th><th class="thsort">Status</th><th class="thsort">Complaint Type</th><th class="thsort">Claimant</th><th class="thsort">Assigned To</th><th class="thsort">Reference Number</th><th class="thsort">Claim Received Date</th><th>Days Open</th><th class="thsort">Acknowledged</th><th class="thsort">Branch</th><th>Due Date</th><th></th></tr></thead><tbody>
  ${rows.map(c=>`<tr class="row" data-act="clopen" data-id="${c.id}"><td class="nw"><a href="#" data-act="clopen" data-id="${c.id}">${esc(c.claim_no)} ${popI}</a></td><td>${lifeB(c.lifecycle)}</td><td>${esc(c.status||"")}</td><td>${esc(c.complaint_type||"--")}</td>
    <td class="clip">${esc(c.customer_name||"")}</td><td class="clip">${esc(c.assigned_to||"--")}</td><td class="nw">${c.opp_id?`<a href="#" data-act="svjob" data-id="${c.opp_id}">${esc(c.job_no||"")} ${popI}</a>`:esc(c.job_no||"")}</td>
    <td>${sdate(c.opened_at)}</td><td title="${c.lifecycle!=="Closed"&&c.updated_at?`Last touched ${Math.floor((Date.now()-new Date(c.updated_at))/864e5)} days ago`:""}">${c.days_open??""}</td>
    <td data-s="${c.acknowledged_at?1:0}">${c.acknowledged_at?`<span class="sv-ok" role="img" aria-label="Acknowledged" title="${esc("Acknowledged "+dtt(c.acknowledged_at)+(c.acknowledged_by?" by "+c.acknowledged_by:""))}">✓</span>`:'<span class="sv-no" role="img" aria-label="Not acknowledged" title="Not acknowledged yet">✕</span>'}${c.approval==="pending"?' <span class="sv-chip bad" style="margin:0 0 0 4px">needs approval</span>':""}</td><td class="nw">${esc(branch(c))}</td>
    <td style="${c.due_date&&c.lifecycle!=="Closed"&&c.due_date<BOOT.today?"color:var(--bad)":""}">${c.due_date?sdate(c.due_date):"--"}</td>
    <td class="r nw" title="Claimed ${money0(c.amount_requested??c.items_amount)} · Paid ${c.amount_paid?money0(c.amount_paid):"nothing yet"}"><button class="sv-kb" data-act="clrowm" data-id="${c.id}" aria-haspopup="menu" aria-label="Menu for claim ${esc(c.claim_no)}">${dots}</button></td></tr>`).join("")||'<tr><td colspan="13" class="mut">No claims match.</td></tr>'}
  </tbody></table></div><div class="sv-more" ${moreOn()?"":"hidden"} style="display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-top:24px">
    ${await claimBreakdown()}
  </div>`;
  if(!onSvc()||SV.claim||SV.tab!=="claims")return;
  $("#view").innerHTML=h;reSort("claims");
}
ACT.clrowm=(el,e)=>{e.stopPropagation();const c=(SV.clrows||[]).find(x=>x.id===el.dataset.id);if(!c)return;const shut=c.lifecycle==="Closed";
  rowMenu(el,[{l:"Open",go:()=>ACT.clopen(el)},!c.acknowledged_at&&!shut&&{l:"Acknowledge",go:()=>clAckId(c.id)},shut?{l:"Reopen",go:()=>clReopenId(c.id)}:{l:"Close",go:()=>clCloseId(c.id)},
    isAdmin()&&{l:"Delete",bad:1,dis:Number(c.amount_paid)>0?"Money was paid on this claim, so it stays":"",go:()=>clDelAsk(c.id,c.claim_no)}])};
/* a table keeps its order when the list is drawn again */
SV.srt={};
document.addEventListener("click",e=>{const h=e.target.closest&&e.target.closest("#view table[data-sk] th.thsort");if(!h)return;const k=h.closest("table").dataset.sk,i=h.cellIndex;setTimeout(()=>{if(h.isConnected)SV.srt[k]={i,up:h.classList.contains("up")}},0)});
function reSort(k){const s=SV.srt[k],h=s&&document.querySelectorAll(`#view table[data-sk="${k}"] thead th`)[s.i];if(!h)return;h.click();if(h.classList.contains("up")!==s.up)h.click()}
async function claimBreakdown(){const d=await svc("claims");const bm=(d.by_month||[]).slice(-12),mx=Math.max(1,...bm.map(x=>Number(x.paid)||0));
  return `<div class="card"><h3>What we pay for</h3><table class="tight"><thead><tr><th>Claim type</th><th class="r">Claims</th><th class="r">Paid</th></tr></thead><tbody>
      ${(d.by_type||[]).map(x=>`<tr><td>${esc(x.claim_type||"Other")}</td><td class="r">${x.n}</td><td class="r" style="${x.paid?"color:var(--bad)":""}">${money0(x.paid)}</td></tr>`).join("")}</tbody></table></div>
    <div class="card"><h3>Paid by month</h3>${bm.length?`<div class="sv-bars">${bm.map(x=>`<div style="height:${Math.round((Number(x.paid)||0)/mx*100)}%;background:var(--bad)" title="${esc(x.m)}: ${money0(x.paid)} (${x.n})"><span>${esc(String(x.m).slice(5))}/${esc(String(x.m).slice(2,4))}</span></div>`).join("")}</div><div style="height:18px"></div>`:'<p class="mut sml">No payouts entered yet.</p>'}</div>`}
function cfGet(){try{return JSON.parse(localStorage.getItem("crm_claim_filters")||"null")||{}}catch(_){return {}}}
const cfKey=f=>["branch","life","status","assigned","ack"].map(k=>f[k]||"").join("|");
ACT.cfsave=el=>{try{localStorage.setItem("crm_claim_filters",JSON.stringify(Object.assign({},SV.cf,{q:""})));el.disabled=true;toast("Filters saved")}catch(_){}};
Object.assign(SV.cf,cfGet());
CHG.cff=el=>{SV.cf[el.dataset.f]=el.value;clearTimeout(CHG.cff.t);CHG.cff.t=setTimeout(route,el.dataset.f==="q"?300:0)};
ACT.clopen=(el,e)=>{if(e&&e.target.closest('[data-act="svjob"]'))return;SV.tab="claims";SV.claim=el.dataset.id;closePanel();if(onSvc())route();else location.hash="service"};
ACT.clback=async()=>{if(!await clFlush())return;SV.claim=null;route()};
ACT.svclaim=(el,e)=>ACT.clopen(el,e);

/* ---------- New Claim: one side panel for the Claims list, a job and a ticket ---------- */
let NC=null,ncSeq=0;
const ncName=o=>o.customer_name||[o.first_name,o.last_name].filter(Boolean).join(" ")||"(no name)";
const ncIni=n=>String(n||"").split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0].toUpperCase()).join("")||"?";
const ncKey=o=>ncName(o).toLowerCase().trim()+"|"+String(o.phone||"").replace(/\D/g,"").slice(-10);
const ncJob=o=>`${esc(o.quote_number)}${o.move_type?" - "+esc(o.move_type):""}`;
function ncDraw(){const o=NC.opp,c=NC.cus||o,x=a=>NC.lock?"":`<a href="#" data-act="${a}" aria-label="Remove">✕</a>`;
  $("#nc_cus").innerHTML=c?`<div class="tn-pk"><i class="nc-i">${esc(ncIni(ncName(c)))}</i><span>${esc(ncName(c))}</span>${x("ncclear")}</div>`:'<a href="#" class="tn-add" data-act="ncfind">+ Add a customer</a>';
  $("#nc_opp").innerHTML=o?`<div class="tn-pk"><span>${ncJob(o)}${o.service_date?` <small class="mut">${sdate(o.service_date)}</small>`:""}</span>${x("ncoppx")}</div>`:c?'<a href="#" class="tn-add" data-act="ncopps">+ Add an opportunity</a>':'<span class="tn-add off">+ Add an opportunity</span>';
  $("#nc_go").disabled=!o}
window.crmNewClaim=async(a={})=>{NC={opp:a.opp||null,cus:a.opp||null,ticket:a.ticket||null,lock:!!a.opp,done:a.onDone};
  const f=(l,h,w)=>`<div class="tn-f${w?" w":""}"><span class="tn-l">${l}</span>${h}</div>`,s=(id,l,h)=>`<select id="${id}" aria-label="${l}">${h}</select>`,me=(BOOT.me&&BOOT.me.name)||"",who=[...new Set([...(typeof repNames==="function"?repNames():[]),...(SV.users||[]),me].filter(Boolean))].sort(), t=NC.ticket;
  const m=modal(`<div class="nl-h"><b>New Claim</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tn-g">
   ${f("Customer *",'<div id="nc_cus"></div><div id="nc_find" hidden><input type="search" id="nc_q" placeholder="Search Customer: name, phone or quote number" autocomplete="off" aria-label="Search customer"><div id="nc_res"></div></div>',1)}
   ${f("Opportunity *",'<div id="nc_opp"></div><div id="nc_opl"></div>',1)}
   ${f("Complaint Type *",s("nc_ct","Complaint type",lopts(setList("claims/complaint-types"),[],setDef("complaint-types","Customer Complaint"))),1)}
   ${f("Status *",s("nc_st","Status",lopts(setList("claims/statuses"),[],setDef("statuses","Not Started"))),1)}
   ${f("Claim Received Date *",`<input type="date" id="nc_dt" value="${esc(BOOT.today)}" max="${esc(BOOT.today)}" aria-label="Claim received date">`,1)}
   ${f("Agency *",s("nc_ag","Agency",lopts(CL_AGENCY,[],"Unregulated")),1)}
   ${f("Assigned To *",s("nc_who","Assigned to",lopts(who,[],me)+`<option value="">Default Claim Assignee, or the job's salesperson</option>`),1)}
   ${t?f("The ticket",`<label class="nc-r"><input type="radio" name="nc_tk" value="" checked> Leave the ticket open</label><label class="nc-r"><input type="radio" name="nc_tk" value="1"> Close the ticket</label>`,1):""}
   </div><div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="nc_go" data-act="ncgo" disabled>Create</button></div>`);
  const b=$(".mbox",m);b.classList.add("nl-side","cl-w4");b.addEventListener("input",e=>{if(e.target.id==="nc_q")ncLook(e.target.value)});ncDraw();
  const job=!NC.opp&&(a.job||(t&&t.job_no));if(job){const my=NC;try{const d=await api("opps",{view:"all",q:String(job).replace(/\D/g,""),limit:8,offset:0}),o=(d.rows||[]).find(x=>String(x.quote_number)===String(job).replace(/\D/g,""));if(NC===my&&o&&$("#nc_opp")){NC.opp=NC.cus=o;NC.lock=true;ncDraw()}}catch(e){console.warn(e)}}
};
async function ncLook(q){q=q.trim();const n=++ncSeq;if(q.length<2){$("#nc_res").innerHTML="";return}
  await new Promise(r=>setTimeout(r,300));if(n!==ncSeq)return;
  try{const d=await api("opps",{view:"all",q,limit:8,offset:0});if(n!==ncSeq||!$("#nc_res"))return;NC.found=d.rows||[];
    const seen=new Set(),one=String(q).replace(/^#/,"");
    $("#nc_res").innerHTML=NC.found.map((o,i)=>{const k=ncKey(o),hit=String(o.quote_number)===one;if(seen.has(k)&&!hit)return "";seen.add(k);return `<a href="#" class="tn-r" data-act="ncpick" data-i="${i}" ${hit?'data-hit="1"':""}>${esc(ncName(o))}<small>${hit?ncJob(o):esc(o.phone||"")}</small></a>`}).join("")||'<p class="mut sml">No match.</p>'}catch(e){fail(e)}}
ACT.ncfind=()=>{const b=$("#nc_find");b.hidden=!b.hidden;if(!b.hidden)$("#nc_q").focus()};
/* the customer first, then one of that customer's jobs. Only one job, or a quote number typed: it is filled in. */
ACT.ncpick=el=>{const o=NC.found[+el.dataset.i];NC.cus=o;NC.opp=el.dataset.hit?o:null;$("#nc_find").hidden=true;$("#nc_opl").innerHTML="";ncDraw();if(!NC.opp)ncJobs(true)};
async function ncJobs(auto){const my=NC,c=my.cus,box=$("#nc_opl");if(!c||!box)return;box.innerHTML='<p class="mut sml">Loading…</p>';
  try{const d=await api("opps",{view:"all",q:c.customer_name||c.last_name||c.first_name||c.phone,limit:50,offset:0});if(NC!==my||my.cus!==c||!box.isConnected)return;
    const L=(d.rows||[]).filter(o=>ncKey(o)===ncKey(c));if(!L.some(o=>o.id===c.id))L.unshift(c);my.jobs=L;
    if(auto&&L.length===1){my.opp=L[0];box.innerHTML="";return ncDraw()}
    box.innerHTML=L.map((o,i)=>`<a href="#" class="tn-r" data-act="ncpicko" data-i="${i}">${ncJob(o)}<small>${o.service_date?sdate(o.service_date):""}</small></a>`).join("")}catch(e){if(box.isConnected)box.innerHTML="";fail(e)}}
ACT.ncopps=()=>{const b=$("#nc_opl");if(b.innerHTML)b.innerHTML="";else ncJobs()};
ACT.ncpicko=el=>{NC.opp=NC.jobs[+el.dataset.i];$("#nc_opl").innerHTML="";ncDraw()};
ACT.ncoppx=()=>{NC.opp=null;ncDraw()};
ACT.ncclear=()=>{NC.opp=NC.cus=null;$("#nc_opl").innerHTML="";ncDraw()};
ACT.ncgo=async el=>{const my=NC,o=my.opp,t=my.ticket,dt0=$("#nc_dt").value;if(!o)return;if(!dt0)return toast("Enter the claim received date",true);
  const shut=t&&(document.querySelector('[name="nc_tk"]:checked')||{}).value==="1";el.disabled=true;
  try{const p={opp_id:o.id,job_no:String(o.quote_number||""),customer_name:ncName(o),complaint_type:$("#nc_ct").value,status:$("#nc_st").value,opened_at:dt0,agency:$("#nc_ag").value,assigned_to:$("#nc_who").value,log:t?"Claim opened from ticket "+(t.ticket_no||""):"Claim created"};
    if(t)p.ticket_id=t.id;const r=await claimsApi("save",p);
    if(shut)await svc("save",{id:t.id,status:"Completed"}).catch(e=>fail(e));
    closeModal();closePanel();toast(`Claim ${r.claim_no?r.claim_no+" ":""}created${shut?", ticket closed":""}`);
    if(my.done)my.done(r);else ACT.clopen({dataset:{id:r.id}})}catch(e){el.disabled=false;fail(e)}};
ACT.clnew=()=>window.crmNewClaim();
ACT.svclaimnew=()=>{const b=SV.t;if(!b)return;const o=b.opp;window.crmNewClaim({ticket:b.ticket,opp:o&&o.id?Object.assign({quote_number:b.ticket.job_no},o):null})};
ACT.svclaimnew2=()=>ACT.clnew();

/* ---------- Claim page: every field saves itself when it changes ---------- */
const BRANCH="San Diego";
let CL=null;
const CLF={cp_status:["status","Status"],cp_ctype:["complaint_type","Complaint Type"],cp_type:["claim_type","Claim Type"],cp_val:["valuation","Valuation Type"],cp_ded:["deductible","Deductible"],cp_agency:["agency","Agency"],cp_asg:["assigned_to","Assigned To"],
  cp_open:["opened_at","Claim Received Date"],cp_ack:["acknowledged_at","Acknowledge Date"],cp_due:["due_date","Due Date"],cp_close:["closed_at","Closed Date"],cp_pdate:["paid_at","Paid On"],cp_req:["amount_requested","Amount Claimed"],cp_off:["amount_offered","Amount Offered"],cp_paid:["amount_paid","Amount Paid"],cp_by:["paid_by","Paid By"],cp_set:["settlement_type","Settlement"]};
let CS=null; /* {id, saved:{field:value on screen when loaded or saved}, cur:{field:value typed}} of the claim on screen */
const clMark=(t,bad)=>{const s=$("#cl_saved");if(s){s.textContent=t;s.className="cl-saved"+(bad?" bad":"")}};
const clBadDate=(k,v)=>/^cp_(open|ack|due|close|pdate)$/.test(k)&&v&&!(v>="2000-01-01"&&v<"2100-01-01"),clNeed=(k,v)=>k==="cp_open"&&!v;
const clDirty=s=>Object.keys(s.cur).filter(k=>s.cur[k]!==s.saved[k]&&!clBadDate(k,s.cur[k])&&!clNeed(k,s.cur[k]));
let clQ=Promise.resolve(true);
/* sends only the boxes that changed. Answers false when they could not be saved: they stay typed and are sent again next time. */
function clFlush(){const s=CS;if(!s)return Promise.resolve(true);
  return clQ=clQ.then(async()=>{const L=clDirty(s);if(!L.length)return true;const p={id:s.id,quiet:true,log:"Changed: "+L.map(k=>CLF[k][1]).join(", ")},sent={};L.forEach(k=>{sent[k]=s.cur[k];p[CLF[k][0]]=s.cur[k]});
    if(CS===s)clMark("Saving…");
    try{await claimsApi("save",p);Object.assign(s.saved,sent);if(CL&&CL.id===s.id)L.forEach(k=>{CL[CLF[k][0]]=sent[k]===""?null:sent[k]});if(CS===s)clMark("✓ Saved");s.redraw=s.redraw||L.some(k=>/^cp_(open|ack|close)$/.test(k));return true}
    catch(e){if(CS===s)clMark("Not saved",true);fail(e);return false}})}
async function clSaveNow(){const s=CS,ok=await clFlush();if(ok&&s&&s===CS&&s.redraw&&onSvc()&&SV.claim===s.id){s.redraw=false;route()}return ok}
document.addEventListener("input",e=>{if(CS&&CLF[e.target.id]&&$("#view .cl-pg"))CS.cur[e.target.id]=e.target.value});
document.addEventListener("change",e=>{if(CS&&CLF[e.target.id]&&$("#view .cl-pg")){CS.cur[e.target.id]=e.target.value;if(clNeed(e.target.id,e.target.value))return clMark("Enter the received date",true);
  /* a date box says "change" at every arrow or typed digit, so it waits a moment */
  clearTimeout(CS.t);const d=e.target.type==="date"?900:0;CS.t=setTimeout(clSaveNow,d)}});
window.addEventListener("hashchange",()=>{clFlush()});document.addEventListener("visibilitychange",()=>{if(document.hidden)clFlush()});
window.addEventListener("beforeunload",e=>{if(CS&&clDirty(CS).length&&$("#view .cl-pg")){clFlush();e.preventDefault();e.returnValue=""}});
const clSet=(id,v)=>{const e=$("#"+id);if(!e)return;e.value=v;if(CS)CS.cur[id]=e.value;clSaveNow()};
const CL_DRAFTS=["ap_amt","ap_note","cl_ntx"];
const pencil='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" style="vertical-align:-2px"><path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/></svg>', gear='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3.200"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/></svg>';
const hist='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" style="display:block"><path d="M4 12a8 8 0 1 0 2.500-5.800L4 8.500M4 4v4.500h4.500M12 8v4.500l3 2"/></svg>';
window.crmGear=gear;
async function renderClaimPage(id){
  /* nothing typed is lost when the page is drawn again: fields are saved first, unsent texts are put back */
  await clFlush();const keep={},same=CS&&CS.id===id&&$("#view .cl-pg");
  const [c,X]=await Promise.all([claimsApi("get",{id}),MODE==="rest"?rc("crm_claim_x","get",{id}).catch(()=>({})):{}]);
  if(!onSvc()||SV.claim!==id)return;
  const typed=same?Object.fromEntries(clDirty(CS).map(k=>[k,CS.cur[k]])):{};
  if(same)CL_DRAFTS.forEach(k=>{const e=$("#"+k);if(e&&e.value!==e.defaultValue)keep[k]=e.value});
  CL=c; CL.x=X;
  const AU=X.auto||{}, SD=X.steps||{}, AP=X.approval, today=pd(BOOT.today), dOpen=c.opened_at?pd(c.opened_at):null, addD=(d,n)=>{const z=new Date(d);z.setDate(z.getDate()+n);return z};
  const quiet=X.updated_at?Math.floor((Date.now()-new Date(X.updated_at))/864e5):null, closed=c.lifecycle==="Closed";
  const chips=closed?"":[!c.acknowledged_at?`<span class="sv-chip ${c.days_open>=1?"bad":""}">Not acknowledged yet · our target is 1 business day${dOpen?", the law allows until "+sdate(iso(addD(dOpen,30))):""}</span>`:`<span class="sv-chip ok">Acknowledged</span>`,
    quiet!=null?`<span class="sv-chip ${quiet>=7?"bad":""}">Last touched ${quiet===0?"today":quiet+" day"+(quiet===1?"":"s")+" ago"}</span>`:"",
    dOpen?`<span class="sv-chip ${addD(dOpen,120)<today?"bad":""}">Settle or deny by ${sdate(iso(addD(dOpen,120)))}</span>`:""].join("");
  const stepRow=([k,l])=>{const a=!!AU[k], m=SD[k], on=a||!!m;return `<label><input type="checkbox" data-chg="clstep" data-k="${k}" data-l="${esc(l)}" ${on?"checked":""} ${a&&!m?"disabled":""}><span class="${on?"dn":""}">${esc(l)}${m?` <span class="mut sml" style="text-decoration:none">· ${dt(m.at)}${m.by?" "+esc(m.by):""}</span>`:a?' <span class="mut sml">· done automatically</span>':""}</span></label>`};
  const nDone=CL_STEPS.filter(([k])=>AU[k]||SD[k]).length; CL.item_list=Array.isArray(c.item_list)?c.item_list:[];
  const o=c.opp||{}, users=[...new Set([...(c.users||[]),c.assigned_to].filter(Boolean))], adm=c.is_admin||X.is_admin||isAdmin();
  const g=(l,v)=>`<div><div class="mut sml">${l}</div><div style="margin-top:3px">${v}</div></div>`;
  const who=[c.contact_name||c.customer_name,c.contact_phone||o.phone,c.contact_email||o.email].filter(Boolean).map(esc).join(" | ");
  const ackDay=c.acknowledged_at?new Date(c.acknowledged_at).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}):"";
  const tk=on=>`<i class="cl-tk ${on?"on":""}" aria-hidden="true">${on?"✓":""}</i>`,lastAt=((c.log||[]).slice(-1)[0]||{}).at||X.updated_at||c.updated_at||c.created_at;
  $("#view").innerHTML=`<div class="cl-pg"><a href="#" class="cl-bk" data-act="clback">‹ Back to Claims</a>
  <div class="cl-hd"><div class="cl-t"><h1>Claim ${esc(c.claim_no)}</h1>${lifeB(c.lifecycle)}</div>
    <div class="cl-ct">${who||'<span class="mut">No contact</span>'} <button class="cl-pen" data-act="clct" aria-label="Edit the claim's contact" title="Edit the claim's contact">${pencil}</button></div>
    <div class="cl-ac"><span id="cl_saved" class="cl-saved" role="status"></span><span id="cl_next" class="cl-next"></span><button class="btn" data-act="clsave" title="Every box saves itself when you leave it">Save</button>
     <span class="cl-sp">${c.acknowledged_at||closed?`<button class="btn pri" data-act="clmtask">Add Task</button>`:`<button class="btn pri" data-act="clack">Acknowledge</button>`}<details class="cl-mn"><summary class="btn pri" aria-label="More actions">▾</summary><div>${closed?`<button class="btn" data-act="clreopen">Reopen</button>`:`${c.acknowledged_at?"":`<button class="btn" data-act="clack">Acknowledge</button>`}<button class="btn" data-act="clclose">Close</button>`}<button class="btn" data-act="cllink" data-kind="form" title="Text the customer a link to describe the damage and upload photos">Send claim form</button><button class="btn" data-act="cllink" data-kind="release" title="Text the customer the settlement agreement to sign online">Send agreement to sign</button><button class="btn" data-act="cstpl" data-src="claim" title="Ready-made texts and emails for this claim">Message templates</button><button class="btn" data-act="clportal" title="The customer's own page for this claim: status, add pictures, documents to sign">Customer claim page</button>${adm?`<button class="btn" data-act="cldelask" style="color:var(--bad)">Delete claim</button>`:""}</div></details></span></div></div>
  <div class="cl-cols"><div class="cl-lf">
    <div class="card"><h3>Claim Details</h3><div class="cl-f">
      ${g("Status",`<select id="cp_status">${lopts(setList("claims/statuses"),["In Progress","Settled","Denied"],c.status)}</select>`)}
      ${g("Complaint Type",`<select id="cp_ctype">${lopts(setList("claims/complaint-types"),["Damage","Missing Item","Property Damage","Billing","Delay","Other"],c.complaint_type||setDef("complaint-types","Customer Complaint"))}</select>`)}
      ${g("Opportunity",o.id?`<a href="#" data-act="svjob" data-id="${o.id}">${esc(o.quote_number)} ${popI}</a>`:esc(c.job_no||"--"))}
      ${g("Opportunity Type",esc(o.move_type||"--"))}
      ${g("Valuation Type",`<select id="cp_val">${lopts(["$0.60 per lb","Full Value Protection","Released (signed waiver)","Other"],[],c.valuation||"$0.60 per lb")}</select>`)}
      ${g("Deductible",`<input id="cp_ded" type="number" step="0.01" value="${esc(c.deductible??"")}" placeholder="--">`)}
      ${g("Agency/State Regulator",`<select id="cp_agency"><option value="">--</option>${lopts(CL_AGENCY,[],c.agency)}</select>`)}
      ${g("Assigned To",`<select id="cp_asg"><option value="">--</option>${users.map(x=>`<option ${x===c.assigned_to?"selected":""}>${esc(x)}</option>`).join("")}</select>`)}
      ${g("Created By",esc(c.created_by||"Smart Moving import"))}
      ${g("Claim Type",`<select id="cp_type">${lopts(CL_TYPES,[],c.claim_type)}</select>`)}
      ${g("Crew on the job",esc(o.crew||"--"))}${g("Move Date",o.service_date?sdate(o.service_date):"--")}${g("Job Total",o.total?money(o.total):"--")}
    </div></div>
    <div class="card"><h3>Key Dates</h3><div class="cl-la"><span>Last Activity ${dtt(lastAt)}</span><button data-act="clhistw" aria-label="Show the activity" title="Activity">${hist}</button></div><div class="cl-f cl-dts">
      ${g("Claim Received Date",tk(1)+`<input id="cp_open" type="date" value="${esc(c.opened_at||"")}">`)}
      ${g("Created Date",tk(1)+dt(c.created_at))}
      ${g("Acknowledge Date",tk(c.acknowledged_at)+(c.acknowledged_at?`<input id="cp_ack" type="date" value="${esc(ackDay)}" title="${esc(c.acknowledged_by?"By "+c.acknowledged_by:"")}">`:`<a href="#" data-act="clack">Acknowledge Claim</a>`))}
      ${g("Closed Date",tk(c.closed_at)+(c.closed_at||"cp_close" in typed?`<input id="cp_close" type="date" value="${esc(c.closed_at||"")}" aria-label="Closed date">`:`<a href="#" data-act="clcdate">Add Closed Date</a>`))}
      ${g("Due Date",`<input id="cp_due" type="date" value="${esc(c.due_date||"")}">`)}
      ${g("Paid On",`<input id="cp_pdate" type="date" value="${esc(c.paid_at||"")}">`)}
      ${g("Days Open",String(c.days_open??"--"))}
    </div><p class="mut sml" style="margin-top:10px">California movers have to acknowledge a claim within 30 days and settle or deny it within 120 days. Acknowledging sets the due date 30 days out if it is empty.</p></div>
  </div><div class="cl-rt">
  ${chips?`<div>${chips}</div>`:""}
  <div class="card"><div class="ch"><h3 style="margin:0">Claims Inventory Items</h3><span class="sp"></span><button class="btn link" data-act="cladd">Add Item</button></div><div id="cl_items"></div></div>
  <div class="card"><div class="ch"><h3 style="margin:0">Tasks</h3><span class="sp"></span><button class="btn link" data-act="clmtask">Add Task</button></div><div id="cl_tasks"><p class="mut sml">Loading…</p></div></div>
  <div class="card" id="cl_notes"></div>
  ${c.ticket?`<div class="card"><h3>Ticket</h3><p class="sml"><a href="#" data-act="svopen" data-id="${c.ticket.id}">${esc(c.ticket.ticket_no||"")}</a> - ${esc(c.ticket.name||"")} (${esc(c.ticket.status||"")})</p>${c.ticket.description?`<div class="sml" style="white-space:pre-wrap;margin-top:8px">${esc(c.ticket.description)}</div>`:""}</div>`:""}
  <div class="card"><div class="sv-files" data-part="docs"></div></div>
  <div class="card"><div class="sv-files" data-part="pics"></div></div>
  <div class="card" id="cl_jobpics"><h3>Photos from this job</h3><p class="mut sml">Loading…</p></div>
  <div class="cl-two">
    <div class="card"><h3>Claim process <span class="mut sml" style="font-weight:400">· ${nDone} of ${CL_STEPS.length} done</span></h3><div class="sv-steps">${CL_STEPS.map(stepRow).join("")}</div></div>
    <div><div class="card" style="margin-bottom:12px"><h3>Offer approval</h3>${apBox(c,AP,X.is_admin)}</div>
      <div class="card"><div class="ch"><h3 style="margin:0">Mover's side of the story</h3><span class="sp"></span><button class="btn sm" data-act="clmover">Ask the mover</button></div>
        ${(X.mover_side||[]).map(m=>`<div class="sv-note"><b>${esc(m.name||"Mover")}</b>: ${esc(m.text||"")}<div class="m">${dtt(m.at)}${m.photos?" · "+m.photos+" photo(s) added to the claim images":""}</div></div>`).join("")||'<p class="mut sml">Nothing from the crew yet. "Ask the mover" makes a link they open on their phone to write what happened and add pictures.</p>'}</div></div>
  </div>
  <div class="card" id="cl_calc"></div>
    <div class="card"><h3>Settlement</h3><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      ${fld("Amount claimed $","cp_req",c.amount_requested??"","number")}${fld("Amount offered $","cp_off",c.amount_offered??"","number")}
      ${fld("Amount paid $","cp_paid",c.amount_paid??"","number")}<label>Paid by<select id="cp_by"><option value="">--</option>${lopts(PAID_BY,[],c.paid_by)}</select></label>
      <label>Settlement<select id="cp_set"><option value="">--</option>${lopts(setList("claims/settlement-types"),["Refund","Check","Replacement","Credit on invoice"],c.settlement_type)}</select></label>
    </div><p class="mut sml" style="margin-top:8px">Leave "Amount claimed" empty to use the total of the items. Leave "Amount paid" empty to count the items ticked as paid.</p></div>
  <div class="card" style="margin-bottom:12px" id="cl_links"><h3>Claim form &amp; agreement links</h3><p class="mut sml">Loading…</p></div></div></div></div>`;
  /* what is on screen now is what is saved. A box that was changed while the page was loading keeps its text. */
  CS={id,saved:{},cur:{}};Object.keys(CLF).forEach(k=>{const e=$("#"+k);if(!e)return;CS.saved[k]=e.value;if(k in typed){e.value=typed[k];CS.cur[k]=typed[k]}});
  drawNotes(keep.cl_ntx);Object.keys(keep).forEach(k=>{const e=$("#"+k);if(!e)return;const d=e.closest("details");if(d)d.open=true;e.value=keep[k]});
  window.crmClaimOpen=()=>CL;if(window.crmClaimTasks)window.crmClaimTasks(c.id,$("#cl_tasks"));
  drawItems(); document.querySelectorAll("#view .cl-pg .sv-files").forEach(b=>drawFiles(b,"claim",c.id,c.files||[])); drawLinks(c.id); drawJobPics(c.id); calcWire();
  if(Object.keys(typed).length)clSaveNow();
}
/* what happened on the claim, newest first, with the emails that were sent */
ACT.clhistw=()=>{const m=modal(`<div class="nl-h"><b>Activity</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="cl-al">${(CL.log||[]).slice().reverse().map(l=>`<div><span>${dtt(l.at)}<small>${esc(l.by||"")}</small></span><i></i><div>${esc(l.what||"")}${l.mail&&l.mail.body?`<details><summary class="sml">Show the email</summary><div style="white-space:pre-wrap;margin-top:4px"><b>${esc(l.mail.subject||"")}</b>\n${esc(l.mail.body)}</div></details>`:""}</div></div>`).join("")||'<p class="mut sml">No activity yet.</p>'}</div>`);$(".mbox",m).classList.add("nl-side")};
ACT.clcdate=el=>{const d=document.createElement("input");d.type="date";d.id="cp_close";d.setAttribute("aria-label","Closed date");if(CS)CS.saved.cp_close="";el.replaceWith(d);d.focus();try{d.showPicker()}catch(_){}};
const CL_STEPS=[["details","Collect all the details from the customer"],["pics_asked","Ask the customer to send pictures"],["pics_in","Pictures received (one follow-up if none, then move on)"],["callback","Give the customer a date for the call back"],["mover","Get the mover's side of the story"],["value","Repair quote, or the item's value in similar condition (OfferUp / Facebook Marketplace)"],["approval","Owner approves the offer"],["called","Call the customer back with the solution"],["signed","Customer signs the settlement form"],["paid","Refund sent or check mailed"]];
function apBox(c,AP,adm){const st=AP&&AP.status;
  const ask=`<div style="display:grid;grid-template-columns:130px 1fr;gap:8px"><label>Offer $<input id="ap_amt" type="number" step="0.01" value="${esc((AP&&st==="declined"?AP.amount:c.amount_offered)??"")}"></label><label>Why this amount<input id="ap_note" placeholder="e.g. Repair quote $180 from the furniture medic"></label></div>
    <div style="margin-top:8px;text-align:right"><button class="btn pri sm" data-act="clapask">Ask for approval</button></div>`;
  if(st==="pending")return `<p><b>I would like to offer this customer ${money(AP.amount)} on this claim.</b></p>${AP.note?`<p class="sml" style="white-space:pre-wrap">${esc(AP.note)}</p>`:""}<p class="mut sml">Asked by ${esc(AP.by||"")} · ${dtt(AP.at)} · waiting for the owner / general manager</p>
    ${adm?`<div style="display:grid;grid-template-columns:130px 1fr;gap:8px;margin-top:8px"><label>Amount $<input id="ap_amt" type="number" step="0.01" value="${esc(AP.amount??"")}"></label><label>Your note<input id="ap_note" placeholder="optional"></label></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px"><button class="btn bad sm" data-act="clapno">Decline</button><button class="btn pri sm" data-act="clapyes">Approve</button></div>`:""}`;
  if(st==="approved")return `<p><span class="sv-chip ok">Approved</span> <b>${money(AP.amount)}</b> by ${esc(AP.decided_by||"")} · ${dtt(AP.decided_at)}</p>${AP.decision_note?`<p class="sml">${esc(AP.decision_note)}</p>`:""}<details class="sml"><summary class="mut">Ask again with a different amount</summary><div style="margin-top:8px">${ask}</div></details>`;
  return `${st==="declined"?`<p><span class="sv-chip bad">Declined</span> ${money(AP.amount)} by ${esc(AP.decided_by||"")} · ${dtt(AP.decided_at)}${AP.decision_note?" · "+esc(AP.decision_note):""}</p>`:'<p class="mut sml">Before calling the customer with a solution, ask the owner or general manager to approve the amount.</p>'}${ask}`}
const clx=async(a,p,msg)=>{try{if(!await clFlush())return;await rc("crm_claim_x",a,Object.assign({id:CL.id},p));if(msg)toast(msg);route()}catch(e){fail(e)}};
CHG.clstep=el=>clx("step",{key:el.dataset.k,label:el.dataset.l,done:el.checked});
ACT.clapask=()=>clx("approval_request",{amount:$("#ap_amt").value,note:$("#ap_note").value.trim()},"Sent for approval");
ACT.clapyes=()=>clx("approval_decide",{approve:true,amount:$("#ap_amt").value,note:$("#ap_note").value.trim()},"Offer approved");
ACT.clapno=()=>clx("approval_decide",{approve:false,note:$("#ap_note").value.trim()},"Offer declined");
const pubUrl=tok=>location.origin+location.pathname.replace(/[^/]*$/,"")+"claim.html?t="+tok;
ACT.clmover=async()=>{try{const r=await rc("crm_claim_x","mover_link",{id:CL.id}),u=pubUrl(r.token);
  modal(`<h2>Ask the mover what happened</h2><p class="mut sml">Crew on this job: ${esc(r.crew||"—")}. Send this link to the mover. They write their side and add pictures from their phone, no sign-in. It shows the claimed items and the customer's first name only.</p>
   <div style="display:flex;gap:6px"><input readonly value="${esc(u)}" onclick="this.select()"><button class="btn" data-act="clcopy" data-u="${esc(u)}">Copy</button></div>
   <div style="display:grid;grid-template-columns:170px 1fr;gap:8px;margin-top:12px"><label>Mover's cell phone<input id="mv_ph" type="tel" placeholder="(619) 555-0100"></label><label>Text<input id="mv_tx" value="${esc("Hi, this is Elite Furniture Moving. Please tell us what happened on job "+(CL.job_no||"")+" and add any pictures: "+u)}"></label></div>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="svclmclose">Close</button><button class="btn pri" data-act="clmovertext">Text the mover</button></div>`)}catch(e){fail(e)}};
ACT.clmovertext=async el=>{const ph=$("#mv_ph").value.trim();if(ph.replace(/\D/g,"").length<10)return toast("Type the mover's cell phone",true);el.disabled=true;
  try{await rc("crm_claim_x","text",{id:CL.id,phone:ph,body:$("#mv_tx").value});closeModal();toast("Text sent to the mover")}catch(e){el.disabled=false;fail(e)}};
ACT.clportal=async()=>{try{const r=await rc("crm_claim_x","portal_link",{id:CL.id}),u=pubUrl(r.token);
  modal(`<h2>Customer claim page</h2><p class="mut sml">One page for the customer: where the claim stands, the pictures they sent, a button to add more pictures, and the settlement agreement to sign when you send one. The link works for 6 months.</p>
   <div style="display:flex;gap:6px"><input readonly value="${esc(u)}" onclick="this.select()"><button class="btn" data-act="clcopy" data-u="${esc(u)}">Copy</button><a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Open</a></div>
   ${r.opp_id&&r.phone?`<label style="display:block;margin-top:12px">Text to the customer (${esc(r.phone)})<textarea id="cl_sms" style="min-height:80px;width:100%">${esc("Hi "+(r.first_name||"there")+", this is Elite Furniture Moving. Here is the page for your claim. You can see where it stands and add pictures here: "+u)}</textarea></label>`:'<p class="mut sml" style="margin-top:10px">No phone number on the job, so copy the link and send it yourself.</p>'}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="svclmclose">Close</button>${r.opp_id&&r.phone?`<button class="btn pri" data-act="clsms" data-o="${r.opp_id}">Text the customer</button>`:""}</div>`)}catch(e){fail(e)}};
function drawItems(){const L=CL.item_list, box=$("#cl_items"); if(!box)return;
  const n=v=>Number(v)||0, lim=i=>n(i.weight)*0.6*(n(i.qty)||1), t=v=>v==null||v===""?"--":esc(v), m=v=>v==null||v===""?"--":money(v);
  const tot={amount:L.reduce((a,i)=>a+n(i.amount),0), lim:L.reduce((a,i)=>a+lim(i),0), set:L.reduce((a,i)=>a+n(i.settled),0)};
  box.innerHTML=L.length?`<div class="tw" style="box-shadow:none"><table class="tight cl-it"><thead><tr><th>Commodity</th><th>Item</th><th class="r">Qty</th><th>Damage</th><th class="r">Claim Amount</th><th class="r">Weight(lbs)</th><th class="r" title="$0.60 per pound x weight x quantity">$0.60/lb limit</th><th>Crew</th><th>Settlement</th><th class="r">Settlement Amount</th><th>Paid</th><th></th></tr></thead><tbody>
    ${L.map((it,i)=>`<tr class="row" data-act="clitem" data-i="${i}"><td>${t(it.commodity)}</td><td class="wr">${t(it.item)}</td><td class="r">${t(it.qty)}</td><td class="wr">${t(it.damage)}${it.acquired?`<div class="mut sml">Acquired ${esc(sdate(String(it.acquired).length===7?it.acquired+"-01":it.acquired))}</div>`:""}</td><td class="r">${m(it.amount)}</td><td class="r">${t(it.weight)}</td>
      <td class="r">${n(it.weight)?money(lim(it)):"--"}</td><td class="wr">${t(it.crew)}</td><td>${t(it.settlement)}</td><td class="r">${m(it.settled)}</td><td class="nw">${it.paid?`<span class="sv-ok">✓</span> ${it.paid_at?sdate(it.paid_at):""}`:"--"}</td>
      <td class="r"><button class="sv-kb" data-act="clitemm" data-i="${i}" aria-haspopup="menu" aria-label="Menu for ${esc(it.item||"item")}">${gear}</button></td></tr>`).join("")}
    </tbody></table></div>
    <div class="cl-tot"><span><small title="$0.60 per pound x weight x quantity">$0.60/lb limit</small><b>${money(tot.lim)}</b></span><span><small>Claim Amount</small><b>${money(tot.amount)}</b></span><span><small>Settlement Amount</small><b>${money(tot.set)}</b></span></div>
    ${tot.set>tot.lim&&tot.lim>0?`<p class="sml" style="color:var(--bad);margin-top:6px">Settlement is ${money(tot.set-tot.lim)} more than the $0.60/lb limit - that part is goodwill.</p>`:""}`:'<p class="mut sml">No inventory item found. Add each damaged or missing item with its weight to see the $0.60/lb limit.</p>';
  drawCalc()}
/* one item goes to the database at a time, so two people on the same claim do not write over each other */
async function clItemPut(i,item){const c=CL,p={id:c.id,item};if(i!=null){p.i=i;p.was=c.item_list[i]}
  let r;try{r=await claimsApi("item",p)}catch(e){if(!oldDb(e))throw e;const L=c.item_list.slice();if(i==null)L.push(item);else if(item)L[i]=Object.assign({},L[i],item);else L.splice(i,1);await claimsApi("save",{id:c.id,item_list:L,log:"Items changed"});r={item_list:L}}
  c.item_list=r.item_list||[];if(CL===c)drawItems()}
let IT=null;
/* settlement types that Smart Moving keeps for itself pay nothing: no amount and no paid date for them */
const noPay=t=>{const L=SET["smx:claims/settlement-types"],x=Array.isArray(L)&&L.find(z=>z&&z.name===t);return x&&"isReadOnly" in x?!!x.isReadOnly:["Insurance","Denied","No Claim Filed"].includes(t)},NOPAY="Not applicable due to the settlement type selected.";
function itemWin(i){const nw=i==null,it=nw?{commodity:setDef("commodities","HHG"),qty:1,crew:(CL.opp&&CL.opp.crew)||"",settlement:setDef("settlement-types","Insurance")}:CL.item_list[i];if(!it)return;IT=i;
  const f=(l,h,w)=>`<div class="tn-f${w?" w":""}"><span class="tn-l">${l}</span>${h}</div>`,inp=(k,l,v,t,x)=>`<input id="ci_${k}" type="${t||"text"}" ${t==="number"?'step="any" min="0"':""} value="${esc(v??"")}" placeholder="${t==="date"?"":l}" aria-label="${l}" ${x||""}>`,area=(k,l,v)=>`<textarea id="ci_${k}" placeholder="${l}" aria-label="${l}">${esc(v||"")}</textarea>`,na='<div class="cl-na" hidden>'+NOPAY+'</div>';
  const m=modal(`<div class="nl-h"><b>${nw?"Add":"Edit"} Inventory Item</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tn-g">
   ${f("Commodity",`<select id="ci_commodity" aria-label="Commodity"><option value=""></option>${lopts(setList("claims/commodities"),[],it.commodity)}</select>`,1)}
   ${f("Item *",inp("item","Item",it.item),1)}
   ${f("Quantity",inp("qty","Quantity",it.qty??1,"number"))}${f("Weight (lbs)",inp("weight","Weight (lbs)",it.weight,"number"))}
   ${f("Original Cost",inp("cost","Original Cost",it.cost,"number"))}${f("Current Value",inp("value","Current Value",it.value,"number"))}
   ${f("Date Acquired",inp("acquired","Date Acquired",String(it.acquired||"").length===7?it.acquired+"-01":it.acquired,"date"))}${f("Claim Amount",inp("amount","Claim Amount",it.amount,"number"))}
   ${f("Damage",area("damage","Damage",it.damage),1)}
   ${f("Crew",inp("crew","Crew",it.crew),1)}
   ${f("Description",area("description","Description",it.description),1)}
   ${f("Settlement Type",`<select id="ci_settlement" aria-label="Settlement Type"><option value=""></option>${lopts(setList("claims/settlement-types"),SETTLE,it.settlement)}</select>`,1)}
   ${f("Assigned Vendor",inp("vendor","Assigned Vendor",it.vendor),1)}
   ${f("Settlement Amount",inp("settled","Settlement Amount",it.settled,"number")+na,1)}
   ${f("Settlement Date",inp("settled_at","Settlement Date",it.settled_at,"date"),1)}
   ${f("Paid Date",inp("paid_at","Paid Date",it.paid_at,"date")+na,1)}
  </div><div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="ci_go" data-act="clitemgo" disabled>${nw?"Add Item":"Save"}</button></div>`),b=$(".mbox",m);b.classList.add("nl-side","cl-w4");
  /* a value that is already there stays open for changes, also under such a type */
  const pay=clear=>{const off=noPay($("#ci_settlement").value);["settled","paid_at"].forEach(k=>{const e=$("#ci_"+k);if(off&&clear)e.value="";e.disabled=off&&!e.value;e.parentNode.querySelector(".cl-na").hidden=!e.disabled})};pay();
  b.addEventListener("input",e=>{if(e.target.id==="ci_settlement")pay(true);$("#ci_go").disabled=!$("#ci_item").value.trim()});$("#ci_item").focus()}
ACT.cladd=()=>itemWin(null);
ACT.clitem=el=>itemWin(+el.dataset.i);
ACT.clitemm=(el,e)=>{e.stopPropagation();const i=+el.dataset.i,it=CL.item_list[i]||{};rowMenu(el,[{l:it.paid?"Mark as Not Paid":"Mark as Paid",dis:!it.paid&&noPay(it.settlement)&&!Number(it.settled)?NOPAY:"",go:async()=>{try{await clItemPut(i,Object.assign({},it,{paid:!it.paid,paid_at:it.paid?null:BOOT.today}));toast(it.paid?"Item is not paid":"Item marked as paid")}catch(x){fail(x)}}},
  {l:"Edit",go:()=>itemWin(i)},{l:"Delete",bad:1,go:()=>{IT=i;modal(`<h2>Delete ${esc(it.item||"this item")}?</h2><p>The item leaves this claim.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Keep it</button><button class="btn bad" data-act="cldel">Delete</button></div>`)}}])};
ACT.clitemgo=async el=>{const v=k=>$("#ci_"+k).value.trim(),n=k=>v(k)===""?null:Number(v(k)),was=IT==null?{}:CL.item_list[IT]||{};if(!v("item"))return toast("Write the item first",true);
  const it={commodity:v("commodity"),item:v("item"),qty:n("qty")||1,damage:v("damage"),amount:n("amount"),weight:n("weight"),crew:v("crew"),settlement:v("settlement"),settled:n("settled"),paid:!!v("paid_at")||!!(was.paid&&!was.paid_at&&!$("#ci_paid_at").disabled),paid_at:v("paid_at")||null,acquired:v("acquired")||null,cost:n("cost"),value:n("value"),description:v("description"),vendor:v("vendor"),settled_at:v("settled_at")||null};
  el.disabled=true;try{await clItemPut(IT,it);closeModal();toast(IT==null?"Item added":"Item saved")}catch(e){el.disabled=false;fail(e)}};
ACT.cldel=async el=>{el.disabled=true;try{await clItemPut(IT,null);closeModal();toast("Item deleted")}catch(e){el.disabled=false;fail(e)}};
/* ---------- the claim's own contact ---------- */
ACT.clct=()=>{const c=CL,o=c.opp||{};modal(`<h2>Claim contact</h2><p class="mut sml">Who to talk to about this claim: a spouse, a manager, a lawyer. The customer on the job stays as it is.</p>
  <div style="display:grid;gap:10px;margin-top:10px">${fld("Name","cc_n",c.contact_name||c.customer_name||"")}${fld("Phone Number","cc_p",c.contact_phone||o.phone||"","tel")}${fld("Email","cc_e",c.contact_email||o.email||"","email")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="clctgo">Save</button></div>`)};
ACT.clctgo=async el=>{const v=k=>$("#cc_"+k).value.trim(),e=v("e");if(!v("n"))return toast("Enter a name",true);if(e&&!/^\S+@\S+\.\S+$/.test(e))return toast("That email address does not look right",true);el.disabled=true;
  try{await claimsApi("save",{id:CL.id,contact_name:v("n"),contact_phone:v("p"),contact_email:e,quiet:true,log:"Changed: Claim contact"});closeModal();toast("Contact saved");route()}catch(x){el.disabled=false;fail(x)}};

/* ---------- notes, one by one, with who and when ---------- */
function drawNotes(text){const box=$("#cl_notes");if(!box)return;const L=(Array.isArray(CL.note_list)?CL.note_list:[]).map(n=>({text:n.text,by:n.by,at:n.at}));
  if(CL.notes)L.unshift({text:CL.notes,by:CL.created_by||"Smart Moving import",at:CL.created_at});
  const shut=!!SV.nshut;
  box.innerHTML=`<div class="ch"><h3 style="margin:0">Notes <span class="cl-cnt">${L.length}</span></h3><span class="sp"></span><button class="cl-chev" data-act="clntog" aria-expanded="${!shut}" aria-label="${shut?"Show":"Hide"} the notes">${shut?"▾":"▴"}</button></div>
   <div ${shut?"hidden":""} style="margin-top:8px"><textarea id="cl_ntx" style="min-height:70px;width:100%" placeholder="Add notes" aria-label="Add notes"></textarea><div style="text-align:right;margin:6px 0 8px"><button class="btn pri sm" id="cl_ngo" data-act="clngo" disabled>Add Note</button></div>${L.slice().reverse().map(n=>`<div class="sv-note">${esc(n.text||"")}<div class="m">${esc(n.by||"")}${n.at?" · "+dtt(n.at):""}</div></div>`).join("")}</div>`;
  const t=$("#cl_ntx"),on=()=>{$("#cl_ngo").disabled=!t.value.trim()};t.addEventListener("input",on);if(text){t.value=text;on()}}
ACT.clntog=()=>{SV.nshut=!SV.nshut;drawNotes($("#cl_ntx").value)};
ACT.clngo=async el=>{const t=$("#cl_ntx").value.trim(),c=CL;if(!t)return toast("Write a note first",true);el.disabled=true;
  try{const r=await claimsApi("note_add",{id:c.id,text:t}).catch(async e=>{if(!oldDb(e))throw e;const n=(c.notes?c.notes+"\n\n":"")+t;await claimsApi("save",{id:c.id,notes:n,log:"Note added"});c.notes=n;return {}});
    if(r.note_list)c.note_list=r.note_list;if(CL===c){SV.nshut=false;drawNotes()}toast("Note saved")}catch(e){el.disabled=false;fail(e)}};

/* ---------- Acknowledge and Close: the claim is changed first, then the filled-in email is shown. Nobody is emailed until a person presses Send. ---------- */
async function clAckId(id){try{await clFlush();await claimsApi("ack",{id});toast("Claim acknowledged");if(onSvc())route();await clMailOpen(id,"ack")}catch(e){fail(e)}}
async function clCloseId(id,done){try{await clFlush();await claimsApi("save",{id,closed_at:BOOT.today,log:"Claim closed"});toast("Claim closed");if(done)done();else if(onSvc())route();await clMailOpen(id,"close")}catch(e){fail(e)}}
async function clReopenId(id){try{await clFlush();const c=CL&&CL.id===id?CL:(SV.clrows||[]).find(x=>x.id===id)||{},p={id,closed_at:"",log:"Claim reopened"};if(c.status==="Closed")p.status=setDef("statuses","Not Started");
  await claimsApi("save",p);toast("Claim reopened");route()}catch(e){fail(e)}}
window.crmClaimClose=clCloseId;window.crmClaimDelete=(id,no,done)=>clDelAsk(id,no,done);
/* an email template (HTML) as plain text, because the CRM sends plain text */
function tplText(html){const doc=new DOMParser().parseFromString(String(html||""),"text/html");let out="";const nl=n=>{const m=/\n*$/.exec(out)[0].length;if(out&&m<n)out+="\n".repeat(n-m)};
  const walk=n=>{for(const k of n.childNodes){if(k.nodeType===3){let t=k.nodeValue.replace(/[\s\u00a0]+/g," ");if(/(^|\s)$/.test(out))t=t.replace(/^ /,"");out+=t;continue}
    if(k.nodeType!==1)continue;const g=k.tagName;if(/^(STYLE|SCRIPT|HEAD|TITLE|IMG|SVG)$/.test(g))continue;if(g==="BR"){out=out.replace(/ $/,"")+"\n";continue}
    if(g==="A"){const h=(k.getAttribute("href")||"").trim(),t=k.textContent.replace(/\s+/g," ").trim(),p=h.replace(/^(mailto|tel):/i,"");out+=!h||p===t||t.includes(p)||/^(mailto|tel):/i.test(h)?t||p:(t?t+": ":"")+h;continue}
    if(g==="LI"){nl(1);out+="- ";walk(k);nl(1);continue}
    const b=/^(P|H[1-6]|TABLE|UL|OL|BLOCKQUOTE)$/.test(g)?2:/^(DIV|TR|SECTION|HEADER|FOOTER|CENTER)$/.test(g)?1:0;if(b)nl(b);walk(k);if(b)nl(b);else if(g==="TD"||g==="TH")out+=" "}};
  walk(doc.body);return out.replace(/[ \t]+\n/g,"\n").replace(/\n[ \t]+/g,"\n").replace(/\n{3,}/g,"\n\n").trim()}
function tplFill(t,V){for(const k of Object.keys(V).sort((a,b)=>b.length-a.length))t=t.split("@"+k).join(V[k]==null?"":String(V[k]));return t}
const tplLeft=t=>[...new Set((t.match(/(^|[^\w.])@[A-Z][A-Za-z]+/g)||[]).map(x=>x.replace(/^[^@]/,"")))];
const MAILS={ack:["Claim Acknowledgement","Acknowledgement of Claim @ClaimNumber","Hi @ClaimantFirstName,\n\nWe received your claim @ClaimNumber on @ClaimReceivedDate. @ClaimAssignedToName is looking into it.\n\nYou can see your claim here: @ClaimsPortalUrl\n\n@CompanyName\n@CompanyPhone"],
  close:["Claim Closure","Claim @ClaimNumber - Final Settlement Confirmation","Hi @ClaimantFirstName,\n\nYour claim @ClaimNumber is closed. Total settlement: @ClaimTotalSettlementAmount.\n\nYou can see your claim here: @ClaimsPortalUrl\n\n@CompanyName\n@CompanyPhone"],
  form:["Claim Form","File A Claim","Hi @FirstName,\n\nWe are sorry something went wrong with your move. Please tell us what happened and add photos here: @FileAClaimUrl\n\n@CompanyName\n@CompanyPhone"]};
const coVars=()=>{const c=SET.company||{};return {CompanyName:c.name||"Elite Furniture Moving",CompanyAddress:c.address||"",CompanyPhone:c.phone||"(619) 731-0745",CompanyEmail:c.email||"info@elitefurnituremoving.com",DateToday:sdate(BOOT.today)}};
/* one template of Settings, Email templates, with the person's changes: {name,subject,text,enabled,assignee} */
async function clTpl(kind,id){const F=MAILS[kind];let t={};try{t=await claimsApi("mail_tpl",{id:id||"",kind})||{}}catch(e){if(!oldDb(e))console.warn(e)}
  return {name:F[0],subject:t.subject||F[1],text:t.html?(/<[a-z][^>]*>/i.test(t.html)?tplText(t.html):String(t.html)):F[2],enabled:t.enabled!==false,assignee:t.assignee||null}}
window.crmClaimMail={tpl:clTpl,fill:tplFill,left:tplLeft,company:coVars};
let ML=null;
async function clMailOpen(id,kind){const [c,T]=await Promise.all([claimsApi("get",{id}),clTpl(kind,id)]);
  if(!T.enabled)return toast(`${kind==="ack"?"Claim acknowledged":"Claim closed"}. The ${T.name} email is switched off in Settings, so nothing is offered to send`);
  const o=c.opp||{},nm=c.contact_name||c.customer_name||"",f=nm.split(/\s+/),L=Array.isArray(c.item_list)?c.item_list:[],set=c.amount_paid??c.amount_offered??L.reduce((a,i)=>a+(Number(i.settled)||0),0);let url="";
  if(/@ClaimsPortalUrl/.test(T.subject+T.text)){try{const r=await rc("crm_claim_x","portal_link",{id});url=pubUrl(r.token)}catch(e){console.warn(e)}}
  const co=coVars(),V=Object.assign(co,{ClaimantFullName:nm,ClaimantFirstName:f[0]||"there",ClaimantLastName:f.slice(1).join(" "),ClaimantEmail:c.contact_email||o.email||"",ClaimNumber:c.claim_no,ServiceDate:o.service_date?sdate(o.service_date):"",
    ClaimAssignedToName:c.assigned_to||co.CompanyName,ClaimAssignedToEmail:(T.assignee&&T.assignee.email)||co.CompanyEmail,ClaimAssignedToPhoneNumber:co.CompanyPhone,ClaimsPortalUrl:url,ClaimReceivedDate:sdate(c.opened_at),ClaimTotalSettlementAmount:money(set),
    ClaimInventoryItemsTable:L.map(i=>`- ${i.item||"Item"}${i.damage?", "+i.damage:""}${i.settlement?", "+i.settlement:""}${i.settled!=null&&i.settled!==""?", "+money(i.settled):""}`).join("\n")||"(no items)"});
  ML={id,kind,name:T.name,opp:o.id||null};const sub=tplFill(T.subject,V),body=tplFill(T.text,V),left=tplLeft(sub+"\n"+body);
  modal(`<h2>Email the customer?</h2><p class="mut sml">The claim is ${kind==="ack"?"acknowledged":"closed"}. This is the "${esc(T.name)}" email from Settings, filled in. Nothing is sent until you press Send.</p>
   ${left.length?`<div class="banner warn sml" style="margin:8px 0">Please finish these words by hand: ${esc(left.join(", "))}</div>`:""}
   <div style="display:grid;gap:10px;margin-top:10px">${fld("To","cm_to",V.ClaimantEmail,"email","",'placeholder="name@example.com"')}${fld("Subject","cm_sub",sub)}<label>Message<textarea id="cm_body" style="min-height:260px;width:100%">${esc(body)}</textarea></label></div>
   ${o.id?"":'<p class="sml" style="color:var(--bad);margin-top:8px">This claim is not linked to a job, so the CRM cannot send the email. Copy the text and send it yourself.</p>'}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Skip</button>${o.id?`<button class="btn pri" data-act="clmailgo">Send</button>`:`<button class="btn pri" data-act="clmailcopy">Copy the text</button>`}</div>`,true)}
ACT.clmailgo=async el=>{const m=ML,to=$("#cm_to").value.trim(),subject=$("#cm_sub").value.trim(),body=$("#cm_body").value.trim();
  if(!/^\S+@\S+\.\S+$/.test(to))return toast("Enter the customer's email address",true);if(!subject||!body)return toast("The email needs a subject and a message",true);el.disabled=true;
  try{await api("mail_send",{opp_id:m.opp,mail_to:to,subject,body})}catch(e){el.disabled=false;return fail(e)}
  closeModal();toast("Email sent to "+to);try{await claimsApi("mailed",{id:m.id,kind:m.kind,name:m.name,to,subject,body})}catch(e){console.warn(e)}if(onSvc())route()};
ACT.clmailcopy=async()=>{try{await navigator.clipboard.writeText($("#cm_sub").value+"\n\n"+$("#cm_body").value);toast("Copied")}catch(_){$("#cm_body").select();toast("Copy failed. Select the text and copy it",true)}};
ACT.clsave=async()=>{if(await clFlush()){clMark("✓ Saved");toast("Claim saved");if(CS)CS.redraw=false;route()}};
ACT.clack=el=>{if(el&&"disabled" in el)el.disabled=true;return clAckId(CL.id)};
ACT.clclose=el=>{el.disabled=true;return clCloseId(CL.id)};
ACT.clreopen=el=>{el.disabled=true;return clReopenId(CL.id)};
ACT.cldelask=()=>clDelAsk(CL.id,CL.claim_no);
let DELC=null;
function clDelAsk(id,no,done){DELC={id,done};modal(`<h2>Delete claim ${esc(no||"")}?</h2><p>The claim, its items and its notes leave the CRM, and links sent to the customer stop working. Its ticket stays. A copy is kept in the audit log.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Keep it</button><button class="btn bad" data-act="cldelgo">Delete</button></div>`)}
ACT.cldelgo=async el=>{const d=DELC;el.disabled=true;try{await claimsApi("delete",{id:d.id});closeModal();toast("Claim deleted");if(d.done)return d.done();if(SV.claim===d.id){SV.claim=null;CS=null}route()}catch(e){el.disabled=false;fail(oldDb(e)?new Error("Deleting a claim needs the database update first"):e)}};

/* ---------- QC calls: every morning call yesterday's customers, 3 questions, score the crew ---------- */
const QC_Q=[["q1","How did the movers perform? (professional, friendly)"],["q2","Was your home and furniture protected and cared for?"],["q3","Are you satisfied with the service overall? (on time, efficient)"]];
const QC_RES=["Reached","No answer","Left voicemail","Wrong number","Asked not to be called"];
SV.qcr="3";
async function renderQC(){
  const t=pd(BOOT.today), back=n=>{const z=new Date(t);z.setDate(z.getDate()-n);return iso(z)};
  const d=await rc("crm_qc","list",{from:back(+SV.qcr),to:back(1)}); SV.qc=d; const K=d.kpi||{}, rows=d.rows||[];
  const card=(l,v,sub,col)=>`<div class="card stat"><span class="l">${l}</span><b${col?` style="color:${col}"`:""}>${v}</b>${sub?`<span class="mut sml">${sub}</span>`:""}</div>`;
  const todo=rows.filter(r=>!r.done&&!["Wrong number","Asked not to be called"].includes(r.result)).length;
  const sc=r=>r.q1==null?"":[r.q1,r.q2,r.q3].map(v=>`<b style="color:${v<=3?"var(--bad)":"var(--accent)"}">${v}</b>`).join(" / ");
  $("#view").innerHTML=head("QC Calls")+tabs()+`
  <div class="cards">${card("Still to call",todo,"customers not reached yet",todo?"var(--orange)":"")}${card("Jobs in this period",K.jobs||0)}${card("Reached",K.reached||0,`${K.called||0} called`)}
    ${card("Average score",K.avg?K.avg+" / 5":"—","3 questions, 1 to 5")}${card("Tickets opened",K.issues||0,"from these calls",K.issues?"var(--bad)":"")}</div>
  <div class="filters"><select data-chg="qcr" aria-label="Period">${[["1","Yesterday"],["3","Last 3 days"],["7","Last 7 days"],["30","Last 30 days"]].map(o=>`<option value="${o[0]}" ${o[0]===SV.qcr?"selected":""}>${o[1]}</option>`).join("")}</select>
    <span class="mut sml">Call every customer the morning after the move and ask the 3 questions. A good call scores the crew; a problem opens a ticket.</span></div>
  <div class="tw"><table class="tight"><thead><tr><th>Move date</th><th>Job #</th><th>Customer</th><th>Phone</th><th>Crew</th><th>Sold by</th><th>Watch for</th><th>Call result</th><th title="Movers / Property / Satisfied">Scores</th><th>Notes</th><th></th></tr></thead><tbody>
  ${rows.map(r=>`<tr${r.done?' style="opacity:.75"':""}><td class="nw">${sdate(r.service_date)}</td><td><a href="#" data-act="svjob" data-id="${r.id}">${esc(r.quote_number)}</a></td><td class="clip">${esc(r.customer_name||"")}</td>
    <td class="nw">${r.phone?`<a href="tel:${esc(String(r.phone).replace(/[^0-9+]/g,""))}">${esc(r.phone)}</a>`:'<span class="mut">—</span>'}</td><td class="clip" style="max-width:180px" title="${esc(r.crew||"")}">${esc(r.crew||"—")}</td><td class="clip">${esc(r.sales_rep||"—")}</td>
    <td style="white-space:normal;max-width:170px" class="sml">${r.over_quote?`<span style="color:var(--bad);font-weight:600" title="Quoted ${money0(r.quoted)}, billed ${money0(r.billed)}">Bill was higher than the quote</span>`:""}${r.open_ticket?`${r.over_quote?"<br>":""}<span style="color:var(--orange)">Has an open ticket</span>`:""}${!r.over_quote&&!r.open_ticket?'<span class="mut">—</span>':""}</td>
    <td class="nw">${r.result?`<span style="${r.done?"color:var(--accent)":"color:var(--orange)"}">${esc(r.result)}</span>${r.attempts>1?` <span class="mut sml">(${r.attempts} tries)</span>`:""}<div class="mut sml">${dt(r.called_at)}${r.by_name?" · "+esc(r.by_name):""}</div>`:'<span class="mut">Not called</span>'}</td>
    <td class="nw">${sc(r)}</td><td style="white-space:normal;max-width:220px" class="sml">${esc(String(r.notes||"").slice(0,140))}${r.ticket_id?` <a href="#" data-act="svopen" data-id="${r.ticket_id}">ticket</a>`:""}</td>
    <td class="nw"><button class="btn sm ${r.done?"":"pri"}" data-act="qclog" data-id="${r.id}">${r.result?"Edit":"Log call"}</button>${happy(r)?(r.review_asked_at?` <span class="sml" style="color:var(--accent)" title="Review link texted ${esc(dtt(r.review_asked_at))}">★ asked</span>`:` <button class="btn sm" data-act="csrev" data-id="${r.id}" title="Text this happy customer the review link">★ Ask for review</button>`):""}</td></tr>`).join("")||'<tr><td colspan="11" class="mut">No booked or completed jobs in this period.</td></tr>'}
  </tbody></table></div><p class="mut sml" style="margin-top:6px">The average of the 3 answers becomes the job's rating on the Ratings tab, so it counts for every mover paid on that job.</p>`;
}
CHG.qcr=el=>{SV.qcr=el.value;route()};
let QCF=null;
ACT.qclog=el=>{const r=((SV.qc||{}).rows||[]).find(x=>x.id===el.dataset.id);if(!r)return;QCF={opp_id:r.id,q1:r.q1,q2:r.q2,q3:r.q3};
  modal(`<h2>QC call · ${esc(r.customer_name||"")}</h2><p class="sml" style="margin:2px 0 8px">Job ${esc(r.quote_number)} · moved ${sdate(r.service_date)} · ${r.phone?`<a href="tel:${esc(String(r.phone).replace(/[^0-9+]/g,""))}"><b>${esc(r.phone)}</b></a>`:"no phone"}<br><span class="mut">Crew: ${esc(r.crew||"—")}</span></p>
   <label>Call result<select id="qc_res" data-chg="qcres">${QC_RES.map(x=>`<option ${x===(r.result||"Reached")?"selected":""}>${x}</option>`).join("")}</select></label>
   <div id="qc_qs">${QC_Q.map(([k,l])=>`<div class="qc-q">${l}</div><div class="qc-sc" data-k="${k}">${[1,2,3,4,5].map(n=>`<button type="button" data-act="qcsc" data-k="${k}" data-n="${n}" class="${QCF[k]===n?"on"+(n<=3?" low":""):""}">${n}</button>`).join("")}</div>`).join("")}</div>
   <label style="display:block;margin-top:12px">What the customer said<textarea id="qc_notes" style="min-height:80px;width:100%">${esc(r.notes||"")}</textarea></label>
   ${r.ticket_id?'<p class="mut sml" style="margin-top:8px">A ticket was already opened from this call.</p>':`<label class="chk" style="margin-top:10px"><input type="checkbox" id="qc_tk" data-chg="qctk"> There is a problem: open a ticket</label>
   <label id="qc_rw" hidden style="margin-top:6px">What is it about<select id="qc_reason">${REASONS.filter(x=>!x.startsWith("Bad review")).map(x=>`<option>${esc(x)}</option>`).join("")}</select></label>`}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="qcsave">Save call</button></div>`);
  CHG.qcres($("#qc_res"))};
CHG.qcres=el=>{const q=$("#qc_qs");if(q)q.style.display=el.value==="Reached"?"":"none"};
CHG.qctk=el=>{const w=$("#qc_rw");if(w)w.hidden=!el.checked};
ACT.qcsc=el=>{const k=el.dataset.k,n=+el.dataset.n;QCF[k]=n;el.parentElement.querySelectorAll("button").forEach(b=>{b.className=+b.dataset.n===n?"on"+(n<=3?" low":""):""});
  if(n<=3){const c=$("#qc_tk");if(c&&!c.checked){c.checked=true;CHG.qctk(c)}}};
ACT.qcsave=async el=>{const res=$("#qc_res").value,ok=res==="Reached";if(ok&&!(QCF.q1&&QCF.q2&&QCF.q3))return toast("Pick a score for all 3 questions",true);
  const tk=$("#qc_tk")&&$("#qc_tk").checked;el.disabled=true;
  try{const r=await rc("crm_qc","save",{opp_id:QCF.opp_id,result:res,q1:ok?QCF.q1:"",q2:ok?QCF.q2:"",q3:ok?QCF.q3:"",notes:$("#qc_notes").value.trim(),make_ticket:tk,reason:tk?$("#qc_reason").value:""});
    closeModal();toast(r.ticket_id?"Call saved and a ticket was opened":ok&&QCF.q1===5&&QCF.q2===5&&QCF.q3===5?"Call saved. All 5s: use ★ Ask for review on that row":"Call saved");route()}catch(e){el.disabled=false;fail(e)}};

/* ---------- Ratings: Smart Moving style list of completed jobs to rate, plus mover rankings ---------- */
function rangeFor(k){const t=pd(BOOT.today),y=t.getFullYear(),m=t.getMonth();
  const day=n=>iso(new Date(y,m,t.getDate()+n)),wd=t.getDay();
  if(k==="today")return [day(0),day(0)];if(k==="yday")return [day(-1),day(-1)];if(k==="week")return [day(-wd),day(6-wd)];if(k==="lweek")return [day(-wd-7),day(-wd-1)];
  if(k==="custom")return [SV.rfrom||day(0),SV.rto||day(0)];
  if(k==="last")return [iso(new Date(y,m-1,1)),iso(new Date(y,m,0))];
  if(k==="3m")return [iso(new Date(y,m-2,1)),iso(new Date(y,m+1,0))];
  if(k==="year")return [iso(new Date(y,0,1)),iso(new Date(y,11,31))];
  if(k==="ly")return [iso(new Date(y-1,0,1)),iso(new Date(y-1,11,31))];
  if(k==="all")return ["2020-01-01",iso(t)];
  return [iso(new Date(y,m,1)),iso(new Date(y,m+1,0))]}
function starPick(o){const r=o.rating,v=r?r.rating:0;return `<span class="sv-stars" role="group" aria-label="Rating">${[1,2,3,4,5].map(i=>`<button class="btn link" style="padding:0;min-width:0;letter-spacing:0;color:#e0a400" title="${i} star${i>1?"s":""}" aria-pressed="${i===v}" data-act="svstar" data-n="${i}" data-id="${esc(o.id)}" data-job="${esc(o.job_no||o.quote_number+"-1")}">${i<=v?"★":"☆"}</button>`).join("")}</span>`}
async function renderRatings(){
  const [f,t]=rangeFor(SV.rmonth);
  const today=pd(BOOT.today), mrFrom={"12m":iso(new Date(today.getFullYear()-1,today.getMonth(),today.getDate())),"year":iso(new Date(today.getFullYear(),0,1)),"all":""}[SV.mrp];
  const [d,jobs,mr,sr]=await Promise.all([svc("rankings"),svc("",{from:f,to:t,q:SV.rq,branch:SV.rbr||""},"crm_rating_jobs"),svc("",{from:mrFrom},"crm_mover_rankings"),svc("",{from:mrFrom},"crm_sales_rankings").catch(()=>[])]); const S=d.summary||{};SV.rjobs=jobs||[];
  const card=(l,v,sub)=>`<div class="card stat"><span class="l">${l}</span><b>${v}</b>${sub?`<span class="mut sml">${sub}</span>`:""}</div>`;
  $("#view").innerHTML=head("Ratings")+tabs()+`
  <div class="filters"><select class="cj-f" data-chg="svrbr" aria-label="Branch"><option value="">All Branches</option>${["San Diego","San Jose"].map(b=>`<option ${b===SV.rbr?"selected":""}>${b}</option>`).join("")}</select><select class="cj-f" data-chg="svrm" aria-label="Period">${[["today","Today"],["yday","Yesterday"],["cur","Current Month"],["week","Current Week"],["last","Last Month"],["lweek","Last Week"],["custom","Custom"],["3m","Last 3 Months"],["year","This Year"],["ly","Last Year"],["all","All Time"]].map(o=>`<option value="${o[0]}" ${o[0]===SV.rmonth?"selected":""}>${o[1]}</option>`).join("")}</select>${SV.rmonth==="custom"?`<span class="sv-rd"><input type="date" data-chg="svrcd" data-k="rfrom" value="${f}" aria-label="From"> to <input type="date" data-chg="svrcd" data-k="rto" value="${t}" aria-label="To"></span>`:""}
    <input type="search" placeholder="Search..." title="Search job #, customer or crew" value="${esc(SV.rq)}" data-chg="svrq" aria-label="Search ratings" style="min-width:240px;margin-left:auto"></div>
  <div class="tw sv-rate" style="margin-bottom:24px"><table class="tight"><thead><tr><th class="thsort">Job #</th><th class="thsort">Customer</th><th class="thsort">Service Date</th><th class="thsort">Job Type</th><th class="thsort">Move Size</th><th class="thsort">Branch</th><th class="thsort">Rating</th><th style="text-align:center">Crew</th><th></th></tr></thead><tbody>
  ${(jobs||[]).map(o=>`<tr><td><a href="#" data-act="svjob" data-id="${o.id}">${esc(o.job_no||o.quote_number+"-1")}</a></td><td class="clip"><a href="#" data-act="svjob" data-id="${o.id}">${esc(o.customer_name||"")}</a></td><td>${sdate(o.service_date)}</td><td>${esc(o.job_type||"Moving")}</td><td class="clip">${esc(o.move_size||"")}</td><td class="nw">${esc(o.branch||BRANCH)}</td><td class="nw" data-s="${o.rating?o.rating.rating:0}">${starPick(o)}</td><td class="nw" style="text-align:center">${o.crew_names?`<a href="#" data-act="svcrew" data-n="${esc(o.crew_names)}" data-j="${esc(o.quote_number)}" title="${esc(o.crew_names)}">View Crew</a>`:"--"}</td><td class="r"><button class="sv-kb" data-act="svrmenu" data-id="${o.id}" data-job="${esc(o.job_no||o.quote_number+"-1")}" aria-label="More">⋮</button></td></tr>`).join("")||'<tr><td colspan="9" class="mut">No completed jobs in this period.</td></tr>'}
  </tbody></table></div>
  <div class="sv-more" ${moreOn()?"":"hidden"}><div class="cards">${card("Average rating",S.avg?S.avg+" / 5":"—",`${S.n||0} ratings`)}${card("5-star ratings",S.five||0)}${card("3 stars or less",S.low||0,"call these customers")}</div>
  <div class="card"><div class="ch"><h3 style="margin:0">Mover rankings</h3><span class="mut sml">movers paid for each job in payroll (dispatch crew when a job has no payroll)</span><span class="sp"></span>
      <select data-chg="mrp" aria-label="Period" style="width:auto">${[["12m","Last 12 months"],["year","This year"],["all","All time"]].map(o=>`<option value="${o[0]}" ${o[0]===SV.mrp?"selected":""}>${o[1]}</option>`).join("")}</select>
      <label class="chk sml"><input type="checkbox" data-chg="mrall" ${SV.mrall?"checked":""}> Show movers under 80 paid hours</label></div>
    ${mrTable(mr||[])}
    <p class="mut sml" style="margin-top:8px">Everything is per 100 paid hours from payroll, so movers who work more are not punished for it. Score starts at 100: minus 12 for each complaint ticket or 3★-or-less review per 100 paid hours, minus 8 more for each damage ticket per 100 paid hours, then plus or minus 10 per star their Google/Yelp average is above or below 4.5★, and 5 per star for your ratings on this page. Scores run 0 to 100; movers need 80+ paid hours to get one.</p></div>
  <div class="card" style="margin-top:14px"><div class="ch"><h3 style="margin:0">Salesperson rankings</h3><span class="mut sml">complaints, bad reviews and claims on the jobs each person sold (same period as the movers)</span></div>
    ${srTable(sr||[])}
    <p class="mut sml" style="margin-top:8px">Counted per 100 completed jobs they sold. Score starts at 100: minus 2 for each complaint ticket, BBB complaint or 3★-or-less review per 100 jobs, then plus or minus 10 per star their review average is above or below 4.5★. A salesperson needs 20+ completed jobs to get a score. A review counts once it is matched or linked to a job.</p></div>
  <div class="card" style="margin-top:14px"><div class="ch"><h3 style="margin:0">Movers bonus sheet</h3><span class="mut sml">same as the Movers Bonus Google Sheet, filled in automatically</span></div><div class="bsheet-host"></div></div></div>`;

  if(window.bonusSheetFill)window.bonusSheetFill();
}
ACT.svcrew=(el,e)=>{if(e)e.stopPropagation();rowMenu(el,[]);const m=document.querySelector(".sv-menu");if(!m)return;m.className="sv-menu sv-crew";m.removeAttribute("role");m.innerHTML=el.dataset.n.split(",").map(x=>`<div>${esc(x.trim())}</div>`).join("");
  const r=el.getBoundingClientRect(),h=m.offsetHeight;m.style.left=Math.max(8,Math.min(r.left,innerWidth-207))+"px";m.style.top=(r.bottom+h+6>innerHeight?Math.max(8,r.top-h-2):r.bottom+4)+"px"};
CHG.svrm=el=>{if(el.value==="custom")[SV.rfrom,SV.rto]=rangeFor(SV.rmonth);SV.rmonth=el.value;route()};
CHG.svrcd=el=>{if(!el.value)return;SV[el.dataset.k]=el.value;if(SV.rfrom>SV.rto)SV[el.dataset.k==="rfrom"?"rto":"rfrom"]=el.value;route()};CHG.svrbr=el=>{SV.rbr=el.value;route()};
/* the same star again takes the rating off, like clearing it. A rating from Smart Moving's copy has no id here and gets its own row when changed. */
const rjOf=el=>(SV.rjobs||[]).find(o=>o.id===el.dataset.id&&(o.job_no||o.quote_number+"-1")===el.dataset.job);
function rjDraw(o){document.querySelectorAll(".sv-rate tbody tr").forEach(tr=>{const b=tr.querySelector('[data-act="svstar"]');if(b&&rjOf(b)===o){const td=b.closest("td");td.dataset.s=o.rating?o.rating.rating:0;td.innerHTML=starPick(o)}})}
ACT.svrclear=async el=>{const o=rjOf(el);if(!o||!o.rating||!o.rating.id)return;if(!confirm("Clear the rating of job "+el.dataset.job+"?"))return;try{await svc("rating_save",{id:o.rating.id,delete:"1"});o.rating=null;rjDraw(o);toast("Rating cleared")}catch(e){fail(e)}};
ACT.svrmenu=el=>{document.getElementById("sx_kbm")?.remove();const o=rjOf(el);if(!o)return;const m=document.createElement("div"),b=el.getBoundingClientRect(),at=`data-id="${esc(o.id)}" data-job="${esc(el.dataset.job)}"`;m.id="sx_kbm";m.style.cssText=`position:fixed;top:${Math.min(b.bottom+2,innerHeight-190)}px;left:${b.right-150}px`;
  m.innerHTML=`<button data-act="svrlink" ${at}>Resend</button><button data-act="svjob" data-id="${esc(o.id)}">Open Job</button><button data-act="svrtk" ${at}>Create Ticket</button>${o.rating&&o.rating.id?`<button data-act="svrclear" ${at} style="color:var(--bad)">Clear Rating</button>`:""}`;document.body.appendChild(m);setTimeout(()=>document.addEventListener("click",()=>m.remove(),{once:true}),0)};
ACT.svrtk=el=>{const o=rjOf(el);if(!o)return;if(typeof closeModal==="function")closeModal();const r=o.rating;openPanel(null,{name:`${o.customer_name||"Customer"} - ${r?r.rating+"★ rating":"job "+el.dataset.job}`,ticket_type:"Review",priority:r&&r.rating<=3?"High":"Not Set",customer_name:o.customer_name||"",job_no:o.quote_number,description:r?`The customer rated job ${el.dataset.job} ${r.rating} of 5.${r.comments?"\n\""+r.comments+"\"":""}\n\nCall the customer and try to resolve it.`:""})};
/* the customer's own rating page (rate.html). Opens a window with the text; nothing goes out until a person presses Send */
ACT.svrlink=async el=>{const o=rjOf(el);if(!o)return;try{const r=await svc(null,{opp_id:o.id,job_number:el.dataset.job},"crm_rating_link"),url=claimUrl(r.token).replace("claim.html","rate.html");
  modal(`<h2>Rating link</h2><label>Text to ${esc(r.customer_name||"customer")}${r.phone?" · "+esc(r.phone):""}<textarea id="cl_sms" style="min-height:110px">${esc(`Hi ${r.first_name||"there"}, thank you for choosing Elite Furniture Moving! How did we do? Please rate your move here: ${url}`)}</textarea></label>
    <p class="sml" style="margin-top:6px">Link: <a href="${esc(url)}" target="_blank" rel="noopener" style="word-break:break-all">${esc(url)}</a> <a href="#" data-act="clcopy" data-u="${esc(url)}">Copy</a></p>
    <p class="mut sml">Nothing is sent until you press Send. A low rating opens a ticket, as set in Settings, Review Settings.</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Close</button>${r.phone?`<button class="btn pri" data-act="clsms" data-o="${esc(r.opp_id)}">Send text from (619) 731-0745</button>`:""}</div>`)}catch(e){fail(e)}};
CHG.mrp=el=>{SV.mrp=el.value;route()};
CHG.mrall=el=>{SV.mrall=el.checked;route()};
ACT.mrsort=el=>{SV.mrsort=el.dataset.k;route()};
function mrTable(rows){
  const k=SV.mrsort, low={mover:1,problems_per_100h:1,tickets_per_100h:1,damage_per_100h:1,bad_reviews_per_100h:1,claims_paid_per_100h:1}, dir=low[k]?1:-1;
  let r=rows.filter(x=>SV.mrall||x.hours>=80);
  r.sort((a,b)=>{const va=a[k],vb=b[k];if(va==null&&vb==null)return b.hours-a.hours;if(va==null)return 1;if(vb==null)return -1;return (typeof va==="string"?va.localeCompare(vb):va-vb)*dir});
  const th=(l,key,t)=>`<th class="srt r" data-act="mrsort" data-k="${key}" ${t?`title="${t}"`:""}>${l}<i>${k===key?(dir>0?"▲":"▼"):"↕"}</i></th>`;
  const sc=v=>v==null?'<span class="mut">—</span>':`<b style="color:${v>=80?"var(--accent)":v>=60?"inherit":"var(--bad)"}">${v}</b>`;
  const rate=(v,n,bad)=>!n?'<span class="mut">—</span>':`<span style="${bad&&v>=2?"color:var(--bad);font-weight:600":""}">${v}</span> <span class="mut sml">(${n})</span>`;
  return `<div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th>#</th><th class="srt" data-act="mrsort" data-k="mover">Mover<i>${k==="mover"?"▲":"↕"}</i></th><th>Role</th>${th("Score","score")}${th("Paid hours","hours")}${th("Jobs","jobs")}
    ${th("Reviews / 100 h","reviews_per_100h","Google + Yelp reviews per 100 paid hours (count in brackets)")}${th("Review avg","review_avg")}${th("Bad reviews / 100 h","bad_reviews_per_100h","3 stars or less per 100 paid hours")}
    ${th("Tickets / 100 h","tickets_per_100h","All complaint tickets per 100 paid hours")}${th("Damage / 100 h","damage_per_100h","Damage or missing-item tickets per 100 paid hours")}${th("Claims paid","claims_paid","Money paid on claims for their jobs, split across the crew")}${th("Your ratings","rating_avg")}<th>Last job</th></tr></thead><tbody>
  ${r.map((x,i)=>`<tr><td>${i+1}</td><td class="clip">${esc(x.mover)}${x.on_payroll?"":' <span class="mut sml" title="Not on payroll - from the dispatch crew">(dispatch)</span>'}</td><td class="mut sml">${esc(x.role||"")}</td><td class="r">${sc(x.score)}</td>
    <td class="r">${Math.round(x.hours||0).toLocaleString()}</td><td class="r">${x.jobs}</td><td class="r">${rate(x.reviews_per_100h,x.reviews)}</td>
    <td class="r" style="${x.review_avg!=null&&x.review_avg<4?"color:var(--bad)":""}">${x.review_avg??"—"}</td><td class="r">${rate(x.bad_reviews_per_100h,x.bad_reviews,1)}</td>
    <td class="r">${rate(x.tickets_per_100h,x.tickets,1)}</td><td class="r">${rate(x.damage_per_100h,x.damage_tickets,1)}</td>
    <td class="r" style="${x.claims_paid?"color:var(--bad)":""}">${x.claims_paid?money0(x.claims_paid):"—"}</td><td class="r">${x.rating_avg!=null?x.rating_avg+" ("+x.ratings+")":"—"}</td><td>${sdate(x.last_job)}</td></tr>`).join("")||'<tr><td colspan="14" class="mut">No movers with 80+ paid hours in this period.</td></tr>'}
  </tbody></table></div>`}
function srTable(rows){
  const sc=v=>v==null?'<span class="mut">—</span>':`<b style="color:${v>=80?"var(--accent)":v>=60?"inherit":"var(--bad)"}">${v}</b>`;
  const rate=(v,n)=>!n?'<span class="mut">—</span>':`${v} <span class="mut sml">(${n})</span>`;
  return `<div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th>#</th><th>Salesperson</th><th class="r">Score</th><th class="r">Jobs sold</th><th class="r">Revenue</th><th class="r">Reviews</th><th class="r">Review avg</th><th class="r" title="3 stars or less per 100 jobs">Bad reviews / 100 jobs</th><th class="r">1★</th><th class="r" title="Complaint tickets per 100 jobs">Tickets / 100 jobs</th><th class="r">BBB complaints</th><th class="r">Claims</th><th class="r">Claims paid</th></tr></thead><tbody>
  ${rows.map((x,i)=>`<tr><td>${i+1}</td><td class="clip">${esc(x.rep)}</td><td class="r">${sc(x.score)}</td><td class="r">${x.jobs}</td><td class="r">${money0(x.revenue||0)}</td><td class="r">${x.reviews||"—"}</td>
    <td class="r" style="${x.review_avg!=null&&x.review_avg<4?"color:var(--bad)":""}">${x.review_avg??"—"}</td><td class="r">${rate(x.bad_reviews_per_100,x.bad_reviews)}</td><td class="r" style="${x.one_star?"color:var(--bad);font-weight:600":""}">${x.one_star||"—"}</td>
    <td class="r">${rate(x.tickets_per_100,x.tickets)}</td><td class="r">${x.bbb_complaints||"—"}</td><td class="r">${x.claims||"—"}</td><td class="r" style="${x.claims_paid?"color:var(--bad)":""}">${x.claims_paid?money0(x.claims_paid):"—"}</td></tr>`).join("")||'<tr><td colspan="13" class="mut">No completed jobs with a salesperson in this period.</td></tr>'}
  </tbody></table></div>`}
CHG.svrq=el=>{SV.rq=el.value;clearTimeout(CHG.svrq.t);CHG.svrq.t=setTimeout(route,300)};
ACT.svstar=async el=>{const o=rjOf(el),n=+el.dataset.n;if(!o)return;const r=o.rating;if(r&&r.id&&r.rating===n)return ACT.svrclear(el);
  const p={job_no:el.dataset.job,job_number:el.dataset.job,rating:String(n),source:"Office",customer_name:o.customer_name||""};if(r&&r.id)p.id=r.id;else if(o.crew_names)p.crew=o.crew_names;
  try{const x=await svc("rating_save",p);o.rating={...(r&&r.id?r:{}),id:x&&x.id||(r&&r.id)||null,rating:n};if(!o.rating.id)return route();rjDraw(o);toast("Rated "+n+" star"+(n>1?"s":""));
    /* Smart Moving opens a ticket for 3 stars or less; here a person decides, the star may have been a slip */
    if(n<=3)modal(`<h2>Create a ticket?</h2><p>${esc(o.customer_name||"The customer")} gave job ${esc(el.dataset.job)} ${n} star${n>1?"s":""}. A ticket reminds the team to call.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Not now</button><button class="btn pri" data-act="svrtk" data-id="${esc(o.id)}" data-job="${esc(el.dataset.job)}">Create Ticket</button></div>`)}catch(e){fail(e)}};


/* ---------- Reviews & Marketing (like Smart Moving's Smart Reputation): every Google and Yelp review, who needs a reply,
   movers named in reviews, recent customers to ask for a review, and the Mailchimp audience ---------- */
/* the links saved in Settings, Manage Accounts, or on the job's review window */
const revUrl=k=>(SET.cs_review_links||{})[k]||{google:"https://g.page/r/CfHBZLkNrD3OEBM/review",yelp:"https://www.yelp.com/biz/elite-furniture-moving-san-diego-3"}[k];
const reviewMsg=name=>{const first=String(name||"").trim().split(/\s+/)[0]||"there";return (window.crmTplSms&&window.crmTplSms("90db5509-d094-469e-b456-327d65b05b85",{customer_name:name},{ReviewUrl:revUrl("google")}))||`Hey, ${first}! Please take a minute to rate the quality of the service by clicking the button below. When you submit your feedback you will be automatically entered into a monthly drawing to win $500. We value your input and will use this feedback to improve our services. \n\nJust a reminder that copy-paste to another platform is perfectly fine.\n${revUrl("yelp")}\n${revUrl("google")}`};
const pfName=p=>({google:"Google",yelp:"Yelp",bbb:"BBB",trustpilot:"Trustpilot",facebook:"Facebook"}[p]||p);
const PF_REPLY={yelp:"https://biz.yelp.com/",bbb:"https://www.bbb.org/us/ca/san-diego/profile/moving-companies/elite-furniture-moving-1126-1000079250/customer-reviews",trustpilot:"https://businessapp.b2b.trustpilot.com/reviews",facebook:"https://www.facebook.com/elitefurnituremoving/reviews"};
async function renderReviews(){
  const [d,W]=await Promise.all([svc("",{platform:SV.rvpf,stars:SV.rvst,reply:SV.rvrp,q:SV.rvq,limit:150},"crm_reviews"),svc("",{},"crm_web_list").catch(()=>({rows:[]}))]); const T=d.totals||{}, M=d.mailchimp||{};
  SV.web=W;const wr=(W.rows||[]).filter(x=>SV.weball||x.ours), wneg=(W.rows||[]).filter(x=>x.negative).length;
  const mv=x=>x.prev_position==null||x.prev_position===x.position?'<span class="mut">—</span>':x.position<x.prev_position?`<span title="was ${x.prev_position}">▲ ${x.prev_position-x.position}</span>`:`<span title="was ${x.prev_position}">▼ ${x.position-x.prev_position}</span>`;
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
    ${T.bbb_n?card("BBB",(T.bbb_avg||"—")+" ★",`${T.bbb_n} reviews`,avgCol(T.bbb_avg)):""}
    ${T.tp_n?card("Trustpilot",(T.tp_avg||"—")+" ★",`${T.tp_n} review${T.tp_n>1?"s":""}`,avgCol(T.tp_avg)):""}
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
      <p class="mut sml" style="margin-top:6px">Last synced ${M.synced?dtt(M.synced):"—"}. Review links: <a href="${revUrl("google")}" target="_blank" rel="noopener">Google</a> · <a href="${revUrl("yelp")}" target="_blank" rel="noopener">Yelp</a></p></div>
  </div>
  <div class="card" style="margin-bottom:14px"><div class="ch"><h3 style="margin:0">What Google shows about us <span class="mut sml" style="font-weight:400">· first page for "Elite Furniture Moving", "…reviews", "…San Diego", "…complaints" · checked ${W.synced?dtt(W.synced):"—"}</span></h3><span class="sp"></span>
      <label class="chk sml"><input type="checkbox" data-chg="weball" ${SV.weball?"checked":""}> Also show results about other companies</label></div>
    <div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th class="r">Pos.</th><th>Change</th><th>Site</th><th>Result</th><th>Searched for</th><th>Status</th><th></th></tr></thead><tbody>
    ${wr.map(x=>`<tr${x.negative?' style="background:rgba(220,60,60,.06)"':""}><td class="r"><b>${x.position??""}</b></td><td class="nw sml">${mv(x)}</td><td class="clip" style="max-width:170px">${esc(x.domain||"")}</td>
      <td style="white-space:normal;min-width:260px;max-width:460px;font-size:13px"><b>${esc(x.title||"")}</b><div class="mut sml">${esc(String(x.snippet||"").slice(0,170))}</div></td><td class="mut sml clip" style="max-width:190px">${esc(x.query||"")}</td>
      <td class="nw">${x.negative?`<span style="color:var(--bad);font-weight:600" title="${esc(x.reason||"")}">Negative</span>${x.ticket_id?`<div class="sml"><a href="#" data-act="svopen" data-id="${x.ticket_id}">ticket ${esc(x.ticket_no||"")}</a></div>`:""}`:x.own_site?'<span style="color:var(--accent)">Our site</span>':x.ours?"OK":'<span class="mut">Other company</span>'}</td>
      <td><a class="btn sm" href="${esc(x.url)}" target="_blank" rel="noopener">Open</a></td></tr>`).join("")||'<tr><td colspan="7" class="mut">No results saved yet. The check runs every morning.</td></tr>'}
    </tbody></table></div>
    <p class="mut sml" style="margin-top:6px">${wr.length} result${wr.length===1?"":"s"} shown, ${wneg} negative. Negative = bad words in the result, or a review site where our average is under 3.5★. Position is the place on Google's first page for that search; Change compares with the previous day.</p></div>
  <div class="filters"><b>All reviews</b>
    <select data-chg="rvf" data-f="rvpf" aria-label="Site"><option value="">All sites</option><option value="google" ${SV.rvpf==="google"?"selected":""}>Google</option><option value="yelp" ${SV.rvpf==="yelp"?"selected":""}>Yelp</option><option value="bbb" ${SV.rvpf==="bbb"?"selected":""}>BBB</option><option value="trustpilot" ${SV.rvpf==="trustpilot"?"selected":""}>Trustpilot</option><option value="facebook" ${SV.rvpf==="facebook"?"selected":""}>Facebook</option></select>
    <select data-chg="rvf" data-f="rvst" aria-label="Stars"><option value="">All stars</option><option value="low" ${SV.rvst==="low"?"selected":""}>3★ or less</option>${[5,4,3,2,1].map(n=>`<option value="${n}" ${SV.rvst==String(n)?"selected":""}>${n}★</option>`).join("")}</select>
    <select data-chg="rvf" data-f="rvrp" aria-label="Reply"><option value="">Replied or not</option><option value="no" ${SV.rvrp==="no"?"selected":""}>No reply yet</option><option value="yes" ${SV.rvrp==="yes"?"selected":""}>Replied</option></select>
    <input type="search" placeholder="Search reviewer, words, mover…" value="${esc(SV.rvq)}" data-chg="rvf" data-f="rvq" aria-label="Search reviews" style="min-width:240px;margin-left:auto"></div>
  <div class="tw"><table class="tight"><thead><tr><th>Date</th><th>Site</th><th>Stars</th><th>Reviewer</th><th>Review</th><th>Our reply</th><th>Job</th><th></th></tr></thead><tbody>
  ${(d.feed||[]).map(r=>`<tr${r.rating<=3?' style="background:rgba(220,60,60,.06)"':""}><td class="nw">${dt(r.created_at)}</td><td>${esc(pfName(r.platform))}<div class="mut sml clip" style="max-width:130px">${esc(r.location_name||"")}</div></td><td>${stars(Math.round(r.rating))}</td>
    <td class="clip" style="max-width:140px">${esc(r.reviewer_name||"")}</td><td style="white-space:normal;min-width:260px;max-width:420px;font-size:13px">${esc(String(r.comment||"").slice(0,400))}${String(r.comment||"").length>400?"…":""}</td>
    <td style="white-space:normal;max-width:240px;font-size:12.5px" class="${r.reply?"mut":""}">${r.reply?esc(String(r.reply).slice(0,160))+(r.reply.length>160?"…":""):'<span style="color:var(--bad);font-weight:600">No reply</span>'}</td>
    <td style="white-space:normal;max-width:170px">${r.opp_id?`<a href="#" data-act="svjob" data-id="${r.opp_id}">${esc(r.quote_number)}</a>${r.ticket_no?`<div class="mut sml">ticket ${esc(r.ticket_no)}</div>`:""}${r.sales_rep?`<div class="mut sml">Sold by ${esc(r.sales_rep)}</div>`:""}${r.people&&(r.people.foreman||r.people.driver)?`${r.people.foreman?`<div class="mut sml">Foreman: ${esc(r.people.foreman)}</div>`:""}${r.people.driver?`<div class="mut sml">Driver: ${esc(r.people.driver)}</div>`:""}${r.people.crew?`<div class="mut sml" title="${esc(r.people.crew)}">Crew: ${esc(String(r.people.crew).slice(0,60))}</div>`:""}`:r.crew_names?`<div class="mut sml" title="${esc(r.crew_names)}">Crew: ${esc(String(r.crew_names).slice(0,60))}</div>`:""}${r.people&&r.people.coordinator?`<div class="mut sml">Coordinator: ${esc(r.people.coordinator)}</div>`:""}${r.people&&r.people.spoke_with?`<div class="mut sml" title="${esc(r.people.spoke_with)}">Spoke with: ${esc(String(r.people.spoke_with).slice(0,70))}</div>`:""}${r.people&&r.people.manager?`<div class="mut sml">Manager: ${esc(r.people.manager)}</div>`:""}${r.people&&r.people.claims?`<div class="sml" style="color:var(--bad)">${r.people.claims} claim${r.people.claims>1?"s":""}${r.people.claims_paid?" · "+money(r.people.claims_paid)+" paid":""}</div>`:""}`:`<button class="btn sm" data-act="rvlink" data-id="${esc(r.id)}" title="Link this review to the job so it counts for the crew and the salesperson">Link job</button>`}</td>
    <td class="nw">${r.url?`<a class="btn sm" href="${esc(r.url)}" target="_blank" rel="noopener">Open</a> `:""}${r.platform==="google"?`<button class="btn sm ${r.reply?"":"pri"}" data-act="rvreply" data-id="${esc(r.id)}">${r.reply?"Edit reply":"Reply"}</button> `:!r.reply?`<button class="btn sm pri" data-act="rvdraft" data-id="${esc(r.id)}">Draft reply</button> `:r.reply_src==="manual"?`<button class="btn sm" data-act="rvdraft" data-id="${esc(r.id)}">Edit reply</button> `:""}${r.rating<=3?`<button class="btn sm" data-act="rvticket" data-id="${esc(r.id)}">Ticket</button>`:""}</td></tr>`).join("")||'<tr><td colspan="8" class="mut">No reviews match.</td></tr>'}
  </tbody></table></div>
  <p class="mut sml" style="margin-top:6px">Showing ${(d.feed||[]).length} newest. Reviews last pulled from Google, Yelp, BBB and Trustpilot ${d.synced?dtt(d.synced):"—"}. Google replies post straight from here; for Yelp, BBB and Trustpilot use Draft reply, post it on their site, then mark it posted.</p>`;
}
CHG.rvf=el=>{SV[el.dataset.f]=el.value;clearTimeout(CHG.rvf.t);CHG.rvf.t=setTimeout(route,el.dataset.f==="rvq"?300:0)};
CHG.weball=el=>{SV.weball=el.checked;route()};
CHG.rvpick=el=>{if(el.checked)SV.rvsel[el.dataset.id]=1;else delete SV.rvsel[el.dataset.id];const b=$('[data-act="rvsend"]');if(b)b.innerHTML=ic("sms")+"Text selected ("+Object.keys(SV.rvsel).length+")"};
ACT.rvall=()=>{SV.rvsel={};((SV.rvdata||{}).ask||[]).filter(a=>!a.reviewed&&a.phone&&!(a.review_request&&a.review_request.at)&&!a.open_ticket).forEach(a=>SV.rvsel[a.id]=1);route()};
ACT.rvsend=()=>{const ids=Object.keys(SV.rvsel);if(!ids.length)return toast("Tick the customers to text first",true);
  modal(`<h2>Text ${ids.length} review request${ids.length>1?"s":""}?</h2><p class="mut sml">Each customer gets this text with their own first name, from (619) 731-0745:</p><pre style="white-space:pre-wrap;background:var(--panel2);padding:10px;border-radius:6px;font-size:12.5px">${esc(reviewMsg("Maria"))}</pre>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="rvsendgo">Send ${ids.length} text${ids.length>1?"s":""}</button></div>`)};
ACT.rvsendgo=async el=>{const all=(SV.rvdata||{}).ask||[];const ids=Object.keys(SV.rvsel);el.disabled=true;let ok=0,bad=0;
  for(const id of ids){const a=all.find(x=>x.id===id);if(!a||!a.phone){bad++;continue}el.textContent=`Sending ${ok+bad+1} of ${ids.length}…`;
    try{await api("sms_send",{opp_id:id,body:reviewMsg(a.customer_name)});await svc("",{id,channel:"text"},"crm_review_mark");ok++}catch(e){console.error(e);bad++}}
  closeModal();SV.rvsel={};toast(`${ok} review request${ok===1?"":"s"} sent${bad?`, ${bad} failed`:""}`,bad>0);route()};
ACT.rvticket=el=>{const r=((SV.rvdata||{}).feed||[]).find(x=>String(x.id)===el.dataset.id);if(!r)return;
  openPanel(null,{name:`${r.reviewer_name||"Customer"} - ${pfName(r.platform)} ${Math.round(r.rating)}★ review`,ticket_type:"Review",priority:"High",customer_name:r.reviewer_name||"",job_no:r.quote_number||"",
    description:`${pfName(r.platform)} review (${r.location_name||""}) on ${dt(r.created_at)}, ${r.rating} stars:\n"${r.comment||""}"\n\nCall the customer, try to resolve it and ask them to update or remove the review.`})};
/* ---------- a ticket button on the job page: list this job's tickets ---------- */
window.svcNewTicketForJob=job=>openPanel(null,{job_no:job});

/* if the left menu is already drawn, add just this one link (other add-ons own the rest of the menu) */
function addRailLink(){const rail=$("#rail");if(!rail||rail.querySelector('a[data-r="service"]'))return;
  const a=document.createElement("a");a.href="#service";a.dataset.r="service";a.innerHTML=ic("flag")+"<span>Customer Service</span>";
  const d=rail.querySelector('a[data-r="dispatch"]');const after=d?(d.closest(".fold")||d):null;
  if(after&&after.parentElement===rail)after.after(a);else rail.appendChild(a);
  a.classList.toggle("on",(location.hash||"").slice(1)==="service");railBadge()}
function addTrainLink(){const rail=$("#rail");if(!rail||rail.querySelector('a[data-r="training"]'))return;
  const a=document.createElement("a");a.dataset.r="training";a.target="_blank";a.rel="noopener";a.title="Elite Furniture Moving Training Portal (opens in a new tab)";
  a.href=(typeof SET!=="undefined"&&SET.company&&SET.company.training_link)||"https://claude.ai/artifact/KCUBAWASJzgApyfwuDW1z2";a.innerHTML=ic("flag")+"<span>Training Portal</span>";rail.appendChild(a)}
let CNT=null,CNT_AT=0;
function railBadge(){const a=document.querySelector('#rail a[data-r="service"]');if(!a)return;const n=CNT?(CNT.overdue||0)+(CNT.stale_claims||0):0;let b=a.querySelector(".sv-cnt");
  if(!n){if(b)b.remove();return}if(!b){b=document.createElement("span");b.className="sv-cnt";a.appendChild(b)}
  b.textContent=n;b.title=`${CNT.overdue||0} ticket follow-ups overdue, ${CNT.stale_claims||0} claims waiting`}
async function loadCounts(force){if(typeof SESS==="undefined"||!SESS||MODE!=="rest")return;if(!force&&Date.now()-CNT_AT<240000)return;CNT_AT=Date.now();
  try{CNT=await restCall("crm_cs_counts",{p:{}},true);railBadge()}catch(_){}}
setInterval(loadCounts,60000);setTimeout(loadCounts,2500);
addRailLink();addTrainLink();
new MutationObserver(()=>{addRailLink();addTrainLink()}).observe(document.getElementById("root")||document.body,{childList:true});
if((location.hash||"").slice(1)==="service"&&$("#view"))route();
ACT.svclmclose=()=>closeModal();

/* ---------- Photos and documents on tickets and claims (private "crm-files" storage) ---------- */
const FILES={};
const isPic=f=>/\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name||f.path||"");
const csStg=(path,opt)=>fetch(CFG.url+"/storage/v1/"+path,{...opt,headers:{apikey:CFG.key,Authorization:"Bearer "+(SESS&&SESS.access_token),...(opt&&opt.headers||{})}});
function drawFiles(box,kind,id,files){if(!box)return;FILES[kind+id]=files;box.dataset.kind=kind;box.dataset.id=id;
  const part=box.dataset.part||"",L=files.map((f,i)=>[f,i]).filter(([f])=>part==="docs"?!isPic(f):part==="pics"?isPic(f):true),pics=files.filter(isPic).length;
  const inp=`<input type="file" multiple hidden data-chg="csupload" data-kind="${kind}" data-id="${id}" accept="${part==="docs"?".doc,.docx,.xls,.xlsx,.pdf,.txt,.csv":part==="pics"?"image/*,.heic":"image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.heic"}">`;
  const tile=([f,i])=>`<div style="position:relative;width:86px"><a href="#" data-act="csopen" data-p="${esc(f.path)}" title="${esc(f.name)}${f.item?" · "+esc(f.item):""}${f.by?" · added by "+esc(f.by):""}${f.at?" · "+dtt(f.at):""}" style="width:86px;height:86px;border:1px solid var(--line);border-radius:8px;overflow:hidden;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:4px;text-decoration:none">
      ${isPic(f)?`<img data-csthumb="${esc(f.path)}" alt="${esc(f.name)}" style="width:100%;height:100%;object-fit:cover">`:`${ic("doc")}<span class="sml clip" style="max-width:78px">${esc(f.name)}</span>`}</a>${f.item?`<div class="mut sml clip" title="${esc(f.item)}">${esc(f.item)}</div>`:""}
      <button class="btn sm" data-act="csdel" data-kind="${kind}" data-id="${id}" data-i="${i}" aria-label="Remove ${esc(f.name)}" style="position:absolute;top:2px;right:2px;padding:0 5px;min-height:0;line-height:18px">✕</button></div>`;
  box.innerHTML=part==="docs"?`<h3 style="margin:0">Claim Documents</h3><p class="mut sml" style="margin:0">.doc, .docx, .xls, .xlsx, .pdf, .txt, .csv</p><label class="sv-drop" data-csdrop="${kind}:${id}"><span>Drop documents here</span>${inp}</label>${L.length?`<div class="sv-tl">${L.map(tile).join("")}</div>`:""}<p class="mut sml" style="margin-top:6px">The customer's claim form, repair quotes, receipts. Up to 25 MB each, stored privately.</p>`
   :part==="pics"?`<div class="ch"><h3 style="margin:0">Claim Images</h3><span class="mut sml">${L.length||""}</span><span class="sp"></span></div><p class="mut sml" style="margin:0">.png, .jpeg, .jpg</p><label class="sv-drop" data-csdrop="${kind}:${id}"><span>Drop photos here</span>${inp}</label>${L.length?`<div class="sv-tl">${L.map(tile).join("")}</div>`:""}`
   :`<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b>Photos &amp; documents</b><span class="mut sml">${pics} photo${pics===1?"":"s"} · ${files.length-pics} document${files.length-pics===1?"":"s"}</span></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap">
    <label data-csdrop="${kind}:${id}" style="width:86px;height:86px;border:2px dashed var(--line);border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer;text-align:center;color:var(--muted)">${ic("plus")}<span class="sml">Add or drop files</span>
      ${inp}</label>
    ${L.map(tile).join("")}
  </div><p class="mut sml" style="margin-top:6px">Damage photos, the customer's claim form, repair quotes, receipts. Up to 25 MB each, stored privately.</p>`;
  csThumbs(box)}
async function csThumbs(box){const im=[...box.querySelectorAll("img[data-csthumb]")];if(!im.length||MODE!=="rest")return;
  try{const r=await csStg("object/sign/crm-files",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths:im.map(i=>i.dataset.csthumb)})});const j=await r.json();
    (j||[]).forEach(x=>{const el=im.find(i=>i.dataset.csthumb===x.path);if(el&&x.signedURL)el.src=CFG.url+"/storage/v1"+x.signedURL})}catch(e){console.warn(e)}}
async function csUpload(kind,id,list){
  if(!list.length)return; if(MODE!=="rest")return toast("Open the CRM from its web address to upload files",true);
  const added=[];setBusy(1);toast("Uploading "+list.length+" file"+(list.length>1?"s":"")+"…");
  try{await svc("list",{view:"active",limit:1}); /* refreshes the sign-in if it is about to expire */
    for(const f of list){if(f.size>26214400){toast(f.name+" is over 25 MB, skipped",true);continue}
      const safe=f.name.replace(/[^A-Za-z0-9._ -]/g,"_"),path="service/"+kind+"s/"+id+"/"+Date.now()+"-"+safe;
      const r=await csStg("object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":f.type||"application/octet-stream"},body:f});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("Upload failed: "+(j.message||r.status))}
      added.push({name:f.name,path,size:f.size,at:new Date().toISOString(),by:(BOOT.me&&BOOT.me.name)||""})}
    if(added.length){const all=[...(FILES[kind+id]||[]),...added];
      const res=await svc(null,{kind,id,files:all,log:added.length+" file"+(added.length>1?"s":"")+" added: "+added.map(a=>a.name).join(", ")},"crm_cs_files");
      FILES[kind+id]=res.files;toast(added.length+" uploaded");csRefresh(kind,id)}
  }catch(e){fail(e)}finally{setBusy(-1)}}
function csRefresh(kind,id){document.querySelectorAll(`.sv-files[data-kind="${kind}"][data-id="${id}"]`).forEach(box=>drawFiles(box,kind,id,FILES[kind+id]||[]));if(kind==="claim"&&CL&&CL.id===id)CL.files=FILES[kind+id]}
CHG.csupload=el=>csUpload(el.dataset.kind,el.dataset.id,[...el.files]);
ACT.csopen=async el=>{const w=window.open("","_blank");try{const r=await csStg("object/sign/crm-files/"+el.dataset.p.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});const j=await r.json();if(!j.signedURL)throw new Error(j.message||"Couldn't open the file");w.location.href=CFG.url+"/storage/v1"+j.signedURL}catch(e){if(w)w.close();fail(e)}};
let CSD=null;
ACT.csdel=el=>{const k=el.dataset.kind,id=el.dataset.id,f=(FILES[k+id]||[])[+el.dataset.i];if(!f)return;CSD={k,id,path:f.path,name:f.name};
  modal(`<h2>Remove this file?</h2><p style="overflow-wrap:anywhere">${esc(f.name)}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Keep it</button><button class="btn bad" data-act="csdelgo">Remove</button></div>`)};
ACT.csdelgo=async el=>{const {k,id,path,name}=CSD,list=(FILES[k+id]||[]).filter(f=>f.path!==path);el.disabled=true;
  try{const res=await svc(null,{kind:k,id,files:list,log:"File removed: "+name},"crm_cs_files");FILES[k+id]=res.files;closeModal();csRefresh(k,id);toast("File removed")}catch(e){el.disabled=false;fail(e)}};
document.addEventListener("dragover",e=>{if(e.target.closest&&e.target.closest("[data-csdrop]"))e.preventDefault()});
document.addEventListener("drop",e=>{const z=e.target.closest&&e.target.closest("[data-csdrop]");if(!z)return;e.preventDefault();const [k,id]=z.dataset.csdrop.split(":");csUpload(k,id,[...e.dataTransfer.files])});

/* ---------- Customer links: online claim form (photos) and settlement agreement (e-sign), on claim.html ---------- */
const claimUrl=tok=>location.origin+location.pathname.replace(/[^/]*$/,"")+"claim.html?t="+tok;
async function drawLinks(id){const box=$("#cl_links");if(!box)return;
  try{const L=await svc(null,{claim_id:id},"crm_claim_links_for");
    box.innerHTML=`<h3>Claim form &amp; agreement links</h3>${L.length?`<table class="tight"><thead><tr><th>Link</th><th>Sent</th><th>Opened</th><th>Done</th><th>Signed as</th><th class="r">Amount</th><th></th></tr></thead><tbody>${L.map(l=>`<tr><td>${l.kind==="release"?"Settlement agreement":"Claim form"}</td><td>${dtt(l.created_at)}${l.created_by?" · "+esc(l.created_by):""}</td><td>${l.opened_at?dtt(l.opened_at):"—"}</td>
      <td>${l.used_at?`<b style="color:var(--accent)">${l.kind==="release"?"Signed":"Sent"} ${dtt(l.used_at)}</b>`:(new Date(l.expires_at)<new Date()?'<span class="mut">Expired</span>':'<span class="mut">Waiting</span>')}</td><td>${esc(l.signed_name||"")}</td><td class="r">${l.amount?money(l.amount):""}</td>
      <td><a href="${esc(claimUrl(l.token))}" target="_blank" rel="noopener">View</a></td></tr>`).join("")}</tbody></table>`:'<p class="mut sml">No links sent yet. Use "Send claim form" or "Send agreement to sign" at the top.</p>'}`}catch(e){box.innerHTML='<p class="mut sml">Could not load links.</p>'}}
ACT.cllink=async el=>{const kind=el.dataset.kind, job=el.dataset.job, onClaim=!job&&CL;
  if(kind==="release"&&onClaim){const amt=$("#cp_off").value||$("#cp_paid").value;
    if(!amt&&!confirmNoAmt())return;}
  try{const p=onClaim?{claim_id:CL.id,kind}:{job_no:job,kind};
    if(kind==="release")p.data={amount:$("#cp_off").value||$("#cp_paid").value||"",settlement_type:$("#cp_set").value||""};
    if(onClaim&&!await clFlush())return;
    const r=await svc(null,p,"crm_claim_link_make"), url=claimUrl(r.token), fn=r.first_name||"there";
    const body=kind==="release"?`Hi ${fn}, this is Elite Furniture Moving. Your settlement agreement is ready. Please review and sign it here: ${url}`
      :`Hi ${fn}, this is Elite Furniture Moving. We're sorry something went wrong with your move. Please tell us what happened and add photos here: ${url}`;
    modal(`<h2>${kind==="release"?"Send the settlement agreement":"Send the claim form"}</h2>
      <label>Text to ${esc(r.customer_name||"customer")}${r.phone?" · "+esc(r.phone):""}<textarea id="cl_sms" style="min-height:110px">${esc(body)}</textarea></label>
      <p class="sml" style="margin-top:6px">Link: <a href="${esc(url)}" target="_blank" rel="noopener">${esc(url)}</a> <a href="#" data-act="clcopy" data-u="${esc(url)}">Copy</a></p>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="svclmclose">Close</button>
      ${r.phone&&r.opp_id?`<button class="btn pri" data-act="clsms" data-o="${r.opp_id}">Send text from (619) 731-0745</button>`:'<span class="mut sml">No phone on the job: copy the link and email it.</span>'}</div>`);
    drawLinks(onClaim?CL.id:null)}catch(e){fail(e)}};
function confirmNoAmt(){toast("Enter the amount offered in Settlement first",true);return false}
ACT.clcopy=async el=>{try{await navigator.clipboard.writeText(el.dataset.u);toast("Link copied")}catch(_){toast("Copy failed - select the link and copy it",true)}};
ACT.clsms=async el=>{el.disabled=true;try{await api("sms_send",{opp_id:el.dataset.o,body:$("#cl_sms").value});closeModal();toast("Text sent")}catch(e){el.disabled=false;fail(e)}};

/* ---------- reply to a Google review from the CRM (posts the owner reply on Google through Make) ---------- */
const replyDraft=r=>{const f=String(r.reviewer_name||"").trim().split(/\s+/)[0]||"there";
  /* the reply written in Settings, Reply Settings, for this many stars */
  const rs=SET["smx:smart-reputation/reply-settings"]||{},own=rs.on&&(rs.rules||{})[Math.round(r.rating)];
  if(own)return own.replace(/@CustomerFirstName/g,f).replace(/@CompanyName/g,(SET.company||{}).name||"Elite Furniture Moving");
  return r.rating>=4?`Thank you so much, ${f}! We're glad your move went well and we appreciate you choosing Elite Furniture Moving. We'll pass your kind words on to the crew.`
   :`Hi ${f}, we're sorry your move didn't go the way it should have. This isn't the experience we want for any customer. Please call us at (619) 731-0745 so we can look into it and make it right. - Elite Furniture Moving`};
ACT.rvreply=el=>{const r=((SV.rvdata||{}).feed||[]).find(x=>String(x.id)===el.dataset.id);if(!r)return;
  modal(`<h2>${r.reply?"Edit the reply":"Reply"} on Google</h2><p class="sml" style="margin:4px 0">${stars(Math.round(r.rating))} <b>${esc(r.reviewer_name||"")}</b> · ${esc(r.location_name||"")} · ${dt(r.created_at)}</p>
   <div class="sml" style="max-height:140px;overflow:auto;background:var(--bg,rgba(0,0,0,.04));padding:8px 10px;border-radius:6px;white-space:pre-wrap">${esc(r.comment||"(no text)")}</div>
   <label style="display:block;margin-top:10px">Your reply (posted publicly on Google as Elite Furniture Moving)<textarea id="rv_txt" style="min-height:130px;width:100%">${esc(r.reply||replyDraft(r))}</textarea></label>
   <p class="mut sml">Don't put the customer's phone, address or the job price in a public reply.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px">${r.reply?`<button class="btn bad" data-act="rvreplydel" data-id="${esc(r.id)}" style="margin-right:auto">Remove reply</button>`:""}<button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="rvreplygo" data-id="${esc(r.id)}">Post on Google</button></div>`)};
async function rvPost(el,del){const id=el.dataset.id;el.disabled=true;el.textContent=del?"Removing…":"Posting…";
  try{const x=await restCall("crm_review_reply",{p:del?{id,delete:true}:{id,text:$("#rv_txt").value}},true);
    const r=((SV.rvdata||{}).feed||[]).find(z=>String(z.id)===id);if(r)r.reply=x.reply;closeModal();toast(del?"Reply removed from Google":"Reply posted on Google");route()}
  catch(e){el.disabled=false;el.textContent=del?"Remove reply":"Post on Google";fail(e)}}
const rvFind=id=>((SV.rvdata||{}).feed||[]).find(x=>String(x.id)===id);
ACT.rvdraft=el=>{const r=rvFind(el.dataset.id);if(!r)return;const site=pfName(r.platform), u=PF_REPLY[r.platform]||r.url||"";
  modal(`<h2>Reply on ${esc(site)}</h2><p class="sml" style="margin:4px 0">${stars(Math.round(r.rating))} <b>${esc(r.reviewer_name||"")}</b> · ${dt(r.created_at)}</p>
   <div class="sml" style="max-height:140px;overflow:auto;background:var(--bg,rgba(0,0,0,.04));padding:8px 10px;border-radius:6px;white-space:pre-wrap">${esc(r.comment||"(no text)")}</div>
   <label style="display:block;margin-top:10px">Reply to post on ${esc(site)}<textarea id="rv_txt" style="min-height:130px;width:100%">${esc(r.reply||replyDraft(r))}</textarea></label>
   <p class="mut sml">${esc(site)} does not let the CRM post replies. Copy this, post it on ${esc(site)}, then press "I posted it" so the review leaves the unanswered list. Don't put the customer's phone, address or the job price in a public reply.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap">${r.reply_src==="manual"?`<button class="btn bad" data-act="rvdraftundo" data-id="${esc(r.id)}" style="margin-right:auto">Mark as not answered</button>`:""}<button class="btn" data-act="svclmclose">Cancel</button><button class="btn" data-act="rvdraftcopy">Copy</button>${u?`<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Open ${esc(site)}</a>`:""}<button class="btn pri" data-act="rvdraftdone" data-id="${esc(r.id)}">I posted it</button></div>`)};
ACT.rvdraftcopy=async()=>{try{await navigator.clipboard.writeText($("#rv_txt").value);toast("Reply copied")}catch(_){$("#rv_txt").select();toast("Copy failed - select the text and copy it",true)}};
ACT.rvdraftdone=async el=>{el.disabled=true;try{await restCall("crm_review_set",{p:{id:el.dataset.id,action:"replied",text:$("#rv_txt").value}},true);closeModal();toast("Marked as answered");route()}catch(e){el.disabled=false;fail(e)}};
ACT.rvdraftundo=async el=>{el.disabled=true;try{await restCall("crm_review_set",{p:{id:el.dataset.id,action:"unreplied"}},true);closeModal();toast("Back on the unanswered list");route()}catch(e){el.disabled=false;fail(e)}};
ACT.rvlink=el=>{const r=rvFind(el.dataset.id);if(!r)return;
  modal(`<h2>Link this review to a job</h2><p class="sml" style="margin:4px 0">${stars(Math.round(r.rating))} <b>${esc(r.reviewer_name||"")}</b> · ${esc(pfName(r.platform))} · ${dt(r.created_at)}</p>
   <div class="sml" style="max-height:110px;overflow:auto;background:var(--bg,rgba(0,0,0,.04));padding:8px 10px;border-radius:6px;white-space:pre-wrap">${esc(String(r.comment||"(no text)").slice(0,600))}</div>
   <label style="display:block;margin-top:10px">Job # <input id="rv_job" inputmode="numeric" placeholder="e.g. 12345" data-enter="rvlinkgo" data-id="${esc(r.id)}" style="width:160px"></label>
   <p class="mut sml">Once linked, the review counts for the crew paid on that job and for the salesperson who sold it, and any ticket for this review moves to that job.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="rvlinkgo" data-id="${esc(r.id)}">Link</button></div>`);setTimeout(()=>{const j=$("#rv_job");if(j)j.focus()},50)};
ACT.rvlinkgo=async el=>{const job=$("#rv_job").value.trim();if(!job)return toast("Type the job #",true);
  try{const x=await restCall("crm_review_set",{p:{id:el.dataset.id,action:"link",job}},true);closeModal();toast(`Linked to job ${x.job}${x.customer?" · "+x.customer:""}${x.sales_rep?" · sold by "+x.sales_rep:""}`);route()}catch(e){fail(e)}};
ACT.rvreplygo=el=>rvPost(el,false);
ACT.rvreplydel=el=>rvPost(el,true);

/* =====================================================================
   Dec 22, 2026 additions (Customer Service thread):
   1 claim payout calculator, 2 photos from the job on the claim, 3 message templates,
   4 review request after a happy QC call, 5 weekly Customer Service scorecard
   ===================================================================== */
const COMPANY_PHONE="(619) 731-0745";
const firstName=n=>String(n||"").trim().split(/\s+/)[0]||"there";
const cleanMover=n=>String(n||"").replace(/\s+(helper|driver|foreman)\b.*$/i,"").trim();

/* ---- 1. payout calculator ---- */
let INVCAT=null;
async function invCat(){if(INVCAT)return INVCAT;try{const r=await fetch("inv-catalog.json");const j=await r.json();INVCAT=(j.items||[]).map(i=>({n:String(i.n||"").toLowerCase(),v:Number(i.v)||0,w:Number(i.w)||0}))}catch(_){INVCAT=[]}return INVCAT}
function guessWeight(name){const n=String(name||"").toLowerCase().trim();if(!n||!INVCAT||!INVCAT.length)return 0;
  let best=INVCAT.find(i=>i.n===n)||INVCAT.find(i=>n.includes(i.n)&&i.n.length>3)||INVCAT.find(i=>i.n.includes(n)&&n.length>3);
  if(!best)return 0;return best.w||Math.round(best.v*7)}
function calcWire(){["cp_val","cp_ded","cp_req"].forEach(id=>{const e=$("#"+id);if(e&&!e.dataset.cw){e.dataset.cw=1;e.addEventListener("input",drawCalc);e.addEventListener("change",drawCalc)}});invCat().then(drawCalc)}
function drawCalc(){
  const box=$("#cl_calc");if(!box||!CL)return;
  const L=CL.item_list||[],n=v=>Number(v)||0,cov=($("#cp_val")||{}).value||CL.valuation||"$0.60 per lb",ded=n(($("#cp_ded")||{}).value);
  const asked=n(($("#cp_req")||{}).value)||L.reduce((a,i)=>a+n(i.amount),0);
  const full=/full value/i.test(cov),rel=/released/i.test(cov);
  let owe=0,missingW=0,missingA=0;
  const rows=L.map((it,i)=>{const q=n(it.qty)||1,w=n(it.weight),amt=n(it.amount),lim=w*0.6*q,g=w?0:guessWeight(it.item);
    let o;if(rel)o=0;else if(full)o=amt;else o=w?Math.min(amt||lim,lim):0;
    if(!w&&!full&&!rel)missingW++;if(!amt)missingA++;owe+=o;
    return `<tr><td>${esc(it.item||"(no name)")}${q>1?" × "+q:""}</td><td class="r">${amt?money(amt):'<span class="mut">—</span>'}</td>
      <td class="r">${w?w+" lbs":g?`<button class="btn sm" data-act="clgw" data-i="${i}" data-w="${g}" title="From the inventory size of a ${esc(it.item)} (cu ft × 7 lbs)">use ≈${g} lbs</button>`:'<span class="mut">add weight</span>'}</td>
      <td class="r">${full||rel?'<span class="mut">—</span>':w?money(lim):"—"}</td><td class="r"><b>${money(o)}</b></td></tr>`}).join("");
  if(full)owe=Math.min(25000,Math.max(0,owe-ded));
  const sug=Math.round(Math.min(owe,asked||owe)*100)/100;
  const why=rel?"Released value (customer signed the waiver): the company owes nothing by contract. Anything paid is goodwill.":
    full?`Full Value Protection: repair or replace value of each item${ded?`, minus the ${money(ded)} deductible`:""}. Check the declared value on the contract; the total can't be more than that.`:
    "60 cents per pound per article: weight × $0.60 for each item, never more than the customer asks.";
  const VI=CL.valinfo||{},bought=VI.price>0&&!full;
  box.innerHTML=`<div class="ch"><h3 style="margin:0">Payout calculator</h3><span class="mut sml">${esc(cov)}</span></div>
    ${bought?`<div class="sv-chip bad" style="display:block;margin:6px 0">This customer bought Valuation Protection on the estimate (${money(VI.price)}): up to $25,000, $500 deductible. <button class="btn sm" data-act="clvalfull">Use Full Value Protection</button></div>`:""}
    ${L.length?`<div class="tw" style="box-shadow:none"><table class="tight"><thead><tr><th>Item</th><th class="r">Customer asks</th><th class="r">Weight</th><th class="r">$0.60/lb limit</th><th class="r">We owe</th></tr></thead><tbody>${rows}</tbody></table></div>`
      :'<p class="mut sml">Add the damaged items above (name, claim amount, weight) and the calculator works out what you owe.</p>'}
    <div style="display:flex;flex-wrap:wrap;gap:18px;align-items:flex-end;margin-top:10px">
      <div><div class="mut sml">Customer asks</div><b style="font-size:18px">${money(asked)}</b></div>
      <div><div class="mut sml">Coverage says we owe</div><b style="font-size:18px">${money(owe)}</b></div>
      <div><div class="mut sml">Suggested offer</div><b style="font-size:20px;color:var(--accent)">${money(sug)}</b></div>
      ${asked>sug?`<div><div class="mut sml">Difference</div><b style="font-size:18px;color:var(--bad)">${money(asked-sug)}</b></div>`:""}
      <span style="flex:1"></span>
      <button class="btn sm" data-act="clcalcoff" data-v="${sug}">Put in Amount offered</button>
      <button class="btn sm pri" data-act="clcalcap" data-v="${sug}" data-o="${owe}" data-a="${asked}">Use for approval</button></div>
    <p class="mut sml" style="margin-top:8px">${why}${missingW?` ${missingW} item${missingW>1?"s have":" has"} no weight yet, so ${missingW>1?"they count":"it counts"} as $0 until you add it.`:""}${missingA?` ${missingA} item${missingA>1?"s have":" has"} no claim amount.`:""}</p>`;
}
ACT.clvalfull=()=>{const v=$("#cp_val"),d=$("#cp_ded");if(d&&!d.value)clSet("cp_ded","500");if(v)clSet("cp_val","Full Value Protection");drawCalc();toast("Coverage set")};
ACT.clgw=el=>{const it=CL.item_list[+el.dataset.i];if(!it)return;el.disabled=true;clItemPut(+el.dataset.i,{...it,weight:Number(el.dataset.w)}).then(()=>toast("Weight filled in")).catch(e=>{el.disabled=false;fail(e)})};
ACT.clcalcoff=el=>{const o=$("#cp_off");if(o){clSet("cp_off",el.dataset.v);o.scrollIntoView({block:"center"});toast("Amount offered set to "+money(el.dataset.v))}};
ACT.clcalcap=el=>{const a=$("#ap_amt"),nt=$("#ap_note");if(!a)return toast("This claim already has an approval answer",true);
  a.value=el.dataset.v;if(nt&&!nt.value)nt.value=`Calculator: customer asks ${money(el.dataset.a)}, coverage (${($("#cp_val")||{}).value||""}) owes ${money(el.dataset.o)}.`;a.scrollIntoView({block:"center"});a.focus();toast("Filled in. Press Ask for approval")};

/* ---- 2. photos from the job ---- */
async function drawJobPics(id){
  const box=$("#cl_jobpics");if(!box)return;
  let d;try{d=MODE==="rest"?await restCall("crm_claim_photos",{p:{id}},true):{items:[]}}catch(e){box.innerHTML=`<h3>Photos from this job</h3><p class="mut sml">${esc(friendly(e))}</p>`;return}
  const items=d.items||[];CL.pics=items;CL.valinfo={name:d.valuation,price:Number(d.val_price)||0};drawCalc();
  const groups={};items.forEach((x,i)=>{(groups[x.grp]=groups[x.grp]||[]).push([x,i])});
  const names=Object.keys(groups).sort();
  box.innerHTML=`<div class="ch"><h3 style="margin:0">Photos from this job</h3><span class="mut sml">${items.length} photo${items.length===1?"":"s"} from Smart Moving, the job page and the movers' Crew App${d.move_date?" · moved "+sdate(d.move_date):""}</span></div>
    ${items.length?names.map(g=>`<div style="margin-top:10px"><b class="sml">${esc(g.replace(/^\d\s/,""))}</b> <span class="mut sml">(${groups[g].length})</span>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${groups[g].map(([x,i])=>`<a href="#" data-act="cljp" data-i="${i}" title="${esc(x.name)}${x.by?" · "+esc(x.by):""}${x.at?" · "+esc(dtt(x.at)):""}" style="width:84px;height:84px;border:1px solid var(--line);border-radius:8px;overflow:hidden;display:block;background:#0003">
        ${x.thumb||x.url?`<img src="${esc(x.thumb||x.url)}" loading="lazy" alt="" style="width:100%;height:100%;object-fit:cover">`:`<img data-cljp="${esc(x.path)}" alt="" style="width:100%;height:100%;object-fit:cover">`}</a>`).join("")}</div></div>`).join("")
      :'<p class="mut sml" style="margin-top:6px">No photos found for this job. Ask the movers to upload truck and job pictures in the Crew App, they show here on every claim.</p>'}
    <p class="mut sml" style="margin-top:8px">Compare these with the customer's pictures above before you call: damage that is already in the "before" photos is not from the move.</p>`;
  const im=[...box.querySelectorAll("img[data-cljp]")];if(!im.length||MODE!=="rest")return;
  try{const r=await csStg("object/sign/crm-files",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths:im.map(i=>i.dataset.cljp)})});const j=await r.json();
    (j||[]).forEach(x=>{if(x.signedURL)im.filter(i=>i.dataset.cljp===x.path).forEach(i=>{i.src=CFG.url+"/storage/v1"+x.signedURL})})}catch(e){console.warn(e)}
}
ACT.cljp=async el=>{const x=(CL.pics||[])[+el.dataset.i];if(!x)return;
  if(x.url)return window.open(x.url,"_blank","noopener");
  const w=window.open("","_blank");try{const r=await csStg("object/sign/"+(x.bucket||"crm-files")+"/"+x.path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});const j=await r.json();if(!j.signedURL)throw new Error(j.message||"Couldn't open the photo");w.location.href=CFG.url+"/storage/v1"+j.signedURL}catch(e){if(w)w.close();fail(e)}};

/* ---- 3. message templates ---- */
const TPL=[
 ["Claim received","Claim received - job #{job}","Hi {first}, this is {rep} with Elite Furniture Moving. We received your claim for job #{job} and we're working on it. We'll get back to you within 1 business day. Questions? Call or text {phone}."],
 ["We need pictures","Pictures for your claim - job #{job}","Hi {first}, this is {rep} with Elite Furniture Moving. To review your claim for job #{job}, please send us clear pictures of each damaged item: the whole item and a close-up of the damage. A repair quote helps too, if you have one. You can reply to this message with the pictures."],
 ["Call back time","Your claim - job #{job}","Hi {first}, this is {rep} with Elite Furniture Moving. I will call you on [day and time] about your claim for job #{job}. If another time works better, just reply here."],
 ["Settlement offer","Settlement offer - job #{job}","Hi {first}, this is {rep} with Elite Furniture Moving. We reviewed your claim for job #{job}. We can offer {amount} to settle it. If you agree, we'll send a short release to sign and pay you right after it is signed."],
 ["Release to sign","Please sign the release - job #{job}","Hi {first}, thank you for accepting our offer. Please sign the settlement release with the link we sent you. Once it's signed, we'll send your payment of {amount}."],
 ["Payment sent","Your claim payment - job #{job}","Hi {first}, your claim payment of {amount} for job #{job} was sent today. Thank you for your patience, and sorry again for the trouble."],
 ["Claim denied","Your claim - job #{job}","Hi {first}, this is {rep} with Elite Furniture Moving. We reviewed your claim for job #{job}, including the photos and the job records. We're not able to approve it because [reason]. If you have more information, reply here and we'll look at it again."],
 ["Sorry, let's fix it","Your move with Elite Furniture Moving","Hi {first}, this is {rep} with Elite Furniture Moving. I'm sorry your move wasn't what you expected. I'd like to make it right. When is a good time to talk? You can also reach me at {phone}."]
];
let TS=null;
ACT.cstpl=el=>{
  let ctx;
  if(el.dataset.src==="claim"){if(!CL)return;const o=CL.opp||{};ctx={opp:o.id,name:CL.customer_name||o.customer_name,email:o.email,job:o.quote_number||CL.job_no,claim:CL.claim_no,amount:($("#cp_off")||{}).value||CL.amount_offered}}
  else{const b=SV.t;if(!b||!b.ticket)return;const t=b.ticket,o=b.opp||{};ctx={opp:t.opp_id,name:t.customer_name||o.customer_name,email:t.customer_email||o.email,job:t.job_no||o.quote_number,claim:b.claim&&b.claim.claim_no,amount:b.claim&&b.claim.amount_offered}}
  if(!ctx.opp)return toast("This ticket isn't linked to a job, so there is no customer phone or email to send to",true);
  TS={ctx,i:0,ch:"text"};tplModal()};
function fillTpl(s){const c=TS.ctx;return s.replace(/\{first\}/g,firstName(c.name)).replace(/\{job\}/g,c.job||"").replace(/\{claim\}/g,c.claim||"").replace(/\{amount\}/g,c.amount?money(c.amount):"[amount]")
  .replace(/\{rep\}/g,(BOOT.me&&BOOT.me.name&&firstName(BOOT.me.name))||"Customer Service").replace(/\{phone\}/g,COMPANY_PHONE)}
function tplModal(){const t=TPL[TS.i];
  modal(`<h2>Message templates</h2><p class="mut sml" style="margin:0 0 8px">${esc(TS.ctx.name||"")} · job #${esc(TS.ctx.job||"")}. Change anything before sending. It is saved on the lead's activity.</p>
   <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px">${TPL.map((x,i)=>`<button class="btn sm ${i===TS.i?"pri":""}" data-act="cstplpick" data-i="${i}">${esc(x[0])}</button>`).join("")}</div>
   <div class="subtabs" style="margin-bottom:8px"><button class="${TS.ch==="text"?"on":""}" data-act="cstplch" data-c="text">Text</button><button class="${TS.ch==="email"?"on":""}" data-act="cstplch" data-c="email">Email${TS.ctx.email?"":" (no email)"}</button></div>
   ${TS.ch==="email"?`<label>To<input id="tp_to" value="${esc(TS.ctx.email||"")}"></label><label>Subject<input id="tp_subj" value="${esc(fillTpl(t[1]))}"></label>`:""}
   <label>Message<textarea id="tp_body" style="min-height:140px;width:100%">${esc(fillTpl(t[2]))}</textarea></label>
   <p class="mut sml">Fill in anything in [brackets] before sending. ${TS.ch==="text"?"Sent from "+COMPANY_PHONE+".":"Sent from info@elitefurnituremoving.com."}</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn" data-act="cstplcopy">Copy</button><button class="btn pri" data-act="cstplsend">Send ${TS.ch==="text"?"text":"email"}</button></div>`)}
ACT.cstplpick=el=>{TS.i=+el.dataset.i;tplModal()};
ACT.cstplch=el=>{TS.ch=el.dataset.c;tplModal()};
ACT.cstplcopy=async()=>{try{await navigator.clipboard.writeText($("#tp_body").value);toast("Copied")}catch(_){toast("Couldn't copy",true)}};
ACT.cstplsend=async el=>{const body=$("#tp_body").value.trim();if(!body)return toast("The message is empty",true);
  if(/\[[^\]]+\]/.test(body))return toast("Fill in the part in [brackets] first",true);
  el.disabled=true;
  try{if(TS.ch==="text")await api("sms_send",{opp_id:TS.ctx.opp,body});
      else{const to=$("#tp_to").value.trim();if(!to)throw new Error("Add the customer's email");await api("mail_send",{opp_id:TS.ctx.opp,mail_to:to,cc:"",subject:$("#tp_subj").value.trim(),body})}
      closeModal();toast(TS.ch==="text"?"Text sent":"Email sent")}catch(e){el.disabled=false;fail(e)}};

/* ---- 4. review request after a happy QC call ---- */
function happy(r){return r.result==="Reached"&&r.q1===5&&r.q2===5&&r.q3===5}
let RV=null;
ACT.csrev=async el=>{const r=((SV.qc||{}).rows||[]).find(x=>x.id===el.dataset.id);if(!r)return;
  let L={};try{L=await restCall("crm_cs_review",{p:{action:"links"}},true)}catch(e){return fail(e)}
  const movers=[...new Set(String(r.crew||"").split(",").map(cleanMover).map(firstName).filter(x=>x&&x!=="there"))];
  RV={r,L,site:"google",movers};revModal()};
function revText(){const {r,L,site,movers}=RV;const link=L[site]||"";
  return `Hi ${firstName(r.customer_name)}, thank you for choosing Elite Furniture Moving! We're glad your move went well. Would you take a minute to leave us a review? It really helps our small team${movers.length?`, and please mention ${movers.length>1?movers.slice(0,-1).join(", ")+" and "+movers[movers.length-1]:movers[0]} by name`:""}: ${link}`}
function revModal(){const {r,L,site}=RV;const adm=BOOT.me&&BOOT.me.role==="admin";
  modal(`<h2>Ask for a review</h2><p class="mut sml" style="margin:0 0 8px">${esc(r.customer_name||"")} gave the move 5 / 5 / 5 on the QC call. Text the review link while they're happy.</p>
   <div class="subtabs" style="margin-bottom:8px">${[["google","Google"],["yelp","Yelp"]].map(([k,l])=>`<button class="${site===k?"on":""}" data-act="csrevsite" data-s="${k}">${l}</button>`).join("")}</div>
   <label>Text<textarea id="rv_body" style="min-height:120px;width:100%">${esc(revText())}</textarea></label>
   <p class="mut sml">${site==="yelp"?"A 5-star Yelp review that names a mover gives that mover +30 bonus points (add them on the Crew App page). ":""}Sent from ${COMPANY_PHONE} and saved on the lead's activity.</p>
   ${adm?`<details style="margin-top:6px"><summary class="sml">Change the review links</summary><label>Google<input id="rv_lg" value="${esc(L.google||"")}"></label><label>Yelp<input id="rv_ly" value="${esc(L.yelp||"")}"></label><button class="btn sm" data-act="csrevlinks" style="margin-top:6px">Save links</button></details>`:""}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="svclmclose">Cancel</button><button class="btn pri" data-act="csrevsend">Send text</button></div>`)}
ACT.csrevsite=el=>{RV.site=el.dataset.s;revModal()};
ACT.csrevlinks=async()=>{try{RV.L=await restCall("crm_cs_review",{p:{action:"links_save",links:{google:$("#rv_lg").value.trim(),yelp:$("#rv_ly").value.trim()}}},true);SET.cs_review_links=RV.L;toast("Review links saved");revModal()}catch(e){fail(e)}};
ACT.csrevsend=async el=>{const body=$("#rv_body").value.trim();if(!body)return;el.disabled=true;
  try{await api("sms_send",{opp_id:RV.r.id,body});await restCall("crm_cs_review",{p:{action:"asked",opp_id:RV.r.id}},true);closeModal();toast("Review link texted");route()}catch(e){el.disabled=false;fail(e)}};

/* ---- 5. weekly scorecard on the Tickets tab ---- */
async function drawScore(box){
  box.dataset.on=1;let d;try{d=await restCall("crm_cs_scorecard",{p:{}},true)}catch(e){box.innerHTML="";return}
  const A=d.this||{},B=d.last||{};
  const cell=(l,k,fmt,goodUp,sub)=>{const a=A[k],b=B[k];const na=a==null?null:Number(a),nb=b==null?null:Number(b);
    let arr="";if(na!=null&&nb!=null&&na!==nb){const up=na>nb,good=goodUp==null?null:(up===goodUp);arr=`<span style="color:${good==null?"inherit":good?"var(--accent)":"var(--bad)"}">${up?"▲":"▼"}</span>`}
    return `<div class="card stat" style="min-width:120px"><span class="l">${l}</span><b>${na==null?"—":fmt(na)} ${arr}</b><span class="mut sml">last week ${nb==null?"—":fmt(nb)}${sub?" · "+sub:""}</span></div>`};
  const i=v=>String(Math.round(v)),st=v=>v.toFixed(1)+"★",h=v=>v+" h";
  box.innerHTML=`<div class="ch" style="margin:4px 0 6px"><b>This week</b><span class="mut sml">Mon ${sdate(A.from)} to today, compared with last week · ${d.open_now} tickets and ${d.claims_open} claims open now</span></div>
   <div class="cards" style="margin-bottom:12px">${cell("Tickets opened","opened",i,false)}${cell("Tickets closed","closed",i,true)}${cell("Claims opened","claims_opened",i,false)}
    ${cell("Claim answer time","ack_hours",h,false,"to acknowledge")}${cell("Claims paid","claims_paid",v=>money0(v),false)}
    ${cell("New reviews","reviews",i,true)}${cell("Review stars","stars",st,true)}${cell("Bad reviews","bad_reviews",i,false,"3★ or less")}
    ${cell("QC calls","qc_calls",i,true)}${cell("QC score","qc_avg",v=>v.toFixed(2),true)}${cell("Review links sent","review_asks",i,true)}</div>`}
new MutationObserver(()=>{const b=document.getElementById("cs_score");if(b&&!b.dataset.on)drawScore(b)}).observe(document.getElementById("view")||document.body,{childList:true,subtree:true});

})();
