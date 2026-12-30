/* The result of a call with one click (Dec 27, 2026), like the call outcome buttons of HubSpot and Close.
   In December about 250 calls a month were logged as No Answer, Busy or Left Voicemail, each with four clicks (Call, Log a Call, the outcome, Log Call).
   Now a row under the Note and Call tabs logs them at once, with Undo for a wrong press. "Connected" opens the usual call log, because there is something to write.
   Same entry as Log Call makes (crm_api activity_add, kind call). salestab.js draws the row through window.crmCallRow. */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.stlogcall||!ACT.stcomp)return;
const E=s=>esc(s==null?"":String(s)),FAST=["No Answer","Left Voicemail","Busy"];
let L=null,busy=false; /* the last one logged here, for Undo */
const calls=b=>((b&&b.activities)||[]).filter(a=>a.kind==="call"&&!a.deleted).map(a=>a.id);
const open=id=>P&&P.opp&&P.opp.id===id&&(location.hash||"").slice(1)==="opp";
/* nobody picked up: the office's own "tried to call you" template is one press away. It only fills the box, a person presses Send */
const tpl=k=>((SET&&SET.templates)||[]).find(t=>t.kind===k&&/missed you|tried to (give you a )?(call|reach)/i.test(t.name||""));
const day=()=>{const h=+new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",hourCycle:"h23"});return h>=8&&h<21};
const next=()=>[["text","Text them",P.opp.phone&&day()],["email","Email them",P.opp.email]].filter(x=>x[2]&&tpl(x[0])).map(x=>` <button class="st-lnk" data-act="crwrite" data-k="${x[0]}" title="Opens the ${x[0]} with your template &quot;${E(tpl(x[0]).name)}&quot;. You press Send.">${x[1]}</button>`).join("");
window.crmCallRow=()=>{const u=L&&P&&P.opp&&L.opp===P.opp.id&&Date.now()-L.at<6e4;
  return `<div class="cr-r"><span>Log a call:</span>${FAST.map(x=>`<button class="st-chip" data-act="crlog" data-o="${x}" title="Adds this call to the activity list">${x}</button>`).join("")}<button class="st-chip" data-act="crtalk" title="Opens the call log to write what was said">Connected</button>${u?`<span class="cr-u" role="status">${E(L.what)} logged. <button class="st-lnk" data-act="crundo">Undo</button>${next()}</span>`:""}</div>`};
ACT.crlog=async el=>{const what=el.dataset.o;if(busy||!P||!P.opp||!FAST.includes(what))return;busy=true;const id=P.opp.id,had=calls(P);
  /* call notes already typed go with it; a note typed under Note stays where it is */
  const on=document.querySelector('.st-tabs [data-act="stcomp"].on'),box=$("#st_body"),t=on&&on.dataset.t==="call"&&box?box.value.trim():"";
  document.querySelectorAll(".cr-r button").forEach(b=>b.disabled=true);
  try{const b=await api("activity_add",{opp_id:id,kind:"call",body:what+(t?": "+t:"")});BOOT_AT=0;if(t&&window.crmMail)window.crmMail.clear("call",id);
    const add=calls(b).filter(x=>!had.includes(x));L=add.length===1?{opp:id,id:add[0],what,at:Date.now()}:null;
    if(open(id)){if(t&&box.isConnected)box.value="";setBundle(b);renderOpp()}toast("Call logged: "+what)}
  catch(e){document.querySelectorAll(".cr-r button").forEach(b=>b.disabled=false);fail(e)}finally{busy=false}};
ACT.crundo=async el=>{const x=L;if(!x||busy)return;busy=true;el.disabled=true;
  try{const b=await api("activity_del",{id:x.id});L=null;BOOT_AT=0;if(open(x.opp)){setBundle(b);renderOpp()}toast("Taken back: "+x.what)}catch(e){el.disabled=false;fail(e)}finally{busy=false}};
ACT.crwrite=el=>{const k=el.dataset.k,t=tpl(k);if(!t)return;(k==="email"?ACT.stmailto:ACT.sttext)();
  if($("#mf_dr"))return toast("There is already a draft here, so the template was not used.");ACT.sttpl({dataset:{n:t.name}});const b=$(k==="email"?"#st_ed":"#st_body");if(b)b.focus()};
ACT.crtalk=()=>{ACT.stcomp({dataset:{t:"call"}});ACT.stlogcall();const s=$("#st_out"),b=()=>$("#st_body");if(s){s.value="Connected";s.dispatchEvent(new Event("change",{bubbles:true}))}if(b())b().focus()};
const st=document.createElement("style");
st.textContent=`.cr-r{display:flex;gap:6px;align-items:center;flex-wrap:wrap;padding:10px 16px 0;font-size:13px}.cr-r>span:first-child{color:var(--muted)}.cr-u{margin-left:6px}.cr-u button{margin-left:8px}@media(max-width:700px){.cr-r{padding:10px 12px 0}}`;
document.head.appendChild(st);
})();
