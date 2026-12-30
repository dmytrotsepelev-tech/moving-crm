/* New Task and New Follow-up (Dec 26, 2026): side panels laid out like Smart Moving's, opened from the plus menu, the Tasks page and a claim.
   Saves with crm_task_new (one task, never sent twice). A task may stand alone, a follow-up always sits on an opportunity. window.crmTaskEdit(t) opens the same panel to change a task. Office only: nothing is sent to a customer. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof CHG==="undefined")return;
const E=s=>esc(s==null?"":String(s)),TASKT=[["call","Phone call"],["email","Email"],["todo","To-do"]],FOLT=[["cmet","CMET"],["call","Call"],["email","Email"],["text","Text"],["other","Other"]],TYPES=[["text","Text"],["cmet","CMET"],["other","Other"],...TASKT],PRI=["Not Set","Low","Medium","High"];
let N={},seq=0;
const tpl=()=>{const L=SET["smx:workflow-automation/task-templates"];return (Array.isArray(L)?L:[]).filter(t=>t&&!t.crmDeleted&&(t.tasks||[]).length)};
const oname=o=>o.customer_name||[o.first_name,o.last_name].filter(Boolean).join(" ")||"(no name)";
const people=()=>{const me=BOOT.me&&BOOT.me.name,L=repNames();return me&&!L.includes(me)?[me,...L]:L};
const oppBox=()=>!N.opp&&N.kind==="follow"?"":N.opp?`<div class="tn-pk"><span>#${E(N.opp.quote_number)} ${E(oname(N.opp))}</span>${N.lock?"":'<a href="#" data-act="tnclear" aria-label="Remove">✕</a>'}</div>`:'<a href="#" class="tn-add" data-act="tnfind">+ Add an opportunity</a>';
const cusBox=()=>N.opp?`<div class="tn-pk"><span>${E(oname(N.opp))}</span></div>`:'<a href="#" class="tn-add" data-act="tnfind">+ Add a customer</a>';
const clBox=()=>N.claim?`<div class="tn-pk"><span>${E(N.claim.claim_no)}</span>${N.lock?"":'<a href="#" data-act="tnclaimx" aria-label="Remove">✕</a>'}</div>`:N.opp?'<a href="#" class="tn-add" data-act="tnclaim">+ Add a claim</a>':'<span class="tn-add off">+ Add a claim</span>';
function draw(){const s=(id,h)=>{const e=$(id);if(e)e.innerHTML=h};s("#tn_opp",oppBox());s("#tn_cus",cusBox());s("#tn_cl",clBox());/* a follow-up shows its search box at once */if(N.kind==="follow"){const b=$("#tn_find");if(b)b.hidden=!!N.opp}ready()}
/* until the database knows tasks without a job (CRM_TASK2, set by notify.js) both stay required */
const loose=()=>N.kind==="task"&&!!window.CRM_TASK2;
function ready(){const b=$("#tn_go");if(b)b.disabled=!($("#tn_title").value.trim()&&(loose()||N.opp&&$("#tn_due").value))}
const finder=()=>`<div id="tn_find" hidden><input type="search" id="tn_q" placeholder="${N.kind==="follow"?"Enter 4 characters to search":"Name, phone or quote #"}" autocomplete="off" aria-label="Find customer"><div id="tn_res"></div></div>`;
const time=v=>`<div id="tn_tw">${v?`<input type="time" id="tn_time" value="${v}" aria-label="Due time">`:'<a href="#" class="tn-add" data-act="tntime">+ Add Time</a>'}</div>`;
const f=(l,h,w)=>`<div class="tn-f${w?" w":""}"><span class="tn-l">${l}</span>${h}</div>`;
const sel=(id,L,v)=>`<select id="${id}" aria-label="${id.slice(3)}">${L.map(x=>{const [a,b]=Array.isArray(x)?x:[x,x];return `<option value="${E(a)}" ${a===v?"selected":""}>${E(b)}</option>`}).join("")}</select>`;
function open(kind,pre,ed){N=Object.assign({kind},pre||{});N.ed=ed||null;const task=kind==="task",opt=loose()?"":" *",hm=ed&&ed.due_ts?new Date(ed.due_ts).toLocaleTimeString("en-GB",{timeZone:"America/Los_Angeles",hour:"2-digit",minute:"2-digit"}):"",me=(BOOT.me&&BOOT.me.name)||"",T=tpl(),cl=!ed&&N.lock&&N.claim;
  const who=sel("tn_who",ed&&ed.sales_rep&&!people().includes(ed.sales_rep)?[ed.sales_rep,...people()]:people(),ed?ed.sales_rep||me:(N.opp&&N.opp.sales_rep)||me),TL=task?TASKT:FOLT,type=sel("tn_type",ed&&!TL.some(x=>x[0]===ed.task_type)?[...TL,[ed.task_type||"other",Object.fromEntries(TYPES)[ed.task_type]||"Other"]]:TL,ed?ed.task_type||"other":"call"),title=`<input id="tn_title" data-enter="tnsave" autocomplete="off" placeholder="Title" aria-label="Title" value="${E(ed?ed.title||ed.body:cl?"Claim Follow-Up":"")}">`,
    due=`<input type="date" id="tn_due" value="${ed?String(ed.due_at||"").slice(0,10):addDays(BOOT.today,1)}" aria-label="Due date">`,notes=`<textarea id="tn_notes" placeholder="Notes" aria-label="Notes">${E(ed&&ed.notes)}</textarea>`;
  const body=task?`${ed?"":f("Task Template",`<select id="tn_tpl" data-chg="tntpl" aria-label="Task template"><option value="">Please select one...</option>${T.map((t,i)=>`<optgroup label="${E(t.name)}">${t.tasks.map((k,j)=>`<option value="${i}.${j}">${E(k.title)}</option>`).join("")}</optgroup>`).join("")}</select>`,1)}
    ${f("Title *",title,1)}${cl?"":f("Customer",'<div id="tn_cus"></div>'+finder(),1)+f("Opportunity"+opt,'<div id="tn_opp"></div>')+f("Claim",'<div id="tn_cl"></div>')}
    ${f("Due date"+opt,due)}${f("Due Time",time(hm))}${f("Type",type)}${f("Status",sel("tn_st",ed?["Not Started","In Progress","Completed"]:["Not Started","In Progress"],ed?{go:"In Progress",done:"Completed"}[ed.stage]||"":""))}${f("Priority *",sel("tn_pri",PRI,ed&&ed.priority||"Not Set"),1)}${f("Assigned *",who,1)}${f("Notes",notes,1)}`
   :`${f("Opportunity *",'<div id="tn_opp"></div>'+finder(),1)}${f("Type *",type,1)}${f("Title *",title,1)}${f("Assigned To *",who,1)}${f("Due Date *",due)}${f("Due Time",time(hm))}${f("Notes",notes,1)}`;
  const m=modal(`<div class="nl-h"><b>${ed?(task?"Edit Task":"Edit Follow-up"):cl?"Add Task":task?"Create New Task":"Create New Follow-up"}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tn-g">${body}</div>
   <div class="nl-foot">${ed?`<button class="btn link" data-act="tndel" style="color:var(--bad)">Delete</button>`:""}<button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="tn_go" data-act="tnsave" disabled>${ed?"Save":task?"Create":"Create Follow-up"}</button></div>`);
  const b=$(".mbox",m);if(b)b.classList.add("nl-side");b.addEventListener("input",e=>{if(e.target.id==="tn_q")look(e.target.value);else ready()});draw();$("#tn_title").focus()}
