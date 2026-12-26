/* New Task and New Follow-up (Dec 26, 2026): side panels laid out like Smart Moving's, opened from the plus menu, the Tasks page and a claim.
   Saves with crm_task_new (one task, never sent twice). A task always sits on an opportunity. Office only: nothing is sent to a customer. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof CHG==="undefined")return;
const E=s=>esc(s==null?"":String(s)),TYPES=[["call","Phone call"],["text","Text"],["email","Email"],["other","Other"]],PRI=["Not Set","Low","Medium","High"];
let N={},seq=0;
const tpl=()=>{const L=SET["smx:workflow-automation/task-templates"];return (Array.isArray(L)?L:[]).filter(t=>t&&!t.crmDeleted&&(t.tasks||[]).length)};
const oname=o=>o.customer_name||[o.first_name,o.last_name].filter(Boolean).join(" ")||"(no name)";
const people=()=>{const me=BOOT.me&&BOOT.me.name,L=repNames();return me&&!L.includes(me)?[me,...L]:L};
const oppBox=()=>N.opp?`<div class="tn-pk"><span>#${E(N.opp.quote_number)} ${E(oname(N.opp))}</span>${N.lock?"":'<a href="#" data-act="tnclear" aria-label="Remove">✕</a>'}</div>`:'<a href="#" class="tn-add" data-act="tnfind">+ Add an opportunity</a>';
const cusBox=()=>N.opp?`<div class="tn-pk"><span>${E(oname(N.opp))}</span></div>`:'<a href="#" class="tn-add" data-act="tnfind">+ Add a customer</a>';
const clBox=()=>N.claim?`<div class="tn-pk"><span>${E(N.claim.claim_no)}</span>${N.lock?"":'<a href="#" data-act="tnclaimx" aria-label="Remove">✕</a>'}</div>`:N.opp?'<a href="#" class="tn-add" data-act="tnclaim">+ Add a claim</a>':'<span class="tn-add off">+ Add a claim</span>';
function draw(){const s=(id,h)=>{const e=$(id);if(e)e.innerHTML=h};s("#tn_opp",oppBox());s("#tn_cus",cusBox());s("#tn_cl",clBox());ready()}
function ready(){const b=$("#tn_go");if(b)b.disabled=!(N.opp&&$("#tn_title").value.trim()&&$("#tn_due").value)}
const finder=()=>`<div id="tn_find" hidden><input type="search" id="tn_q" placeholder="Name, phone or quote #" autocomplete="off" aria-label="Find customer"><div id="tn_res"></div></div>`;
const time=()=>'<div id="tn_tw"><a href="#" class="tn-add" data-act="tntime">+ Add Time</a></div>';
const f=(l,h,w)=>`<div class="tn-f${w?" w":""}"><span class="tn-l">${l}</span>${h}</div>`;
const sel=(id,L,v)=>`<select id="${id}" aria-label="${id.slice(3)}">${L.map(x=>{const [a,b]=Array.isArray(x)?x:[x,x];return `<option value="${E(a)}" ${a===v?"selected":""}>${E(b)}</option>`}).join("")}</select>`;
function open(kind,pre){N=Object.assign({kind},pre||{});const task=kind==="task",me=(BOOT.me&&BOOT.me.name)||"",T=tpl();
  const who=sel("tn_who",people(),(N.opp&&N.opp.sales_rep)||me),type=sel("tn_type",TYPES,"call"),title='<input id="tn_title" autocomplete="off" placeholder="Title" aria-label="Title">',
    due=`<input type="date" id="tn_due" value="${addDays(BOOT.today,1)}" aria-label="Due date">`,notes='<textarea id="tn_notes" placeholder="Notes" aria-label="Notes"></textarea>';
  const body=task?`${f("Task Template",`<select id="tn_tpl" data-chg="tntpl" aria-label="Task template"><option value="">Please select one...</option>${T.map((t,i)=>`<optgroup label="${E(t.name)}">${t.tasks.map((k,j)=>`<option value="${i}.${j}">${E(k.title)}</option>`).join("")}</optgroup>`).join("")}</select>`,1)}
    ${f("Title *",title,1)}${f("Customer",'<div id="tn_cus"></div>'+finder(),1)}${f("Opportunity *",'<div id="tn_opp"></div>')}${f("Claim",'<div id="tn_cl"></div>')}
    ${f("Due date *",due)}${f("Due Time",time())}${f("Type",type)}${f("Status",sel("tn_st",["Not Started","In Progress"],""))}${f("Priority *",sel("tn_pri",PRI,"Not Set"),1)}${f("Assigned *",who,1)}${f("Notes",notes,1)}`
   :`${f("Opportunity *",'<div id="tn_opp"></div>'+finder(),1)}${f("Type *",type,1)}${f("Title *",title,1)}${f("Assigned To *",who,1)}${f("Due Date *",due)}${f("Due Time",time())}${f("Notes",notes,1)}`;
  const m=modal(`<div class="nl-h"><b>${task?"Create New Task":"Create New Follow-up"}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="tn-g">${body}</div>
   <div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" id="tn_go" data-act="tnsave" disabled>${task?"Create":"Create Follow-up"}</button></div>`);
  const b=$(".mbox",m);if(b)b.classList.add("nl-side");b.addEventListener("input",e=>{if(e.target.id==="tn_q")look(e.target.value);else ready()});draw();$("#tn_title").focus()}
async function look(q){q=q.trim();const n=++seq;if(q.length<2){$("#tn_res").innerHTML="";return}
  await new Promise(r=>setTimeout(r,300));if(n!==seq)return;
  try{const d=await api("opps",{view:"all",q,limit:8,offset:0});if(n!==seq||!$("#tn_res"))return;N.found=d.rows||[];
    $("#tn_res").innerHTML=N.found.map((o,i)=>`<a href="#" class="tn-r" data-act="tnpick" data-i="${i}">#${E(o.quote_number)} ${E(oname(o))}<small>${E(o.phone||"")}</small></a>`).join("")||'<p class="mut sml">No match.</p>'}catch(e){fail(e)}}
Object.assign(ACT,{
 tkadd:()=>open("task"),
 tnfollow:()=>open("follow"),
 tnfind:()=>{const b=$("#tn_find");b.hidden=!b.hidden;if(!b.hidden)$("#tn_q").focus()},
 tnpick:el=>{N.opp=N.found[+el.dataset.i];N.claim=null;$("#tn_find").hidden=true;const w=$("#tn_who"),r=N.opp.sales_rep;if(r&&[...w.options].some(o=>o.value===r))w.value=r;draw()},
 tnclear:()=>{N.opp=N.claim=null;draw()},
 tnclaimx:()=>{N.claim=null;draw()},
 tnclaim:async()=>{const o=N.opp;try{const d=await restCall("crm_claims_api",{action:"list",p:{}},true),L=(d.rows||[]).filter(c=>c.opp_id===o.id||String(c.job_no||"")===String(o.quote_number));if(N.opp!==o)return;
   if(!L.length)return toast("This job has no claim");if(L.length===1){N.claim=L[0];return draw()}
   N.cls=L;$("#tn_cl").innerHTML=L.map((c,i)=>`<a href="#" class="tn-add" data-act="tnclpick" data-i="${i}">${E(c.claim_no)}</a>`).join(" ")}catch(e){fail(e)}},
 tnclpick:el=>{N.claim=N.cls[+el.dataset.i];draw()},
 tntime:()=>{$("#tn_tw").innerHTML='<input type="time" id="tn_time" aria-label="Due time">';$("#tn_time").focus()},
 tnsave:async el=>{const v=id=>{const x=$(id);return x?x.value:""};if(!N.opp||!v("#tn_title").trim()||!v("#tn_due"))return;el.disabled=true;
   try{await restCall("crm_task_new",{p:{opp_id:N.opp.id,claim_id:N.claim?N.claim.id:"",title:v("#tn_title").trim(),type:v("#tn_type"),who:v("#tn_who"),due:v("#tn_due"),time:v("#tn_time"),notes:v("#tn_notes"),priority:v("#tn_pri")==="Not Set"?"":v("#tn_pri"),started:v("#tn_st")==="In Progress"}},true);
     const t=N.kind==="task";closeModal();BOOT_AT=0;toast(t?"Task created":"Follow-up created");route()}catch(e){el.disabled=false;fail(e)}},
 clmtask:()=>{const c=window.crmClaimOpen&&window.crmClaimOpen();if(!c)return;if(!c.opp||!c.opp.id)return toast("Link this claim to a job first",true);open("task",{opp:Object.assign({customer_name:c.customer_name},c.opp),claim:{id:c.id,claim_no:c.claim_no},lock:true})}});
CHG.tntpl=el=>{if(!el.value)return;const [i,j]=el.value.split("."),k=tpl()[i].tasks[j];$("#tn_title").value=k.title;$("#tn_notes").value=k.notes||"";if(!k.from)$("#tn_due").value=addDays(BOOT.today,Math.max(0,Number(k.days)||0));ready()};
/* Tasks card on a claim */
window.crmClaimTasks=async(id,box)=>{let L;try{L=await restCall("crm_claim_tasks",{p:{claim_id:id}},true)}catch(e){L=null}if(!box.isConnected)return;
  if(!Array.isArray(L))return box.innerHTML='<p class="mut sml">Tasks could not be loaded.</p>';
  const ty=Object.fromEntries(TYPES);box.innerHTML=L.length?`<div class="tw"><table><thead><tr><th>Title</th><th>Due Date</th><th>Due Time</th><th>Type</th><th>Status</th><th>Priority</th><th></th></tr></thead><tbody>${L.map(t=>`<tr><td>${E(t.title)}</td><td>${sdate(t.due)}</td><td>${t.ts?new Date(t.ts).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:"America/Los_Angeles"}):"--"}</td><td>${E(ty[t.type]||t.type||"")}</td><td>${t.done?"Completed":t.started?"In Progress":"Not Started"}</td><td>${E(t.priority||"Not Set")}</td><td>${t.done?"":`<button class="btn sm" data-act="taskdone" data-id="${t.id}">✓ Done</button>`}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut sml">No tasks found.</p>'};
})();
