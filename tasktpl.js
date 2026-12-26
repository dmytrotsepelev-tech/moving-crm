/* Task templates on a job (Dec 26, 2026). Smart Moving keeps named lists of tasks under Settings, Workflow Automation, Task Templates;
   the CRM had that settings page (smset.js) but nothing used the lists. Here "Apply Task Template" on the Sales tab shows a list with who
   and when, every line can be changed or left out, and Create adds them as normal follow-ups (crm_sales_tab fu_create, one at a time
   because that action is never sent twice). A task's date counts from today, or from the move date (from: "before" / "after").
   Tasks are for the office only; nothing here texts or emails anyone. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof SET==="undefined")return;
const KEY="smx:workflow-automation/task-templates",E=s=>esc(s==null?"":String(s)),admin=()=>BOOT.me&&BOOT.me.role==="admin";
const list=()=>(Array.isArray(SET[KEY])?SET[KEY]:[]).filter(t=>t&&!t.crmDeleted&&(t.tasks||[]).length);
const STARTERS=[
 {name:"Booked move",tasks:[
  {title:"Check that the contract is signed and the deposit is paid",assign:"sales_rep",days:1},
  {title:"Go over inventory, stairs, elevator and parking with the customer",assign:"sales_rep",days:3,from:"before"},
  {title:"Confirm the arrival window with the customer",assign:"move_coordinator",days:1,from:"before"},
  {title:"Ask how the move went",assign:"cs_rep",days:1,from:"after"}]},
 {name:"Storage move in",tasks:[
  {title:"Check that the storage account and monthly payment are set up",assign:"sales_rep",days:1},
  {title:"Check that the storage inventory and photos are saved",assign:"move_coordinator",days:1,from:"after"},
  {title:"Ask about the delivery date",assign:"sales_rep",days:30,from:"after"}]}];
const plus=(d,n)=>{const x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
/* never in the past: a "3 days before" task on a move that is tomorrow is due today */
function due(t,o){const n=Math.max(0,Number(t.days)||0),mv=String(o.service_date||"").slice(0,10),today=BOOT.today;
  if(!t.from)return plus(today,n);
  if(!mv)return "";
  const d=plus(mv,t.from==="before"?-n:n);return d<today?today:d}
function who(t,o){const names=repNames(),ex=o.extra||{},rep=o.sales_rep||BOOT.me.name,
  v=t.assign==="move_coordinator"?ex.coordinator||rep:!t.assign||t.assign==="sales_rep"||t.assign==="cs_rep"?rep:t.assign;
  return {v,names:names.includes(v)?names:[v,...names]}}
let cur=null;
const lines=()=>{const o=P.opp,t=list().find(x=>x.id===cur)||list()[0];if(!t)return "";
  return t.tasks.map((k,i)=>{const w=who(k,o);return `<div class="tt-l" data-i="${i}"><input type="checkbox" class="tt-on" checked aria-label="Create this task">
   <div><input class="tt-t" value="${E(k.title)}" aria-label="Title">${k.notes?`<div class="sml mut">${E(k.notes)}</div>`:""}</div>
   <select class="tt-w" aria-label="Assigned to">${opts(w.names,w.v,false)}</select><input type="date" class="tt-d" value="${due(k,o)}" aria-label="Due date"></div>`}).join("")};
const st=document.createElement("style");
st.textContent=`.tt-l{display:grid;grid-template-columns:22px minmax(0,1fr) 170px 145px;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}.tt-l input[type=checkbox]{width:16px;height:16px;margin:0}
@media(max-width:700px){.tt-l{grid-template-columns:22px minmax(0,1fr) minmax(0,1fr)}.tt-l>div{grid-column:2/4}.tt-l .tt-w{grid-column:2}}`;
document.head.appendChild(st);
function show(){const L=list(),o=P.opp;
  if(!L.length)return modal(`<h2>Apply Task Template</h2><p>A task template is a saved list of things to do that you can put on a job with one click. There are none yet.</p>
   ${admin()?`<p class="mut sml">Start with these two and change them any time under Settings, Task Templates: ${STARTERS.map(s=>`${s.name} (${s.tasks.length} tasks)`).join(" and ")}.</p>`:'<p class="mut sml">An admin adds them under Settings, Task Templates.</p>'}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button>${admin()?'<button class="btn pri" data-act="ttstart">Add these two</button>':""}</div>`);
  if(!L.some(t=>t.id===cur))cur=L[0].id;
  modal(`<h2>Apply Task Template</h2><label style="display:block;margin:10px 0 6px">Template<select data-chg="ttpick">${L.map(t=>`<option value="${E(t.id)}" ${t.id===cur?"selected":""}>${E(t.name)}</option>`).join("")}</select></label>
   ${o.service_date?"":'<p class="mut sml">This job has no move date yet, so pick a date for the tasks that count from it.</p>'}<div id="tt_l">${lines()}</div>
   <p class="mut sml" style="margin:10px 0 0">These are tasks for the office. Nothing is sent to the customer.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ttgo">Create Tasks</button></div>`,true)}
Object.assign(ACT,{
 ttopen:()=>{if(typeof P!=="undefined"&&P&&P.opp)show()},
 ttstart:async el=>{if(!admin())return;el.disabled=true;
   const v=[...(Array.isArray(SET[KEY])?SET[KEY]:[]),...STARTERS.map(s=>({id:"crm-"+Math.random().toString(36).slice(2,10),...s}))];
   try{await api("setting_save",{key:KEY,value:v});SET[KEY]=v;toast("Task templates added");show()}catch(e){el.disabled=false;fail(e)}},
 ttgo:async el=>{const id=P.opp.id,R=[...document.querySelectorAll("#tt_l .tt-l")].filter(r=>$(".tt-on",r).checked&&!r.dataset.done);
   if(!R.length)return toast("Tick at least one task",true);
   if(R.some(r=>!$(".tt-t",r).value.trim()))return toast("Each task needs a title",true);
   if(R.some(r=>!$(".tt-d",r).value))return toast("Pick a due date for each task",true);
   const t=list().find(x=>x.id===cur);el.disabled=true;let n=0,last=null;
   try{for(const r of R){last=await restCall("crm_sales_tab",{p:{opp_id:id,action:"fu_create",type:"other",title:$(".tt-t",r).value.trim(),who:$(".tt-w",r).value,due:$(".tt-d",r).value,time:"",notes:(t&&t.tasks[+r.dataset.i]||{}).notes||""}},true);
      n++;r.dataset.done="1";r.style.opacity=".45";$(".tt-on",r).disabled=true}
    closeModal();toast(n+(n===1?" task":" tasks")+" added")}
   catch(e){el.disabled=false;fail(e)}
   if(n){BOOT_AT=0;window.crmSalesTabSet&&window.crmSalesTabSet(id,last)}}});
CHG.ttpick=el=>{cur=el.value;$("#tt_l").innerHTML=lines()};
})();
