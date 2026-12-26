/* Call queue (Dec 26, 2026), like the task queue of HubSpot and the dialer list of Close: go through "Who to call next" one lead after another.
   A bar under the open job has Call, the result, a note and the next call day. "Save and next" makes one call entry and one follow-up (crm_api activity_add),
   takes the lead off today's list until that day (crm_next skip) and opens the next one. The suggested day is only a start: the salesperson can change it. Nothing is sent to the customer. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||!ACT.sbskip)return;
const E=s=>esc(s==null?"":String(s)),SK="crm_cq",MAX=50;
const RES=[["none","No answer"],["vm","Left a voicemail"],["talk","Talked"]];
const LOG={none:"No answer",vm:"Left a voicemail",talk:"Talked with the customer"};
let S=(()=>{try{return JSON.parse(sessionStorage.getItem(SK)||"null")}catch(_){return null}})();
let res="",bar=null,busy=false;
const keep=()=>{try{S?sessionStorage.setItem(SK,JSON.stringify(S)):sessionStorage.removeItem(SK)}catch(_){}};
const cur=()=>S&&S.L[S.i],here=()=>(location.hash||"").slice(1)==="opp"&&typeof P!=="undefined"&&P&&P.opp&&cur()&&P.opp.id===cur().id;
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const gap=(a,b)=>Math.round((new Date(b+"T12:00:00Z")-new Date(a+"T12:00:00Z"))/864e5);
/* tomorrow for the first three tries and whenever the move is within two weeks, then further apart; never past the day before the move */
function suggest(r,k){const t=today(),left=r.sd?gap(t,r.sd):99,n=(+r.calls||0)+1;let d=k==="talk"?2:n<=3?1:n<=5?3:7;if(left<=14)d=1;if(left>1)d=Math.min(d,left-1);return addDays(t,Math.max(1,d))}
/* our own open follow-ups on this job that are due by today: this call is what they were for */
const dueNow=()=>(here()&&P.activities||[]).filter(a=>a.kind==="task"&&!a.done&&a.due_at&&String(a.due_at).slice(0,10)<=today());
function stop(msg){const s=S;S=null;res="";keep();paint();if(msg&&s){const c=s.n||{},t=Object.values(c).reduce((a,b)=>a+b,0);
  modal(`<h2>${E(msg)}</h2>${t?`<p>${RES.map(x=>c[x[0]]?`<b>${c[x[0]]}</b> ${x[1].toLowerCase()}`:"").filter(Boolean).join(", ")}${c.skip?`${t>c.skip?", ":""}<b>${c.skip}</b> skipped`:""}.</p>`:"<p>No calls were saved.</p>"}<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="closemodal">Close</button></div>`)}}
function paint(){const r=cur();if(!r){if(bar){bar.remove();bar=null}document.body.classList.remove("cq-on");return}
  if(!bar){bar=document.createElement("div");bar.id="cq";bar.setAttribute("role","region");bar.setAttribute("aria-label","Call queue");document.body.appendChild(bar);document.body.classList.add("cq-on")}
  const on=here(),due=on?dueNow().length:0;
  bar.innerHTML=`<div class="cq-a"><div class="cq-n"><b>${S.i+1} of ${S.L.length}</b> · ${E(r.name||"#"+r.q)}<div class="mut sml">${r.p!=null?Math.max(1,Math.round(r.p*100))+"% chance":""}${r.sd?" · moves "+sdate(r.sd):""}${r.calls?` · ${r.calls} call${r.calls===1?"":"s"} before`:""}</div></div><span class="sp"></span>${on?"":'<button class="btn pri" data-act="cqback">Back to this lead</button>'}<button class="btn" data-act="cqskip">Skip</button><button class="btn" data-act="cqstop">Stop</button></div>
  ${on?`<div class="cq-b"><button class="btn pri" data-act="cqcall">${ic("phone")}Call</button><span class="cq-r" role="group" aria-label="Result">${RES.map(x=>`<button class="btn${res===x[0]?" on":""}" aria-pressed="${res===x[0]}" data-act="cqres" data-k="${x[0]}">${x[1]}</button>`).join("")}</span>${ACT.sfmarklost?'<button class="btn" data-act="sfmarklost">Mark lost</button>':""}</div>
  ${res?`<div class="cq-b"><input id="cq_note" placeholder="Note" aria-label="Note" maxlength="1000"><label>Call again <input type="date" id="cq_day" min="${today()}" value="${suggest(r,res)}"></label>${due?`<label><input type="checkbox" id="cq_due" checked> Mark ${due===1?"the follow-up":due+" follow-ups"} due today as done</label>`:""}<button class="btn pri" data-act="cqsave">Save and next</button></div>`:""}`:""}`}
