/* ============ Tasks page laid out like Smart Moving's Tasks: 4 count tiles, filter bar, Board / List switch, + Add Task.
   Same data as before (api "tasks", crm_activities kind=task). Board columns go by due date (Overdue, Today, This week, Later),
   because CRM tasks have no Started state. Completed tasks stay on the Completed tab. Display only, nothing is sent. ============ */
(function(){
if(typeof VIEWS==="undefined")return;
const TK=(window.TK_ST=window.TK_ST||{view:localStorage.getItem("tk_view")||"board",type:"",who:"",due:"",q:""});
const st=document.createElement("style");
st.textContent=`.tk-tiles{display:grid;grid-template-columns:repeat(4,1fr);gap:14px;margin-bottom:14px}.tk-tile{background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);padding:12px 16px;cursor:pointer}.tk-tile:hover{background:var(--panel2)}
.tk-tile .l{font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--muted)}.tk-tile b{display:block;font-size:24px;font-weight:500;margin-top:4px}.tk-tile.bad b{color:#e0413a}.tk-tile.on{outline:2px solid #2d6cc0}
.tk-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:12px}.tk-bar select{width:auto!important;flex:0 0 auto;border:0;background:none;color:#2d6cc0;font-size:13px;padding:4px 2px;cursor:pointer}.tk-bar .sp{flex:1}.tk-bar input[type=search]{max-width:220px}
.tk-sw{display:inline-flex;border:1px solid var(--line);border-radius:4px;overflow:hidden}.tk-sw button{border:0;background:var(--panel);color:var(--muted);padding:5px 10px;cursor:pointer;font-size:12px}.tk-sw button.on{background:#2d6cc0;color:#fff}
.tk-board{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}.tk-col h3{display:flex;align-items:center;gap:8px;font-size:15px;font-weight:500;margin:0 0 8px;padding-bottom:8px;border-bottom:2px solid var(--line)}.tk-col h3 i{font-style:normal;font-size:11px;background:#2d6cc0;color:#fff;border-radius:3px;padding:0 6px}
.tk-col.bad h3 i{background:#e0413a}.tk-card{background:var(--panel);border:1px solid var(--line);border-left:3px solid #2d6cc0;border-radius:4px;padding:9px 10px;margin-bottom:8px;cursor:pointer;font-size:12.5px}.tk-card:hover{box-shadow:var(--shadow)}.tk-col.bad .tk-card{border-left-color:#e0413a}
.tk-card .t{font-weight:600;font-size:13px;margin-bottom:3px}.tk-card .m{color:var(--muted);display:flex;justify-content:space-between;gap:6px;margin-top:5px}.tk-card .ty{display:inline-block;font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:#2d6cc0;margin-right:4px}
.tk-empty{color:var(--muted);font-size:12.5px;padding:6px 0}.tk-addbtn{background:#3fba6c!important;border-color:#3fba6c!important;color:#fff!important}
@media(max-width:1000px){.tk-tiles,.tk-board{grid-template-columns:1fr 1fr}}`;
document.head.appendChild(st);
const iso=d=>d.toISOString().slice(0,10);
function bucket(t,today){if(!t.due_at)return "later";if(t.due_at<today)return "over";if(t.due_at===today)return "today";const w=new Date(today+"T12:00:00");w.setDate(w.getDate()+7);return t.due_at<=iso(w)?"week":"later"}
const TY={call:"Call",text:"Text",email:"Email",other:"Task"};
VIEWS.tasks=async()=>{
  await reboot();const today=BOOT.today,me=(BOOT.me&&BOOT.me.name)||"";
  const [raw,stg]=await Promise.all([api("tasks",{all:true}),restCall("crm_task_stage",{p:{}},true).catch(()=>[])]);
  const going=new Set(Array.isArray(stg)?stg:[]),all=raw.filter(t=>!t.done),fin=raw.filter(t=>t.done);
  const who=[...new Set(all.map(t=>t.sales_rep).filter(Boolean))].sort();
  const PR=["High","Medium","Low"],lo=TK.ord==="z"?-1:1;
  const pass=t=>(!TK.type||t.task_type===TK.type)&&(!TK.pri||(t.priority||"Not Set")===TK.pri)&&(!TK.asc||(TK.asc==="claim"?!!t.claim_id:!t.claim_id))&&(!TK.who||(TK.who==="__me"?t.sales_rep===me:t.sales_rep===TK.who));
  let rows=all.filter(pass),dn=fin.filter(pass);
  const q=TK.q.toLowerCase();if(q){const hit=t=>[t.customer_name,t.body,t.phone,t.quote_number].join(" ").toLowerCase().includes(q);rows=rows.filter(hit);dn=dn.filter(hit)}
  const cnt={over:0,today:0,week:0,later:0};rows.forEach(t=>cnt[bucket(t,today)]++);
  const shown=TK.due?rows.filter(t=>TK.due==="week"?["today","week"].includes(bucket(t,today)):bucket(t,today)===TK.due):rows;
  const tile=(k,l,n,c)=>`<div class="tk-tile ${c||""} ${TK.due===k?"on":""}" data-act="tkdue" data-k="${k}"><span class="l">${l}</span><b>${n}</b></div>`;
  const card=t=>`<div class="tk-card" data-act="open" data-id="${t.opp_id}"><div class="t"><span class="ty">${TY[t.task_type]||"Task"}</span>${esc(t.customer_name||"(no name)")}</div><div>${esc(t.body||"Follow up")}</div><div class="m"><span>${t.quote_number?"#"+esc(t.quote_number):""}${t.lead_status?" · "+esc(t.lead_status):""}</span><span>${sdate(t.due_at)}</span></div><div class="m"><span>${esc(t.sales_rep||"Unassigned")}</span><span class="tk-b">${t.done?"":`<button class="btn sm" data-act="tkstage" data-id="${t.id}" data-v="${going.has(t.id)?"":"1"}">${going.has(t.id)?"Not started":"Start"}</button><button class="btn sm" data-act="taskdone" data-id="${t.id}">✓ Done</button>`}</span></div></div>`;
  const col=(l,L,none)=>{L=L.slice().sort((a,b)=>((a.due_at||"9")<(b.due_at||"9")?-1:1)*lo);return `<div class="tk-col"><h3>${l}<i>${L.length}</i><button class="tk-so" data-act="tkord" title="Turn the due date order around" aria-label="Turn the due date order around"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M7 12h10M10 17h4"/></svg></button></h3>${L.map(card).join("")||`<div class="tk-empty">${none}</div>`}</div>`};
  const list=`<div class="tw"><table><thead><tr><th>Due</th><th>Type</th><th>Task</th><th>Customer</th><th>Phone</th><th>Lead status</th><th>Assigned to</th><th></th></tr></thead><tbody>${shown.sort((a,b)=>(a.due_at||"9")<(b.due_at||"9")?-1:1).map(x=>`<tr class="row" data-act="open" data-id="${x.opp_id}"><td class="nw" style="color:${x.due_at&&x.due_at<today?"var(--bad)":"inherit"}">${x.due_at&&x.due_at<today?"OVERDUE ":""}${sdate(x.due_at)}</td><td>${TY[x.task_type]||"Task"}</td><td>${esc(x.body||"Follow up")}</td><td>${esc(x.customer_name||"")}</td><td class="nw">${esc(x.phone||"")}</td><td>${esc(x.lead_status||"")}</td><td>${esc(x.sales_rep||"")}</td><td><button class="btn sm" data-act="taskdone" data-id="${x.id}">✓ Done</button></td></tr>`).join("")||'<tr><td colspan="8" class="mut">No open tasks.</td></tr>'}</tbody></table></div>`;
  const sel=(f,first,opts)=>`<select data-chg="tkf" data-f="${f}" aria-label="${first}"><option value="">${first}</option>${opts.map(o=>`<option value="${esc(o[0])}" ${TK[f]===o[0]?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`;
  $("#view").innerHTML=ph("Tasks","Tasks",`<button class="btn tk-addbtn" data-act="tkadd">+ Add Task</button>`)+
  `<div class="tk-tiles">${tile("over","My Overdue Tasks",cnt.over)}${tile("today","My Tasks Due Today",cnt.today)}${tile("week","My Tasks Due This Week",cnt.today+cnt.week)}${tile("","My Open Tasks",rows.length)}</div>
  <div class="tk-bar">${sel("who","All Assignees",[["__me",me||"Assigned to me"]].concat(who.filter(w=>w!==me).map(w=>[w,w])))}${sel("type","All Types",Object.entries(TY))}${sel("asc","All Associations",[["opp","Opportunity"],["claim","Claim"]])}${sel("pri","All Priorities",[...PR,"Not Set"].map(x=>[x,x]))}${sel("due","All Due Dates",[["over","Overdue"],["today","Due today"],["week","Due this week"],["later","Later"]])}
   <span class="sp"></span><span class="tk-sw"><button class="${TK.view==="list"?"on":""}" data-act="tkview" data-v="list" title="List" aria-label="List"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 5h4v4H3zM8.5 5H21v4H8.500zM3 10h4v4H3zM8.500 10H21v4H8.500zM3 15h4v4H3zM8.500 15H21v4H8.500z"/></svg></button><button class="${TK.view==="board"?"on":""}" data-act="tkview" data-v="board" title="Board" aria-label="Board"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M4 5h4.6v14H4zM9.7 5h4.6v14H9.7zM15.4 5H20v14h-4.6z"/></svg></button></span>
   <input type="search" placeholder="Search tasks..." value="${esc(TK.q)}" data-chg="tkf" data-f="q" aria-label="Search tasks"></div>`+
  (TK.view==="list"?list:`<div class="tk-board">${col("Not Started",shown.filter(t=>!going.has(t.id)),"No not started tasks")}${col("In Progress",shown.filter(t=>going.has(t.id)),"No in progress tasks")}${col("Completed",TK.due?[]:dn,"No completed tasks")}</div>`);
};
Object.assign(ACT,{
  tkstage:async el=>{el.disabled=true;try{await restCall("crm_task_stage",{p:{id:el.dataset.id,started:!!el.dataset.v}},true);route()}catch(e){el.disabled=false;toast(e.message||String(e),true)}},
  tkdue:el=>{TK.due=TK.due===el.dataset.k?"":el.dataset.k;route()},
  tkord:()=>{TK.ord=TK.ord==="z"?"":"z";route()},
  tkview:el=>{TK.view=el.dataset.v;localStorage.setItem("tk_view",TK.view);route()},
  tkadd:()=>{modal(`<h2>Add Task</h2><p class="mut sml" style="margin:0 0 8px">Tasks belong to a customer. Search by name, phone or quote #.</p>
    <input type="search" id="tk_q" placeholder="Customer name, phone or quote #, then Enter" data-chg="tkfind" aria-label="Find customer"><div id="tk_res" style="margin:8px 0;max-height:180px;overflow:auto"></div>
    <div class="grid"><label>Type<select id="tk_type"><option value="call">Call</option><option value="text">Text</option><option value="email">Email</option></select></label><label>Due date<input type="date" id="tk_date" value="${addDays(BOOT.today,1)}"></label><label class="w2">Task<input id="tk_body" value="Follow up"></label></div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="tksave" id="tk_save" disabled>Add Task</button></div>`)},
  tkpick:el=>{window.TK_OPP=el.dataset.id;$$("#tk_res .line").forEach(x=>x.style.background=x===el?"var(--panel2)":"");$("#tk_save").disabled=false},
  tksave:async()=>{if(!window.TK_OPP)return toast("Pick a customer first",true);
    try{await api("activity_add",{opp_id:window.TK_OPP,kind:"note",body:"",followup:{due_at:$("#tk_date").value,task_type:$("#tk_type").value,body:$("#tk_body").value||"Follow up"}});window.TK_OPP=null;closeModal();BOOT_AT=0;toast("Task added");route()}catch(e){toast(e.message||String(e),true)}}
});
Object.assign(CHG,{
  tkf:el=>{TK[el.dataset.f]=el.value.trim();route()},
  tkfind:async el=>{const q=el.value.trim();if(q.length<2)return;try{const d=await api("opps",{view:"all",q,limit:8,offset:0});
    $("#tk_res").innerHTML=(d.rows||[]).map(o=>`<div class="line" data-act="tkpick" data-id="${o.id}" style="cursor:pointer;padding:6px"><span>${esc(o.customer_name||[o.first_name,o.last_name].filter(Boolean).join(" ")||"(no name)")} <small class="mut">#${esc(o.quote_number)} · ${esc(o.phone||"")}</small></span><span class="mut sml">${esc(o.status||"")}</span></div>`).join("")||'<p class="mut sml">No match.</p>'}catch(e){toast(e.message||String(e),true)}}
});
})();
