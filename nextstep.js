/* No next step (Dec 26, 2026): Tasks, "No next step" (#nextstep).
   Leads and open quotes with a move ahead (or no date yet) that have no open task, so nobody is reminded to call. Smart Moving keeps a
   follow-up on every one of them. Select some and add a follow-up to each, a few a day, soonest move first.
   Reads crm_sales 'leads2' and crm_api 'tasks', saves with crm_task_new, one job at a time. Office only: nothing is sent to a customer. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=v=>esc(v==null?"":v),S={rows:null,at:0,run:0,rep:"",st:"",sel:new Set(),busy:false};
const here=()=>(location.hash||"").slice(1)==="nextstep";
const TYPES=[["call","Phone call"],["text","Text"],["email","Email"]];
const ago=t=>{const n=Math.floor((Date.now()-new Date(t))/864e5);return n<1?"today":n===1?"yesterday":n+" days ago"};
async function bucket(b){const out=new Map();for(let off=0;off<2000;){const d=await restCall("crm_sales",{action:"leads2",p:{bucket:b,sort:"service",limit:200,offset:off,rep:"",status:"",lead_status:"",source:"",q:""}},true),L=(d&&d.rows)||[];L.forEach(r=>out.set(r.id,r));off+=L.length;if(!L.length||off>=num(d.total))break}return [...out.values()]}
/* a move date that has gone by belongs to the page Past move date. The task list stops at 300, so the date on the job is checked as well */
const without=(rows,T)=>{const has=new Set((T||[]).filter(t=>!t.done).map(t=>t.opp_id));return rows.filter(r=>!has.has(r.id)&&!(r.follow_up_at&&String(r.follow_up_at).slice(0,10)>=BOOT.today)&&(!r.service_date||r.service_date>=BOOT.today)).sort((a,b)=>(a.service_date||"9").localeCompare(b.service_date||"9"))};
async function load(){const run=++S.run,[T,L]=await Promise.all([api("tasks",{}),bucket("active")]);if(run!==S.run)return;S.rows=without(L,T);
  S.at=Date.now();const ok=new Set(S.rows.map(r=>r.id));[...S.sel].forEach(i=>{if(!ok.has(i))S.sel.delete(i)});draw()}
/* counts of the other Tasks pages, on top of the Tasks page. Kept for five minutes; if they cannot be read, nothing is shown */
let C=null,cAt=0;
const onTasks=()=>(location.hash||"").slice(1)==="tasks";
function strip(){if(!onTasks()||!C)return;let b=$("#ns_strip");if(!b){b=document.createElement("div");b.id="ns_strip";b.className="ns-s";const at=$("#view .tk-tiles");if(!at)return;at.before(b)}
  const L=[["nextstep",C.next,"with no next step"],["pastdate",C.past,"past the move date"],["doubles",C.twice,C.twice===1?"customer with two open jobs":"customers with two open jobs"]].filter(x=>x[1]);
  b.innerHTML=L.map(x=>`<a href="#${x[0]}"><b>${x[1]}</b> ${x[0]==="doubles"?"":x[1]===1?"job ":"jobs "}${x[2]}</a>`).join("");b.hidden=!L.length}
async function counts(){if(C&&Date.now()-cAt<3e5)return strip();const [T,a,k]=await Promise.all([api("tasks",{}),bucket("active"),bucket("booked")]);
  C={next:without(a,T).length,past:[...a,...k].filter(r=>r.service_date&&r.service_date<BOOT.today).length,twice:window.crmDoubles?window.crmDoubles([...k,...a]):0};cAt=Date.now();strip()}
{const prev=VIEWS.tasks;if(prev)VIEWS.tasks=async(...x)=>{const r=await prev(...x);if(onTasks()&&!(window.can&&!window.can("Tasks")))counts().catch(e=>console.warn(e));return r}}
const st=document.createElement("style");st.textContent=".ns-s{display:flex;flex-wrap:wrap;gap:8px 22px;margin:0 0 14px}.ns-s[hidden]{display:none}.ns-s a{color:var(--link)}";document.head.appendChild(st);
const shown=()=>(S.rows||[]).filter(r=>(!S.rep||(r.sales_rep||"")===S.rep)&&(!S.st||r.status===S.st));
const picked=()=>shown().filter(r=>S.sel.has(r.id));
function draw(){if(!here())return;const o=(L,v)=>L.map(x=>`<option value="${E(x[0])}" ${x[0]===v?"selected":""}>${E(x[1])}</option>`).join("");
  let h=ph("Tasks","No next step",'<button class="btn" data-act="nsre">Check again</button>')+(window.crmTaskTabs?window.crmTaskTabs("nextstep"):"");
  if(!S.rows)h+='<p class="mut">Loading…</p>';
  else{const L=shown(),reps=[...new Set(S.rows.map(r=>r.sales_rep).filter(Boolean))].sort();
    h+=`<div class="pd-f"><label>Salesperson<select data-chg="nsf" data-k="rep">${o([["","Everyone"],...reps.map(n=>[n,n])],S.rep)}</select></label><label>Status<select data-chg="nsf" data-k="st">${o([["","Leads and open quotes"],["lead","Leads"],["opportunity","Open quotes"]],S.st)}</select></label></div>
    <h3 class="pd-h">Nobody is reminded to call these <span>${L.length}</span></h3><p class="mut pd-p">Leads and open quotes with the move still ahead and no open task. Soonest move first. The customer is not contacted.</p>
    <div class="pd-b"><span id="ns_n"></span><button class="btn pri" data-act="nsadd" id="ns_a">Add follow-ups</button></div>
    ${L.length?`<div class="tw"><table class="pd-t"><thead><tr><th class="pd-k"><input type="checkbox" data-chg="nsall" aria-label="Select all"></th><th>Move date</th><th>Job</th><th>Salesperson</th><th>Last contact</th><th class="r">Estimate</th></tr></thead><tbody>${L.map(r=>`<tr><td class="pd-k"><input type="checkbox" data-chg="nssel" data-id="${E(r.id)}" ${S.sel.has(r.id)?"checked":""} aria-label="Select #${E(r.quote_number)}"></td><td class="nw">${r.service_date?sdate(r.service_date):"No move date"}</td><td><b><a href="#" data-act="open" data-id="${E(r.id)}">#${E(r.quote_number)} ${E(r.customer_name)}</a></b> ${bdg(r.status)}</td><td>${E(r.sales_rep||"Not assigned")}</td><td class="pd-lc">${r.last_contact?ago(r.last_contact):"No call or text found"}</td><td class="r">${num(r.est_total)?money(r.est_total):"--"}</td></tr>`).join("")}</tbody></table></div>`:"<p>Every open job has a next step.</p>"}`}
  $("#view").innerHTML=h;bar()}
