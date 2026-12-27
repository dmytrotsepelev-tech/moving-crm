/* Unsent messages (#drafts, Dec 27, 2026), like the Drafts folder of Gmail and the inboxes of HubSpot and Front.
   mailfiles.js keeps a note, text, email or call note somebody typed on a job and did not send. Until now such a draft only showed up when that job was opened again.
   Here they are in one list, the oldest first, and the Morning Briefing shows the texts and emails among them.
   The drafts are in this browser, for the person who typed here. Nothing is sent from this page. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),KEY="crm_draft_",ID=/^[\w-]{2,40}$/,WHAT={text:"Text",email:"Email",note:"Note",call:"Call note"};
const here=()=>(location.hash||"").slice(1)==="drafts";
const words=h=>{const d=new DOMParser().parseFromString(String(h||"").replace(/<(br|\/p|\/div|\/li)[^>]*>/gi," $&"),"text/html").body.textContent||"";return d.replace(/\s+/g," ").trim()};
function all(){const L=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k||!k.startsWith(KEY))continue;const id=k.slice(KEY.length);if(!ID.test(id))continue;
    let d=null;try{d=JSON.parse(localStorage.getItem(k)||"null")}catch(_){}if(!d)continue;
    Object.keys(WHAT).forEach(w=>{const v=d[w];if(!v)return;const t=w==="email"?[v.s,words(v.e)].filter(Boolean).join(": "):String(v).replace(/\s+/g," ").trim();if(t)L.push({id,k:w,t,at:+d.at||0,q:d.q,n:d.n})})}}catch(_){}
  return L.sort((a,b)=>a.at-b.at)}
window.crmDrafts=all;
const ago=t=>{if(!t)return "";const m=Math.max(0,Math.round((Date.now()-t)/6e4));return m<60?m+" min":m<2880?Math.round(m/60)+" h":Math.round(m/1440)+" days"};
function draw(){if(!here())return;const L=all();
  $("#view").innerHTML=ph("Tasks","Unsent messages","")+(window.crmTaskTabs?window.crmTaskTabs("drafts"):"")+`<p class="mut" style="margin:12px 0">What was typed on a job in this browser and not sent or saved. The oldest is first.</p>
  ${L.length?`<div class="tw"><table class="dr-t"><thead><tr><th>Waiting</th><th>Customer</th><th>What was typed</th><th></th></tr></thead><tbody>${L.map(r=>`<tr><td class="nw">${E(ago(r.at))}</td><td><a href="#opp" data-act="dropen" data-id="${E(r.id)}" data-k="${r.k}">${r.q?"#"+E(r.q)+" ":""}${E(r.n||(r.q?"":"Open the job"))}</a></td><td><b>${WHAT[r.k]}.</b> ${E(r.t.length>220?r.t.slice(0,220)+"…":r.t)}</td><td class="nw"><button class="btn sm pri" data-act="dropen" data-id="${E(r.id)}" data-k="${r.k}">Open</button> <button class="btn sm" data-act="drdrop" data-id="${E(r.id)}" data-k="${r.k}">Discard</button></td></tr>`).join("")}</tbody></table></div>`:"<p>Nothing is waiting. Everything typed here was sent or saved.</p>"}`}
let run=0;
ACT.dropen=async el=>{const id=el.dataset.id,k=el.dataset.k,me=++run;await openOpp(id,"sales");
  for(let i=0;i<40&&!(P&&P.opp&&P.opp.id===id&&$("#st-root"));i++)await new Promise(r=>setTimeout(r,150));
  if(me!==run||!P||!P.opp||P.opp.id!==id||!ACT.stcomp)return;ACT.stcomp({dataset:{t:k}});
  const b=$(k==="email"?"#st_ed":"#st_body");if(b){b.scrollIntoView({block:"center"});b.focus({preventScroll:true})}};
/* the first press asks, the second one throws the draft away */
ACT.drdrop=el=>{if(!el.dataset.sure){el.dataset.sure="1";el.textContent="Discard it?";setTimeout(()=>{if(el.isConnected){delete el.dataset.sure;el.textContent="Discard"}},4000);return}
  if(window.crmMail)window.crmMail.clear(el.dataset.k,el.dataset.id);draw()};
VIEWS.drafts=async()=>{await reboot();if(!here())return;$$("#rail a,#nav a").forEach(a=>a.classList.remove("on"));draw()};
const st=document.createElement("style");
st.textContent=`.dr-t{width:100%}.dr-t td{vertical-align:top;overflow-wrap:anywhere}.dr-t .nw{white-space:nowrap}@media(max-width:700px){.dr-t thead{display:none}.dr-t tr{display:block;border-top:1px solid var(--line);padding:10px 0}.dr-t td{display:block;border:0!important;padding:3px 0!important}}`;
document.head.appendChild(st);
if(here()&&BOOT&&$("#view"))setTimeout(()=>{try{route()}catch(_){}},50);
})();
