/* Not answered (Dec 26, 2026): Tasks, "Not answered" (#noanswer), like the shared inbox of HubSpot and Front. Customers whose text or voicemail of the last 30 days has had no text and no call from us since.
   The inbox drops a message as soon as somebody opens it. This list keeps it until the customer really got an answer, or somebody presses Hide (on this computer only).
   Reads crm_inbox 'list' and sends nothing. "Write back" opens the job with the text box ready. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),KEY="crm_noans",S={rows:null,at:0,rep:"",run:0};
const here=()=>(location.hash||"").slice(1)==="noanswer";
const hid=()=>{try{const a=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(a)?a:[]}catch(_){return[]}},id=r=>(r.phone||r.key||"")+"|"+r.at;
const STOP=/^\W*(stop|stop ?all|unsubscribe|opt ?out|remove me)\W*$/i;
/* only the whole message counts: "ok" is short, "ok, can you come Friday?" needs an answer */
const SHORT=/^\W*((ok(ay)?|k|yes|yep|yeah|no|nope|sure|great|perfect|awesome|cool|got it|sounds good|will do|confirm(ed)?|thanks?|thank you|ty|you too|liked|loved|have a (good|great|nice) (day|one|night|weekend)|so much|very much|sir|you)\W*)+$|^(liked|loved|laughed at|emphasized) [“"]/i;
const ago=t=>{const h=Math.max(0,(Date.now()-Date.parse(t))/36e5);return h<1?"less than an hour":h<24?Math.floor(h)+(Math.floor(h)===1?" hour":" hours"):Math.floor(h/24)+(Math.floor(h/24)===1?" day":" days")};
const tel=p=>{const d=String(p||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:p||""};
async function load(){const run=++S.run,d=await restCall("crm_inbox",{action:"list",p:{}},true);if(run!==S.run)return;S.v2=!!(d&&d.v2);S.rows=((d&&d.rows)||[]).filter(r=>!r.answered);S.at=Date.now();
  try{const m=await restCall("crm_missed_open",{},true);if(run===S.run)S.missed=(m&&m.rows)||[]}catch(_){}}
/* missed calls: the last call was missed and nobody called back. A call back takes the person off the list by itself */
const mline=r=>`<tr><td class="nw">${E(ago(r.at))}</td><td><b>${r.opp_id?`<a href="#" data-act="open" data-id="${E(r.opp_id)}">${r.quote?"#"+E(r.quote)+" ":""}${E(r.name||tel(r.phone))}</a>`:E(tel(r.phone))}</b> ${r.status?bdg(r.status):'<span class="mut sml">not in the CRM</span>'}<small>${[r.name?tel(r.phone):"",r.rep].filter(Boolean).map(E).join(" · ")}</small></td>
  <td class="na-m">${r.n>1?`Called ${r.n} times`:"Called once"}${r.vm?", left a voicemail":""}${r.texted?", got a text but no call":""}.${r.line?` <span class="mut">Number: ${E(r.line)}</span>`:""}</td><td class="nw na-b">${ACT.sbcall?`<button class="btn sm pri" data-act="sbcall" data-p="${E(r.phone)}">Call</button>`:""}${!r.opp_id&&window.crmNewOpp?`<button class="btn sm" data-act="namlead" data-p="${E(r.phone)}">Add as a lead</button>`:""}<button class="btn sm" data-act="namhide" data-k="${E(id(r))}" title="Hides it on this computer">Hide</button></td></tr>`;
const line=(r,i)=>`<tr><td class="nw">${E(ago(r.at))}</td><td><b>${r.opp_id?`<a href="#" data-act="open" data-id="${E(r.opp_id)}">${r.quote?"#"+E(r.quote)+" ":""}${E(r.name||tel(r.phone))}</a>`:E(r.name||tel(r.phone))}</b> ${r.status?bdg(r.status):'<span class="mut sml">not in the CRM</span>'}<small>${[r.name?tel(r.phone):"",r.rep].filter(Boolean).map(E).join(" · ")}</small></td>
  <td class="na-m">${r.channel==="voicemail"?`<span class="mut">Voicemail${r.secs?", "+E(r.secs)+" seconds":""}.</span> `:r.channel==="email"?`<span class="mut">Email${r.subject?", "+E(r.subject):""}.</span> `:""}${E(r.text||"")}</td><td class="nw na-b">${r.opp_id?`<button class="btn sm pri" data-act="nawrite" data-id="${E(r.opp_id)}" data-ch="${E(r.channel||"")}">Write back</button>`:window.crmNewOpp?`<button class="btn sm" data-act="nalead" data-i="${i}">Add as a lead</button>`:""}<button class="btn sm" data-act="nahide" data-i="${i}" title="Hides it on this computer">Hide</button></td></tr>`;
function draw(){if(!here())return;const v=$("#view");let h=ph("Tasks","Not answered",'<button class="btn" data-act="nare">Check again</button>')+(window.crmTaskTabs?window.crmTaskTabs("noanswer"):"");
  if(!S.rows){v.innerHTML=h+'<p class="mut">Loading…</p>';return}
  const H=hid(),A=S.rows.filter(r=>!STOP.test(r.text||"")),on=A.filter(r=>!H.includes(id(r))&&(!S.rep||(r.rep||"")===S.rep)),reps=[...new Set(A.map(r=>r.rep).filter(Boolean))].sort(),old=(a,b)=>Date.parse(a.at)-Date.parse(b.at);
  const quick=r=>r.channel!=="voicemail"&&SHORT.test(String(r.text||"").trim()),need=on.filter(r=>!quick(r)).sort(old),few=on.filter(quick).sort(old),t=L=>`<div class="tw"><table class="na-t"><thead><tr><th>Waiting</th><th>Customer</th><th>Last message</th><th></th></tr></thead><tbody>${L.map(r=>line(r,S.rows.indexOf(r))).join("")}</tbody></table></div>`;
  const off=[...A,...(S.missed||[])].filter(r=>H.includes(id(r))).length;
  h+=`<p class="mut" style="margin:12px 0">${S.v2?"Customers who texted, emailed or left a voicemail in the last 30 days, with no answer from us since.":"Customers who texted or left a voicemail in the last 30 days, with no text and no call from us since."} The longest wait is first.</p>
   <div class="na-f"><label>Salesperson<select data-chg="naf"><option value="">Everyone</option>${reps.map(n=>`<option ${n===S.rep?"selected":""}>${E(n)}</option>`).join("")}</select></label>${off?`<button class="btn link" data-act="naback">Show ${off} hidden</button>`:""}</div>
   ${need.length?t(need):"<p>Every customer has an answer.</p>"}${few.length?`<details class="na-d"><summary>${few.length} short repl${few.length===1?"y":"ies"}, like "ok" or "thank you"</summary>${t(few)}</details>`:""}`;
  const M=(S.missed||[]).filter(r=>!H.includes(id(r))&&(!S.rep||(r.rep||"")===S.rep));
  if(M.length)h+=`<h2 style="margin:26px 0 4px;font-size:18px">Missed calls, nobody called back</h2><p class="mut" style="margin:0 0 12px">The last 14 days, newest first. Numbers the phone company marks as spam are left out.</p><div class="tw"><table class="na-t"><thead><tr><th>Waiting</th><th>Caller</th><th>Calls</th><th></th></tr></thead><tbody>${M.map(mline).join("")}</tbody></table></div>`;v.innerHTML=h}
/* for the Morning Briefing: the messages that need an answer, longest wait first */
window.crmNoAnswer=async()=>{if(!S.rows||Date.now()-S.at>12e4)await load();const H=hid();return (S.rows||[]).filter(r=>!STOP.test(r.text||"")&&!H.includes(id(r))&&(r.channel==="voicemail"||!SHORT.test(String(r.text||"").trim()))).sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))};
VIEWS.noanswer=async()=>{await reboot();if(!here())return;
  if(window.can&&!window.can("Tasks")){$("#view").innerHTML=ph("Tasks","Not answered")+"<p>Your role does not have access to tasks.</p>";return}
  draw();if(Date.now()-S.at>6e4){try{await load()}catch(e){return fail(e)}draw()}};
