/* Preview (Dec 26, 2026), like the preview panel of HubSpot and Attio. Point at a job in any list and press "Preview": a panel on the right shows the customer, the move, the price, the next
   follow-up and the last messages, without leaving the list. From there: next and previous row, a note with a follow-up day, lead status and salesperson.
   Opening the panel only reads the job (crm_api opp). Nothing goes to the customer from here. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof api!=="function")return;
const E=s=>esc(s==null?"":String(s)),SEL=["open","llopen","insopp","rpopp"].map(a=>`[data-act="${a}"][data-id]`).join(","),ID=/^[0-9a-f-]{36}$/i;
const S={id:null,B:null,ids:[],n:0,note:"",day:"",busy:false};
const ph10=p=>{const d=String(p||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const when=t=>{const d=new Date(t);return isNaN(d)?"":d.toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})};
const plain=s=>String(s||"").replace(/<(style|script)[\s\S]*?<\/\1>/gi," ").replace(/<[^>]*>/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
/* the last things that happened: our notes and calls, texts and calls from RingCentral, and what Smart Moving has. The same text from two places shows once */
function events(B){const L=[];(B.activities||[]).forEach(a=>{if(a.kind!=="task"&&a.kind!=="status")L.push({t:a.created_at,k:a.kind,b:plain(a.body),w:a.created_by})});
  (B.comms||[]).forEach(c=>L.push({t:c.at,k:c.channel==="sms"?"text":c.channel,d:c.direction,b:c.channel==="call"?[c.result,c.dur?Math.max(1,Math.round(c.dur/60))+" min":""].filter(Boolean).join(", "):plain(c.text),w:c.rep}));
  (B.sm||[]).forEach(a=>{if(/^(note|call|text|email)$/.test(a.kind))L.push({t:a.at,k:a.kind,d:a.direction,b:a.kind==="email"?(a.subject||plain(a.body)):plain(a.body),w:a.author})});
  const seen=new Set();return L.filter(x=>x.t&&(x.b||x.k==="call")).sort((a,b)=>String(b.t).localeCompare(String(a.t))).filter(x=>{const k=x.k+"|"+(x.b||"").slice(0,50)+"|"+String(x.t).slice(0,x.k==="call"?16:10);if(seen.has(k))return false;seen.add(k);return true})}
const NM={text:"Text",call:"Call",email:"Email",note:"Note",voicemail:"Voicemail",payment:"Payment"};
const place=(o,k)=>[o[k+"_city"],o[k+"_state"]].filter(Boolean).join(", ")||o[k+"_zip"]||"not known";
function html(){const B=S.B,i=S.ids.indexOf(S.id),n=S.ids.length;
  const top=`<div class="pk-top"><button data-act="pkgo" data-d="-1" ${i>0?"":"disabled"} aria-label="Previous in the list">‹</button><span>${n>1?`${i+1} of ${n}`:""}</span><button data-act="pkgo" data-d="1" ${i>=0&&i<n-1?"":"disabled"} aria-label="Next in the list">›</button><i></i><button data-act="pkclose" aria-label="Close the preview">×</button></div>`;
  if(!B)return top+'<p class="mut" style="padding:16px">Loading…</p>';
  const o=B.opp,ev=events(B),tasks=(B.activities||[]).filter(a=>a.kind==="task"&&!a.done).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at))),opt=(L,v)=>[...new Set([v||"",...L].filter(Boolean))].map(x=>`<option ${x===v?"selected":""}>${E(x)}</option>`).join(""),open=/^(lead|opportunity)$/.test(o.status);
  const st=typeof lines==="function"?lines(SET.lead_statuses):[];
  return top+`<div class="pk-in"><h2>${E(o.customer_name||"(no name)")}</h2><p class="pk-s">#${E(o.quote_number)} ${bdg(o.status)}</p>
   <div class="pk-kv"><span>Phone</span><b>${o.phone?`<a href="tel:${E(String(o.phone).replace(/[^\d+]/g,""))}">${E(ph10(o.phone))}</a>`:"none"}</b><span>Move date</span><b>${o.service_date?sdate(o.service_date):"not known"}</b><span>Route</span><b>${E(place(o,"origin"))} to ${E(place(o,"dest"))}</b><span>Size</span><b>${E(o.move_size||"not known")}</b><span>Price</span><b>${num(o.est_total)>0?money(o.est_total):"none yet"}${o.sent_at?", sent "+sdate(o.sent_at):num(o.est_total)>0&&open?", not marked as sent":""}</b><span>Source</span><b>${E(o.source||"")}</b><span>Next follow-up</span><b>${tasks.length?`${sdate(tasks[0].due_at)}: ${E(plain(tasks[0].body)||"Follow up")}`:"none"}</b></div>${typeof window.crmBrief==="function"?window.crmBrief(B):""}
   ${open?`<div class="pk-ed"><label>Lead status<select data-chg="pkset" data-k="lead_status"><option value="">Not set</option>${opt(st,o.lead_status)}</select></label><label>Salesperson<select data-chg="pkset" data-k="sales_rep"><option value="">Not assigned</option>${opt(repNames(),o.sales_rep)}</select></label></div>`:""}
   <textarea id="pk_n" rows="2" placeholder="Add a note" aria-label="Note" maxlength="2000">${E(S.note)}</textarea><div class="pk-ed"><label>Follow up on<input type="date" id="pk_d" min="${E(BOOT.today)}" value="${E(S.day)}"></label><button class="btn pri" data-act="pksave">Save</button></div>
   <h3>Last contacts</h3>${ev.length?`<ul>${ev.slice(0,8).map(x=>`<li><small>${E(when(x.t))} · ${/^inbound/i.test(x.d||"")?`<em>${NM[x.k]||E(x.k)} from the customer</em>`:NM[x.k]||E(x.k)}${x.w?" · "+E(x.w):""}</small>${E((x.b||"").slice(0,220))}${(x.b||"").length>220?"…":""}</li>`).join("")}</ul>`:'<p class="mut">Nobody was in touch yet.</p>'}</div>
   <div class="pk-ft"><button class="btn pri" data-act="pkopenjob">Open the job</button></div>`}
