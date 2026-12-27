/* Quick Steps (Dec 27, 2026), like the macros of Zendesk and Close: one click on a job writes a note, changes the lead status, marks the
   follow-ups due today as done, plans the next follow-up and puts a template in the message box. The message is never sent from here:
   the salesperson reads it and presses Send. Button in the head of the job's Sales tab (salestab.js calls window.crmQuickBtn).
   Admins change the list, it is the settings entry "quick_steps". Saving uses crm_api activity_add, activity_done and save_opp. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof CHG==="undefined")return;
const E=s=>esc(s==null?"":String(s)),admin=()=>((BOOT||{}).me||{}).role==="admin",MAX=12;
const DEF=[
 {id:"noans",name:"No answer, try tomorrow",note:"Called, no answer.",done:true,days:1,ftype:"call",ftext:"Call again"},
 {id:"thinks",name:"Customer is thinking about it",note:"The customer is thinking about it.",done:true,days:2,ftype:"call",ftext:"Ask if they decided"},
 {id:"items",name:"Waiting for the item list",note:"Waiting for the customer to send the item list.",done:true,days:1,ftype:"call",ftext:"Ask for the item list"}];
const TYPES=[["call","Call"],["text","Text"],["email","Email"]];
const list=()=>Array.isArray(SET.quick_steps)?SET.quick_steps:DEF;
const today=()=>BOOT.today||new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const stages=()=>lines(SET.lead_statuses),tpls=()=>(SET.templates||[]).filter(t=>t.name&&(t.kind==="text"||t.kind==="email"));
const open=()=>["lead","opportunity"].includes(P.opp.status);
const dueNow=()=>(P.activities||[]).filter(a=>a.kind==="task"&&!a.done&&a.due_at&&String(a.due_at).slice(0,10)<=today());
const dayWord=n=>n===1?"tomorrow":"in "+n+" days";
/* what one step does, in words */
function says(s){const L=[];
  if(s.note)L.push(`Note: "${s.note}"`);
  if(s.status)L.push("Lead status: "+s.status);
  if(s.done)L.push("Follow-ups due by today are marked done");
  if(num(s.days)>0)L.push(`${(TYPES.find(t=>t[0]===s.ftype)||TYPES[0])[1]} ${dayWord(num(s.days))}: ${s.ftext||"Follow up"}`);
  if(s.tpl)L.push(`${s.tkind==="email"?"Email":"Text"} "${s.tpl}" in the box, not sent`);
  return L}
window.crmQuickBtn=()=>`<button class="st-chip" data-act="qsopen">Quick Steps</button>`;
let busy=false,W=[];
const foot=h=>`<div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px">${h}</div>`;
ACT.qsopen=()=>{if(!P||!P.opp)return;const L=list();
  modal(`<h2>Quick Steps</h2><p class="mut sml">One click does everything written under the name. Messages are only put in the box. You press Send.</p>
   ${L.length?L.map((s,i)=>`<button class="qs-b" data-act="qsrun" data-n="${i}"><b>${E(s.name)}</b>${says(s).map(x=>`<span>${E(x)}</span>`).join("")}</button>`).join(""):`<p class="mut">There are no quick steps yet.</p>`}
   ${foot(`${admin()?'<button class="btn" data-act="qsedit">Change the List</button>':""}<button class="btn" data-act="closemodal">Close</button>`)}`)};
ACT.qsrun=async el=>{const s=list()[+el.dataset.n];if(!s||busy||!P||!P.opp)return;const o=P.opp,id=o.id,on=()=>P&&P.opp&&P.opp.id===id;
  const st=s.status&&s.status!==o.lead_status?s.status:"",old=s.done?dueNow().map(a=>a.id):[],days=num(s.days);
  if(st&&!open())return toast("The lead status can only be changed on an open lead. Nothing was saved.",true);
  busy=true;$$(".qs-b").forEach(b=>b.disabled=true);const bad=[];let B=null;
  try{
    if(s.note||days>0){const p={opp_id:id,kind:"note",body:s.note||""};if(days>0)p.followup={due_at:addDays(today(),days),task_type:s.ftype||"call",body:s.ftext||"Follow up"};B=await api("activity_add",p)}
    /* the note is saved now: a later part that fails is named and must not add the note a second time */
    for(const x of old)try{B=await api("activity_done",{id:x,done:true})}catch(_){if(!bad.includes("the old follow-ups"))bad.push("the old follow-ups")}
    if(st)try{B=await api("save_opp",{id,patch:{lead_status:st}})}catch(_){bad.push("the lead status")}
    BOOT_AT=0;if(window.crmNextStale)window.crmNextStale();closeModal();
    if(on()&&B&&B.opp&&B.opp.id===id){setBundle(B);if(typeof window.smSalesTab==="function"&&ST.otab==="sales")window.smSalesTab()}
    toast(!bad.length?s.name+": done":(B?"Saved, but not ":"Not saved: ")+bad.join(" and "),!!bad.length);
    if(s.tpl&&on())await put(s,id)}
  catch(e){fail(e)}finally{busy=false;$$(".qs-b").forEach(b=>b.disabled=false)}};
