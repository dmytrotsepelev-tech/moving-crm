/* A half-typed new opportunity or lead is kept (Dec 27, 2026), like the unsaved record drafts of Salesforce and HubSpot.
   A click beside the window, Cancel, a reload or a phone that goes to sleep used to lose everything typed during a call. Now the window offers it again the next time it is opened.
   Kept in this browser for the person who is signed in, for 12 hours, and thrown away once the job is created. Nothing is saved in the CRM before the usual button is pressed.
   Loads after sales.js, which holds the two windows (crmWz, crmNewOpp, sxnewopp, sxnewlead). */
(function(){
"use strict";
if(typeof ACT==="undefined"||!ACT.sxnewopp||!ACT.sxnewlead||!window.crmWz||!window.crmNewOpp)return;
const KEY=()=>"crm_newopp_"+(((BOOT||{}).me||{}).email||""),KEEP=12*36e5,WORTH=/^(name|phone\d?|email|note|[od]_(addr|street|city|zip))$/;
let kind="",tm=null; /* which window is open: opp or lead */
const drop=()=>{try{localStorage.removeItem(KEY())}catch(_){}};
const read=()=>{try{const d=JSON.parse(localStorage.getItem(KEY())||"null");if(!d||!d.v)return null;if(Date.now()-d.at>KEEP){drop();return null}return d}catch(_){return null}};
const fields=()=>[...document.querySelectorAll("#modal [data-wz]")];
function store(){tm=null;const F=fields();if(!kind||!F.length)return;const v={...window.crmWz()};if(v._id)return; /* a lead that is already in the CRM */
  F.forEach(e=>{v[e.dataset.wz]=e.type==="checkbox"?e.checked:e.value});
  if(!Object.keys(v).some(k=>WORTH.test(k)&&String(v[k]||"").trim()))return;
  try{localStorage.setItem(KEY(),JSON.stringify({k:kind,v,at:Date.now()}))}catch(_){}}
const soon=e=>{if(e.target&&e.target.closest&&e.target.closest("#modal [data-wz]")){clearTimeout(tm);tm=setTimeout(store,250)}};
document.addEventListener("input",soon);document.addEventListener("change",soon);
/* a click can close the window: what was typed in the last moment is kept first */
document.addEventListener("click",e=>{if(tm){clearTimeout(tm);store()}},true);
window.addEventListener("pagehide",()=>{if(tm){clearTimeout(tm);store()}});
const when=t=>new Date(t).toLocaleString("en-US",{weekday:"short",hour:"numeric",minute:"2-digit"});
function offer(){const d=read(),b=document.querySelector("#modal .wz-b,#modal .mbox");if(!d||!b)return;const n=String(d.v.name||d.v.phone||d.v.email||"").trim();
  const x=document.createElement("div");x.className="kn";x.innerHTML=`<span>You started ${d.k==="lead"?"a lead":"an opportunity"}${n?" for <b>"+esc(n)+"</b>":""} on ${esc(when(d.at))} and did not save it.</span><button class="btn sm pri" data-act="knuse">Continue it</button><button class="btn sm" data-act="kndrop">Discard</button>`;
  const h=b.querySelector(".nl-h");if(h)h.after(x);else b.prepend(x)}
const opp=ACT.sxnewopp,lead=ACT.sxnewlead,est=window.crmLeadEst;
ACT.sxnewopp=function(){kind="opp";const r=opp.apply(this,arguments);offer();return r};
ACT.sxnewlead=function(){kind="lead";const r=lead.apply(this,arguments);offer();return r};
if(est)window.crmLeadEst=function(){kind="";return est.apply(this,arguments)};
ACT.kndrop=el=>{drop();const x=el.closest(".kn");if(x)x.remove()};
ACT.knuse=()=>{const d=read();if(!d)return;
  if(d.k!=="lead"){window.crmNewOpp({...d.v});return}
  kind="lead";lead.call(ACT);Object.assign(window.crmWz(),d.v);
  fields().forEach(e=>{const v=d.v[e.dataset.wz];if(v==null)return;if(e.type==="checkbox")e.checked=!!v;else e.value=v});
  ["source","date"].forEach(k=>{const e=document.querySelector(`#modal [data-wz="${k}"]`);if(e&&e.value)e.dispatchEvent(new Event("change",{bubbles:true}))})};
/* created: the window closed by itself after a save */
["wzsave","wzleadsave"].forEach(n=>{const was=ACT[n];if(!was)return;
  ACT[n]=async function(){const own=kind&&!window.crmWz()._id;const r=await was.apply(this,arguments);if(own&&!fields().length){clearTimeout(tm);tm=null;drop()}return r}});
const st=document.createElement("style");
st.textContent=`.kn{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid var(--line);background:var(--panel2);border-radius:4px;padding:10px 12px;margin:0 0 14px;font-size:14px;flex:none}.kn span{flex:1 1 220px}`;
document.head.appendChild(st);
})();
