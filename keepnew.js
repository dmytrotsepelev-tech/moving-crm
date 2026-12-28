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
function offer(){const d=read(),b=document.querySelector("#modal .wz-b")||document.querySelector("#modal .mbox");if(!d||!b)return;const n=String(d.v.name||d.v.phone||d.v.email||"").trim();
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
/* SmartMoving's question before a half-filled window is closed. What was typed is still kept here, as before: the next time the window offers it again */
let base="",press=null;
const state=()=>{const v={...window.crmWz()};fields().forEach(e=>{v[e.dataset.wz]=e.type==="checkbox"?e.checked:e.value});
  return JSON.stringify(Object.keys(v).filter(k=>v[k]&&!/^[od]_(type|parking|stairs|walk|elev|custom)$/.test(k)).sort().map(k=>[k,v[k]]))};
const dirty=()=>fields().length>0&&!!window.crmWz&&state()!==base,question=()=>document.querySelector("#modal .kn-q");
let back=null;
function askOff(){const q=question();if(q)q.remove();if(back&&back.isConnected)back.focus();back=null}
function askLeave(){if(question())return;back=document.activeElement;const d=document.createElement("div");d.className="kn-q";
  d.innerHTML=`<div class="mbox" role="alertdialog" aria-modal="true" aria-labelledby="kn_t"><h2 id="kn_t">You have unsaved changes</h2><p>If you leave now, your changes will not be saved.</p><div><button class="btn link" data-act="knstay">Cancel</button><button class="btn pri" data-act="knleave">Yes, Proceed</button></div></div>`;
  document.getElementById("modal").appendChild(d);d.querySelector(".pri").focus()}
ACT.knstay=askOff;ACT.knleave=()=>{if(tm){clearTimeout(tm);store()}closeModal()};
[["sxnewopp",ACT],["sxnewlead",ACT],["crmLeadEst",window]].forEach(([n,o])=>{const f=o[n];if(f)o[n]=function(){const r=f.apply(this,arguments);base=state();return r}});
/* Continue it, and New Opportunity opened with fields filled in, count as unsaved */
const cl=ACT.closemodal;ACT.closemodal=function(){if(dirty()&&!question())return askLeave();return (cl||closeModal).apply(this,arguments)};
document.addEventListener("pointerdown",e=>{press=e.target},true);
document.addEventListener("click",e=>{if(e.target.classList&&e.target.classList.contains("kn-q")){e.stopPropagation();return askOff()}
  if(e.target.id!=="modal"||!dirty())return;e.stopPropagation();if(!e.detail||press&&press.id==="modal")askLeave()},true);
document.addEventListener("keydown",e=>{if(e.key!=="Escape"||!e.isTrusted||e.defaultPrevented)return;if(question()){e.preventDefault();e.stopPropagation();return askOff()}if(dirty()){e.preventDefault();e.stopPropagation();askLeave()}},true);
/* created: the window closed by itself after a save */
["wzsave","wzleadsave"].forEach(n=>{const was=ACT[n];if(!was)return;
  ACT[n]=async function(){const own=kind&&!window.crmWz()._id;const r=await was.apply(this,arguments);if(own&&!fields().length){clearTimeout(tm);tm=null;drop()}return r}});
const st=document.createElement("style");
st.textContent=`.kn{display:flex;gap:8px;align-items:center;flex-wrap:wrap;border:1px solid var(--line);background:var(--panel2);border-radius:4px;padding:10px 12px;margin:0 0 14px;font-size:14px;flex:none}.kn span{flex:1 1 220px}.kn-q{position:fixed;inset:0;z-index:5;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;padding:14px}#modal.open .kn-q .mbox{width:500px;max-width:100%;min-height:0;height:auto;padding:32px;border-radius:9px;margin:0;box-sizing:border-box}.kn-q h2{font-size:24px;font-weight:600;line-height:36px;margin:0 0 14px}.kn-q p{font-size:16px;line-height:24px;margin:0 0 24px;color:var(--muted)}.kn-q .mbox>div{display:flex;justify-content:flex-end;gap:8px}.kn-q .btn{min-height:45px;font-size:16px;font-weight:500;padding:0 16px;border-radius:3px}`;
document.head.appendChild(st);
})();
