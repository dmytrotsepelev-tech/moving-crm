/* Final Charges (Finalize), the parts beside accounting.js: hours and rate of an hourly charge, the tariff's hourly rate for a
   truck and crew count, the estimate's hours, how billable hours are spread, and the small Add a Deduction window.
   Used by finalModal, timesModal, fzCalc and ajfinalsave in accounting.js as window.crmFinal. */
(function(){
"use strict";
const n0=x=>num(String(x??"").replace(/,/g,"")),r2=x=>Math.round(num(x)*100)/100;
/* "9h 30m @ $139.00/hr (1 truck, 2 crew)" (copied from Smart Moving) or "1 truck, 2 movers @ $139.00 / hr × 3 hrs" (made in the CRM) */
function hourOf(d){d=String(d||"");
  let m=d.match(/^(?:(\d+)h)?\s*(?:(\d+)m)?\s*@\s*(?:\$([\d.,]+)|--)\s*\/\s*hr\b(?:\s*\((\d+) trucks?, (\d+) (?:crew|movers?)\))?/i);
  if(m&&(m[1]||m[2]))return {h:r2(n0(m[1])+n0(m[2])/60),r:m[3]?n0(m[3]):null,t:m[4]?+m[4]:null,c:m[5]?+m[5]:null};
  m=d.match(/@ \$([\d.,]+) \/ hr × ([\d.]+) hrs/);if(!m)return null;
  const k=d.match(/^(\d+) trucks?, (\d+) (?:crew|movers?)/i);return {h:n0(m[2]),r:n0(m[1]),t:k?+k[1]:null,c:k?+k[2]:null}}
const isHourName=s=>/\blabor\b|hourly/i.test(s||"")&&!/change order|discount/i.test(s||"");
function calc(D){try{return D.estimate?calcEstimate(normEstimate(D.estimate,D.opp||{}),D.opp||{}):null}catch(_){return null}}
/* the hourly charges of the estimate: name, hours, rate, trucks, crew */
function estHourly(D){return ((calc(D)||{}).lines||[]).map(l=>({name:l.label,x:hourOf(l.detail)})).filter(l=>l.x&&isHourName(l.name)).map(l=>({name:l.name,...l.x}))}
/* the hours a job is finalized with when no times are typed */
function estHours(D){const o=D.opp||{},E=D.estimate||{},H=estHourly(D);return num(o.est_hours)||num(E.hours)||r2(H.reduce((a,l)=>a+num(l.h),0))||num((calc(D)||{}).hours)||null}
const estVol=D=>{const c=calc(D);return c&&!c.volAuto?num(c.vol)||null:null}; /* the volume of the item list */
/* Settings, Tariffs, Hourly Moving Rates: what was edited in the CRM, else the copy from Smart Moving */
let COPY=null;const TL=()=>Array.isArray(SET.tariffs)?SET.tariffs:[],key=id=>id+":hourly-moving-rates";
async function load(){if(COPY||MODE==="mcp")return;try{COPY=await restCall("crm_sm_settings",{keys:TL().map(t=>"tariff:"+key(t.id))},true)||{}}catch(_){}}
function grid(id){const d=SET["smx:t:"+key(id)]||(((COPY||{})["tariff:"+key(id)])||{}).data||{},pk=Object.keys(d).find(k=>/\/periods$/.test(k)),def=pk&&(d[pk].find(p=>p.isDefault)||d[pk][0]);
  const ks=Object.keys(d).filter(k=>/period-rates\/.+\/hourly$/.test(k)),g=d[ks.find(k=>def&&k.includes(def.id))||ks[0]],c=d[Object.keys(d).find(k=>/hourly-moving\/common-settings$/.test(k))]||{};
  return g&&g.isEnabled!==false&&(g.defaultRates||[]).some(r=>r.numberOfCrew>0&&num(r.mondayHourlyRate))?{R:g.defaultRates,vary:!!c.useVariedHourlyRatesByNumberOfTrucks}:null}
/* the tariff's hourly rate; a count that is not in the table takes the nearest smaller one plus the table's additional crew / truck rate */
function rateFor(D,t,c){t=Math.max(0,Math.round(num(t)));c=Math.round(num(c));if(c<1)return null;
  const E=D.estimate||{},mt=(D.opp||{}).move_type,L=TL(),ids=[E.tariff_id,...L.filter(x=>(x.types||[]).includes(mt)).map(x=>x.id),...L.map(x=>x.id)].filter(Boolean);
  let G=null;for(const id of ids)if((G=grid(id)))break;
  if(G){const s=String((D.job||{}).service_date||"").slice(0,10),day=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"][s?new Date(s+"T12:00").getDay():1]+"HourlyRate";
    if(!G.vary)t=0;const v=(a,b)=>{const r=G.R.find(x=>x.numberOfTrucks===a&&x.numberOfCrew===b);return r?num(r[day]):0},pc=v(0,-1),pt=v(-1,-1);
    for(let k=c;k>=1;k--){const own=G.R.filter(x=>x.numberOfCrew===k&&x.numberOfTrucks>0&&num(x[day])).map(x=>x.numberOfTrucks),low=Math.max(0,...own.filter(x=>x<t));
      const b=v(t,k)||(low?v(low,k)+(t-low)*pt:0)||v(0,k);if(b)return b+(c-k)*pc}}
  const b=num((SET.tariff||{}).hourly_rate);return b?b+Math.max(0,c-2)*50:null}
/* Billable Hours Spread: the other hourly charges take their own estimated hours first, the rest goes to the moving labor */
function spread(bill,others){let left=Math.max(0,num(bill));const q=others.map(h=>{const x=Math.min(num(h),left);left=r2(left-x);return r2(x)});return {q,rest:r2(left)}}
/* Smart Moving's "Add a Deduction" window, on top of the one that is open. Add Deduction stays off until both boxes are filled. */
let DONE=null;const reasons=cur=>{const L=[...new Set((window.crmList&&window.crmList("time-deduction-reasons"))||[])];if(!L.length)L.push("Clock-out","Lunch break","Other");if(cur&&!L.includes(cur))L.unshift(cur);return L};
const reasonOpts=cur=>`${cur?"":'<option value="">Choose a reason</option>'}${reasons(cur).map(x=>`<option value="${esc(x)}" ${x===cur?"selected":""}>${esc(x)}</option>`).join("")}`;
const shut=()=>{const e=document.getElementById("fz_dlg");if(e)e.remove();DONE=null};
function dedDialog(parse,done){shut();DONE=done;const d=document.createElement("div");d.id="fz_dlg";
  d.innerHTML=`<div class="fzdd fzr" role="dialog" aria-modal="true" aria-label="Add a Deduction"><div class="fzt">Add a Deduction</div><p class="mut">Enter the deduction details.</p>
   <label for="fzd_r">Deduction Reason *</label><select id="fzd_r">${reasonOpts("")}</select><label for="fzd_h">Duration *</label><input id="fzd_h" placeholder="0h 30m" autocomplete="off">
   <p class="sml" id="fzd_e" style="color:var(--bad)" hidden>Type the time like 30m or 1h 15m.</p>
   <div class="fzbtn"><button class="btn" data-act="fzdedx">Cancel</button><button class="btn pri" id="fzd_ok" data-act="fzdedok" disabled>Add Deduction</button></div></div>`;
  document.getElementById("modal").appendChild(d);const q=i=>d.querySelector(i),val=()=>({reason:q("#fzd_r").value,hours:parse(q("#fzd_h").value)}),ok=v=>!!v.reason&&num(v.hours)>0;
  d.addEventListener("input",()=>{const v=val();q("#fzd_ok").disabled=!ok(v);q("#fzd_e").hidden=!(q("#fzd_h").value.trim()&&v.hours==null)});
  d.addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();shut()}if(e.key==="Enter"&&e.target.id==="fzd_h"&&!q("#fzd_ok").disabled){e.preventDefault();ACT.fzdedok()}});
  d.__val=val;q("#fzd_r").focus()}
ACT.fzdedx=shut;
ACT.fzdedok=()=>{const d=document.getElementById("fz_dlg");if(!d)return;const v=d.__val(),f=DONE;if(!v.reason||!(num(v.hours)>0))return;shut();if(f)f(v)};
/* movers who clocked in on the Movers Portal, also the ones still on the clock */
async function clocked(id){try{return MODE==="mcp"?0:num(await restCall("crm_crew_clocked",{opp:id},true))}catch(_){return 0}}
document.head.insertAdjacentHTML("beforeend",`<style>#fz_dlg{position:fixed;inset:0;z-index:5;background:rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;padding:16px}
.fzdd{flex:0 1 400px!important;background:var(--panel);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.3)}.fzdd p{margin:4px 0 0}.fznet{display:flex;align-items:flex-end;padding-bottom:9px;font-size:13px;gap:6px}</style>`);
window.crmFinal={hourOf,isHourName,estHourly,estHours,estVol,load,rateFor,spread,dedDialog,reasonOpts,clocked};
})();