/* the template goes into the box; a message somebody already started stays */
async function put(s,id){const em=s.tkind==="email",o=P.opp;
  if(!tpls().some(t=>t.name===s.tpl&&t.kind===(em?"email":"text")))return toast(`The template "${s.tpl}" does not exist any more`,true);
  if(em?!o.email:!o.phone)return toast(em?"This customer has no email address":"This customer has no phone number",true);
  (em?ACT.stmailto:ACT.sttext)();await new Promise(z=>setTimeout(z,60));if(!P.opp||P.opp.id!==id||!$("#st-root"))return;
  const b=$(em?"#st_ed":"#st_body");
  if($("#mf_dr")||b&&String(em?b.innerText:b.value).trim())toast("There was already a message in the box, so the template was not used",true);
  else ACT.sttpl({dataset:{n:s.tpl}});
  if(b){b.scrollIntoView({block:"center"});b.focus({preventScroll:true})}}
/* ---------- the list, admins only ---------- */
const sel=(f,L,v)=>`<select data-qs="${f}">${L.map(x=>`<option value="${E(x[0])}" ${x[0]===v?"selected":""}>${E(x[1])}</option>`).join("")}</select>`;
function row(s,i){const T=tpls().map(t=>[t.kind+"|"+t.name,(t.kind==="email"?"Email: ":"Text: ")+t.name]),tv=s.tpl?(s.tkind||"text")+"|"+s.tpl:"",S=stages().map(x=>[x,x]);
  if(tv&&!T.some(x=>x[0]===tv))T.push([tv,s.tpl+" (does not exist any more)"]);if(s.status&&!S.some(x=>x[0]===s.status))S.push([s.status,s.status]);
  return `<fieldset class="qs-e" data-i="${i}"><div class="grid"><label class="w2">Name<input data-qs="name" maxlength="60" value="${E(s.name)}"></label><label class="w2">Note on the job<input data-qs="note" maxlength="300" value="${E(s.note)}"></label>
   <label>Lead status${sel("status",[["","Leave as it is"],...S],s.status||"")}</label><label>Next follow-up in days<input data-qs="days" type="number" min="0" max="365" placeholder="None" value="${num(s.days)>0?num(s.days):""}"></label>
   <label>Follow-up type${sel("ftype",TYPES,s.ftype||"call")}</label><label>Follow-up text<input data-qs="ftext" maxlength="120" value="${E(s.ftext)}"></label>
   <label class="w2">Template to put in the box${sel("tpl",[["","None"],...T],tv)}</label></div>
   <div class="qs-l"><label><input type="checkbox" data-qs="done" ${s.done?"checked":""}> Mark follow-ups due by today as done</label><button class="btn sm" data-act="qsdel" data-n="${i}">Remove</button></div></fieldset>`}
function read(){return $$(".qs-e").map((f,i)=>{const g=k=>$(`[data-qs="${k}"]`,f),v=k=>g(k).value.trim(),t=v("tpl"),c=t.indexOf("|"),d=Math.round(num(v("days")));
  return {id:(W[i]||{}).id||"q"+Date.now().toString(36)+i,name:v("name"),note:v("note"),status:v("status"),days:d>0?Math.min(365,d):0,ftype:v("ftype"),ftext:v("ftext"),tkind:t?t.slice(0,c):"",tpl:t?t.slice(c+1):"",done:g("done").checked}})}
function edit(){modal(`<h2>Quick Steps</h2><p class="mut sml">Everybody in the office uses this list. Leave a part empty to skip it. A changed lead status can start your own automation rules, the same as when it is changed by hand.</p>${W.map(row).join("")}
  ${W.length<MAX?'<button class="btn" data-act="qsadd">Add a Step</button>':""}${foot('<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="qssave">Save</button>')}`,true)}
ACT.qsedit=()=>{if(!admin())return;W=list().map(s=>({...s}));edit()};
ACT.qsadd=()=>{W=read();W.push({name:"",days:0,ftype:"call"});edit();const L=$$('[data-qs="name"]');if(L.length)L[L.length-1].focus()};
ACT.qsdel=el=>{W=read();W.splice(+el.dataset.n,1);edit()};
ACT.qssave=async el=>{const L=read();if(L.some(s=>!s.name))return toast("Give every step a name",true);
  const no=L.find(s=>!says(s).length);if(no)return toast(`"${no.name}" does nothing yet`,true);
  el.disabled=true;try{await api("setting_save",{key:"quick_steps",value:L});SET.quick_steps=L;toast("Quick steps saved");if(P&&P.opp)ACT.qsopen();else closeModal()}catch(e){el.disabled=false;fail(e)}};
const st=document.createElement("style");
st.textContent=`.qs-b{display:block;width:100%;text-align:left;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:4px;padding:10px 12px;margin:0 0 8px;cursor:pointer;font:inherit}.qs-b:hover,.qs-b:focus-visible{border-color:var(--accent)}.qs-b b{display:block;font-weight:600}.qs-b span{display:block;font-size:13px;opacity:.8;overflow-wrap:anywhere}.qs-b:disabled{opacity:.6;cursor:default}
.qs-e{border:1px solid var(--line);border-radius:4px;margin:0 0 12px;padding:12px;min-width:0}.qs-l{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-top:8px}#modal .qs-l label{display:flex;flex-direction:row;align-items:center;gap:8px;margin:0}#modal .qs-l input{width:auto;margin:0}`;
document.head.appendChild(st);
})();