async function show(){res="";const r=cur();if(!r)return stop("End of the list");keep();paint();await openOpp(r.id,"sales");paint()}
const step=k=>{S.n[k]=(S.n[k]||0)+1;S.i++;show()};
window.crmQueueStart=L=>{L=(L||[]).filter(r=>r.phone).slice(0,MAX);if(!L.length)return toast("Nobody with a phone number is on this list",true);
  S={i:0,n:{},L:L.map(r=>({id:r.id,q:r.q,name:r.name,p:r.p,sd:r.sd,calls:r.calls}))};show()};
ACT.cqstart=()=>window.crmQueueStart(window.crmNextList?window.crmNextList():[]);
ACT.cqback=()=>show();ACT.cqstop=()=>stop("Call queue stopped");ACT.cqskip=()=>{if(!busy)step("skip")};
ACT.cqcall=()=>{if(here()&&ACT.sxcall)ACT.sxcall()};
ACT.cqres=el=>{const n=$("#cq_note"),t=n?n.value:"";res=el.dataset.k;paint();const m=$("#cq_note");if(m){m.value=t;m.focus()}};
ACT.cqsave=async el=>{if(busy||!here()||!res)return;const r=cur(),day=$("#cq_day").value,note=$("#cq_note").value.trim(),k=res,done=$("#cq_due")&&$("#cq_due").checked?dueNow().map(a=>a.id):[];
  if(day&&day<today())return toast("Pick today or a later day",true);busy=true;el.disabled=true;
  try{const p={opp_id:r.id,kind:"call",body:LOG[k]+(note?": "+note:"")};if(day)p.followup={due_at:day,task_type:"call",body:k==="talk"?"Call back":"Call again"};
    await api("activity_add",p);
    /* the call is saved now: what follows may fail without losing it, and must not save it a second time */
    let bad=0;for(const id of done)try{await api("activity_done",{id,done:true})}catch(_){bad++}
    const d=day?Math.min(60,gap(today(),day)):1;if(d>0)try{await restCall("crm_next",{p:{action:"skip",id:r.id,days:d}},true)}catch(_){bad++}
    BOOT_AT=0;if(window.crmNextStale)window.crmNextStale();toast(bad?"The call is saved, but the list was not updated":"Saved",!!bad);busy=false;step(k)}catch(e){busy=false;el.disabled=false;fail(e)}};
window.addEventListener("hashchange",()=>{if(S)setTimeout(paint,0)});
{const r0=window.renderOpp;if(typeof r0==="function")window.renderOpp=function(){const x=r0.apply(this,arguments);if(S){const st=P&&P.opp&&P.opp.status;if(here()&&/^(lost|bad_lead|booked)$/.test(st||"")&&cur().st!==st){cur().st=st;toast("Saved. Press Skip for the next lead")}if(!$("#cq_note"))paint()}return x}}
if(S)setTimeout(paint,800);
const st=document.createElement("style");
st.textContent=`#cq{position:fixed;left:0;right:0;bottom:0;background:var(--panel);color:var(--text);border-top:1px solid var(--line);box-shadow:0 -4px 18px rgba(0,0,0,.14);z-index:59;padding:10px 16px 12px 84px;display:grid;gap:8px;font-size:13.5px}
.cq-a,.cq-b{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.cq-n{min-width:0}.cq-a .sp{flex:1}.cq-r{display:inline-flex;gap:4px;flex-wrap:wrap}#cq .btn.on{background:var(--accent);border-color:var(--accent);color:#fff}
#cq label{display:flex;flex-direction:row;gap:6px;align-items:center;margin:0}#cq input{width:auto;margin:0}#cq #cq_note{flex:1 1 220px;min-width:0}
body.cq-on #view{padding-bottom:190px!important}body.cq-on #cg{bottom:132px}@media(max-width:700px){#cq{padding:10px 12px}body.cq-on #cg{bottom:0;z-index:61}}`;
document.head.appendChild(st);
})();
