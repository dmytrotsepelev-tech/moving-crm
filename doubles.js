/* Double leads (Dec 26, 2026): Tasks, "Double leads" (#doubles).
   Customers with two or more open leads, quotes or booked jobs under the same phone number or email, so two people do not
   work the same customer. The extra one can be closed as a bad lead with the reason "Duplicate".
   Reads crm_sales 'leads2', writes only with 'bulk', as in My Leads. Nothing here texts or emails anyone, nothing is deleted. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=v=>esc(v==null?"":v),sx=(action,p)=>restCall("crm_sales",{action,p},true);
const S={groups:null,at:0,run:0,sel:new Set(),ids:[]};
const here=()=>(location.hash||"").slice(1)==="doubles",open=r=>r.status!=="booked"&&!r.signed_at;
async function bucket(b){const out=new Map();for(let off=0;off<2000;){const d=await sx("leads2",{bucket:b,sort:"service",limit:200,offset:off,rep:"",status:"",lead_status:"",source:"",q:""}),L=(d&&d.rows)||[];
    L.forEach(r=>out.set(r.id,r));off+=L.length;if(!L.length||off>=num(d.total))break}
  return [...out.values()]}
/* "619-555-0100" and "+1 (619) 555-0100" are the same number; 0000000000 is not a number */
const tel=v=>{const n=String(v||"").replace(/\D/g,"").slice(-10);return n.length===10&&!/^(\d)\1+$/.test(n)?n:""};
const mail=v=>{const m=String(v||"").trim().toLowerCase();return /^\S+@\S+\.\S+$/.test(m)?m:""};
function group(rows){const by=new Map(),up=new Map(rows.map(r=>[r.id,r.id])),root=i=>{while(up.get(i)!==i)i=up.get(i);return i};
  rows.forEach(r=>[tel(r.phone),mail(r.email)].filter(Boolean).forEach(k=>{if(by.has(k))up.set(root(r.id),root(by.get(k)));else by.set(k,r.id)}));
  const G=new Map();rows.forEach(r=>{const k=root(r.id);G.has(k)?G.get(k).push(r):G.set(k,[r])});
  return [...G.values()].filter(g=>g.length>1).map(g=>g.sort((a,b)=>String(a.created_at).localeCompare(String(b.created_at)))).sort((a,b)=>String(b[b.length-1].created_at).localeCompare(String(a[a.length-1].created_at)))}
window.crmDoubles=rows=>group(rows).length;
async function load(){const run=++S.run,[a,b]=await Promise.all([bucket("booked"),bucket("active")]);if(run!==S.run)return;S.groups=group([...a,...b]);S.at=Date.now();
  const ok=new Set(S.groups.flat().filter(open).map(r=>r.id));[...S.sel].forEach(i=>{if(!ok.has(i))S.sel.delete(i)});draw()}
const same=g=>{const t=new Set(g.map(r=>tel(r.phone))),m=new Set(g.map(r=>mail(r.email)));return t.size===1&&!t.has("")?(m.size===1&&!m.has("")?"Same phone and email":"Same phone"):m.size===1&&!m.has("")?"Same email":"Same phone or email"};
function draw(){if(!here())return;
  let h=ph("Tasks","Double leads",'<button class="btn" data-act="dbre">Check again</button>')+(window.crmTaskTabs?window.crmTaskTabs("doubles"):"");
  if(!S.groups)h+='<p class="mut">Loading…</p>';
  else h+=`<p class="mut pd-p" style="margin-top:12px">Customers with more than one open lead, quote or booked job. Two different moves are fine. If it is the same move, select the extra one and close it as a duplicate. The customer is not contacted and nothing is deleted.</p>
   ${S.groups.some(g=>g.some(open))?'<div class="pd-b"><span id="db_n"></span><button class="btn pri" data-act="dbclose" id="db_c">Close as duplicate</button></div>':""}
   ${S.groups.map(g=>`<h3 class="pd-h">${E(g[0].customer_name||"(no name)")} <span>${same(g)}</span></h3><div class="tw"><table class="pd-t"><thead><tr><th class="pd-k"></th><th>Job</th><th>Received</th><th>Move date</th><th>Salesperson</th><th class="r">Estimate</th></tr></thead><tbody>${g.map(r=>`<tr><td class="pd-k">${open(r)?`<input type="checkbox" data-chg="dbsel" data-id="${E(r.id)}" ${S.sel.has(r.id)?"checked":""} aria-label="Select #${E(r.quote_number)}">`:""}</td><td><b><a href="#" data-act="open" data-id="${E(r.id)}">#${E(r.quote_number)} ${E(r.customer_name)}</a></b> ${bdg(r.status)}${r.signed_at?' <span class="pd-c">Signed</span>':r.sent_at?' <span class="pd-c">Estimate sent</span>':""}</td><td class="nw db-r">${r.created_at?sdate(String(r.created_at).slice(0,10)):"--"}${r.source?`<small>${E(r.source)}</small>`:""}</td><td class="nw db-m">${r.service_date?sdate(r.service_date):"No move date"}</td><td>${E(r.sales_rep||"Not assigned")}</td><td class="r">${num(r.est_total)?money(r.est_total):"--"}</td></tr>`).join("")}</tbody></table></div>`).join("")||"<p>No customer has two open jobs.</p>"}`;
  $("#view").innerHTML=h;bar()}
function bar(){const b=$("#db_c");if(!b)return;const n=S.sel.size;b.disabled=!n;$("#db_n").textContent=n?n+" selected":"Select the extra ones"}
CHG.dbsel=el=>{el.checked?S.sel.add(el.dataset.id):S.sel.delete(el.dataset.id);bar()};
ACT.dbre=async el=>{el.disabled=true;try{await load()}catch(e){fail(e)}finally{if(el.isConnected)el.disabled=false}};
ACT.dbclose=()=>{const ids=[...S.sel];if(!ids.length)return;
  const all=S.groups.filter(g=>g.every(r=>ids.includes(r.id)));if(all.length)return toast("Leave one job open for "+(all[0][0].customer_name||"this customer"),true);
  S.ids=ids;const L=S.groups.flat().filter(r=>ids.includes(r.id));
  modal(`<h2>Close ${ids.length} as duplicate</h2><p>${L.map(r=>"#"+E(r.quote_number)+" "+E(r.customer_name)).join("<br>")}</p><p class="mut sml">The status becomes Bad lead with the reason Duplicate, and it leaves the open lists. Notes and messages stay on that job. This changes the CRM only, not Smart Moving.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dbclosego">Close as duplicate</button></div>`)};
ACT.dbclosego=async el=>{el.disabled=true;try{const r=await sx("bulk",{ids:S.ids.slice(0,200),status:"bad_lead",reason:"Duplicate"});S.sel.clear();BOOT_AT=0;closeModal();toast(`${r.changed} closed as duplicate`);await load()}catch(e){el.disabled=false;fail(e)}};
VIEWS.doubles=async()=>{await reboot();if(!here())return;
  if(window.can&&!window.can("Tasks")){$("#view").innerHTML=ph("Tasks","Double leads")+'<p>Your role does not have access to tasks.</p>';return}
  draw();if(Date.now()-S.at>12e4){try{await load()}catch(e){fail(e)}}};
const st=document.createElement("style");st.textContent='@media(max-width:700px){.db-r::before{content:"Received: ";color:var(--mut)}.db-m::before{content:"Move date: ";color:var(--mut)}}';document.head.appendChild(st);
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
})();
