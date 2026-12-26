/* Past move date (Dec 26, 2026): Tasks, "Past move date" (#pastdate).
   Leads, open quotes and booked jobs whose move date has gone by. Booked ones still need the final bill; the others
   are either lost or got a new date. Reads crm_sales 'leads2', writes only with 'bulk' (Mark lost), as in My Leads.
   Nothing here texts or emails anyone. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=v=>esc(v==null?"":v),sx=(action,p)=>restCall("crm_sales",{action,p},true);
const S={rows:null,at:0,run:0,rep:"",st:"",sel:new Set(),why:null,cut:false};
const here=()=>(location.hash||"").slice(1)==="pastdate";
const days=d=>Math.round((Date.parse(BOOT.today)-Date.parse(d))/864e5),ago=d=>{const n=days(d);return n===1?"yesterday":n+" days ago"};
async function bucket(b){const out=[];for(let off=0;off<1000;off+=200){const d=await sx("leads2",{bucket:b,sort:"service",limit:200,offset:off,rep:"",status:"",lead_status:"",source:"",q:""}),L=(d&&d.rows)||[];
    out.push(...L.filter(r=>r.service_date&&r.service_date<BOOT.today));
    /* oldest move date first, so the first job in the future ends the list. The server may give fewer than 200 rows a page */
    if(!L.length||L.some(r=>!r.service_date||r.service_date>=BOOT.today)||off+L.length>=num(d.total))break;off+=L.length-200}
  return out}
async function load(){const run=++S.run;const [a,b]=await Promise.all([bucket("booked"),bucket("active")]);if(run!==S.run)return;S.rows=[...a,...b];S.at=Date.now();const ok=new Set(b.map(r=>r.id));[...S.sel].forEach(i=>{if(!ok.has(i))S.sel.delete(i)});draw()}
const shown=()=>S.rows.filter(r=>!S.rep||(r.sales_rep||"")===S.rep);
const jobCell=r=>`<b><a href="#" data-act="open" data-id="${E(r.id)}">#${E(r.quote_number)} ${E(r.customer_name)}</a></b> ${bdg(r.status)}${r.signed_at?' <span class="pd-c">Signed</span>':""}`;
function draw(){if(!here())return;
  const o=(L,v)=>L.map(x=>`<option value="${E(x[0])}" ${x[0]===v?"selected":""}>${E(x[1])}</option>`).join("");
  let h=ph("Tasks","Past move date",'<button class="btn" data-act="pdre">Check again</button>')+(window.crmTaskTabs?window.crmTaskTabs("pastdate"):"");
  if(!S.rows)h+='<p class="mut">Loading…</p>';
  else{const L=shown(),bk=L.filter(r=>r.status==="booked"),op=L.filter(r=>r.status!=="booked"&&(!S.st||r.status===S.st));
    const reps=[...new Set(S.rows.map(r=>r.sales_rep).filter(Boolean))].sort();
    h+=`<div class="pd-f"><label>Salesperson<select data-chg="pdf" data-k="rep">${o([["","Everyone"],...reps.map(n=>[n,n])],S.rep)}</select></label><label>Not booked<select data-chg="pdf" data-k="st">${o([["","Leads and open quotes"],["lead","Leads"],["opportunity","Open quotes"]],S.st)}</select></label></div>
     <h3 class="pd-h">Booked, not closed out <span>${bk.length}</span></h3><p class="mut pd-p">The move day has passed. Open the job to finish the final bill and close it out.</p>
     ${bk.length?`<div class="tw"><table class="pd-t"><thead><tr><th>Move date</th><th>Job</th><th>Salesperson</th><th class="r">Estimate</th></tr></thead><tbody>${bk.map(r=>`<tr><td class="nw">${sdate(r.service_date)}<small>${ago(r.service_date)}</small></td><td>${jobCell(r)}</td><td>${E(r.sales_rep||"Not assigned")}</td><td class="r">${money(r.est_total)}</td></tr>`).join("")}</tbody></table></div>`:"<p>None.</p>"}
     <h3 class="pd-h">Never booked <span>${op.length}</span></h3><p class="mut pd-p">Give the job a new date if the customer is still moving, or mark it lost so it leaves the open lists. The customer is not contacted.</p>
     <div class="pd-b"><span id="pd_n"></span><button class="btn pri" data-act="pdlost" id="pd_l">Mark lost</button></div>
     ${op.length?`<div class="tw"><table class="pd-t"><thead><tr><th class="pd-k"><input type="checkbox" data-chg="pdall" aria-label="Select all"></th><th>Move date</th><th>Job</th><th>Salesperson</th><th>Last contact</th><th class="r">Estimate</th></tr></thead><tbody>${op.map(r=>`<tr><td class="pd-k"><input type="checkbox" data-chg="pdsel" data-id="${E(r.id)}" ${S.sel.has(r.id)?"checked":""} aria-label="Select #${E(r.quote_number)}"></td><td class="nw">${sdate(r.service_date)}<small>${ago(r.service_date)}</small></td><td>${jobCell(r)}</td><td>${E(r.sales_rep||"Not assigned")}</td><td class="pd-lc">${r.last_contact?sdate(String(r.last_contact).slice(0,10)):"No call or text found"}</td><td class="r">${num(r.est_total)?money(r.est_total):"--"}</td></tr>`).join("")}</tbody></table></div>`:"<p>None.</p>"}`}
  $("#view").innerHTML=h;bar()}