function bar(){const b=$("#ns_a");if(!b)return;const n=picked().length,m=shown().length,h=$("[data-chg=nsall]");b.disabled=!n;$("#ns_n").textContent=n?n+" selected":"Select the jobs to follow up";if(h){h.checked=!!n&&n===m;h.indeterminate=!!n&&n<m}}
/* n jobs, so many a day from the first day on */
const lastDay=(n,first,per)=>addDays(first,Math.ceil(n/per)-1);
const form=()=>({type:$("#ns_t").value,title:$("#ns_b").value.trim(),first:$("#ns_d").value,per:Math.floor(+$("#ns_p").value)});
function say(){const e=$("#ns_say");if(!e)return;const f=form(),n=S.go.length;e.textContent=f.first&&f.per>0?(n<=f.per?`All ${n} on ${sdate(f.first)}.`:`${f.per} a day, the last ones on ${sdate(lastDay(n,f.first,f.per))}.`):""}
CHG.nsf=el=>{S[el.dataset.k]=el.value;draw()};
CHG.nssel=el=>{el.checked?S.sel.add(el.dataset.id):S.sel.delete(el.dataset.id);bar()};
CHG.nsall=el=>{shown().forEach(r=>el.checked?S.sel.add(r.id):S.sel.delete(r.id));$$("[data-chg=nssel]").forEach(x=>x.checked=el.checked);bar()};
CHG.nssay=say;
ACT.nsre=async el=>{el.disabled=true;try{await load()}catch(e){fail(e)}finally{if(el.isConnected)el.disabled=false}};
ACT.nsadd=()=>{S.go=picked();if(!S.go.length||S.busy)return;
  modal(`<h2>Add ${S.go.length} follow-up${S.go.length===1?"":"s"}</h2><p class="mut sml">Each job gets one task for its own salesperson. Soonest move first.</p><div class="grid"><label>Type<select id="ns_t">${TYPES.map(t=>`<option value="${t[0]}">${t[1]}</option>`).join("")}</select></label><label>Task<input id="ns_b" value="Follow up" maxlength="120"></label><label>First day<input type="date" id="ns_d" min="${BOOT.today}" value="${addDays(BOOT.today,1)}" data-chg="nssay"></label><label>How many a day<input type="number" id="ns_p" min="1" max="200" step="1" value="15" data-chg="nssay"></label></div><p id="ns_say" class="sml"></p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="nsgo" id="ns_go">Add follow-ups</button></div>`);say()};
/* one call after the other. It stops at the first error, and only the jobs that did not get a task stay selected */
ACT.nsgo=async el=>{const f=form(),L=S.go,me=(BOOT.me&&BOOT.me.name)||"";if(S.busy)return;if(!f.title)return toast("Write what the task is",true);if(!f.first||f.first<BOOT.today)return toast("Pick today or a later day",true);if(!(f.per>0))return toast("How many a day must be 1 or more",true);
  S.busy=true;el.disabled=true;let done=0,err=null;
  for(let i=0;i<L.length;i++){try{await restCall("crm_task_new",{p:{opp_id:L[i].id,type:f.type,title:f.title,due:addDays(f.first,Math.floor(i/f.per)),who:L[i].sales_rep||me}},true);done++;S.sel.delete(L[i].id);if(el.isConnected)el.textContent=`${done} of ${L.length}`}catch(e){err=e;break}}
  S.busy=false;BOOT_AT=0;C=null;closeModal();if(err){toast(`${done} of ${L.length} added, then it stopped: ${err.message||err}. Check the list before trying again.`,true)}else toast(`${done} follow-up${done===1?"":"s"} added`);
  try{await load()}catch(e){fail(e)}};
VIEWS.nextstep=async()=>{await reboot();if(!here())return;
  if(window.can&&!window.can("Tasks")){$("#view").innerHTML=ph("Tasks","No next step")+'<p>Your role does not have access to tasks.</p>';return}
  draw();if(Date.now()-S.at>6e4){try{await load()}catch(e){fail(e)}}};
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
})();
