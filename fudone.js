/* The follow-up a call was for (Dec 29, 2026), like the "complete the task" question of HubSpot and Pipedrive after a call.
   Of 19 follow-ups that were due, 12 had already been called and nobody ticked them off, so the task list looked worse than it was.
   When a job has an open call follow-up that is due and the customer was called on or after that day (logged here or seen by RingCentral), a line above the composer asks if it is finished:
   Done, or again on another day. Nothing is ticked off by itself and nothing is sent. salestab.js draws it through window.crmFuStrip. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),hid=new Set();let busy=false,L=null; /* L: the last one ticked off here, for Undo */
const la=t=>new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),today=()=>(BOOT&&BOOT.today)||la(Date.now());
const plus=n=>{const d=new Date(today()+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const day=d=>d===today()?"today":d===plus(-1)?"yesterday":new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
const what=a=>String(a.title||a.body||"").trim()||"Follow up";
/* days the customer was called: a call logged here, or one from the phone system. A call the customer made counts only when somebody talked */
const calls=()=>[...(P.activities||[]).filter(a=>a.kind==="call"&&!a.deleted&&a.created_at).map(a=>+new Date(a.created_at)),
  ...(P.comms||[]).filter(c=>c.channel==="call"&&c.at&&(/^out/i.test(c.direction||"")||Number(c.dur==null?c.duration_sec:c.dur)>=60)).map(c=>+new Date(c.at))].filter(t=>t>0);
const due=()=>{const C=calls();if(!C.length)return [];
  return (P.activities||[]).filter(a=>a.kind==="task"&&!a.done&&!a.deleted&&a.due_at&&(a.task_type||"call")==="call"&&!hid.has(a.id)&&String(a.due_at).slice(0,10)<=today()&&!(a.due_ts&&+new Date(a.due_ts)>Date.now()))
    .map(a=>{const d=String(a.due_at).slice(0,10),made=a.created_at?+new Date(a.created_at):0,at=C.filter(t=>t>made&&la(t)>=d).sort((x,y)=>y-x)[0];return at?{a,d,at}:null}).filter(Boolean).sort((x,y)=>x.d<y.d?-1:1).slice(0,3)};
window.crmFuStrip=()=>{if(!P||!P.opp)return "";const D=due(),u=L&&L.opp===P.opp.id&&Date.now()-L.at<6e4;if(!D.length&&!u)return "";
  return `<div class="fd-s" role="status">${D.map(x=>`<div class="fd-r"><span>Called ${E(day(la(x.at)))}. Is this follow-up finished? <b>${E(what(x.a).slice(0,120))}</b> <span class="mut">(due ${E(day(x.d))})</span></span><span class="fd-b"><button class="st-chip" data-act="fddone" data-id="${E(x.a.id)}">Done</button><button class="st-chip" data-act="fdagain" data-id="${E(x.a.id)}" data-n="1" title="Finishes this one and adds the same follow-up for tomorrow">Again tomorrow</button><button class="st-chip" data-act="fdagain" data-id="${E(x.a.id)}" data-n="3" title="Finishes this one and adds the same follow-up in 3 days">In 3 days</button><button class="st-lnk" data-act="fdhide" data-id="${E(x.a.id)}">Not yet</button></span></div>`).join("")}${u?`<div class="fd-r"><span>Follow-up done: ${E(L.what)}</span><span class="fd-b"><button class="st-lnk" data-act="fdundo">Undo</button></span></div>`:""}</div>`};
/* redraws only this line, so what is typed in the box stays */
const paint=()=>{const b=document.getElementById("fd_box");if(b)b.innerHTML=window.crmFuStrip()};
const here=id=>P&&P.opp&&P.opp.id===id;
const lock=on=>{busy=on;document.querySelectorAll(".fd-s button").forEach(b=>b.disabled=on)};
const take=(b,id)=>{BOOT_AT=0;if(here(id)){setBundle(b);if((location.hash||"").slice(1)==="opp")renderOpp()}};
const task=id=>(P&&P.activities||[]).find(a=>String(a.id)===String(id));
ACT.fddone=async el=>{const a=task(el.dataset.id);if(busy||!a)return;const id=P.opp.id;lock(true);
  try{const b=await api("activity_done",{id:a.id,done:true});L={opp:id,id:a.id,what:what(a),at:Date.now()};take(b,id);toast("Follow-up done")}catch(e){fail(e)}finally{lock(false);paint()}};
ACT.fdundo=async()=>{const x=L;if(busy||!x)return;lock(true);
  try{const b=await api("activity_done",{id:x.id,done:false});L=null;take(b,x.opp);toast("The follow-up is open again")}catch(e){fail(e)}finally{lock(false);paint()}};
ACT.fdagain=async el=>{const a=task(el.dataset.id),n=Number(el.dataset.n)||1;if(busy||!a)return;const id=P.opp.id,d=plus(n);lock(true);let added=false;
  try{let b=await api("activity_add",{opp_id:id,kind:"note",body:"",followup:{due_at:d,task_type:a.task_type||"call",body:what(a)}});added=true;
    b=await api("activity_done",{id:a.id,done:true});L=null;take(b,id);toast("Next follow-up "+(n===1?"tomorrow":day(d)))}
  catch(e){if(added){hid.add(a.id);toast("The new follow-up was added, but the old one could not be finished. Tick it off under Tasks.",true)}else fail(e)}finally{lock(false);paint()}};
ACT.fdhide=el=>{const a=task(el.dataset.id);if(a)hid.add(a.id);paint()};
const st=document.createElement("style");
st.textContent=`.fd-s{border-bottom:1px solid var(--line);padding:8px 16px;font-size:13px}.fd-r{display:flex;gap:8px 14px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:3px 0}.fd-r>span:first-child{flex:1 1 260px;overflow-wrap:anywhere}.fd-b{display:flex;gap:6px;align-items:center;flex-wrap:wrap}@media(max-width:700px){.fd-s{padding:8px 12px}}`;
document.head.appendChild(st);
})();