/* only rows on the screen count as selected, so a filter can never hide a job that is about to change */
const picked=()=>{const on=new Set($$("[data-chg=pdsel]").map(x=>x.dataset.id));return [...S.sel].filter(i=>on.has(i))};
function bar(){const b=$("#pd_l");if(!b)return;const n=picked().length,all=$$("[data-chg=pdsel]"),h=$("[data-chg=pdall]");b.disabled=!n;$("#pd_n").textContent=n?n+" selected":"Select the jobs that did not go ahead";if(h){h.checked=!!n&&n===all.length;h.indeterminate=!!n&&n<all.length}}
CHG.pdf=el=>{S[el.dataset.k]=el.value;draw()};
CHG.pdsel=el=>{el.checked?S.sel.add(el.dataset.id):S.sel.delete(el.dataset.id);bar()};
CHG.pdall=el=>{$$("[data-chg=pdsel]").forEach(x=>{x.checked=el.checked;el.checked?S.sel.add(x.dataset.id):S.sel.delete(x.dataset.id)});bar()};
ACT.pdre=async el=>{el.disabled=true;try{await load()}catch(e){fail(e)}finally{if(el.isConnected)el.disabled=false}};
ACT.pdlost=async()=>{const ids=picked();if(!ids.length)return;try{S.why=S.why||((await sx("lost_reasons",{})||{}).lost||[])}catch(e){return fail(e)}
  const sg=S.rows.filter(r=>ids.includes(r.id)&&r.signed_at);
  modal(`<h2>Mark ${ids.length} job${ids.length===1?"":"s"} lost</h2>${sg.length?`<p><b>${sg.length===1?"One of these is signed":sg.length+" of these are signed"}:</b> ${sg.map(r=>"#"+E(r.quote_number)+" "+E(r.customer_name)).join(", ")}. Check first that the move did not happen.</p>`:""}<label>Reason<select id="pd_r"><option value="">Pick a reason…</option>${S.why.map(x=>`<option>${E(x)}</option>`).join("")}</select></label>
   <p class="mut sml">Changes the CRM only. Smart Moving and the customer are not touched.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="pdlostgo">Mark lost</button></div>`);
  S.ids=ids};
ACT.pdlostgo=async el=>{const v=$("#pd_r").value;if(!v)return toast("Pick a reason",true);el.disabled=true;try{const r=await sx("bulk",{ids:S.ids.slice(0,200),status:"lost",reason:v});S.sel.clear();BOOT_AT=0;closeModal();toast(`${r.changed} job${r.changed===1?"":"s"} marked lost`);await load()}catch(e){el.disabled=false;fail(e)}};
VIEWS.pastdate=async()=>{await reboot();if(!here())return;
  if(window.can&&!window.can("Tasks")){$("#view").innerHTML=ph("Tasks","Past move date")+'<p>Your role does not have access to tasks.</p>';return}
  draw();if(Date.now()-S.at>12e4){try{await load()}catch(e){fail(e)}}};
const st=document.createElement("style");
st.textContent=`.pd-f{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.pd-f label{font-size:12px}.pd-f select{min-width:170px}.pd-h{margin:20px 0 2px;font-size:16px}.pd-h span{font-weight:400;color:var(--mut)}.pd-p{margin:0 0 10px}.pd-t small{display:block;color:var(--mut)}.pd-k{width:34px}.pd-k input{width:18px;height:18px}
.pd-c{font-size:12px;border:1px solid var(--line);border-radius:4px;padding:1px 6px}.pd-b{display:flex;gap:12px;align-items:center;margin:0 0 10px;position:sticky;top:0;z-index:2;background:var(--bg);padding:6px 0}
@media(max-width:700px){.pd-t thead{display:none}.pd-t tr{display:block;position:relative;padding:8px 0;border-bottom:1px solid var(--line)}.pd-t td{display:block;border:0!important;padding:2px 10px!important;text-align:left!important}.pd-t tr:has(.pd-k) td{padding-left:44px!important}.pd-t tr td.pd-k{position:absolute;left:0;top:8px;padding:2px 10px!important;width:auto}.pd-t small{display:inline;margin-left:6px}.pd-t .pd-lc::before{content:"Last contact: ";color:var(--mut)}.pd-f label{flex:1 1 40%}.pd-f select{width:100%;min-width:0}}`;
document.head.appendChild(st);
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
})();