async function look(q){q=q.trim();const n=++seq;if(q.length<2){$("#tn_res").innerHTML="";return}
  await new Promise(r=>setTimeout(r,300));if(n!==seq)return;
  try{const d=await api("opps",{view:"all",q,limit:8,offset:0});if(n!==seq||!$("#tn_res"))return;N.found=d.rows||[];
    $("#tn_res").innerHTML=N.found.map((o,i)=>`<a href="#" class="tn-r" data-act="tnpick" data-i="${i}">#${E(o.quote_number)} ${E(oname(o))}<small>${E(o.phone||"")}</small></a>`).join("")||'<p class="mut sml">No match.</p>'}catch(e){fail(e)}}
Object.assign(ACT,{
 tkadd:()=>open("task"),
 tnfollow:()=>open("follow"),
 tnfind:()=>{const b=$("#tn_find");b.hidden=!b.hidden;if(!b.hidden)$("#tn_q").focus()},
 tnpick:el=>{N.opp=N.found[+el.dataset.i];N.claim=null;$("#tn_find").hidden=true;const w=$("#tn_who"),r=N.opp.sales_rep;if(r&&[...w.options].some(o=>o.value===r))w.value=r;fillTpl();draw()},
 tnclear:()=>{N.opp=N.claim=null;draw()},
 tnclaimx:()=>{N.claim=null;draw()},
 tnclaim:async()=>{const o=N.opp;try{const d=await restCall("crm_claims_api",{action:"list",p:{}},true),L=(d.rows||[]).filter(c=>c.opp_id===o.id||String(c.job_no||"")===String(o.quote_number));if(N.opp!==o)return;
   if(!L.length)return toast("This job has no claim");if(L.length===1){N.claim=L[0];return draw()}
   N.cls=L;$("#tn_cl").innerHTML=L.map((c,i)=>`<a href="#" class="tn-add" data-act="tnclpick" data-i="${i}">${E(c.claim_no)}</a>`).join(" ")}catch(e){fail(e)}},
 tnclpick:el=>{N.claim=N.cls[+el.dataset.i];draw()},
 tntime:()=>{$("#tn_tw").innerHTML='<input type="time" id="tn_time" aria-label="Due time">';$("#tn_time").focus()},
 tnsave:async()=>{const el=$("#tn_go"),pn=el&&el.closest(".mbox");if(!el||el.disabled)return;/* the panel this save belongs to may be gone when the answer comes */const shut=()=>{if(pn.isConnected)closeModal()};const v=id=>{const x=$(id);return x?x.value:""};if(!v("#tn_title").trim()||!loose()&&(!N.opp||!v("#tn_due")))return;el.disabled=true;const id=N.opp?N.opp.id:"";
   if(N.ed){try{const p={id:N.ed.id,title:v("#tn_title").trim(),type:v("#tn_type"),who:v("#tn_who"),due:v("#tn_due"),time:v("#tn_time"),notes:v("#tn_notes"),opp_id:id,claim_id:N.claim?N.claim.id:""};
       if(N.kind==="task"){p.priority=v("#tn_pri");p.stage={"In Progress":"go",Completed:"done"}[v("#tn_st")]||"new"}
       await restCall("crm_task_edit",{p},true);shut();toast(N.kind==="task"?"Task saved":"Follow-up saved");again(id)}catch(e){el.disabled=false;fail(e)}return}
   try{await restCall("crm_task_new",{p:{kind:N.kind,opp_id:id,claim_id:N.claim?N.claim.id:"",title:v("#tn_title").trim(),type:v("#tn_type"),who:v("#tn_who"),due:v("#tn_due"),time:v("#tn_time"),notes:v("#tn_notes"),priority:v("#tn_pri")==="Not Set"?"":v("#tn_pri"),started:v("#tn_st")==="In Progress"}},true);
     const t=N.kind==="task";shut();toast(t?"Task created":"Follow-up created");again(id)}catch(e){el.disabled=false;fail(e)}},
 clmtask:()=>{const c=window.crmClaimOpen&&window.crmClaimOpen();if(!c)return;if(!c.opp||!c.opp.id)return toast("Link this claim to a job first",true);open("task",{opp:Object.assign({customer_name:c.customer_name},c.opp),claim:{id:c.id,claim_no:c.claim_no},lock:true})}});
