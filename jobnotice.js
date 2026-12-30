/* Tell the customer (Dec 27, 2026). Smart Moving offers to notify the customer when a job is booked, confirmed, cancelled or moved to another day.
   Here a small bar does the same after the change is saved: it puts the message in the Sales tab box, and a person reads it and
   presses Send. Nothing goes out by itself. A template in Settings with the same name and kind replaces the wording below. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof api!=="function")return;
const E=s=>esc(String(s==null?"":s));
const T={booked:{name:"Move booked",say:"Job booked.",
  email:{subject:"Your move is booked",body:"Hi @FirstName,\n\nThank you for choosing @CompanyName. Your move is booked for @JobDate. If anything is not right or you have any questions, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. Your move is booked for @JobDate. If anything is not right, call or text us at @CompanyPhone."}},
 confirmed:{name:"Move confirmed",say:"Job confirmed.",
  email:{subject:"Your move is confirmed",body:"Hi @FirstName,\n\nYour move with @CompanyName on @JobDate is confirmed. If anything has changed, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. Your move on @JobDate is confirmed. If anything has changed, call or text us at @CompanyPhone."}},
 cancel:{name:"Move cancelled",say:"Job cancelled.",
  email:{subject:"Your move has been cancelled",body:"Hi @FirstName,\n\nYour move with @CompanyName is cancelled. If you would like to pick another day or have any questions, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. Your move is cancelled. If you would like to pick another day, call or text us at @CompanyPhone."}},
 moved:{name:"Move date changed",say:"Move date changed.",
  email:{subject:"Your move date has changed",body:"Hi @FirstName,\n\nWe changed the date of your move with @CompanyName to @JobDate. If anything is not right, please call us at @CompanyPhone or reply to this email."},
  text:{body:"Hi @FirstName, this is @CompanyName. We changed your move date to @JobDate. If anything is not right, call or text us at @CompanyPhone."}}};
let N=null,bar=null;
const here=()=>N&&typeof P!=="undefined"&&P&&P.opp&&P.opp.id===N.id;
function hide(){N=null;if(bar){bar.remove();bar=null}}
function show(kind,o){N={id:o.id,kind};if(!o.email&&!o.phone)return hide();
 if(!bar){bar=document.createElement("div");bar.id="jn";bar.setAttribute("role","status");document.body.appendChild(bar)}
 bar.innerHTML=`<div class="jn-t"><b>${E(T[kind].say)}</b> Tell ${E(o.customer_name||"the customer")}?</div><div class="jn-b">${o.email?'<button class="btn pri sm" data-act="jnwrite" data-k="email">Write an email</button>':""}${o.phone?'<button class="btn sm" data-act="jnwrite" data-k="text">Write a text</button>':""}<button class="btn sm" data-act="jnno">Not now</button></div>`}
window.crmTell=show;
ACT.jnno=hide;
ACT.jnwrite=el=>{const k=el.dataset.k;if(!here())return hide();const w=T[N.kind];hide();
 (k==="email"?ACT.stmailto:ACT.sttext)();
 setTimeout(()=>{const b=$(k==="email"?"#st_ed":"#st_body");if(!b)return;
  if($("#mf_dr"))toast("There is a draft in this box already, so it was left as it is",true);
  else{const L=SET.templates=SET.templates||[],own=L.some(t=>t.name===w.name&&t.kind===k),t={name:w.name,kind:k,...w[k]};
   if(!own)L.push(t);try{ACT.sttpl({dataset:{n:w.name}})}finally{if(!own){const i=L.indexOf(t);if(i>=0)L.splice(i,1)}}}
  const f=$(k==="email"?"#st_ed":"#st_body");if(f){f.scrollIntoView({block:"center"});f.focus({preventScroll:true})}},60)};
const real=api;
api=async function(action,p){
 const o=action==="save_opp"&&p&&p.id&&typeof P!=="undefined"&&P&&P.opp&&P.opp.id===p.id?P.opp:null,was=o&&{s:o.status,d:String(o.service_date||"").slice(0,10)};
 const r=await real.apply(this,arguments);
 try{const n=was&&was.s==="booked"&&r&&r.opp;if(n&&n.id===p.id){const d=String(n.service_date||"").slice(0,10),pt=(p.patch||{});
  if(n.status==="cancelled")show("cancel",n);else if(n.status==="booked"&&"service_date" in pt&&d&&was.d&&d!==was.d)show("moved",n)}}catch(_){/* the save itself worked */}
 return r};
window.addEventListener("hashchange",()=>setTimeout(()=>{if(N&&(location.hash||"").slice(1)!=="opp")hide()},0));
setInterval(()=>{if(N&&!here())hide()},1500);
const st=document.createElement("style");
st.textContent=`#jn{position:fixed;right:20px;bottom:20px;z-index:58;background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:8px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:12px 14px;max-width:360px;font-size:14px}.jn-b{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}body.wq-on #jn{bottom:100px}@media(max-width:700px){#jn{left:12px;right:12px;bottom:76px;max-width:none}}`;
document.head.appendChild(st);
})();
