/* ============ Tasks page laid out like Smart Moving's Tasks: 4 count tiles, filter bar, Cards / List switch, + Add Task.
   Data: api "tasks" (crm_activities kind=task). Columns: Not Started, In Progress, Completed. Nothing is sent to a customer. ============ */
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
const iso=d=>d.toISOString().slice(0,10),TZ="America/Los_Angeles";
/* Dec 27, 2026: opens on the signed-in person's tasks, cards can be dragged between the three columns (buttons stay for phones),
   every column has its own order, the list has Smart Moving's columns and a Status filter, a click opens the task to change it. */
st.textContent+=`#view .tk-board .tk-col{min-height:180px;border-radius:4px}#view .tk-board .tk-col:last-child{padding-right:0}#view .tk-board .tk-col.drop{background:var(--panel2)}#view .tk-board .tk-col h3{position:relative}#view .tk-board .tk-col h3 i{margin-left:auto}#view .tk-board .tk-col h3 .tk-so{margin-left:0}
#view .tk-tile.red b{color:#e94b35}.tk-om{position:absolute;right:0;top:44px;z-index:20;background:var(--panel);border:1px solid var(--line);border-radius:4px;box-shadow:var(--shadow);min-width:220px;padding:6px 0}.tk-om button{display:block;width:100%;text-align:left;border:0;background:none;color:var(--text);font:inherit;font-size:14px;font-weight:400;line-height:21px;padding:8px 16px;cursor:pointer}.tk-om button:hover,.tk-om button.on{background:var(--panel2)}
#view .tk-board .tk-card{position:relative}.tk-card[draggable=true]{cursor:grab}.tk-card.drag{opacity:.45}#view .tk-card.tk-new,#view tr.tk-new td{background:#d6e6fa!important;color:#0a1c33;transition:background .6s}.tk-ln{display:flex;gap:8px;align-items:flex-start;margin-top:4px;min-width:0}.tk-ln:first-child{margin-top:0}.tk-ln svg{flex:none;margin-top:2px;opacity:.75}.tk-ln span,.tk-ln a{min-width:0;overflow-wrap:anywhere}.tk-ln.t{font-weight:500;padding-right:70px}.tk-ln.late{color:#e94b35}
.tk-nt{margin-top:8px;font-size:12px;line-height:18px;color:var(--muted);white-space:pre-line;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}.tk-pr{border-radius:4px;padding:2px 8px;font-size:12px;font-weight:500;line-height:16px;color:#fff;background:#e37f46;white-space:nowrap}.tk-pr.High{background:#e94b35}.tk-pr.Low{background:#5b7083}.tk-card>.tk-pr{position:absolute;right:12px;top:12px}.tk-card .tk-f{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;min-height:24px;color:var(--muted);font-size:12px}
.tk-late{color:#e94b35!important}
#view .tk-ck{width:44px;padding-right:0}#view .tk-ck input,.tk-bulk input{width:18px;height:18px;margin:0;vertical-align:middle;cursor:pointer}
.tk-bulk{display:flex;align-items:center;gap:20px;min-height:46px;padding:0 14px;background:var(--panel);border:1px solid var(--line);border-bottom:0;font-size:12px;text-transform:uppercase;letter-spacing:.04em}.tk-bulk b{font-weight:500}.tk-bulk button{border:0;background:none;color:var(--link);font:inherit;text-transform:inherit;letter-spacing:inherit;cursor:pointer;padding:6px 0}.tk-bulk button:disabled{opacity:.5}`;
function bucket(t,today){if(!t.due_at)return "later";if(t.due_at<today)return "over";if(t.due_at===today)return "today";const w=new Date(today+"T12:00:00");w.setDate(w.getDate()+7);return t.due_at<=iso(w)?"week":"later"}
const TY={call:"Phone call",email:"Email",todo:"To-do",text:"Text",cmet:"CMET",other:"Other"},PR=["High","Medium","Low"];
const ORD=[["pz","Priority: High to Low"],["pa","Priority: Low to High"],["da","Due Date: Ascending"],["dz","Due Date: Descending"],["aa","Alphabetical: A to Z"],["az","Alphabetical: Z to A"]];
const IC={call:"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",email:"M3 6h18v12H3zM3 7l9 6 9-6",text:"M4 5h16v11H9l-5 4z",list:"M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01",who:"M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",link:"M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",cal:"M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"};
const ico=k=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${IC[k]||IC.list}"/></svg>`;
const title=t=>t.title||t.body||"Follow up",rank=t=>4-(PR.indexOf(t.priority)+1||4),key=t=>t.due_ts?new Date(t.due_ts).toISOString():(t.due_at||"9999")+"T23";
const when=t=>t.due_at?sdate(t.due_at)+(t.due_ts?" "+new Date(t.due_ts).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:TZ}):""):"No due date";
const late=(t,today)=>t.due_ts?new Date(t.due_ts)<new Date():!!t.due_at&&t.due_at<today;
const ordFn=o=>{const d=(a,b)=>key(a).localeCompare(key(b));return {pz:(a,b)=>rank(b)-rank(a)||d(a,b),pa:(a,b)=>rank(a)-rank(b)||d(a,b),dz:(a,b)=>-d(a,b),aa:(a,b)=>title(a).localeCompare(title(b)),az:(a,b)=>title(b).localeCompare(title(a))}[o]||d};
const link=t=>t.opp_id||t.claim_id?`<a href="#" data-act="${t.claim_id?"clopen":"open"}" data-id="${t.claim_id||t.opp_id}" data-tab="sales">${esc([t.customer_name||"(no name)",t.quote_number?"#"+t.quote_number:"",t.claim_no||""].filter(Boolean).join(" - "))}</a>`:"";
let ROWS=[];
if(typeof TK.ord!=="object"||!TK.ord)TK.ord={};
if(TK.who==null||(TK.who===""&&!TK.seen))TK.who="__me";TK.seen=1;if(TK.sts==null)TK.sts="open";
VIEWS.tasks=async()=>{
  await reboot();const today=BOOT.today,me=(BOOT.me&&BOOT.me.name)||"";
  const [raw,stg]=await Promise.all([api("tasks",{all:true,loose:true}),restCall("crm_task_stage",{p:{}},true).catch(()=>[])]);
  ROWS=raw;const going=new Set(Array.isArray(stg)?stg:[]);raw.forEach(t=>{t.stage=t.done?"done":going.has(t.id)||t.started?"go":"new"});
  const news=window.crmTaskNews?window.crmTaskNews():[],fresh=new Set(raw.filter(t=>!t.done&&t.sales_rep===me&&news.some(n=>n.title===title(t)&&(n.opp_id||"")===(t.opp_id||""))).map(t=>t.id));
  const who=[...new Set(raw.filter(t=>!t.done).map(t=>t.sales_rep).filter(Boolean))].sort();
  const q=TK.q.toLowerCase(),hit=t=>!q||[t.customer_name,title(t),t.notes,t.phone,t.quote_number,t.claim_no].join(" ").toLowerCase().includes(q);
  const inDue=t=>!TK.due||(TK.due==="none"?!t.due_at:TK.due==="week"?["today","week"].includes(bucket(t,today)):bucket(t,today)===TK.due&&!(TK.due==="later"&&!t.due_at));
  const rows=raw.filter(t=>(!TK.type||t.task_type===TK.type)&&(!TK.pri||(t.priority||"Not Set")===TK.pri)&&(!TK.asc||(TK.asc==="claim"?!!t.claim_id:TK.asc==="cust"?!!t.customer_name:TK.asc==="none"?!t.claim_id&&!t.opp_id:!t.claim_id&&!!t.opp_id))&&(!TK.kind||(TK.kind==="task")===!!t.is_task)&&(!TK.who||t.sales_rep===(TK.who==="__me"?me:TK.who))&&hit(t)&&inDue(t));
  const cnt={over:0,today:0,week:0,later:0},mine=raw.filter(t=>!t.done&&t.sales_rep===me);mine.forEach(t=>cnt[bucket(t,today)]++);
  const tile=(k,l,n,c)=>`<div class="tk-tile ${c||""} ${TK.due===k&&TK.who==="__me"?"on":""}" data-act="tkdue" data-k="${k}"><span class="l">${l}</span><b>${n}</b></div>`;
  const drag=matchMedia("(hover:hover)").matches,bt=(t,s,l)=>`<button class="btn sm" data-act="tkgo" data-id="${t.id}" data-s="${s}">${l}</button>`;
  const btns=t=>t.stage==="done"?bt(t,"new","Reopen"):(t.stage==="go"?bt(t,"new","Not started"):bt(t,"go","Start"))+bt(t,"done","✓ Done");
  const pr=t=>PR.includes(t.priority)?`<span class="tk-pr ${t.priority}">${t.priority}</span>`:"";
  const card=t=>`<div class="tk-card${fresh.has(t.id)?" tk-new":""}" data-act="tkedit" data-id="${t.id}" ${drag?'draggable="true"':""}>${pr(t)}<div class="tk-ln t">${ico({call:"call",cmet:"call",email:"email",text:"text"}[t.task_type]||"list")}<span title="${esc(TY[t.task_type]||"")}">${esc(title(t))}</span></div>
    <div class="tk-ln">${ico("who")}<span>${esc(t.sales_rep||"Unassigned")}</span></div>${link(t)?`<div class="tk-ln">${ico("link")}${link(t)}</div>`:""}<div class="tk-ln${late(t,today)?" late":""}">${ico("cal")}<span>${when(t)}</span></div>
    ${t.notes?`<div class="tk-nt">${esc(t.notes)}</div>`:""}<div class="tk-f"><span>${esc(t.lead_status||"")}</span><span class="tk-b">${btns(t)}</span></div></div>`;
  const col=(k,l,none)=>{const L=rows.filter(t=>t.stage===k).sort(k==="done"&&!TK.ord[k]?(a,b)=>String(b.done_at||b.due_at||"").localeCompare(String(a.done_at||a.due_at||"")):ordFn(TK.ord[k]));
    return `<div class="tk-col" data-lane="${k}"><h3>${l}<i>${L.length}</i><button class="tk-so" data-act="tkord" data-k="${k}" title="Sort" aria-label="Sort ${l}"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7h16M7 12h10M10 17h4"/></svg></button></h3>${L.map(card).join("")||`<div class="tk-empty">${none}</div>`}</div>`};
  const LS=rows.filter(t=>!TK.sts||(TK.sts==="open"?t.stage!=="done":t.stage===TK.sts)).sort(ordFn(TK.lord)),SN={new:"Not Started",go:"In Progress",done:"Completed"};
  const th=(l,a,z)=>`<th${a?` data-act="tklord" data-a="${a}" data-z="${z}" style="cursor:pointer"`:""}>${l}${a&&(TK.lord||"da")===a?" ▲":z&&TK.lord===z?" ▼":""}</th>`;
  const list=()=>`<div class="tw"><table class="tk-list"><thead><tr><th class="tk-ck"><input type="checkbox" data-act="tkall" aria-label="Select all"></th>${th("Title","aa","az")}${th("Association")}${th("Due","da","dz")}${th("Type")}${th("Status")}${th("Assigned")}${th("Priority","pa","pz")}${th("Notes")}${th("Phone")}${th("Lead status")}<th></th></tr></thead><tbody>${LS.map(t=>`<tr class="row${fresh.has(t.id)?" tk-new":""}" data-act="tkedit" data-id="${t.id}"><td class="tk-ck" data-act="tkpk"><input type="checkbox" data-act="tkpk" data-id="${t.id}" data-s="${t.stage}" aria-label="Select ${esc(title(t))}"></td><td>${esc(title(t))}</td><td>${link(t)||"--"}</td><td class="nw${!t.done&&late(t,today)?" tk-late":""}">${when(t)}</td><td class="nw">${esc(TY[t.task_type]||t.task_type||"")}</td><td class="nw">${SN[t.stage]}</td><td>${esc(t.sales_rep||"--")}</td><td>${esc(t.priority||"Not Set")}</td><td>${esc(String(t.notes||"--").slice(0,160))}</td><td class="nw">${esc(t.phone||"")}</td><td>${esc(t.lead_status||"")}</td><td class="nw">${t.done?bt(t,"new","Reopen"):bt(t,"done","✓ Done")}</td></tr>`).join("")||'<tr><td colspan="12" class="mut">No tasks found.</td></tr>'}</tbody></table></div>`;
  const sel=(f,first,opts)=>`<select data-chg="tkf" data-f="${f}" aria-label="${first||f}">${first?`<option value="">${first}</option>`:""}${opts.map(o=>`<option value="${esc(o[0])}" ${TK[f]===o[0]?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`;
  $("#view").innerHTML=ph("Tasks","Tasks",`<button class="btn tk-addbtn" data-act="tkadd">+ Add Task</button>`)+
  `<div class="tk-tiles">${tile("over","My Overdue Tasks",cnt.over,cnt.over?"red":"")}${tile("today","My Tasks Due Today",cnt.today)}${tile("week","My Tasks Due This Week",cnt.today+cnt.week)}${tile("","My Open Tasks",mine.length)}</div>
  <div class="tk-bar">${sel("who","",[["__me",me||"Assigned to me"]].concat(who.filter(w=>w!==me).map(w=>[w,w]),[["","All Assignees"]]))}${TK.view==="list"?sel("sts","",[["open","Not Started, In Progress"],["new","Not Started"],["go","In Progress"],["done","Completed"],["","All Status"]]):""}${sel("type","All Types",Object.entries(TY))}${sel("asc","All Associations",[["cust","Customer"],["opp","Opportunity"],["claim","Claim"],["none","None"]])}${sel("pri","All Priorities",["Not Set","Low","Medium","High"].map(x=>[x,x]))}${sel("due","All Due Dates",[["week","Due this Week"],["today","Due Today"],["over","Overdue"],["later","Later"],["none","No due date"]])}${raw.some(t=>t.is_task)?sel("kind","Tasks and Follow-ups",[["task","Tasks"],["follow","Follow-ups"]]):""}
   <span class="sp"></span><span class="tk-sw"><button class="${TK.view==="list"?"on":""}" data-act="tkview" data-v="list" title="List View" aria-label="List View"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M3 5h4v4H3zM8.5 5H21v4H8.500zM3 10h4v4H3zM8.500 10H21v4H8.500zM3 15h4v4H3zM8.500 15H21v4H8.500z"/></svg></button><button class="${TK.view==="board"?"on":""}" data-act="tkview" data-v="board" title="Card View" aria-label="Card View"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor"><path d="M4 5h4.6v14H4zM9.7 5h4.6v14H9.7zM15.4 5H20v14h-4.6z"/></svg></button></span>
   <input type="search" placeholder="Search tasks..." value="${esc(TK.q)}" data-chg="tkf" data-f="q" aria-label="Search tasks"></div>`+
  (TK.view==="list"?list():`<div class="tk-board">${col("new","Not Started","No not started tasks")}${col("go","In Progress","No in progress tasks")}${col("done","Completed","No completed tasks")}</div>`);
  if(fresh.size)setTimeout(()=>$$(".tk-new").forEach(x=>x.classList.remove("tk-new")),10000);
};
/* one change of column; a task without a job only exists once the database knows the three stages */
async function stage(t,s){const id=t.id;
  if(!t.opp_id||window.CRM_TASK2)await restCall("crm_task_stage",{p:{id,stage:s}},true);
  else{if(s==="done"||t.stage==="done")await api("activity_done",{id,done:s==="done"});if(s!=="done"&&(s==="go")!==(t.stage==="go"))await restCall("crm_task_stage",{p:{id,started:s==="go"}},true)}}
async function move(id,s){const t=ROWS.find(x=>String(x.id)===String(id));if(!t||t.stage===s)return;
  try{await stage(t,s);
    BOOT_AT=0;toast({done:"Task completed",go:"Task in progress",new:"Task not started"}[s]);if((location.hash||"").slice(1)==="tasks")route()}catch(e){toast(e.message||String(e),true);route()}}
const picks=()=>$$(".tk-list tbody .tk-ck input").filter(x=>x.checked);
function pickBar(){const n=picks().length,h=$(".tk-list thead");if(!h)return;const old=$(".tk-bulk");if(old)old.remove();h.style.display=n?"none":"";
  const all=$(".tk-list thead .tk-ck input");if(all)all.checked=!!n&&n===$$(".tk-list tbody .tk-ck input").length;if(!n)return;
  $(".tk-list").closest(".tw").insertAdjacentHTML("beforebegin",`<div class="tk-bulk"><input type="checkbox" checked data-act="tkoff" aria-label="Clear the selection"><b>${n} selected</b><button data-act="tkbulk">✓ Mark Completed</button></div>`)}
let DR=null;const lane=e=>e.target.closest&&e.target.closest(".tk-col[data-lane]");
document.addEventListener("dragstart",e=>{const c=e.target.closest&&e.target.closest(".tk-card[draggable]");if(!c)return;DR=c.dataset.id;c.classList.add("drag");e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",DR)});
document.addEventListener("dragover",e=>{if(!DR)return;const l=lane(e);$$(".tk-col.drop").forEach(x=>x!==l&&x.classList.remove("drop"));if(l){e.preventDefault();l.classList.add("drop")}});
document.addEventListener("drop",e=>{if(!DR)return;const l=lane(e),id=DR;if(l){e.preventDefault();move(id,l.dataset.lane)}});
document.addEventListener("dragend",()=>{DR=null;$$(".tk-col.drop,.tk-card.drag").forEach(x=>x.classList.remove("drop","drag"))});
document.addEventListener("click",e=>{const m=$(".tk-om");if(m&&!e.target.closest(".tk-om,[data-act=tkord]"))m.remove()},true);
window.crmTasksShow=due=>{Object.assign(TK,{who:"__me",due:due||"",type:"",pri:"",asc:"",kind:"",q:"",sts:"open"});if((location.hash||"").slice(1)==="tasks")route();else location.hash="#tasks"};
Object.assign(ACT,{
  tkgo:(el,e)=>{if(e)e.stopPropagation();el.disabled=true;move(el.dataset.id,el.dataset.s)},
  tkedit:el=>{const t=ROWS.find(x=>String(x.id)===el.dataset.id);if(!t)return;if(window.CRM_TASK2&&window.crmTaskEdit)crmTaskEdit(t);else if(t.opp_id)openOpp(t.opp_id,"sales")},
  tkdue:el=>{const on=TK.due===el.dataset.k&&TK.who==="__me";TK.who="__me";TK.due=on?"":el.dataset.k;route()},
  tkord:el=>{const old=$(".tk-om"),k=el.dataset.k,same=old&&old.dataset.k===k;if(old)old.remove();if(same)return;const m=document.createElement("div");m.className="tk-om";m.dataset.k=k;m.innerHTML=ORD.map(o=>`<button data-act="tkords" data-k="${k}" data-o="${o[0]}" class="${TK.ord[k]===o[0]?"on":""}">${o[1]}</button>`).join("");el.closest("h3").appendChild(m)},
  tkords:el=>{TK.ord[el.dataset.k]=el.dataset.o;route()},
  tklord:el=>{TK.lord=(TK.lord||"da")===el.dataset.a?el.dataset.z:el.dataset.a;route()},
  /* ticks in the list: the bar takes the place of the table head, as on Customer Profiles */
  tkpk:(el,e)=>{if(e)e.stopPropagation();pickBar()},
  tkall:(el,e)=>{if(e)e.stopPropagation();$$(".tk-list tbody .tk-ck input").forEach(x=>x.checked=el.checked);pickBar()},
  tkoff:()=>{$$(".tk-list .tk-ck input").forEach(x=>x.checked=false);pickBar()},
  tkbulk:async el=>{const ids=picks().filter(x=>x.dataset.s!=="done").map(x=>x.dataset.id);if(!ids.length)return toast("These tasks are completed already");
    if(!confirm("Mark "+ids.length+" task"+(ids.length===1?"":"s")+" as completed?"))return;el.disabled=true;let n=0;
    for(const id of ids)try{await stage(ROWS.find(x=>String(x.id)===id),"done");n++}catch(e){toast(e.message||String(e),true);break}
    BOOT_AT=0;if(n)toast(n+" task"+(n===1?"":"s")+" completed");route()},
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
