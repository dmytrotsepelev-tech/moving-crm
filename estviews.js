/* Who is reading the estimate (Dec 26, 2026), like the document tracking of HubSpot, PandaDoc and Proposify. While a customer has the estimate link open, the page counts the seconds it is really on the screen
   and the furthest part they reached (crm_portal_seen). The office sees it on the Sales tab and as a tag in Who to call next (crm_est_visits). Nothing is sent to anybody.
   A browser that is signed in to the CRM is never counted. */
(function(){
"use strict";
/* ---------- the customer's page ---------- */
let staff=false;try{staff=!!localStorage.getItem("crm_sess")}catch(_){}
if(window.__estPortal&&!staff&&!/[?&]d=/.test(location.search)&&window===window.top){
  const token=window.__estPortal,visit=(crypto.randomUUID?crypto.randomUUID():"10000000-1000-4000-8000-100000000000".replace(/[018]/g,c=>(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16)));
  let secs=0,sent=-1,part="top",fails=0;const order=["top","options","charges","sign"];
  const reach=()=>{const see=e=>{if(!e)return false;const r=e.getBoundingClientRect();return r.height>0&&r.top<innerHeight*.75};const c=[...document.querySelectorAll(".cp-card h2")].find(h=>/^charges$/i.test(h.textContent.trim()));
    [["options",document.getElementById("cp-opt")],["charges",c],["sign",document.getElementById("cp-sign")]].forEach(x=>{if(see(x[1])&&order.indexOf(x[0])>order.indexOf(part))part=x[0]})};
  const ping=last=>{if(secs<3||secs===sent||fails>2)return;sent=secs;const b=JSON.stringify({token,p:{visit,secs,part,phone:innerWidth<700}});
    fetch(CFG.url+"/rest/v1/rpc/crm_portal_seen",{method:"POST",keepalive:!!last,headers:{apikey:CFG.key,"Content-Type":"application/json"},body:b}).then(r=>{if(!r.ok)fails++}).catch(()=>{fails++})};
  setInterval(()=>{if(document.visibilityState!=="visible"||secs>=3600||!document.querySelector(".cp-price"))return;secs++;reach();if(secs===3||secs===15||secs%30===0)ping()},1000);
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")ping(true)});
  return}
/* ---------- the office ---------- */
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),C={};let off=false,all={},allAt=0;
const ago=t=>{const m=Math.max(0,Math.floor((Date.now()-new Date(t))/6e4));return m<2?"just now":m<60?m+" min ago":m<1440?Math.floor(m/60)+" h ago":Math.floor(m/1440)+" day"+(m>=2880?"s":"")+" ago"};
const long=s=>s<60?s+" sec":Math.round(s/60)+" min";
const PART={sign:"reached the signing part",charges:"read the charges",options:"looked at the options",top:"saw the price only"};
const now=t=>Date.now()-new Date(t)<9e4;
const gone=e=>/could not find|does not exist/i.test(String(e&&e.message||e));
function html(L){if(!L||!L.length)return "";const s=L.reduce((a,v)=>a+(+v.secs||0),0),top=["sign","charges","options","top"].find(p=>L.some(v=>v.part===p));
  return `<div class="st-card"><h3>Estimate Visits</h3><p style="margin:0 0 4px"><b>${L.length===1?"Opened once":"Opened "+L.length+" times"}</b>, ${now(L[0].last)?'<b class="ev-now">on the page right now</b>':"last "+ago(L[0].last)}</p><p class="mut sml" style="margin:0 0 6px">${long(s)} in all, ${PART[top]}</p>
   <details><summary class="sml">Every visit</summary><table class="ev-t"><tbody>${L.map(v=>`<tr><td>${E(new Date(v.at).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}<div class="mut sml">${v.phone?"phone":"computer"}${+v.total?" · price then "+money0(v.total):""}</div></td><td>${long(+v.secs||0)}<div class="mut sml">${PART[v.part]||""}</div></td></tr>`).join("")}</tbody></table></details></div>`}
{const prev=window.crmMissingCard;window.crmMissingCard=o=>{let h="";if(!off&&o&&(o.sent_at||o.viewed_at||C[o.id])){const c=C[o.id];
    if(!c||Date.now()-c.at>6e4){const m=C[o.id]={at:Date.now(),L:c&&c.L};restCall("crm_est_visits",{p:{id:o.id}},true).then(L=>{m.L=Array.isArray(L)?L:[];const b=$("#ev_c");if(b&&b.dataset.id===o.id)b.innerHTML=html(m.L)}).catch(e=>{if(gone(e))off=true;else delete C[o.id]})}
    h=`<div id="ev_c" data-id="${E(o.id)}">${html(c&&c.L)}</div>`}return h+(typeof prev==="function"?prev(o):"")}}
/* Who to call next: a tag on the leads whose customer read the estimate in the last 3 days */
window.crmSeenTag=id=>{const v=all[id];return v?`<span class="hot">${now(v.last)?"Reading the estimate right now":"Read the estimate "+ago(v.last)+(v.n>1?", "+v.n+" visits":"")}</span>`:""};
window.crmSeenLoad=async redraw=>{if(off||Date.now()-allAt<6e4)return;allAt=Date.now();try{const d=await restCall("crm_est_visits",{p:{}},true);all=d&&!Array.isArray(d)?d:{};if(Object.keys(all).length)redraw()}catch(e){if(gone(e))off=true}};
const st=document.createElement("style");
st.textContent=`.ev-now{color:var(--good,#16823f)}.ev-t{width:100%;border-collapse:collapse;margin-top:6px;font-size:13px}.ev-t td{padding:6px 6px 6px 0;border-top:1px solid var(--line);vertical-align:top}.ev-t td:last-child{text-align:right;padding-right:0}#ev_c summary{cursor:pointer;color:var(--link)}`;
document.head.appendChild(st);
})();
