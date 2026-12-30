/* Repeat a job on more dates (Dec 29, 2026), like SmartMoving's repeating jobs for customers who book again and again
   (an office that moves furniture every week, a stager, a property manager).
   Button "Repeat Job" in the head of the job's Sales tab, next to Quick Steps. Pick the first date, how often and how many times, untick any date
   that does not fit, and each date gets its own open quote: same customer, addresses, crew, price and contacts, with the move date filled in.
   Nothing is booked, signed or sent. RPC crm_repeat_job. Loads after quicksteps.js. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof CHG==="undefined"){console.warn("repeatjob.js: CRM not ready");return}
const E=s=>esc(s==null?"":String(s));
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const add=(iso,days)=>{const d=new Date(iso+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
const addM=(iso,m)=>{const d=new Date(iso+"T12:00:00Z"),day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+m);
  const last=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate();d.setUTCDate(Math.min(day,last));return d.toISOString().slice(0,10)};
const nice=iso=>new Date(iso+"T12:00:00Z").toLocaleDateString("en-US",{timeZone:"UTC",weekday:"short",month:"short",day:"numeric",year:"numeric"});
const EVERY=[["7","Every week"],["14","Every 2 weeks"],["28","Every 4 weeks"],["m","Every month"]];
let R={first:"",every:"7",times:4,off:{}},busy=false;
const dates=()=>{const L=[];if(!/^\d{4}-\d\d-\d\d$/.test(R.first))return L;const n=Math.max(1,Math.min(24,Number(R.times)||1));
  for(let i=0;i<n;i++)L.push(R.every==="m"?addM(R.first,i):add(R.first,i*Number(R.every)));return L};
const picked=()=>dates().filter(d=>!R.off[d]&&d>=today());
const list=()=>{const L=dates(),t=today();if(!L.length)return '<p class="mut">Pick the first date.</p>';
  return `<div class="rj-l">${L.map(d=>`<label class="rj-d${d<t?" old":""}"><input type="checkbox" data-chg="rjtick" data-d="${d}" ${!R.off[d]&&d>=t?"checked":""} ${d<t?"disabled":""}> ${E(nice(d))}${d<t?" (in the past)":""}</label>`).join("")}</div>`};
const foot=()=>{const n=picked().length;return `<button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="rjgo" ${n?"":"disabled"}>Make ${n} quote${n===1?"":"s"}</button>`};
const redraw=()=>{const l=document.getElementById("rj_l"),f=document.getElementById("rj_f");if(l)l.innerHTML=list();if(f)f.innerHTML=foot()};
const prev=typeof window.crmQuickBtn==="function"?window.crmQuickBtn:null;
window.crmQuickBtn=()=>(prev?prev():"")+`<button class="st-chip" data-act="rjopen" title="The same job on more dates, each as its own quote">Repeat Job</button>`;
ACT.rjopen=()=>{if(!P||!P.opp)return;const o=P.opp,sd=o.service_date?String(o.service_date).slice(0,10):"",t=today();
  R={first:sd&&add(sd,7)>=t?add(sd,7):add(t,7),every:"7",times:4,off:{}};
  modal(`<h2>Repeat this job</h2><p class="mut">Each date gets its own quote with the same customer, addresses, crew and price as #${E(o.quote_number)}. Nothing is booked or sent: open a quote and book it when the customer says yes.</p>
   <div class="rj-g"><label>First date<input type="date" id="rj_first" data-chg="rjset" data-k="first" min="${t}" value="${R.first}"></label>
   <label>How often<select id="rj_every" data-chg="rjset" data-k="every">${EVERY.map(([v,n])=>`<option value="${v}">${n}</option>`).join("")}</select></label>
   <label>How many times<input type="number" id="rj_times" data-chg="rjset" data-k="times" min="1" max="24" value="4" inputmode="numeric"></label></div>
   <div id="rj_l">${list()}</div><div id="rj_f" class="rj-f">${foot()}</div>`)};
CHG.rjset=el=>{R[el.dataset.k]=el.value;if(el.dataset.k!=="times"||el.value)redraw()};
CHG.rjtick=el=>{if(el.checked)delete R.off[el.dataset.d];else R.off[el.dataset.d]=1;const f=document.getElementById("rj_f");if(f)f.innerHTML=foot()};
ACT.rjgo=async el=>{if(busy||!P||!P.opp)return;const L=picked();if(!L.length)return;busy=true;el.disabled=true;el.textContent="Making the quotes…";
  try{const r=await restCall("crm_repeat_job",{p:{id:P.opp.id,dates:L}},true),M=(r&&r.made)||[];
    try{BOOT_AT=0}catch(_){}
    modal(`<h2>${M.length} quote${M.length===1?"":"s"} made</h2><p class="mut">They are open quotes under the same customer. Nothing was sent.</p>
     <div class="rj-l">${M.map(m=>`<div class="rj-m"><span>#${E(m.quote)} · ${E(nice(String(m.date).slice(0,10)))}</span><button class="btn sm" data-act="rjsee" data-id="${E(m.id)}">Open</button></div>`).join("")}</div>
     <div class="rj-f"><button class="btn pri" data-act="closemodal">Done</button></div>`)}
  catch(e){el.disabled=false;el.textContent="Try again";fail(e)}finally{busy=false}};
ACT.rjsee=el=>{closeModal();if(typeof openOpp==="function")openOpp(el.dataset.id)};
const st=document.createElement("style");st.textContent=".rj-g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:12px 0}.rj-g label{display:block;font-size:13px;font-weight:600;min-width:0}.rj-g input,.rj-g select{display:block;width:100%;margin-top:4px}.rj-l{max-height:44vh;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:6px 12px}.rj-d{display:flex;align-items:center;gap:8px;padding:7px 0;font-weight:400;cursor:pointer}.rj-d.old{opacity:.55;cursor:default}.rj-m{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:7px 0}.rj-f{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}@media(max-width:560px){.rj-g{grid-template-columns:1fr}}";
document.head.appendChild(st);
})();
