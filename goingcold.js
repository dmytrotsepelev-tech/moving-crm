/* Going cold (Dec 27, 2026), like "rotting deals" in Pipedrive: Sales, Going cold (#cold).
   - Quotes and leads with the move still ahead that nobody has called, texted or emailed for a number of days (4 unless changed)
   - Leads that were never called
   - Jobs whose lead status still says "Haven't spoken" although a call of a minute or more is on record, with one button to change the status of the ones picked
   Reads crm_next (the list behind Who to call next, without the ones set aside there). The status is saved with crm_sales 'bulk', the same as in My Leads. Nothing is sent. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"||!window.crmSalesHead)return;
const E=s=>esc(s==null?"":String(s)),here=()=>(location.hash||"").slice(1)==="cold";
const S={d:null,at:0,g:"quotes",days:4,rep:"",sort:"soon",sel:new Set(),n:60,busy:false};
const age=(t,now)=>t?((now||Date.now())-Date.parse(t))/864e5:Infinity;
/* the last time either side was in touch: an answer from the customer also counts, that belongs to "Not answered" */
const last=r=>[r.out,r.in,r.talked].filter(Boolean).sort((a,b)=>Date.parse(b)-Date.parse(a))[0]||null;
const quote=r=>r.st==="opportunity"||num(r.est)>0;
const G={
 quotes:["Quotes gone quiet","These customers have a price from us.",(r,o)=>quote(r)&&r.calls>0&&age(last(r),o.now)>=o.days],
 leads:["Leads gone quiet","These leads do not have a price yet.",(r,o)=>!quote(r)&&r.calls>0&&age(last(r),o.now)>=o.days],
 never:["Never called","There is no call from us to this phone number since the lead came in.",r=>!!r.phone&&!r.calls&&!r.talked],
 stage:["Status is behind","The lead status says nobody has spoken with the customer, but there is a call of a minute or more. It can also have been a voicemail, so look at the job when you are not sure.",r=>!!r.talked&&/haven.?t spoken/i.test(r.ls||"")]};
const pick=(rows,g,o)=>(rows||[]).filter(r=>!r.skip&&G[g][2](r,o||{days:4}));
window.crmCold=pick;
const rows=()=>((S.d||{}).rows||[]).filter(r=>!S.rep||(S.rep==="-"?!r.rep:r.rep===S.rep)),of=g=>pick(rows(),g,{days:S.days});
const by={soon:(a,b)=>String(a.sd||"9").localeCompare(String(b.sd||"9")),money:(a,b)=>num(b.est)-num(a.est),old:(a,b)=>(Date.parse(last(a))||0)-(Date.parse(last(b))||0),best:(a,b)=>num(b.p)-num(a.p)};
const opt=(L,v)=>L.map(x=>`<option value="${E(x[0])}" ${String(x[0])===String(v)?"selected":""}>${E(x[1])}</option>`).join("");
const daysAgo=t=>{const n=Math.floor(age(t));return n<1?"today":n===1?"yesterday":n+" days ago"};
const stages=()=>lines(SET.lead_statuses).filter(x=>!/haven.?t spoken/i.test(x));
function draw(){if(!here())return;let h=window.crmSalesHead("cold",(S.d&&of(S.g).length?(window.crmWriteTo?'<button class="btn" data-act="gcwrite">Write to them</button> ':"")+(window.crmQueueStart?'<button class="btn pri" data-act="gcstart">Start calling</button> ':""):"")+'<button class="btn" data-act="gcre">Refresh</button>');
 if(!S.d){$("#view").innerHTML=h+'<p class="mut">Loading…</p>';return}
 const L=of(S.g).sort(by[S.sort]),Q=of("quotes"),sum=Q.reduce((s,r)=>s+num(r.est),0),reps=[...new Set((S.d.rows||[]).map(r=>r.rep).filter(Boolean))].sort(),stage=S.g==="stage";
 h+=`<p class="sb-n">Open leads and quotes with the move still ahead that nobody has been in touch with. ${Q.length?`<b>${Q.length} quote${Q.length===1?"":"s"} worth ${money(sum)}</b> had no contact for ${S.days} days or more.`:`No quote has been quiet for ${S.days} days.`} Leads set aside in Who to call next are left out. Nothing is sent from here.</p>
 <div class="sb-w" style="margin-bottom:10px">${Object.keys(G).map(g=>`<button class="btn sm ${g===S.g?"pri":""}" data-act="gcg" data-g="${g}">${E(G[g][0])} (${of(g).length})</button>`).join("")}</div><p class="sb-n">${E(G[S.g][1])}</p>
 <div class="sb-f">${S.g==="quotes"||S.g==="leads"?`<label>No contact for<select data-chg="gcf" data-k="days">${opt([[3,"3 days or more"],[4,"4 days or more"],[7,"A week or more"],[14,"2 weeks or more"]],S.days)}</select></label>`:""}<label>Order<select data-chg="gcf" data-k="sort">${opt([["soon","Soonest move first"],["money","Highest price first"],["old","Longest without contact"],["best","Best chance first"]],S.sort)}</select></label><label>Salesperson<select data-chg="gcf" data-k="rep">${opt([["","Everyone"],["-","Nobody assigned"],...reps.map(n=>[n,n])],S.rep)}</select></label>
 ${stage&&L.length?`<label>New lead status<select id="gc_ls">${opt([["","Pick a status"],...stages().map(x=>[x,x])],"")}</select></label><button class="btn pri" data-act="gcset" id="gc_b">Change status</button>`:""}</div>`;
 h+=L.length?`${stage?'<label class="chk" style="margin:0 0 8px"><input type="checkbox" data-chg="gcall" id="gc_all"> Select all</label>':""}<div class="sb-l">${L.slice(0,S.n).map(r=>`<div class="sb-c" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="sb-h">${stage?`<input type="checkbox" data-chg="gcsel" data-id="${E(r.id)}" ${S.sel.has(r.id)?"checked":""} aria-label="Select #${E(r.q)}"> `:""}<a href="#opp" data-act="open" data-id="${E(r.id)}">${E(r.name||"(no name)")}</a> <span class="mut" style="font-weight:400">#${E(r.q)}</span></div>
  <div class="sb-s">${r.sd?"Moves "+sdate(r.sd):"No move date"}${r.from||r.to?` · ${E(r.from||"?")} to ${E(r.to||"?")}`:""}${num(r.est)?" · "+money(r.est):""}${r.rep?" · "+E(r.rep):" · nobody assigned"}</div>
  <div class="sb-s">${last(r)?"Last contact "+daysAgo(last(r)):"No contact yet"}${r.calls?` · ${r.calls} call${r.calls===1?"":"s"}`:""}${r.talked?" · talked "+daysAgo(r.talked):""}${r.ls?" · "+E(r.ls):""}${r.fu?` · task ${sdate(r.fu.d)}`:""}</div></div>
  <div class="sb-a">${r.phone?`<button class="btn pri sm" data-act="sbcall" data-p="${E(r.phone)}">${ic("phone")}Call ${E(ph10(r.phone))}</button>`:'<span class="mut sml">No phone</span>'}</div></div>`).join("")}</div>${L.length>S.n?`<p><button class="btn" data-act="gcmore">Show more (${L.length-S.n} left)</button></p>`:""}`:'<div class="card mut">Nobody in this group.</div>';
 $("#view").innerHTML=h;bar()}
