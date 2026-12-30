/* Next in the list (Dec 26, 2026), like the record arrows of HubSpot, Salesforce and Gmail. Opening a job from any list (leads, Missing details, Not answered, a report, a customer page)
   remembers the order of that list, and the job shows "‹ 3 of 16 ›" with the way back to it. So a list can be worked through without going back after every job.
   Only the ids are kept, in this browser tab. It opens jobs the same way a click does; nothing is saved by it. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof openOpp!=="function")return;
const E=s=>esc(s==null?"":String(s)),KEY="crm_listnav",OPEN=["open","llopen","insopp","rpopp"],ID=/^[0-9a-z-]{2,40}$/i;
let S=null;try{S=JSON.parse(sessionStorage.getItem(KEY)||"null")}catch(_){}
const keep=()=>{try{S?sessionStorage.setItem(KEY,JSON.stringify(S)):sessionStorage.removeItem(KEY)}catch(_){}};
const hash=()=>(location.hash||"").slice(1);
/* the name people know the list by: the open sub tab or the heading of the page */
function title(v){const l=v.querySelector("h1 .ll-ttl");if(l&&l.textContent.trim())return l.textContent.trim();const h=[...v.querySelectorAll("h1,h2")].find(x=>x.offsetParent&&x.textContent.trim()),t=h?(h.firstChild&&h.firstChild.nodeType===3&&h.firstChild.textContent.trim()||h.textContent.trim()):"";return t.replace(/\s+/g," ").slice(0,40)||"the list"}
document.addEventListener("click",ev=>{const a=ev.target.closest&&ev.target.closest(OPEN.map(x=>`#view [data-act="${x}"][data-id]`).join(","));if(!a||hash()==="opp")return;
  const v=$("#view"),act=a.dataset.act,box=a.closest("table,ul,.stack,.sb-bd")||v,ids=el=>[...new Set([...el.querySelectorAll(`[data-act="${act}"][data-id]`)].filter(x=>x.offsetParent).map(x=>x.dataset.id).filter(x=>ID.test(x)))];
  let L=ids(box);if(L.length<2)L=ids(v);S=L.length>1&&L.includes(a.dataset.id)?{ids:L.slice(0,500),t:title(v),h:hash(),at:Date.now()}:null;keep()},true);
function html(){if(!S||Date.now()-S.at>288e5||typeof P==="undefined"||!P||!P.opp)return "";const i=S.ids.indexOf(P.opp.id),n=S.ids.length;if(i<0||$("#cq"))return ""; /* the call queue has its own bar */
  return `<button data-act="lngo" data-d="-1" ${i?"":"disabled"} title="Previous job in the list" aria-label="Previous job in the list">‹</button><span>${i+1} of ${n}</span><button data-act="lngo" data-d="1" ${i<n-1?"":"disabled"} title="Next job in the list" aria-label="Next job in the list">›</button><a data-act="lnback" title="Back to the list">${E(S.t)}</a>`}
function draw(){const v=$("#view .owrap");let b=$("#ln");if(!v)return;const h=html();if(!h){if(b)b.remove();return}if(!b){b=document.createElement("div");b.id="ln";b.setAttribute("role","navigation");b.setAttribute("aria-label","Jobs in the list")}b.innerHTML=h;if(v.firstChild!==b)v.prepend(b)}
let busy=false;
ACT.lngo=async el=>{if(busy||!S||!P)return;const i=S.ids.indexOf(P.opp.id)+(+el.dataset.d),id=S.ids[i];if(!id)return;busy=true;document.querySelectorAll("#ln button").forEach(b=>b.disabled=true);
  const t=/^(profile|files)$/.test(ST.otab||"")?ST.otab:"sales"; /* never straight to Estimate: that page works out the price again when it opens */
  try{await openOpp(id,t);window.scrollTo(0,0)}finally{busy=false;draw()}};
ACT.lnback=()=>{if(S&&S.h)go(S.h);else history.back()};
const _r=window.renderOpp;
window.renderOpp=function(){const r=_r.apply(this,arguments);try{draw()}catch(e){console.warn("listnav.js",e)}return r};
const st=document.createElement("style");
st.textContent=`.owrap:has(>#ln){position:relative}#ln{position:absolute;right:0;top:10px;z-index:2;display:flex;align-items:center;gap:6px;justify-content:flex-end;font-size:13px;margin:0;color:var(--muted)}#ln button{width:30px;height:28px;border:1px solid var(--line);background:var(--panel);color:var(--text);border-radius:4px;font-size:17px;line-height:1;cursor:pointer;padding:0}#ln button:disabled{opacity:.4;cursor:default}#ln span{min-width:58px;text-align:center;font-variant-numeric:tabular-nums}#ln a{color:var(--link);cursor:pointer;margin-left:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px}
@media(max-width:700px){#ln{right:8px;top:4px}#ln a{display:none}#ln button{width:40px;height:34px}}@media print{#ln{display:none}}`;
document.head.appendChild(st);
})();
