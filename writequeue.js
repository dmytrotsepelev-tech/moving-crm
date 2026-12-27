/* Write to them (Dec 27, 2026), like working through a task queue of emails in HubSpot or Salesloft, but with a person behind every message.
   From Going cold or Missing details: pick Text or Email and a template, then the jobs open one after another with the template already in the box. The salesperson reads it, changes it and presses Send.
   Nothing is ever sent by this file. The usual checks run on Send: STOP, the price, the same message twice. A message somebody already started on a job stays as it is. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.sttpl||!window.crmMail)return;
const E=s=>esc(s==null?"":String(s)),SK="crm_wq",MAX=50;
let S=(()=>{try{return JSON.parse(sessionStorage.getItem(SK)||"null")}catch(_){return null}})(),bar=null,L0=[],run=0,WANT="";
const keep=()=>{try{S?sessionStorage.setItem(SK,JSON.stringify(S)):sessionStorage.removeItem(SK)}catch(_){}};
const cur=()=>S&&S.L[S.i],here=()=>(location.hash||"").slice(1)==="opp"&&typeof P!=="undefined"&&P&&P.opp&&cur()&&P.opp.id===cur().id;
const hour=()=>+new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",hourCycle:"h23"}),late=()=>{const h=hour();return h<8||h>=21};
const tpls=k=>(SET.templates||[]).filter(t=>t.kind===k),can=(r,k)=>k==="email"?!!r.email:!!r.phone;
function stop(done){const s=S;S=null;run++;keep();paint();if(s)toast(`${done?"End of the list. ":""}${s.sent} of ${s.L.length} sent or saved`)}
function paint(){const r=cur();if(!r){if(bar){bar.remove();bar=null}document.body.classList.remove("wq-on");return}
  if(!bar){bar=document.createElement("div");bar.id="wq";bar.setAttribute("role","region");bar.setAttribute("aria-label","Write to them");document.body.appendChild(bar);document.body.classList.add("wq-on")}
  bar.innerHTML=`<div class="wq-n"><b>${S.i+1} of ${S.L.length}</b> · ${E(r.name||"#"+r.q)}<div class="mut sml">${r.done?"Done. Go on when you are ready.":here()?E(r.note||`Read the ${S.k}, change what does not fit, then press Send.`):"You left this job."}</div></div><span class="sp"></span>${here()?"":'<button class="btn" data-act="wqback">Back to this job</button>'}<button class="btn ${r.done?"pri":""}" data-act="wqnext">${r.done?(S.i+1<S.L.length?"Next":"Finish"):"Skip"}</button><button class="btn" data-act="wqstop">Stop</button>`}
async function show(){const r=cur(),me=++run;if(!r)return stop(true);keep();paint();
  try{await openOpp(r.id,"sales");for(let i=0;i<40&&!(here()&&$("#st-root"));i++)await new Promise(z=>setTimeout(z,150));
    if(me!==run||!here()||r.done)return paint();
    const now=P.opp.status||"";if(r.st&&!(now===r.st||r.st==="lead"&&now==="opportunity")){r.note="The status of this job changed in the meantime. Press Skip if the message no longer fits.";return paint()}
    (S.k==="email"?ACT.stmailto:ACT.sttext)();await new Promise(z=>setTimeout(z,60));if(me!==run||!here())return;
    if($("#mf_dr"))r.note="There was already a draft here, so the template was not used.";else ACT.sttpl({dataset:{n:S.t}});
    const b=$(S.k==="email"?"#st_ed":"#st_body");if(b){b.scrollIntoView({block:"center"});b.focus({preventScroll:true})}paint()}catch(e){fail(e)}}
/* the box is emptied through crmMail.clear once a message really went out or was logged as sent */
{const was=window.crmMail.clear;window.crmMail.clear=function(k){const x=was.apply(this,arguments);if(S&&here()&&k===S.k&&!cur().done){cur().done=true;S.sent++;keep();setTimeout(paint,0)}return x}}
/* rows need id, q, name, phone, email and st (the status). pre: {k: text or email, t: template name} to start with */
window.crmWriteTo=(rows,pre)=>{L0=(rows||[]).filter(r=>r.phone||r.email);if(!L0.length)return toast("Nobody on this list has a phone number or an email",true);
  modal(`<h2>Write to them</h2><p class="mut">The jobs open one after another with your template in the box. You read each message and press Send yourself. Nothing goes out on its own.</p><div class="grid"><label>Send as<select id="wq_k" data-chg="wqk"><option value="text">Text</option><option value="email">Email</option></select></label><label class="w2">Template<select id="wq_t"></select></label></div><p class="sml" id="wq_say"></p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="wqgo" id="wq_go">Start</button></div>`);if(pre&&pre.k)$("#wq_k").value=pre.k;WANT=pre&&pre.t||"";form()};
function form(){const k=$("#wq_k").value,all=L0.filter(r=>can(r,k)).length,n=Math.min(MAX,all),no=k==="text"&&late();
  $("#wq_t").innerHTML='<option value="">Pick a template</option>'+tpls(k).map(t=>`<option ${t.name===WANT?"selected":""}>${E(t.name)}</option>`).join("");$("#wq_go").disabled=!n||no;
  $("#wq_say").textContent=no?"Texts to customers wait until 8 AM. Email is fine now.":`${n} ${n===1?"customer has":"customers have"} ${k==="email"?"an email address":"a phone number"}${all>MAX?`. The first ${MAX} are taken`:""}.`}
CHG.wqk=form;
ACT.wqgo=()=>{const k=$("#wq_k").value,t=$("#wq_t").value;if(!t)return toast("Pick a template",true);if(k==="text"&&late())return form();
  if(ACT.cqstop&&$("#cq"))ACT.cqstop();S={i:0,k,t,sent:0,L:L0.filter(r=>can(r,k)).slice(0,MAX).map(r=>({id:r.id,q:r.q,name:r.name,st:r.st}))};closeModal();show()};
ACT.wqnext=()=>{if(!S)return;S.i++;if(S.i>=S.L.length)return stop(true);show()};ACT.wqback=()=>show();ACT.wqstop=()=>stop();
window.addEventListener("hashchange",()=>{if(S)setTimeout(paint,0)});
if(S)setTimeout(paint,900);
const st=document.createElement("style");
st.textContent=`#wq{position:fixed;left:0;right:0;bottom:0;background:var(--panel);color:var(--text);border-top:1px solid var(--line);box-shadow:0 -4px 18px rgba(0,0,0,.14);z-index:59;padding:10px 16px 12px 84px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;font-size:13.5px}#wq .sp{flex:1}.wq-n{min-width:0}body.wq-on #view{padding-bottom:110px!important}@media(max-width:700px){#wq{padding:10px 12px}}`;
document.head.appendChild(st);
})();
