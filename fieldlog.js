/* History of changes on a job (Dec 26, 2026), like Salesforce's field history: who changed the price, the date, an address and so on, with the old and the new value.
   Written by the database itself (trigger crm_field_log on crm_opportunities), shown in a card on the Sales tab. It starts on the day it was turned on; older changes are in Settings, Company Audit Activity. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),C={};let off=false,open=false;
const F={price:["Price",1],final:["Final bill",1],discount:["Discount",1],volume:["Volume",0," cu ft"],date:["Move date",2],from:["Pickup"],to:["Drop-off"],type:["Type of move"],size:["Move size"],pricing:["Pricing"],rep:["Salesperson"],source:["Lead source"],crew:["Movers"],trucks:["Trucks"]};
const val=(f,v)=>{if(v==null||v==="")return '<span class="mut">none</span>';const k=F[f]||[];return k[1]===1?money(+v):k[1]===2?sdate(v):k[2]?E(Math.round(+v))+k[2]:E(v)};
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const line=x=>`<div class="fl-r"><b>${E((F[x.f]||[x.f])[0])}</b> ${val(x.f,x.old)} <span class="mut" aria-label="changed to">→</span> ${val(x.f,x.new)}<div class="mut sml">${E(x.who)}, ${when(x.at)}</div></div>`;
const html=L=>!L||!L.length?"":`<div class="st-card"><h3>History of Changes</h3>${L.slice(0,3).map(line).join("")}${L.length>3?`<details data-fl="1"${open?" open":""}><summary class="sml">${L.length-3} earlier change${L.length===4?"":"s"}</summary>${L.slice(3).map(line).join("")}</details>`:""}</div>`;
const prev=window.crmMissingCard;
window.crmMissingCard=o=>{let h="";if(!off&&o&&o.id){const c=C[o.id];
  if(!c||Date.now()-c.at>3e4){const m=C[o.id]={at:Date.now(),L:c&&c.L};restCall("crm_field_history",{p:{id:o.id}},true).then(L=>{m.L=Array.isArray(L)?L:[];const b=$("#fl_c");if(b&&b.dataset.id===o.id)b.innerHTML=html(m.L)}).catch(e=>{if(/could not find|does not exist/i.test(String(e&&e.message||e)))off=true;else delete C[o.id]})}
  h=`<div id="fl_c" data-id="${E(o.id)}">${html(c&&c.L)}</div>`}return (typeof prev==="function"?prev(o):"")+h};
document.addEventListener("toggle",e=>{if(e.target.dataset&&e.target.dataset.fl)open=e.target.open},true);
const st=document.createElement("style");
st.textContent=`.fl-r{padding:7px 0;border-top:1px solid var(--line);font-size:13px;line-height:1.45;overflow-wrap:anywhere}.fl-r:first-of-type{border-top:0;padding-top:0}#fl_c summary{cursor:pointer;color:var(--link);padding:4px 0}`;
document.head.appendChild(st);
})();
