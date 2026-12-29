/* ============ Crew and Sales Payroll on the job's Accounting page, the way Smart Moving works.
   - Recalculate Payroll asks first when someone typed or changed a wage by hand: keep those wages, or replace them.
   - View Time Card: one person's clock in and out on this job, read only.
   - Add Crew / Add Sales, the role list, Pay Rates and the sales Recalculate need the database part
     (migration 20261229232000): the job then comes with "payx" and accounting.js shows their buttons.
   accounting.js draws the card and calls window.accPay. Admins only: crm_acct refuses everybody else. ============ */
(function(){
"use strict";
const A=window.accJobApi;
if(typeof ACT==="undefined"||!A||!A.acct){console.warn("acctpay.js: accounting.js not found");return}
const css=document.createElement("style");
css.textContent=`.ap-role{border:0;background:transparent;color:var(--link);font:inherit;padding:4px 2px;cursor:pointer;max-width:100%;min-height:0}.ap-role:hover{text-decoration:underline}
.ap-l{margin:10px 0;border:1px solid var(--line);border-radius:4px}.ap-l div{display:flex;justify-content:space-between;gap:12px;padding:7px 10px}.ap-l div+div{border-top:1px solid var(--line)}
.ap-f{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px}`;
document.head.appendChild(css);
const D=()=>A.get()||{},job=()=>(D().job||{}).id,ROLE=["helper","driver","foreman"];
const foot=b=>`<div class="ap-f"><button class="btn" data-act="closemodal">Cancel</button>${b}</div>`;
/* one click only, and the page is read again also when something failed half way */
const run=async(el,fn,msg)=>{if(el)el.disabled=true;let ok=false;try{const r=await fn();ok=true;closeModal();toast(typeof msg==="function"?msg(r):msg)}catch(e){if(el)el.disabled=false;fail(e)}return ok};

/* ---------- Recalculate Payroll ---------- */
let RC=null;
const KEEP=["bonus","review_bonus","deduction","advance","reimbursement","other"]; /* never calculated, so never replaced */
async function gen(){const {id,who,done}=RC;const r=await A.acct("wage_gen",{id,replace:true,...(who?{mover_id:who}:{})});return r.added||0}
const said=n=>n?"Payroll recalculated":"Nothing to calculate: check the crew and the hours of this job";
function recalc(id,wages,who,done){const L=wages.filter(w=>w.source==="crm"&&!A.isSales(w)&&!KEEP.includes(w.kind)&&(!who||w.mover_id===who));RC={id,who,done,L};
  const names=[...new Set(wages.filter(w=>!who||w.mover_id===who).map(w=>w.name))];
  if(!L.length)return modal(`<h2>Recalculate Payroll</h2><p>${who?`The wages of <b>${esc(names[0]||"this person")}</b> are`:"The wages of the whole crew are"} calculated again from the job's hours, rates, travel time, materials and tips.</p>${foot('<button class="btn pri" data-act="aprecalc">Yes, Proceed</button>')}`);
  modal(`<h2>Recalculate Payroll</h2><p>These wages were typed or changed by hand:</p><div class="ap-l">${L.map(w=>`<div><span><b>${esc(w.name)}</b> · ${esc(w.description||A.wkind(w.kind))}${w.hours!=null?" · "+A.hm(w.hours):""}</span><b>${money(w.amount)}</b></div>`).join("")}</div>
   <p class="mut sml">Keep: these wages stay and only the calculated ones change. Replace: they are removed and calculated again. Bonuses and deductions stay in both cases.${!D().payx&&L.some(w=>wages.some(x=>x.mover_id===w.mover_id&&x.source==="crm_auto"))?" With Keep, the calculated hourly, travel and commission lines of the people above are removed, only the typed ones stay. Check their pay afterwards.":""}</p>
   ${foot('<button class="btn" data-act="aprecalc" data-rep="1">Replace Them</button><button class="btn pri" data-act="aprecalc">Keep Them</button>')}`)}
window.accPay={recalc};

Object.assign(ACT,{
 aprecalc:async el=>{if(!RC)return;const rep=!!el.dataset.rep,{L,done}=RC;$$('[data-act="aprecalc"]').forEach(b=>b.disabled=true);
   await run(el,async()=>{if(rep)for(const w of L)await A.acct("wage_del",{id:w.id});return gen()},said);
   try{await done()}catch(e){fail(e)}},
 /* ---------- View Time Card ---------- */
 aptime:async el=>{const id=el.dataset.id,W=(D().wages||[]).filter(w=>w.mover_id===id&&!A.isSales(w)),c=(D().crew||[]).find(x=>x.mover_id===id)||W[0]||{};
   const C=(await A.clock(job())).filter(x=>x.mover_id===id),t=x=>x?new Date(x).toLocaleString("en-US",{month:"2-digit",day:"2-digit",year:"numeric",hour:"numeric",minute:"2-digit"}):"--";
   modal(`<h2>Time Card</h2><p class="mut">${esc(c.name||"")}</p><div class="ap-l">${C.map(x=>`<div><span>${t(x.clock_in)} – ${x.still_on?"still on the clock":t(x.clock_out)}</span><b>${A.hm(x.hours)}</b></div>`).join("")||"<div><span>No clock in on this job. The labor time of the job is used.</span></div>"}
     <div><b>Total hours worked</b><b>${C.length?A.hm(C.reduce((a,x)=>a+num(x.hours),0)):"--"}</b></div><div><b>Total wages</b><b>${money(W.reduce((a,w)=>a+num(w.amount),0))}</b></div></div><div class="ap-f"><button class="btn" data-act="closemodal">Close</button></div>`)},
 /* ---------- Add Crew, Add Sales ---------- */
 apadd:el=>{const s=!!el.dataset.s,on=new Set((s?(D().payx||{}).sales||[]:D().crew||[]).map(x=>x.mover_id)),M=(D().movers||[]).filter(m=>(m.kind==="sales")===s&&(s||m.kind==="crew")&&!on.has(m.id));
   modal(`<h2>${s?"Add Sales":"Add Crew"}</h2><div class="grid"><label class="${s?"w2":""}">${s?"Sales person":"Crew member"}<select id="ap_who"><option value="">Choose a person</option>${M.map(m=>`<option value="${m.id}" data-role="${A.roleOf(m.role,m.kind)}">${esc(m.name)}</option>`).join("")}</select></label>
     ${s?"":`<label>Role on this job<select id="ap_role">${ROLE.map(k=>`<option value="${k}">${A.roleName(k)}</option>`).join("")}</select></label>`}</div>
     <p class="mut sml">The person is added without wages. Then click Recalculate Payroll, or Add Wage to type the hours.</p>${foot(`<button class="btn pri" data-act="apaddok" data-s="${s?1:""}">${s?"Add Sales":"Add Crew"}</button>`)}`);
   const w=$("#ap_who"),r=$("#ap_role");if(r)w.addEventListener("change",()=>{const o=w.selectedOptions[0];if(o&&o.dataset.role)r.value=o.dataset.role})},
 apaddok:async el=>{const s=!!el.dataset.s,m=$("#ap_who").value;if(!m)return toast("Choose a person",true);const role=s?"":$("#ap_role").value;
   if(await run(el,()=>A.acct("wage_crew",{id:job(),op:s?"sales_add":"add",mover_id:m,role}),"Added"))await A.refresh()},
 aproleok:async el=>{if(await run(el,()=>A.acct("wage_crew",{id:job(),op:"role",mover_id:el.dataset.id,role:el.dataset.role}),"Role changed. Recalculate Payroll to update the pay."))await A.refresh()},
 aproleno:async()=>{closeModal();await A.refresh()},
 /* ---------- Pay Rates ---------- */
 aprates:el=>{const s=!!el.dataset.s,p=(s?(D().payx||{}).sales||[]:D().crew||[]).find(x=>x.mover_id===el.dataset.id);if(!p)return;const R=p.rates||{},u=A.roleOf(p.usual_role,"crew"),m=(D().movers||[]).find(x=>x.id===p.mover_id)||{};
   const f=(k,l,v,h)=>`<label>${l}<input id="ap_${k}" type="number" step="0.01" min="0" value="${v??""}" placeholder="${h}"></label>`;
   modal(`<h2>Pay Rates</h2><p class="mut">${esc(p.name)}</p><div class="grid">${s?f("comm_pct","Commission %",R.comm_pct,"4"):ROLE.map(k=>f(k,A.roleName(k)+" $ an hour",R[k]??(k===u?m.rate:null),"Not set")).join("")}</div>
     <p class="mut sml">This changes the default pay rate of this person for all future jobs. Wages already calculated change only when you click Recalculate Payroll.</p>${foot(`<button class="btn pri" data-act="apratesok" data-id="${p.mover_id}" data-s="${s?1:""}">Save</button>`)}`)},
 apratesok:async el=>{const rates={};(el.dataset.s?["comm_pct"]:ROLE).forEach(k=>{const v=$("#ap_"+k).value.trim();rates[k]=v===""?null:num(v)});
   if(await run(el,()=>A.acct("wage_crew",{op:"rates",mover_id:el.dataset.id,rates}),"Pay rates saved"))await A.refresh()},
 /* ---------- sales: Recalculate Payroll ---------- */
 apscalc:el=>{const id=el.dataset.id||"",H=(D().wages||[]).filter(w=>A.isSales(w)&&w.source!=="crm_auto"&&(!id||w.mover_id===id));
   modal(`<h2>Recalculate Sales Payroll</h2><p>The commission is calculated again on the invoice: the charges less the discounts, without tax, card fees and tips.</p>${H.length?`<p class="mut sml">Sales wages typed by hand or copied from Smart Moving stay as they are. Remove them first to have them calculated.</p>`:""}${foot(`<button class="btn pri" data-act="apscalcok" data-id="${id}">Yes, Proceed</button>`)}`)},
 apscalcok:async el=>{if(await run(el,()=>A.acct("wage_crew",{id:job(),op:"sales_gen",mover_id:el.dataset.id||""}),r=>r.added?"Payroll recalculated":"Nothing to calculate: add a sales person first, or the wages were typed by hand"))await A.refresh()}
});
/* like Smart Moving, a new role with another rate is confirmed first */
Object.assign(CHG,{aprole:el=>{const c=(D().crew||[]).find(x=>x.mover_id===el.dataset.id)||{},to=el.value,was=el.dataset.was;if(to===was)return;const R=c.rates||{},u=A.roleOf(c.usual_role,"crew"),m=(D().movers||[]).find(x=>x.id===c.mover_id)||{},rate=k=>R[k]??(k===u?m.rate:null),a=c.hourly_rate,b=rate(to);
  modal(`<h2>Change Role</h2><p>${esc(c.name||"")}: ${A.roleName(was)} to <b>${A.roleName(to)}</b> on this job.</p><p>${b==null?`No ${A.roleName(to)} rate is saved for this person, so the pay may stay the same. Set it under the three dots, Pay Rates.`:num(a)===num(b)?"The pay rate is the same in both roles.":`The pay rate changes from ${money(a||0)} to ${money(b)} an hour.`}</p>
   <div class="ap-f"><button class="btn" data-act="aproleno">Cancel</button><button class="btn pri" data-act="aproleok" data-id="${el.dataset.id}" data-role="${to}">Yes, Proceed</button></div>`)}});
})();
