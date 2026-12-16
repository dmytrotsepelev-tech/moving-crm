/* Moving CRM — move coordination checklist (thread "Smart Moving look", Dec 16).
   A card on the job's Sales tab (salestab.js calls window.crmChecklistCard) with the steps a booked move goes through.
   Ticks are saved on the job (opportunity extra "move_checklist") through crm_sales extra_save, which also logs a note.
   Admins can change the list of steps (crm_settings "move_checklist"). Nothing here sends a text or an email. */
(function(){
"use strict";
const DEF=["Deposit received","Estimate or contract signed","Customer confirmed the move day","Crew and truck assigned","Crew confirmed",
 "Inventory reviewed","Heavy items noted (over 250 lbs, piano, safe)","Access checked (stairs, elevator, parking, long walk)",
 "Building paperwork (insurance certificate, elevator booking)","Packing materials ready","Balance collected","Review requested"];
const steps=()=>{const s=(typeof SET!=="undefined"&&Array.isArray(SET.move_checklist)&&SET.move_checklist.length)?SET.move_checklist:DEF;return s.map(x=>String(x).trim()).filter(Boolean)};
const key=t=>String(t).toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"").slice(0,40);
const e_=s=>esc(s==null?"":String(s));
const isAdmin=()=>/admin|owner/i.test(((typeof BOOT!=="undefined"&&BOOT.me)||{}).role||"");
const C={open:false};
function auto(o,k){const ex=o.extra||{};
  if(k==="deposit_received")return Number(o.payments_total||0)>0;
  if(k==="customer_confirmed_the_move_day")return !!(ex.cust_confirm&&ex.cust_confirm.confirmed);
  if(k==="balance_collected"){const t=Number(o.actual_total??o.est_total??0);return t>0&&Number(o.payments_total||0)>=t-0.5}
  return false}
function css(){if(document.getElementById("ck_css"))return;const s=document.createElement("style");s.id="ck_css";s.textContent=`
.ck-bar{height:6px;border-radius:3px;background:var(--line);overflow:hidden;margin:2px 0 10px}.ck-bar i{display:block;height:100%;background:#2e9e57}
.ck-row{display:flex;align-items:flex-start;gap:8px;padding:5px 0;border-top:1px solid var(--line);font-size:13px;cursor:pointer}
.ck-row:first-of-type{border-top:0}.ck-row input{margin-top:2px;cursor:pointer}.ck-row.done span.t{color:var(--mut,#8a8f98);text-decoration:line-through}
.ck-row small{display:block;color:var(--mut,#8a8f98);font-size:11px;text-decoration:none}.ck-h{display:flex;align-items:center;gap:8px}
.ck-h .sp{flex:1}.ck-h .lk{font-size:12px;font-weight:400;background:none;border:0;color:var(--acc,#2d6cc0);cursor:pointer;padding:0}
.ck-ed{width:100%;min-height:220px;font:13px/1.45 inherit;box-sizing:border-box}`;document.head.appendChild(s)}
function fmt(at){const d=new Date(at);return isNaN(d)?"":d.toLocaleDateString("en-US",{month:"short",day:"numeric"})+" "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})}
window.crmChecklistCard=function(o){try{
  if(typeof SET==="undefined"||SET.move_checklist_on!==true)return "";
  css();const st=String(o.status||"").toLowerCase();
  if(!/book|confirm|complet|closed|sched/.test(st)&&!o.service_date)return "";
  const L=steps(),saved=((o.extra||{}).move_checklist||{}).items||{};
  const rows=L.map(t=>{const k=key(t),s=saved[k],a=auto(o,k),done=s?!!s.done:a;
    const note=s&&s.done?(e_(s.by||"")+(s.at?" · "+fmt(s.at):"")):(a&&!s?"From the job's data":"");
    return {t,k,done,note}});
  const n=rows.filter(r=>r.done).length,pct=rows.length?Math.round(n*100/rows.length):0;
  const show=C.open?rows:rows.filter(r=>!r.done).slice(0,6);
  return `<div class="st-card" id="ck_card"><h3 class="ck-h">Move Checklist <span class="mut" style="font-weight:400;font-size:12px">${n} of ${rows.length}</span><span class="sp"></span>${isAdmin()?`<button class="lk" data-act="ckedit">Edit steps</button>`:""}</h3>
   <div class="ck-bar"><i style="width:${pct}%"></i></div>
   ${show.length?show.map(r=>`<label class="ck-row${r.done?" done":""}"><input type="checkbox" data-act="cktick" data-k="${r.k}" data-t="${e_(r.t)}"${r.done?" checked":""}><span class="t">${e_(r.t)}${r.note?`<small>${r.note}</small>`:""}</span></label>`).join(""):`<p class="mut sml" style="margin:4px 0">Every step is done.</p>`}
   ${rows.length>show.length||C.open?`<button class="lk" style="background:none;border:0;color:var(--acc,#2d6cc0);cursor:pointer;padding:6px 0 0;font-size:12px" data-act="ckall">${C.open?"Show open steps only":"Show all "+rows.length+" steps"}</button>`:""}
  </div>`}catch(e){console.error(e);return ""}};
function redraw(){if(typeof window.smSalesTab==="function"&&typeof ST!=="undefined"&&ST.otab==="sales")window.smSalesTab()}
ACT.ckall=()=>{C.open=!C.open;redraw()};
ACT.cktick=async el=>{const o=P.opp,k=el.dataset.k,t=el.dataset.t,on=el.checked;
  const cur=Object.assign({},((o.extra||{}).move_checklist||{}));const items=Object.assign({},cur.items||{});
  items[k]={done:on,by:((BOOT.me||{}).name)||"",at:new Date().toISOString()};
  try{const r=await restCall("crm_sales",{action:"extra_save",p:{id:o.id,key:"move_checklist",value:{items},log:"Move checklist: "+t+(on?" done":" reopened")}},true);
    if(r&&r.opp&&typeof setBundle==="function")setBundle(r);else o.extra=Object.assign({},o.extra,{move_checklist:{items}});redraw()}
  catch(e){el.checked=!on;fail(e)}};
ACT.ckedit=()=>{modal(`<h3>Move checklist steps</h3><p class="mut sml">One step per line. The same list shows on every booked job. Ticks already made stay with their step.</p>
  <textarea id="ck_ed" class="ck-ed">${e_(steps().join("\n"))}</textarea>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="btn" data-act="ckdef">Use default list</button><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="cksave">Save</button></div>`)};
ACT.ckdef=()=>{const t=$("#ck_ed");if(t)t.value=DEF.join("\n")};
ACT.cksave=async()=>{const v=($("#ck_ed").value||"").split("\n").map(x=>x.trim()).filter(Boolean).slice(0,40);if(!v.length)return toast("Add at least one step",true);
  try{await api("setting_save",{key:"move_checklist",value:v});SET.move_checklist=v;closeModal();toast("Checklist saved");redraw()}catch(e){fail(e)}};
})();
