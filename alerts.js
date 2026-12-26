/* Desktop alerts (Dec 26, 2026), like HubSpot, Close and Front: while the CRM is open, even behind other windows, the computer shows
   a new lead, a customer's text, an opened or signed estimate, a payment. Off until the person turns it on, on each computer (name menu, Desktop Alerts).
   One tab does the checking, once a minute, from the CRM's own notification list (crm_notif, reads only). Nothing is marked as read and nothing is sent. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof BOOT==="undefined")return;
const KEY="crm_alerts",E=s=>esc(s==null?"":String(s)),TITLE=document.title;
const KINDS=[["new_lead","New leads"],["customer_text","Texts from customers"],["estimate_viewed","A customer opens the estimate"],["estimate_signed","Signed estimates and documents"],["payment","Payments"]];
const get=()=>{try{return JSON.parse(localStorage.getItem(KEY)||"null")||{}}catch(_){return {}}};
const put=x=>{try{localStorage.setItem(KEY,JSON.stringify({...get(),...x}))}catch(_){}};
const me=()=>BOOT&&BOOT.me&&BOOT.me.email||"",can="Notification" in window;
const on=()=>{const c=get();return !!c.on&&c.who===me()};
const kinds=c=>((c.k||KINDS.map(x=>x[0])).flatMap(k=>k==="estimate_signed"?["estimate_signed","document_signed"]:[k]));
let boss=false,busy=false,news=0;
/* the tab name counts what came in while the person looked elsewhere */
const title=()=>{document.title=(news?`(${news}) `:"")+TITLE};
const seen=()=>{if(document.hasFocus()&&news){news=0;title()}};
addEventListener("focus",seen);document.addEventListener("visibilitychange",seen);
function open(r){try{window.focus()}catch(_){}if(r&&r.opp_id)openOpp(r.opp_id);else if(r&&r.kind==="new_lead"){location.hash="sales"}}
function show(head,body,r){
  if(document.hasFocus()){toast(head+(body?": "+body:""));return}
  news++;title();
  if(can&&Notification.permission==="granted")try{const n=new Notification(head,{body:body||"",icon:"icon.png",tag:"crm-"+(r?r.id:"many")});n.onclick=()=>{open(r);n.close()}}catch(_){}}
async function check(){
  if(busy||!boss||!on()||(typeof MODE!=="undefined"&&MODE!=="rest"))return;busy=true;
  try{const c=get(),d=await restCall("crm_notif",{action:"list",p:{kinds:kinds(c)}},true)||{},L=(d.rows||[]).map(r=>({...r,id:+r.id})),top=L.reduce((a,r)=>Math.max(a,r.id),0);
    const last=get().last;                                  /* the first check only remembers where the list ends */
    if(last!=null){const N=L.filter(r=>r.id>last&&!r.read&&Date.now()-new Date(r.at)<72e5).sort((a,b)=>a.id-b.id);
      if(N.length>3)show(N.length+" new things in the CRM",N.slice(-4).map(r=>r.title).join("\n"),null);else N.forEach(r=>show(r.title||"CRM",r.body||"",r))}
    if(last==null||top>last)put({last:top})}catch(_){/* offline or signed out: try again in a minute */}
  busy=false}
if(navigator.locks)navigator.locks.request("crm-alerts",()=>{boss=true;return new Promise(()=>{})}).catch(()=>{boss=true});else boss=true;
setInterval(check,60000);setTimeout(check,8000);

function dialog(){const c=get(),k=c.k||KINDS.map(x=>x[0]),live=on(),no=can&&Notification.permission==="denied";
  modal(`<h2>Desktop Alerts</h2><p>This computer can show you what comes in while the CRM is open behind other windows. It checks once a minute.</p>
   ${!can?'<p role="alert">This browser cannot show alerts. The number in the tab name still works.</p>':no?'<p role="alert">Alerts from the CRM are blocked in this browser. Click the icon to the left of the web address, allow notifications, then open this window again.</p>':""}
   <div class="al-k">${KINDS.map(x=>`<label class="chk"><input type="checkbox" name="al_k" value="${x[0]}"${k.includes(x[0])?" checked":""}> ${E(x[1])}</label>`).join("")}</div>
   <p class="mut sml">You see the same leads and customers as in your notifications. The setting is only for you on this computer.</p>
   <div class="al-b"><button class="btn" data-act="closemodal">Close</button>${live?'<button class="btn" data-act="aloff">Turn off</button><button class="btn" data-act="altest">Try it</button>':""}<button class="btn pri" data-act="alon">${live?"Save":"Turn on"}</button></div>`)}
ACT.alerts=()=>{const m=document.getElementById("x_acctmenu");if(m&&m.hidden===false)m.hidden=true;dialog()};
ACT.alon=async()=>{const k=[...document.querySelectorAll("[name=al_k]:checked")].map(x=>x.value);if(!k.length)return toast("Pick at least one",true);
  if(can&&Notification.permission==="default")try{await Notification.requestPermission()}catch(_){}
  const was=on();put({on:true,who:me(),k,...(was?{}:{last:null})});if(!was)check();
  if(can&&Notification.permission==="denied")return dialog();closeModal();toast(was?"Saved":"Desktop alerts are on for this computer.")};
ACT.aloff=()=>{put({on:false});news=0;title();closeModal();toast("Desktop alerts are off.")};
ACT.altest=()=>{if(!can||Notification.permission!=="granted")return dialog();try{const n=new Notification("Desktop alerts work",{body:"This is how a new lead will look.",icon:"icon.png"});n.onclick=()=>{window.focus();n.close()}}catch(_){toast("This device cannot show alerts from the CRM.",true)}};
/* a line in the name menu, above Log Out */
setInterval(()=>{const m=document.getElementById("x_acctmenu");if(!m||m.querySelector("[data-act=alerts]"))return;
  const b=document.createElement("button");b.className="btn link";b.style.cssText="display:block;width:100%;text-align:left";b.dataset.act="alerts";b.textContent="Desktop Alerts";m.insertBefore(b,m.querySelector('[data-act="signout"]'))},1500);
const st=document.createElement("style");st.textContent=".al-k{display:grid;gap:10px;margin:14px 0}.al-b{display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;margin-top:16px}";
document.head.appendChild(st);
})();