/* a template task also brings its person and a date that counts from the move, once a job is picked */
function fillTpl(){const s=$("#tn_tpl");if(!s||!s.value)return;const [i,j]=s.value.split("."),k=tpl()[i].tasks[j],T=window.crmTaskTpl;
  if(N.opp&&T){const d=T.due(k,N.opp),w=T.who(k,N.opp).v,b=$("#tn_who");if(d)$("#tn_due").value=d;if([...b.options].some(o=>o.value===w))b.value=w}else if(!k.from)$("#tn_due").value=addDays(BOOT.today,Math.max(0,Number(k.days)||0));return k}
CHG.tntpl=()=>{const k=fillTpl();if(k){$("#tn_title").value=k.title;$("#tn_notes").value=k.notes||"";if(k.type)$("#tn_type").value=k.type;if(k.priority)$("#tn_pri").value=k.priority}ready()};
/* show the change on the page behind the panel, also on a job's Sales tab that keeps its own copy */
function again(id){BOOT_AT=0;if(id&&typeof P!=="undefined"&&P&&P.opp&&P.opp.id===id&&window.crmSalesTabReload)crmSalesTabReload();route();
  /* the Tasks card on the Estimate tab reads the open job's own copy: read it again */
  if(id&&ST.otab!=="sales"&&/^#opp/.test(location.hash)&&typeof P!=="undefined"&&P&&P.opp&&P.opp.id===id)api("opp",{id}).then(b=>{if(P&&P.opp&&P.opp.id===id&&ST.otab!=="sales"){setBundle(b);renderOpp()}}).catch(()=>{})}
window.crmTaskNew=o=>open("task",{opp:{id:o.id,quote_number:o.quote_number,customer_name:o.customer_name,first_name:o.first_name,last_name:o.last_name,sales_rep:o.sales_rep,service_date:o.service_date}});
window.crmTaskEdit=t=>open(t.is_task?"task":"follow",{opp:t.opp_id?{id:t.opp_id,quote_number:t.quote_number,customer_name:t.customer_name,sales_rep:t.sales_rep}:null,claim:t.claim_id?{id:t.claim_id,claim_no:t.claim_no}:null},t);
ACT.tndel=async el=>{if(!N.ed)return;if(!el.dataset.sure){el.dataset.sure=1;el.textContent="Delete for good?";return}el.disabled=true;
  try{await restCall("crm_task_edit",{p:{id:N.ed.id,remove:true}},true);closeModal();toast("Deleted");again(N.opp&&N.opp.id)}catch(e){el.disabled=false;fail(e)}};
/* Tasks card on a claim, with Smart Moving's gear on each row, and Next Task in the claim's heading */
let CT=null;const tm=t=>t.ts?new Date(t.ts).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Los_Angeles"}):"";
window.crmClaimTasks=async(id,box)=>{let L;try{L=await restCall("crm_claim_tasks",{p:{claim_id:id}},true)}catch(e){L=null}if(!box.isConnected)return;
  if(!Array.isArray(L))return box.innerHTML='<p class="mut sml">Tasks could not be loaded.</p>';
  CT={id,box,L};const nx=$("#cl_next"),n=L.find(t=>!t.done);if(nx)nx.innerHTML=`<span class="mut">Next Task</span><b title="${E(n?n.title:"")}">${n?E(n.title)+" · "+sdate(n.due)+(n.ts?" "+tm(n):""):"No task scheduled"}</b>`;
  const ty=Object.fromEntries(TYPES);box.innerHTML=L.length?`<div class="tw"><table><thead><tr><th>Title</th><th>Due Date</th><th>Due Time</th><th>Type</th><th>Status</th><th>Priority</th><th>Assigned To</th><th></th></tr></thead><tbody>${L.map((t,i)=>`<tr><td>${E(t.title)}</td><td>${sdate(t.due)}</td><td>${tm(t)||"--"}</td><td>${E(ty[t.type]||t.type||"")}</td><td>${t.done?"Completed":t.started?"In Progress":"Not Started"}</td><td>${E(t.priority||"Not Set")}</td><td>${E(t.who||"--")}</td><td class="r nw"><button class="sv-kb" data-act="cltm" data-i="${i}" aria-haspopup="menu" aria-label="Menu for task ${E(t.title)}">${window.crmGear||"⋮"}</button></td></tr>`).join("")}</tbody></table></div>`:'<p class="mut sml">No task found.</p>'};
const redo=()=>{BOOT_AT=0;return CT&&CT.box.isConnected?window.crmClaimTasks(CT.id,CT.box):null};
Object.assign(ACT,{
 cltm:(el,e)=>{e.stopPropagation();const i=+el.dataset.i,t=CT.L[i];
   const done=async v=>{try{await api("activity_done",{id:t.id,done:v});toast(v?"Task completed":"Task opened again");redo()}catch(x){fail(x)}};
   window.crmRowMenu(el,[{l:"Edit",go:()=>window.CRM_TASK2?full(t):edit(t)},t.done?{l:"Open again",go:()=>done(false)}:{l:"Complete",go:()=>done(true)},
    {l:"Delete",bad:1,go:()=>{CT.t=t;modal(`<h2>Delete this task?</h2><p>${E(t.title)}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Keep it</button><button class="btn bad" data-act="cltdel">Delete</button></div>`)}}])},
 cltdel:async el=>{el.disabled=true;try{await api("activity_del",{id:CT.t.id});closeModal();toast("Task deleted");redo()}catch(x){el.disabled=false;fail(x)}},
 cltsave:async el=>{const v=id=>$(id).value,t=CT.t;if(!v("#te_title").trim()||!v("#te_due"))return toast("A task needs a title and a due date",true);el.disabled=true;
   try{await restCall("crm_claims_api",{action:"task_save",p:{id:CT.id,task_id:t.id,title:v("#te_title").trim(),due:v("#te_due"),time:v("#te_time"),type:v("#te_type"),who:v("#te_who"),priority:v("#te_pri")==="Not Set"?"":v("#te_pri"),started:v("#te_st")==="In Progress",notes:v("#te_notes")}},true);closeModal();toast("Task saved");redo()}
   catch(x){el.disabled=false;fail(x)}}});
function edit(t){CT.t=t;const who=[...new Set([...people(),t.who].filter(Boolean))],hm=t.ts?new Date(t.ts).toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",timeZone:"America/Los_Angeles"}):"";
  const ty=TYPES.some(x=>x[0]===t.type)||!t.type?TYPES:[...TYPES,[t.type,t.type]];
  const m=modal(`<div class="nl-h"><b>Edit Task</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tn-g">${f("Title *",`<input id="te_title" value="${E(t.title)}" aria-label="Title">`,1)}
   ${f("Due date *",`<input type="date" id="te_due" value="${E(t.due||"")}" aria-label="Due date">`)}${f("Due Time",`<input type="time" id="te_time" value="${E(hm)}" aria-label="Due time">`)}${f("Type",sel("te_type",ty,t.type||"other"))}${f("Status",sel("te_st",["Not Started","In Progress"],t.started?"In Progress":"Not Started"))}
   ${f("Priority",sel("te_pri",PRI.includes(t.priority)||!t.priority?PRI:[...PRI,t.priority],t.priority||"Not Set"),1)}${f("Assigned",sel("te_who",who,t.who),1)}${f("Notes",`<textarea id="te_notes" aria-label="Notes">${E(t.notes)}</textarea>`,1)}</div>
   <div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="cltsave">Save</button></div>`);$(".mbox",m).classList.add("nl-side")}
 /* the full task panel, once the database part of task editing is on */
 function full(t){const c=window.crmClaimOpen&&window.crmClaimOpen();if(!c)return edit(t);const o=c.opp||{};window.crmTaskEdit({id:t.id,is_task:true,opp_id:o.id,quote_number:o.quote_number,customer_name:o.customer_name||c.customer_name,sales_rep:t.who,claim_id:c.id,claim_no:c.claim_no,title:t.title,body:t.title,due_at:t.due,due_ts:t.ts,task_type:t.type,priority:t.priority,notes:t.notes,stage:t.done?"done":t.started?"go":"new"})}
})();
