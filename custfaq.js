/* Common Questions on the Estimate (#estquestions, Dec 27, 2026), like the content blocks of PandaDoc and Proposify: questions and answers
   the customer can open on the estimate page. An admin writes them here; until then customers see nothing. The ready-made answers repeat
   what the company's own estimates and contracts say; cancelling has no ready answer because those documents do not agree with each other.
   Kept in the settings entry "portal" as portal.faq (crm_portal_payload sends that entry to the customer page, portal.js draws it with crmCustFaq). */
(function(){
"use strict";
const MAX=10,ENT={"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"},E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>ENT[c]);
/* the block on the customer's page; "" when nothing was written */
window.crmCustFaq=function(p){
  const F=(p||{}).faq,L=(Array.isArray(F)?F:[]).filter(x=>x&&x.q&&x.a).slice(0,MAX);if(!L.length)return "";
  return `<div class="cp-card noprint" data-custfaq><h2>Common questions</h2>${L.map((x,i)=>`<details style="${i?"border-top:1px solid var(--ln);":""}padding:10px 0"><summary style="cursor:pointer;font-weight:600;overflow-wrap:anywhere">${E(x.q)}</summary><div style="margin-top:6px;white-space:pre-line;overflow-wrap:anywhere">${E(x.a)}</div></details>`).join("")}</div>`};

if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||typeof ph==="undefined")return;
const IDEAS=[
 ["How can I pay?","Cash, debit card or credit card. We do not accept American Express."],
 ["What comes with the movers?","A truck with moving equipment, furniture blankets, and wardrobe boxes to use on the move day. Your estimate lists everything that is included."],
 ["What if something gets damaged?","Basic protection is included at no cost and pays 60 cents per pound for a lost or damaged item. You can buy more coverage from a moving insurance company before the move."],
 ["What should I keep with me?","Keep valuables with you, such as jewelry, cash and phones."],
 ["Can I cancel or change the date?",""]];
const here=()=>(location.hash||"").slice(1)==="estquestions",admin=()=>((BOOT||{}).me||{}).role==="admin";
const live=()=>{const f=(SET.portal||{}).faq;return Array.isArray(f)?f:[]};
const S={L:[],busy:false};
const read=()=>{$$(".cfq").forEach((f,i)=>{if(S.L[i])S.L[i]={q:$("input",f).value.trim(),a:$("textarea",f).value.trim()}})};
const good=()=>S.L.filter(x=>x.q&&x.a);
function draw(){const v=$("#view");if(!v||!here())return;const n=live().length,A=admin(),left=IDEAS.filter(x=>!S.L.some(y=>y.q===x[0])),dis=A?"":"disabled";
  v.innerHTML=ph("Marketing","Common Questions on the Estimate","")+`<div class="card" style="margin-bottom:14px"><p style="margin:0 0 12px;max-width:80ch">${n?`Customers see ${n} question${n===1?"":"s"} on their estimate page now.`:"Customers see no questions on their estimate page now."} They tap a question to open the answer. Every customer sees the same list, so write only what is true for every kind of move.</p>
   ${S.L.map((x,i)=>`<fieldset class="cfq"><label>Question<input maxlength="140" value="${E(x.q)}" ${dis}></label><label>Answer<textarea rows="3" maxlength="900" ${dis}>${E(x.a)}</textarea></label>${A?`<div style="display:flex;gap:8px">${i?`<button class="btn sm" data-act="cfqup" data-n="${i}">Move Up</button>`:""}<button class="btn sm" data-act="cfqdel" data-n="${i}">Remove</button></div>`:""}</fieldset>`).join("")||'<p class="mut">No questions yet.</p>'}
   ${A?`<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn pri" data-act="cfqsave" ${S.busy?"disabled":""}>${S.L.length||!n?"Show These to Customers":"Show No Questions"}</button>${S.L.length<MAX?'<button class="btn" data-act="cfqadd">Write a Question</button>':""}</div>`:'<p class="mut sml">Only an admin can change this.</p>'}</div>
   ${A&&left.length&&S.L.length<MAX?`<div class="card" style="margin-bottom:14px"><h3 style="margin:0 0 6px">Ready to add</h3><p class="mut sml">The answers repeat your own estimates and contracts. Check them before you show them.</p>${left.map(x=>`<div class="cfq-i"><div><b>${E(x[0])}</b><div class="mut sml">${x[1]?E(x[1]):"No ready answer: your documents say different things about cancelling and the deposit, so please write it yourself."}</div></div><button class="btn sm" data-act="cfqidea" data-q="${E(x[0])}">Add</button></div>`).join("")}</div>`:""}
   ${good().length?`<div class="card"><h3 style="margin:0 0 6px">What the customer sees</h3><div class="cp cfq-p">${window.crmCustFaq({faq:good()})}</div></div>`:""}`}
VIEWS.estquestions=async()=>{$$("#rail a,#nav a").forEach(a=>a.classList.remove("on"));S.L=live().map(x=>({q:x.q,a:x.a}));draw()};
const last=()=>{const f=$$(".cfq");if(f.length)$("input",f[f.length-1]).focus()};
Object.assign(ACT,{
  cfqadd:()=>{read();S.L.push({q:"",a:""});draw();last()},
  cfqidea:el=>{const x=IDEAS.find(z=>z[0]===el.dataset.q);if(!x)return;read();if(S.L.length>=MAX)return;S.L.push({q:x[0],a:x[1]});draw();if(!x[1]){const f=$$(".cfq");$("textarea",f[f.length-1]).focus()}},
  cfqdel:el=>{read();S.L.splice(+el.dataset.n,1);draw()},
  cfqup:el=>{read();const i=+el.dataset.n;[S.L[i-1],S.L[i]]=[S.L[i],S.L[i-1]];draw()},
  cfqsave:async()=>{if(!admin()||S.busy)return;read();S.L=S.L.filter(x=>x.q||x.a);const bad=S.L.find(x=>!x.q||!x.a);
    if(bad){draw();return toast(bad.q?`Write an answer to "${bad.q}"`:"Write the question for every answer",true)}
    S.busy=true;draw();try{const v=Object.assign({},SET.portal||{},{faq:S.L});await api("setting_save",{key:"portal",value:v});SET.portal=v;toast(S.L.length?"Customers see these questions now":"Customers see no questions now")}
    catch(e){fail(e)}finally{S.busy=false;draw()}}});
const st=document.createElement("style");st.textContent=".cfq{border:1px solid var(--line);border-radius:4px;margin:0 0 12px;padding:12px;min-width:0;display:grid;gap:10px;max-width:760px}.cfq-i{display:flex;gap:14px;justify-content:space-between;align-items:flex-start;border-top:1px solid var(--line);padding:10px 0}.cfq-i>div{min-width:0;max-width:80ch}.cfq-p{max-width:560px;background:transparent}.cfq-p .cp-card{margin:0;color:#15201a}.cfq-p h2{color:#15201a}";document.head.appendChild(st);
if(here()&&typeof BOOT!=="undefined"&&BOOT&&$("#view"))setTimeout(()=>{try{route()}catch(_){}},50);
})();