CHG.naf=el=>{S.rep=el.value;draw()};
ACT.nare=async el=>{el.disabled=true;try{await load()}catch(e){fail(e)}draw()};
ACT.nahide=el=>{const r=S.rows[+el.dataset.i];if(!r)return;try{localStorage.setItem(KEY,JSON.stringify([id(r),...hid().filter(x=>x!==id(r))].slice(0,300)))}catch(_){}draw()};
/* the caller's name comes from the phone company ("LEE ANN", "WIRELESS CALLER", "LA MESA CA"), so it is not filled in */
ACT.nalead=el=>{const r=S.rows[+el.dataset.i];if(r){S.at=0;window.crmNewOpp({phone:tel(r.phone)})}};
ACT.namlead=el=>{S.at=0;window.crmNewOpp({phone:tel(el.dataset.p)})};
ACT.namhide=el=>{const k=el.dataset.k;try{localStorage.setItem(KEY,JSON.stringify([k,...hid().filter(x=>x!==k)].slice(0,300)))}catch(_){}draw()};
ACT.naback=()=>{try{localStorage.removeItem(KEY)}catch(_){}draw()};
ACT.nawrite=async el=>{const o=el.dataset.id,em=el.dataset.ch==="email";S.at=0;try{await openOpp(o,"sales");for(let i=0;i<40&&!(P&&P.opp&&P.opp.id===o&&$("#st-root"));i++)await new Promise(r=>setTimeout(r,150));
  if(P&&P.opp&&P.opp.id===o&&ACT.sttext){em&&ACT.stcomp?ACT.stcomp({dataset:{t:"email"}}):ACT.sttext();setTimeout(()=>{const b=em?$("#st_ed"):$("#st_body");if(b){b.scrollIntoView({block:"center"});b.focus()}},250)}}catch(e){fail(e)}};
const st=document.createElement("style");
st.textContent=`.na-t small{display:block;color:var(--muted)}.na-t td{vertical-align:top}.na-m{white-space:pre-line;overflow-wrap:anywhere;max-width:560px}.na-b .btn+.btn{margin-left:6px}.na-f{display:flex;gap:12px;align-items:end;margin:0 0 12px}.na-d{margin-top:18px}.na-d summary{cursor:pointer;padding:8px 0}
@media(max-width:700px){.na-t thead{display:none}.na-t tr{display:block;padding:10px 0;border-bottom:1px solid var(--line)}.na-t td{display:block;border:0!important;padding:3px 10px!important}.na-t td:first-child{color:var(--muted)}}`;
document.head.appendChild(st);
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
})();