const ph10=n=>{const d=String(n||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(n||"")};
const picked=()=>of("stage").filter(r=>S.sel.has(r.id));
function bar(){const b=$("#gc_b");if(!b)return;const n=picked().length,m=of("stage").length,a=$("#gc_all");b.disabled=!n||S.busy;b.textContent=n?`Change status of ${n}`:"Change status";if(a){a.checked=!!n&&n===m;a.indeterminate=!!n&&n<m}}
async function load(){S.d=await restCall("crm_next",{p:{}},true);S.at=Date.now();draw()}
/* for the Morning Briefing: quotes without contact for 4 days, highest price first */
window.crmQuietQuotes=async()=>{if(!S.d||Date.now()-S.at>6e4){S.d=await restCall("crm_next",{p:{}},true);S.at=Date.now()}return pick(S.d.rows,"quotes",{days:4}).sort(by.money).map(r=>({...r,last:last(r)}))};
ACT.gcre=async el=>{el.disabled=true;try{await load()}catch(e){fail(e)}finally{if(el.isConnected)el.disabled=false}};
const sorted=()=>of(S.g).sort(by[S.sort]);
ACT.gcwrite=()=>window.crmWriteTo(sorted());ACT.gcstart=()=>window.crmQueueStart(sorted());
ACT.gcg=el=>{S.g=el.dataset.g;S.n=60;draw()};ACT.gcmore=()=>{S.n+=60;draw()};
CHG.gcf=el=>{S[el.dataset.k]=el.dataset.k==="days"?+el.value:el.value;S.n=60;draw()};
CHG.gcsel=el=>{el.checked?S.sel.add(el.dataset.id):S.sel.delete(el.dataset.id);bar()};
/* "Select all" takes the whole group, so the rows below "Show more" are opened first */
CHG.gcall=el=>{const on=el.checked;S.n=Math.max(S.n,of("stage").length);of("stage").forEach(r=>on?S.sel.add(r.id):S.sel.delete(r.id));const v=$("#gc_ls").value;draw();$("#gc_ls").value=v};
ACT.gcset=async()=>{const v=$("#gc_ls").value,ids=picked().map(r=>r.id);if(S.busy||!ids.length)return;if(!v)return toast("Pick the new lead status",true);S.busy=true;bar();
 try{const r=await restCall("crm_sales",{action:"bulk",p:{ids,lead_status:v}},true);S.sel.clear();BOOT_AT=0;toast(`${r.changed} job${r.changed===1?"":"s"} updated`);S.busy=false;await load()}catch(e){S.busy=false;bar();fail(e)}};
VIEWS.cold=async()=>{await reboot();if(!here())return;draw();if(!S.d||Date.now()-S.at>6e4){try{await load()}catch(e){fail(e)}}};
if($("#view")&&here()&&typeof route==="function"&&BOOT)route();
})();
