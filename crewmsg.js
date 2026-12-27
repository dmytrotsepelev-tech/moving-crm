/* ============ Movers Portal: messages with the office (Dec 26, 2026).
   A "Messages" button next to Truck check and Add fuel. New messages from the office show at the top of the page until they are opened.
   Uses crew.html's TOKEN, BASE, S, LS, uid, post, esc, note. Data: database function crm_crew_msg. Nothing is texted. ============ */
(function(){
"use strict";
if(typeof TOKEN==="undefined"||!TOKEN)return;
const RPC=BASE+"/rest/v1/rpc/crm_crew_msg",api=(action,p)=>post(RPC,{token:TOKEN,action,p:p||{}});
const css=document.createElement("style");css.textContent=`#cm{position:fixed;inset:0;z-index:50;background:var(--bg);display:flex;flex-direction:column}#cm .hd{padding:12px;border-bottom:1px solid var(--line)}#cm .hd h1{font-size:20px;margin:4px 0 0}
#cm .ls{flex:1;overflow:auto;padding:14px 12px;display:flex;flex-direction:column;gap:8px}.cmb{max-width:80%;padding:9px 12px;border-radius:14px;background:#1c242d;border:1px solid var(--line);align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px}.cmb.me{align-self:flex-end;background:#1d4d86;border-color:#2b66ab}.cmb small{display:block;font-size:12px;opacity:.75;margin-top:3px}
#cm .sd{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));border-top:1px solid var(--line)}#cm textarea{flex:1;margin:0;font-size:16px}#cm .sd .btn{min-width:84px}#cmnew{margin-bottom:12px;cursor:pointer;text-align:left;width:100%}
#cfbar .n{background:#dc2626;color:#fff;border-radius:10px;font-size:12px;padding:1px 7px;margin-left:6px}`;document.head.appendChild(css);
const bar=document.getElementById("cfbar"),view=document.getElementById("view");if(!bar)return;
const btn=document.createElement("button");btn.className="btn sm";btn.style.flex="1 1 40%";btn.dataset.cm="open";btn.textContent="Messages";bar.appendChild(btn);
const ban=document.createElement("button");ban.id="cmnew";ban.className="btn warn";ban.dataset.cm="open";ban.hidden=true;bar.parentNode.insertBefore(ban,bar);
let D=LS.get("crew_msgs",null),box=null,busy=false,op=null;
function paint(){const n=D?D.unread:0;btn.innerHTML="Messages"+(n?`<span class="n">${n}</span>`:"");const last=n&&[...D.rows].reverse().find(m=>!m.out);ban.hidden=!last||bar.hidden;if(last)ban.textContent=(n>1?n+" new messages from the office: ":"Message from the office: ")+last.body.slice(0,120)}
new MutationObserver(paint).observe(bar,{attributes:true,attributeFilter:["hidden"]});
const when=t=>new Date(t).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
function list(){const l=box&&box.querySelector(".ls");if(!l)return;const h=D&&D.rows.length?D.rows.map(m=>`<div class="cmb${m.out?" me":""}">${esc(m.body)}<small>${m.out?"":esc(m.by||"Office")+" · "}${when(m.at)}${m.out&&m.read?" · Seen":""}</small></div>`).join(""):'<p class="mut" style="margin:auto">No messages yet. Write to the office below.</p>';if(l.dataset.h!==h){l.dataset.h=h;l.innerHTML=h;l.scrollTop=l.scrollHeight}}
async function load(){D=await api("get");if(box&&D.unread&&D.rows.length&&document.visibilityState==="visible")D=await api("read",{upto:D.rows[D.rows.length-1].id});LS.set("crew_msgs",D);paint();list()}
function open(){if(box)return;box=document.createElement("div");box.id="cm";box.innerHTML=`<div class="hd"><button class="back" data-cm="close">‹ Back</button><h1>Messages with the office</h1></div><div class="ls"></div><div id="cmerr"></div><div class="sd"><textarea rows="2" maxlength="1000" placeholder="Write to the office"></textarea><button class="btn go" data-cm="send">Send</button></div>`;
  document.body.appendChild(box);document.body.style.overflow="hidden";const t=box.querySelector("textarea");t.value=LS.get("crew_msg_draft","")||"";t.addEventListener("input",()=>{LS.set("crew_msg_draft",t.value);op=null});list();load().catch(e=>err(e.message||String(e)))}
function err(t){const m=box&&box.querySelector("#cmerr");if(m)m.innerHTML=t?`<div class="err" style="margin:0 12px 8px">${esc(t)}</div>`:""}
async function send(b){const t=box.querySelector("textarea"),v=t.value.trim();if(!v||busy)return;busy=true;b.disabled=true;err("");op=op||uid()+uid();
  try{D=await api("send",{body:v,op});op=null;t.value="";LS.set("crew_msg_draft","");LS.set("crew_msgs",D);paint();list()}catch(e){err((e.message||String(e))+" Your message is still here.")}finally{busy=false;b.disabled=false}}
document.addEventListener("click",ev=>{const a=ev.target.closest&&ev.target.closest("[data-cm]");if(!a)return;const k=a.dataset.cm;if(k==="open")open();else if(k==="close"){box.remove();box=null;document.body.style.overflow="";paint()}else if(k==="send")send(a)});
paint();const tick=()=>{if(S.me&&document.visibilityState==="visible"&&navigator.onLine)load().catch(()=>{})};
load().catch(()=>{});setInterval(tick,45000);document.addEventListener("visibilitychange",tick);
})();
