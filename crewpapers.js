/* ============ Movers Portal: "My papers" (Dec 26, 2026). A driver takes a picture of the license or medical card and sends it to the office.
   Shows only for people the admin chose in Fleet & GPS, Workforce, Cleared to drive. The office approves it or sends it back with a reason.
   Uses crew.html's TOKEN, BASE, S, uid, esc, shrink, post, note. Data: crm_crew_papers; pictures: crew-fleet-upload (private storage).
   The pictures are never kept on the phone by this page. ============ */
(function(){
"use strict";
if(typeof TOKEN==="undefined"||!TOKEN)return;
const RPC=BASE+"/rest/v1/rpc/crm_crew_papers",UPF=BASE+"/functions/v1/crew-fleet-upload",api=(action,p)=>post(RPC,{token:TOKEN,action,p:p||{}});
const css=document.createElement("style");css.textContent=`#cp{position:fixed;inset:0;z-index:50;background:var(--bg);overflow:auto}#cp .in{max-width:640px;margin:0 auto;padding:12px 12px 110px}#cp h1{font-size:20px;margin:2px 0 12px}
.cpr{display:flex;align-items:center;gap:10px;width:100%;text-align:left;color:var(--ink);font:inherit;padding:14px;margin:0 0 8px;cursor:pointer}.cpr span{flex:1}.cpr small{display:block;margin-top:2px;color:var(--mut,#94a3b0)}.cpr small.bad{color:#ffb4a8}#cpbar{margin-bottom:12px}#cpbar[hidden]{display:none}#cp .send{position:sticky;bottom:0;background:var(--bg);padding:10px 0}`;document.head.appendChild(css);
const view=document.getElementById("view"),bar=document.createElement("div");bar.id="cpbar";bar.hidden=true;view.parentNode.insertBefore(bar,view);
let I=null,box=null,P=null,pics=[],up={},op="",exp="",busy=false,at=0;
const day=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"}),soon=()=>{const d=new Date(I.today+"T12:00:00");d.setDate(d.getDate()+30);return d.toLocaleDateString("en-CA")};
function state(p){if(p.sent)return["Sent. The office is checking it.",0];if(p.back)return["Sent back: "+p.back,1];if(!p.has)return["The office needs this",1];if(p.expires_on&&p.expires_on<I.today)return["Expired "+day(p.expires_on),1];if(p.expires_on&&p.expires_on<=soon())return["Expires "+day(p.expires_on)+". Send the new one.",1];return[p.expires_on?"Good until "+day(p.expires_on):"On file",0]}
function paint(){const h=!I||!S.me||!!S.inv||!I.papers.length,n=h?0:I.papers.filter(p=>state(p)[1]).length,html=h?"":`<button class="card cpr" data-cp="open"><span><b>My papers</b><small class="${n?"bad":""}">${n?n+" to send":"All good"}</small></span>›</button>`;
  if(bar.dataset.h!==html){bar.dataset.h=html;bar.innerHTML=html}if(bar.hidden!==!html)bar.hidden=!html}
async function load(force){if(!force&&Date.now()-at<6e4||!S.me)return;at=Date.now();try{I=await api("get")}catch(_){return}paint();if(box&&!P)draw()}
new MutationObserver(()=>{load();paint()}).observe(view,{childList:true});document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")load()});load();
function msg(t){const m=box&&box.querySelector("#cpm");if(m){m.innerHTML=t?`<div class="err">${esc(t)}</div>`:"";if(t)m.scrollIntoView({block:"center"})}}
function close(){if(box)box.remove();box=null;P=null;pics=[];document.body.style.overflow=""}
function draw(){box.innerHTML=`<div class="in"><button class="back" data-cp="back">‹ Back</button><h1>${P?esc(P.type):"My papers"}</h1><div id="cpm"></div>${P?`<div class="card"><p class="mut" style="margin:0 0 8px">Put it on a dark table in good light. All four corners and every word must be easy to read.</p>
   <div class="ph">${pics.map((u,i)=>`<a href="#" data-cpx="${i}" title="Remove"><img src="${u}" alt=""></a>`).join("")}</div>${pics.length<6?`<label class="btn" style="display:block;margin-top:8px;text-align:center">${pics.length?"Add the back or another page":"Take a picture"}<input type="file" accept="image/*" data-cpf style="display:none"></label>`:""}
   <label>Expires (the date on the paper)</label><input type="date" data-cpe value="${esc(exp)}" min="${I.today}"></div><div class="send"><button class="btn go" style="width:100%" data-cp="send">Send to the office</button></div>`
   :I.papers.map((p,i)=>{const[t,b]=state(p);return`<button class="card cpr" data-cp="${i}"><span><b>${esc(p.type)}</b><small class="${b?"bad":""}">${esc(t)}</small></span>›</button>`}).join("")+'<p class="mut">Only the office sees these pictures.</p>'}</div>`}
async function send(b){if(!pics.length)return msg("Take a picture of the paper first.");if(exp&&exp<I.today)return msg("That date has already passed. Send the new paper.");if(!exp&&!confirm("Send without the expiration date?"))return;
  b.disabled=true;b.textContent="Sending…";msg("");try{const files=[];for(const u of pics){const h=u.length+":"+u.slice(-40);if(!up[h])up[h]=(await post(UPF,{token:TOKEN,b64:u})).path;files.push({path:up[h]})}
    await api("send",{op,type:P.type,expires_on:exp,files});close();await load(true);note("Sent to the office. Thank you.",true);window.scrollTo(0,0)}
  catch(e){draw();msg(e.net?"No signal. Keep this page open and press Send again when you have signal.":e.message||String(e))}}
document.addEventListener("click",e=>{const a=e.target.closest&&e.target.closest("[data-cp],[data-cpx]");if(!a)return;e.preventDefault();e.stopPropagation();if(busy)return;const k=a.dataset.cp;
  if(k===undefined){if(confirm("Remove this picture?")){pics.splice(Number(a.dataset.cpx),1);draw()}return}
  if(k==="open"){box=document.createElement("div");box.id="cp";document.body.appendChild(box);document.body.style.overflow="hidden";P=null;draw();load(true)}
  else if(k==="back"){if(!P)return close();if(pics.length&&!confirm("Leave without sending?"))return;P=null;pics=[];draw()}
  else if(k==="send"){busy=true;send(a).finally(()=>{busy=false})}
  else{P=I.papers[Number(k)];pics=[];up={};op=uid()+uid();exp="";draw();box.scrollTop=0}},true);
document.addEventListener("input",e=>{if(box&&e.target.dataset&&"cpe"in e.target.dataset){e.stopPropagation();exp=e.target.value}},true);
document.addEventListener("change",async e=>{if(!box||!e.target.dataset||!("cpf"in e.target.dataset))return;e.stopPropagation();const f=e.target.files[0];if(!f)return;try{pics.push(await shrink(f));draw()}catch(x){msg(x.message)}},true);
})();