let box=null;
function draw(){if(!box){box=document.createElement("aside");box.id="pk";box.setAttribute("aria-label","Preview");document.body.appendChild(box)}box.innerHTML=html();
  document.querySelectorAll(".pk-on").forEach(x=>x.classList.remove("pk-on"));const a=[...document.querySelectorAll("#view "+SEL.split(",").join(",#view "))].find(x=>x.dataset.id===S.id),r=a&&(a.closest("tr,li")||a);if(r){r.classList.add("pk-on")}}
function close(){S.id=null;S.B=null;S.n++;if(box){box.remove();box=null}document.querySelectorAll(".pk-on").forEach(x=>x.classList.remove("pk-on"))}
const typed=()=>{const t=$("#pk_n"),d=$("#pk_d");S.note=t?t.value:"";S.day=d?d.value:""};
async function show(id){const n=++S.n;S.id=id;S.B=null;S.note="";S.day="";draw();try{const B=await api("opp",{id});if(n!==S.n)return;S.B=B;draw()}catch(e){if(n===S.n){close();fail(e)}}}
/* the button beside the row under the mouse */
const btn=document.createElement("button");btn.id="pk_b";btn.type="button";btn.textContent="Preview";btn.hidden=true;btn.dataset.act="pkopen";document.body.appendChild(btn);
const list=(a)=>{const box=a.closest("table,ul,.stack")||$("#view"),q=`[data-act="${a.dataset.act}"][data-id]`;return [...new Set([...box.querySelectorAll(q)].filter(x=>x.offsetParent&&ID.test(x.dataset.id)).map(x=>x.dataset.id))]};
let row=null;
if(window.matchMedia&&matchMedia("(hover:hover) and (min-width:900px)").matches)document.addEventListener("mouseover",ev=>{const t=ev.target;if(!t.closest||t===btn)return;const v=t.closest("#view");if(!v||(location.hash||"")==="#opp"){btn.hidden=true;row=null;return}
  const r=t.closest("tr,li,.sb-c");let a=r&&(r.matches(SEL)?r:r.querySelector(SEL));if(!a||!ID.test(a.dataset.id)){btn.hidden=true;row=null;return}if(r===row)return;row=r;btn.dataset.id=a.dataset.id;
  const b=r.getBoundingClientRect(),w=(r.closest(".tw,.ll-tw")||v).getBoundingClientRect();btn.hidden=false;
  let R=Math.min(b.right,w.right,innerWidth-(box?430:0));[...r.querySelectorAll("button,select,input:not([type=checkbox])")].map(x=>x.getBoundingClientRect()).filter(x=>x.width).sort((x,y)=>y.right-x.right).forEach(x=>{if(x.right>R-btn.offsetWidth-10&&x.left<R)R=x.left}); /* never over a button of the row */
  btn.style.top=(b.top+Math.min(b.height,44)/2-13)+"px";btn.style.left=(R-btn.offsetWidth-6)+"px";btn._a=a});
