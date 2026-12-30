/* ============ Notifications, Smart Moving style (v5).
   Smart Moving's top bar has two places that need you: the flag (Notifications: short grouped lines like
   "67 Overdue Follow-ups") and the inbox (Messages: unread customer texts, extras.js). The bell is only a
   link to New Leads, with no list. So:
   - the flag menu (home.js #hm_flagw) shows grouped lines: overdue follow-ups plus the CRM events that need
     someone (estimate signed, payments, crew payments to confirm, claims, overdue service tickets, bad reviews);
     a line opens its few items; opening one marks it read.
   - new leads, customer texts and "estimate opened" no longer go to a notification list (New Leads page and
     Inbox cover them), so there is no 99+ pile.
   Data: RPC crm_notif(list|read|readall, {kinds,ids}). Admins also get the "Smart Moving in use" switch. */
(function(){
const ICO={alert:"M12 8v5M12 16.5v.01M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18z"};
const GROUPS=[
  {k:"task",kinds:["task_assigned"],one:"New Task Assigned",many:"New Tasks Assigned",c:"#2f6db5"},
  {k:"signed",kinds:["estimate_signed"],one:"Estimate signed",many:"Estimates signed",c:"#3fba6c"},
  {k:"docs",kinds:["document_signed"],one:"Document signed",many:"Documents signed",c:"#3fba6c"},
  {k:"est_option",kinds:["est_option"],one:"Customer picked a price option",many:"Customers picked a price option",c:"#2f6db5"},
 {k:"cust_ask",kinds:["cust_ask"],one:"Customer wrote on the estimate page",many:"Customers wrote on the estimate page",c:"#f08a24"},
 {k:"meeting",kinds:["meeting"],one:"Customer picked a time to talk",many:"Customers picked a time to talk",c:"#2f6db5"},
  {k:"pay",kinds:["payment"],one:"Payment received",many:"Payments received",c:"#3fba6c"},
  {k:"crew",kinds:["crew_payment"],one:"Crew payment to confirm",many:"Crew payments to confirm",c:"#f08a24"},
  {k:"inv",kinds:["inventory_changed"],one:"Inventory changed",many:"Inventories changed",c:"#2f6db5"},
  {k:"claims",kinds:["claim_form","claim_approval","claim_decided","mover_side","claim_stale"],one:"Claim needs attention",many:"Claims need attention",c:"#d9534f"},
  {k:"fleet",kinds:["fleet_alert"],one:"Truck alert",many:"Truck alerts",c:"#f08a24"},
  {k:"fleetmsg",kinds:["fleet_msg"],one:"Message from a mover",many:"Messages from movers",c:"#2f6db5"},
  {k:"tickets",kinds:["ticket_overdue","cs_overdue"],one:"Overdue service ticket",many:"Overdue service tickets",c:"#d9534f"},
  {k:"reviews",kinds:["bad_review"],one:"Bad review",many:"Bad reviews",c:"#d9534f"}];
const KINDS=GROUPS.flatMap(g=>g.kinds);
/* switched off by this person under My Account */
const offKinds=()=>{const o=window.crmNotifOff?window.crmNotifOff():[];return GROUPS.filter(g=>o.includes(g.k)).flatMap(g=>g.kinds)};
let ST_={unread:0,rows:[],admin:false,sm_in_use:true},open=false,busy=false,exp=null;
const set=j=>{ST_=Object.assign({rows:[]},j);if(j&&j.overdue_n!=null)window.CRM_TASK2=true};
const call=(action,p)=>restCall("crm_notif",{action,p:Object.assign({kinds:KINDS.filter(k=>!offKinds().includes(k))},p||{})},true);
const ago=t=>{const s=(Date.now()-new Date(t))/1000;return s<60?"now":s<3600?Math.floor(s/60)+"m":s<86400?Math.floor(s/3600)+"h":Math.floor(s/86400)+"d"};
const svg=d=>`<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const css=document.createElement("style");css.textContent=`
#top #hm_flagw>.xib:has(b){color:#e94b35}
#nt_p{position:absolute;top:36px;right:-60px;z-index:60;width:min(340px,92vw);max-height:70vh;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);color:var(--text)}
#nt_p[hidden]{display:none!important}
#nt_p .nt-h{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line);font-weight:700;font-size:13.5px}
#nt_p .nt-h button{border:0;background:none;color:var(--link);cursor:pointer;font-size:12px}
#nt_p .nt-l{overflow:auto;flex:1;padding:4px 0}
#nt_p .nt-g{display:flex;gap:8px;align-items:center;width:100%;text-align:left;border:0;background:none;color:var(--link);padding:8px 12px;cursor:pointer;font:inherit;font-size:13px;text-decoration:none}
#nt_p .nt-g:hover{background:var(--panel2)}
#nt_p .nt-g svg{flex:none}
#nt_p .nt-r{display:block;width:100%;text-align:left;border:0;background:none;color:inherit;padding:6px 12px 6px 37px;cursor:pointer;font:inherit}
#nt_p .nt-r:hover{background:var(--panel2)}
#nt_p .nt-t{font-size:12.5px;font-weight:600}
#nt_p .nt-b{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#nt_p .nt-a{float:right;font-size:11px;color:var(--muted)}
#nt_p .nt-e{padding:20px 12px;text-align:center;color:var(--muted);font-size:13px}
#nt_p .nt-f{padding:9px 12px;border-top:1px solid var(--line);font-size:12px}
#nt_p .nt-f label{display:flex;flex-direction:row;gap:6px;align-items:flex-start;cursor:pointer}`;
document.head.appendChild(css);

function overdue(){if(ST_.overdue_n!=null)return ST_.overdue_n;const B=typeof BOOT!=="undefined"?BOOT:null;return ((B&&B.tasks)||[]).filter(t=>t.due_at&&String(t.due_at).slice(0,10)<B.today).length}
/* unread items per group, one per customer/event (the same payment can be logged twice) */
function groups(){const seen=new Set();return GROUPS.map(g=>{const items=[];
  for(const r of ST_.rows){if(r.read||!g.kinds.includes(r.kind))continue;const key=r.kind+"|"+(r.opp_id||r.ticket_id||r.claim_id||"")+"|"+(r.title||"");
    if(seen.has(key)){const it=items.find(x=>x.key===key);if(it)it.ids.push(r.id);continue}seen.add(key);items.push(Object.assign({key,ids:[r.id]},r))}
  return Object.assign({items},g)}).filter(g=>g.items.length)}
function total(){return overdue()+groups().reduce((s,g)=>s+g.items.length,0)}
function mount(){
  const fw=document.getElementById("hm_flagw");if(!fw)return false;
  if(!document.getElementById("nt_p")){
    const b=fw.querySelector("button.xib");if(!b)return false;b.dataset.act="ntflag";
    const old=document.getElementById("hm_flagm");if(old)old.remove();
    const p=document.createElement("div");p.id="nt_p";p.hidden=true;fw.appendChild(p);
  }
  /* an older notify.js put a bell list next to the flag; put the plain New Leads bell back */
  const w=document.getElementById("nt_w");if(w){const a=document.createElement("a");a.className="xib";a.href="#sales";a.dataset.act="hmbell";a.title="New leads";a.innerHTML=svg("M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4");w.replaceWith(a)}
  badge();return true;
}
function badge(){const b=document.querySelector("#hm_flagw button.xib");if(!b)return;const n=total();
  b.title=n?n+" notification"+(n===1?"":"s"):"Notifications";
  let s=b.querySelector("b");if(n){if(!s){s=document.createElement("b");s.className="hm-badge";b.appendChild(s)}s.textContent=n>99?"99+":n}else if(s)s.remove()}
function draw(){
  const p=document.getElementById("nt_p");if(!p)return;const od=overdue(),gs=groups();
  let h="";
  if(od)h+=`<a class="nt-g" href="#tasks" data-act="ntgo" style="color:#d9534f" data-od>${svg(ICO.alert)}${od} Overdue Follow-up${od===1?"":"s"}</a>`;
  for(const g of gs){const n=g.items.length;
    h+=`<button class="nt-g" data-act="ntgrp" data-k="${g.k}" style="color:${g.c}">${svg(ICO.alert)}${n} ${esc(n===1?g.one:g.many)}</button>`;
    if(exp===g.k)h+=g.items.slice(0,10).map(r=>`<button class="nt-r" data-act="ntopen" data-ids="${r.ids.join(",")}"><span class="nt-a">${ago(r.at)}</span><div class="nt-t">${esc(r.title||"")}</div>${r.body?`<div class="nt-b">${esc(r.body)}</div>`:""}</button>`).join("")}
  p.innerHTML=`<div class="nt-h"><span>Notifications</span>${gs.length?`<button data-act="ntall">Mark all read</button>`:""}</div>
   <div class="nt-l">${h||`<div class="nt-e">You have no notifications</div>`}</div>
   ${ST_.admin?`<div class="nt-f"><label title="While this is on, the CRM does not send its automatic customer emails and texts (Smart Moving sends them). Messages your team sends by hand and payment receipts still go out."><input type="checkbox" data-chg="ntsm" ${ST_.sm_in_use?"checked":""}> Smart Moving in use: hold automatic customer messages</label></div>`:""}`;
}
window.crmNotifLoad=()=>load();
async function load(){
  if(busy||typeof SESS==="undefined"||!SESS)return;busy=true;
  try{set(await call("list"));badge();if(open)draw()}catch(_){}finally{busy=false}
}
const hide=()=>{open=false;const p=document.getElementById("nt_p");if(p)p.hidden=true};
ACT.ntflag=async()=>{const p=document.getElementById("nt_p");if(!p)return;open=!open;p.hidden=!open;if(open){exp=null;draw();load()}};
ACT.ntgo=()=>{hide();if(window.crmTasksShow)crmTasksShow("over");else location.hash="#tasks"};
/* the bell is a link to New Leads */
ACT.hmbell=()=>{ST.sales.tab="new";if(ST.leads)ST.leads.off=0;if(window.crmLeadsAll)crmLeadsAll();go("sales")};
/* "New Tasks Assigned": the Tasks page asks for them, colors them and marks them read */
window.crmTaskNews=()=>{const L=ST_.rows.filter(r=>r.kind==="task_assigned"&&!r.read);if(L.length)call("read",{ids:L.map(r=>r.id)}).then(j=>{set(j);badge()}).catch(()=>{});return L.map(r=>({title:r.title,opp_id:r.opp_id}))};
ACT.ntgrp=el=>{if(el.dataset.k==="task"){hide();return window.crmTasksShow?crmTasksShow(""):void(location.hash="#tasks")}exp=exp===el.dataset.k?null:el.dataset.k;draw()};
ACT.ntall=async()=>{try{set(await call("readall"));exp=null;badge();draw()}catch(e){fail(e)}};
ACT.ntopen=async el=>{
  const ids=el.dataset.ids.split(",").map(Number),r=ST_.rows.find(x=>x.id===ids[0]);if(!r)return;hide();
  call("read",{ids}).then(j=>{set(j);badge()}).catch(()=>{});
  if(r.kind==="cs_overdue"&&window.svcShowOverdue){window.svcShowOverdue()}
  else if(r.kind==="fleet_msg"){if(window.FLX&&FLX.open)FLX.open("messages","msgs");else location.hash="#fleet"}
  else if(r.kind==="fleet_alert"){if(window.FLX&&FLX.open)FLX.open("alerts","alopen");else location.hash="#fleet"}
  else if(r.claim_id&&ACT.clopen){ACT.clopen({dataset:{id:r.claim_id}},null)}
  else if(r.ticket_id){location.hash="#service";setTimeout(()=>{try{ACT.svopen({dataset:{id:r.ticket_id}},{target:document.body})}catch(e){fail(e)}},400)}
  else if(r.opp_id)openOpp(r.opp_id);
};
CHG.ntsm=async el=>{
  const on=el.checked;
  if(!on&&!confirm("Turn off \"Smart Moving in use\"?\n\nThe CRM will start sending its automatic customer emails and texts. Only do this once you have stopped using Smart Moving, or customers get messages twice.")){el.checked=true;return}
  try{await restCall("crm_sm_in_use_set",{p:{on}},true);ST_.sm_in_use=on;toast(on?"Automatic customer messages held (Smart Moving in use)":"Automatic customer messages are ON")}catch(e){el.checked=!on;fail(e)}
};
document.addEventListener("click",ev=>{if(open&&!ev.target.closest("#hm_flagw"))hide()},true);
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&open)hide()});

let tries=0;const t=setInterval(()=>{if(mount()||++tries>60){clearInterval(t);load()}},1000);
setInterval(()=>{mount();load()},60000);
})();
