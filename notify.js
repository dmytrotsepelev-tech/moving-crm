/* ============ Notifications bell (Customer Service chat).
   Replaces the "new leads" bell that home.js adds to the top bar with a full bell:
   new leads, estimate opened / signed, payments, crew payments waiting for the office,
   customer texts, claim forms, bad reviews and negative Google first-page results.
   Data: RPC crm_notif(action list|read|readall, p). Admins also get the
   "Smart Moving in use" switch (crm_sm_in_use_set): while it is on, the CRM holds
   its automatic customer messages. */
(function(){
const ICO={bell:"M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4"};
const KIND={new_lead:["New lead","#2d6cc0"],estimate_viewed:["Estimate opened","#7a5cc0"],estimate_signed:["Estimate signed","#3fba6c"],
  payment:["Payment","#3fba6c"],crew_payment:["Crew payment to confirm","#f08a24"],customer_text:["Text","#2d9cc0"],
  claim_form:["Claim form","#d9534f"],bad_review:["Bad review / web","#d9534f"],
  ticket_overdue:["Follow-up overdue","#d9534f"],claim_stale:["Claim waiting","#f08a24"],cs_overdue:["Overdue tickets","#d9534f"],
  claim_approval:["Approval needed","#f08a24"],claim_decided:["Offer decision","#3fba6c"],mover_side:["Mover's side","#2d9cc0"]};
let ST={unread:0,rows:[],admin:false,sm_in_use:true},open=false,busy=false;
const call=(action,p)=>restCall("crm_notif",{action,p:p||{}},true);
const ago=t=>{const s=(Date.now()-new Date(t))/1000;return s<60?"now":s<3600?Math.floor(s/60)+"m":s<86400?Math.floor(s/3600)+"h":Math.floor(s/86400)+"d"};

const css=document.createElement("style");css.textContent=`
#nt_w{position:relative;display:inline-flex}
#nt_p{position:absolute;top:36px;right:-40px;z-index:60;width:min(380px,92vw);max-height:70vh;display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:8px;box-shadow:var(--shadow);color:var(--text)}
#nt_p[hidden]{display:none!important}
#nt_p .nt-h{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border-bottom:1px solid var(--line);font-weight:700;font-size:13.5px}
#nt_p .nt-h button{border:0;background:none;color:var(--link);cursor:pointer;font-size:12px}
#nt_p .nt-l{overflow:auto;flex:1}
#nt_p .nt-r{display:block;width:100%;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;padding:9px 12px;cursor:pointer;font:inherit}
#nt_p .nt-r:hover{background:var(--panel2)}
#nt_p .nt-r.un{background:rgba(45,108,192,.10)}
#nt_p .nt-k{font-size:10px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}
#nt_p .nt-t{font-size:13px;font-weight:600;margin:2px 0}
#nt_p .nt-b{font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#nt_p .nt-a{float:right;font-size:11px;color:var(--muted)}
#nt_p .nt-e{padding:24px 12px;text-align:center;color:var(--muted);font-size:13px}
#nt_p .nt-f{padding:9px 12px;border-top:1px solid var(--line);font-size:12px;display:flex;gap:8px;align-items:center}
#nt_p .nt-f label{display:flex;gap:6px;align-items:center;cursor:pointer}
#nt_w .xib b{background:#d9534f}`;
document.head.appendChild(css);

function svg(d){return `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`}

function mount(){
  if(document.getElementById("nt_w"))return true;
  const tb=document.getElementById("x_topbar");if(!tb)return false;
  const w=document.createElement("span");w.id="nt_w";
  w.innerHTML=`<button class="xib" data-act="ntbell" title="Notifications">${svg(ICO.bell)}</button><div id="nt_p" hidden></div>`;
  /* home.js puts a plain bell link (new leads) right after its flag menu; take its place */
  const fw=document.getElementById("hm_flagw");
  const old=fw&&fw.nextElementSibling&&fw.nextElementSibling.matches('a.xib[href="#sales"]')?fw.nextElementSibling:null;
  if(old)old.replaceWith(w);else if(fw)fw.insertAdjacentElement("afterend",w);else return false;
  badge();return true;
}
function badge(){const b=document.querySelector("#nt_w .xib");if(!b)return;
  b.title=ST.unread?ST.unread+" unread notification"+(ST.unread===1?"":"s"):"Notifications";
  b.innerHTML=svg(ICO.bell)+(ST.unread?`<b>${ST.unread>99?"99+":ST.unread}</b>`:"")}
function draw(){
  const p=document.getElementById("nt_p");if(!p)return;
  const rows=ST.rows.map(r=>{const k=KIND[r.kind]||[r.kind,"#888"];
    return `<button class="nt-r${r.read?"":" un"}" data-act="ntopen" data-id="${r.id}"><span class="nt-a">${ago(r.at)}</span><div class="nt-k" style="color:${k[1]}">${esc(k[0])}</div><div class="nt-t">${esc(r.title||"")}</div>${r.body?`<div class="nt-b">${esc(r.body)}</div>`:""}</button>`}).join("");
  p.innerHTML=`<div class="nt-h"><span>Notifications</span>${ST.unread?`<button data-act="ntall">Mark all read</button>`:""}</div>
   <div class="nt-l">${rows||`<div class="nt-e">Nothing new in the last 30 days.</div>`}</div>
   ${ST.admin?`<div class="nt-f"><label title="While this is on, the CRM does not send its automatic customer emails and texts (Smart Moving sends them). Messages your team sends by hand and payment receipts still go out."><input type="checkbox" data-chg="ntsm" ${ST.sm_in_use?"checked":""}> Smart Moving in use: hold automatic customer messages</label></div>`:""}`;
}
async function load(){
  if(busy||!SESS)return;busy=true;
  try{ST=await call("list");badge();if(open)draw()}catch(_){}finally{busy=false}
}
ACT.ntbell=async()=>{const p=document.getElementById("nt_p");open=!open;p.hidden=!open;if(open){draw();load()}};
ACT.ntall=async()=>{try{ST=await call("readall");badge();draw()}catch(e){fail(e)}};
ACT.ntopen=async el=>{
  const r=ST.rows.find(x=>String(x.id)===el.dataset.id);if(!r)return;
  open=false;document.getElementById("nt_p").hidden=true;
  call("read",{id:r.id}).then(j=>{ST=j;badge()}).catch(()=>{});
  if(r.kind==="cs_overdue"&&window.svcShowOverdue){window.svcShowOverdue()}
  else if(r.claim_id&&ACT.clopen){ACT.clopen({dataset:{id:r.claim_id}},null)}
  else if(r.ticket_id){location.hash="#service";setTimeout(()=>{try{ACT.svopen({dataset:{id:r.ticket_id}},{target:document.body})}catch(e){fail(e)}},400)}
  else if(r.opp_id)openOpp(r.opp_id);
  else if(r.kind==="customer_text")location.hash="#tasks";
};
CHG.ntsm=async el=>{
  const on=el.checked;
  if(!on&&!confirm("Turn off \"Smart Moving in use\"?\n\nThe CRM will start sending its automatic customer emails and texts. Only do this once you have stopped using Smart Moving, or customers get messages twice.")){el.checked=true;return}
  try{await restCall("crm_sm_in_use_set",{p:{on}},true);ST.sm_in_use=on;toast(on?"Automatic customer messages held (Smart Moving in use)":"Automatic customer messages are ON")}catch(e){el.checked=!on;fail(e)}
};
document.addEventListener("click",ev=>{if(open&&!ev.target.closest("#nt_w")){open=false;const p=document.getElementById("nt_p");if(p)p.hidden=true}},true);

let tries=0;const t=setInterval(()=>{if(mount()||++tries>60){clearInterval(t);load()}},1000);
setInterval(()=>{mount();load()},60000);
})();