document.addEventListener("scroll",()=>{btn.hidden=true;row=null},true);
window.addEventListener("hashchange",()=>{btn.hidden=true;row=null;close()});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&box&&!document.querySelector("#modal.open"))close()});
ACT.pkopen=el=>{const a=btn._a;S.ids=a&&a.isConnected?list(a):[el.dataset.id];btn.hidden=true;show(el.dataset.id)};
ACT.pkclose=close;
ACT.pkgo=el=>{const id=S.ids[S.ids.indexOf(S.id)+(+el.dataset.d)];if(id)show(id)};
/* through the row itself, so the arrows on the job (listnav.js) know the list */
ACT.pkopenjob=()=>{const id=S.id,a=[...document.querySelectorAll(SEL.split(",").map(x=>"#view "+x).join(","))].find(x=>x.dataset.id===id);close();if(a)a.click();else openOpp(id)};
ACT.pksave=async el=>{typed();const id=S.id,note=S.note.trim(),day=S.day;if(S.busy)return;if(!note&&!day)return toast("Write a note or pick a day",true);if(day&&day<BOOT.today)return toast("Pick today or a later day",true);S.busy=true;el.disabled=true;
  try{const p={opp_id:id,kind:"note",body:note};if(day)p.followup={due_at:day,task_type:"call",body:note.slice(0,120)||"Follow up"};const B=await api("activity_add",p);BOOT_AT=0;toast(day?"Follow-up saved":"Note saved");if(S.id===id){S.note="";S.day="";S.B=B&&B.opp?B:S.B;draw()}}catch(e){el.disabled=false;fail(e)}finally{S.busy=false}};
CHG.pkset=async el=>{const id=S.id,k=el.dataset.k,v=el.value,o=S.B&&S.B.opp;if(!o)return;if(!v){el.value=o[k]||"";return toast("Pick one from the list",true)}typed();el.disabled=true;
  try{await restCall("crm_sales",{action:"bulk",p:{ids:[id],[k]:v}},true);BOOT_AT=0;o[k]=v;toast("Saved")}catch(e){fail(e)}if(S.id===id)draw()};
const st=document.createElement("style");
st.textContent=`#pk_b{position:fixed;z-index:40;height:26px;padding:0 10px;font-size:12px;border:1px solid var(--line);border-radius:4px;background:var(--panel);color:var(--link);box-shadow:0 1px 4px rgba(0,0,0,.18);cursor:pointer}#pk_b[hidden]{display:none}.pk-on,.pk-on td{background:var(--accent-soft)!important}
#pk{position:fixed;top:0;right:0;bottom:0;width:420px;max-width:100vw;background:var(--panel);color:var(--text);border-left:1px solid var(--line);box-shadow:-6px 0 24px rgba(0,0,0,.16);z-index:60;display:flex;flex-direction:column}
.pk-top{display:flex;align-items:center;gap:6px;padding:10px 12px;border-bottom:1px solid var(--line);font-size:13px;color:var(--muted)}.pk-top i{flex:1}.pk-top button{width:32px;height:30px;border:1px solid var(--line);background:none;color:var(--text);border-radius:4px;font-size:17px;line-height:1;cursor:pointer;padding:0}.pk-top button:disabled{opacity:.4}.pk-top span{min-width:58px;text-align:center}
.pk-in{padding:14px 18px;overflow:auto;flex:1}.pk-in h2{margin:0;font-size:20px;font-weight:500}.pk-in h3{font-size:14px;margin:18px 0 6px}.pk-s{margin:4px 0 12px;font-size:13px;color:var(--muted)}.pk-kv{display:grid;grid-template-columns:110px minmax(0,1fr);gap:6px 10px;font-size:13px;margin-bottom:12px}.pk-kv span{color:var(--muted)}.pk-kv b{font-weight:500;overflow-wrap:anywhere}
.pk-ed{display:flex;gap:10px;align-items:end;margin:8px 0}.pk-ed label{flex:1;font-size:12px;min-width:0}.pk-ed select,.pk-ed input{width:100%;display:block;margin-top:3px}.pk-in textarea{width:100%}.pk-in ul{list-style:none;margin:0;padding:0;font-size:13px;line-height:1.45}.pk-in li{padding:8px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}.pk-in li small{display:block;color:var(--muted)}.pk-in li em{font-style:normal;font-weight:600;color:var(--link)}.pk-ft{padding:12px 18px;border-top:1px solid var(--line)}@media print{#pk,#pk_b{display:none}}`;
document.head.appendChild(st);
})();
