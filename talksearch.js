/* Search conversations (Dec 26, 2026), like the conversation search of Gong, HubSpot and Front: one box that looks through the text of the recorded calls,
   the text messages, the emails that belong to a job and the notes. #talksearch, office only: the list on the left of Customers, and Ctrl+K "Find what was said".
   All words must be in the same call or message, words in "quotes" stay together. Reads only (crm_talk_search). The call texts are made by a speech program and can have mistakes. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),office=()=>/^(admin|dispatcher|dispatch|office)$/.test(((BOOT||{}).me||{}).role||""),here=()=>(location.hash||"").slice(1).split("/")[0]==="talksearch";
const S={q:"",kind:"",days:"365",D:null,busy:false,run:0,err:""};
const KIND={call:"Call",text:"Text",email:"Email",note:"Note"},ALL=[["","Everything"],["call","Calls"],["text","Texts"],["email","Emails"],["note","Notes"]],PER=[["30","Last 30 days"],["90","Last 90 days"],["365","Last 12 months"],["3650","All time"]];
const words=q=>{const L=[];q.replace(/["\u201c\u201d]([^"\u201c\u201d]+)["\u201c\u201d]|(\S+)/g,(_,a,b)=>{const w=(a||b).replace(/["\u201c\u201d]/g,"").trim();if(w.length>1)L.push(w)});return [...new Set(L)].slice(0,6)};
const plain=t=>/<\/?(p|div|br|table|td|span|html|body)\b/i.test(t)?t.replace(/<style[\s\S]*?(<\/style>|$)/gi," ").replace(/<[^>]*>?/g," ").replace(/&nbsp;/g," ").replace(/&amp;/g,"&"):t;
const rx=W=>new RegExp(W.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")).sort((a,b)=>b.length-a.length).join("|"),"gi");
function mark(t,W){t=plain(String(t||"")).replace(/\s+/g," ").trim();const r=rx(W);let out="",p=0,m;while((m=r.exec(t))){if(!m[0]){r.lastIndex++;continue}out+=E(t.slice(p,m.index))+"<mark>"+E(m[0])+"</mark>";p=m.index+m[0].length}return out+E(t.slice(p))}
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"});
const mins=s=>s>=60?Math.round(s/60)+" min":(s||0)+" sec",tel=p=>p&&p.length===10?`(${p.slice(0,3)}) ${p.slice(3,6)}-${p.slice(6)}`:"";
const head=r=>[KIND[r.k]||"Message",when(r.at),r.k==="call"&&r.secs?mins(r.secs):"",r.k==="note"?"by "+(r.who||"nobody named"):r.dir==="Outbound"?"from us"+(r.who?", "+r.who:""):r.dir==="Inbound"?"from the customer":""].filter(Boolean).join(" · ");
const opt=(L,v)=>L.map(x=>`<option value="${x[0]}"${x[0]===v?" selected":""}>${x[1]}</option>`).join("");
function results(){const b=$("#ts_r");if(!b)return;if(S.busy){b.innerHTML='<p class="mut" role="status">Searching…</p>';return}if(S.err){b.innerHTML=`<p role="alert">${E(S.err)}</p>`;return}
  if(!S.D){b.innerHTML='<div class="card mut">Type what you are looking for, such as piano stairs, or "storage unit" in quotes.</div>';return}
  const W=S.W,L=S.D.rows||[],n=S.D.n||{},tot=Object.values(n).reduce((a,x)=>a+(+x||0),0);
  if(!L.length){b.innerHTML='<div class="card mut">Nothing found. Try fewer words or a longer time.</div>';return}
  b.innerHTML=`<p class="mut sml" role="status">${tot.toLocaleString()} found: ${Object.keys(KIND).filter(k=>+n[k]).map(k=>`${(+n[k]).toLocaleString()} ${KIND[k].toLowerCase()}${+n[k]===1?"":"s"}`).join(", ")}.${tot>L.length?` The newest ${L.length} are shown.`:""}</p>`
  +L.map(r=>`<article class="card ts-c"><div class="ts-h"><div>${r.opp?`<button class="ts-o" data-act="open" data-id="${E(r.opp)}">${E(r.name||"No name")} #${E(r.q)}</button> ${typeof bdg==="function"?bdg(r.st):""}`:`<b>${E(tel(r.ph)||"No job")}</b> <span class="mut sml">no job with this number</span>`}</div><span class="mut sml">${E(head(r))}</span></div>${r.subj?`<p><b>${mark(r.subj,W)}</b></p>`:""}<p>${mark(r.t,W)}</p></article>`).join("")
  +(L.some(r=>r.k==="call")?'<p class="mut sml">The text of a call is made by a speech program and can have mistakes. Listen to the call before you rely on it.</p>':"")}
async function go2(){const W=words(S.q);if(!W.length){S.D=null;S.err="";results();return}const n=++S.run;S.busy=true;S.err="";results();
  try{const d=await restCall("crm_talk_search",{p:{words:W,kind:S.kind,days:+S.days}},true);if(n!==S.run)return;S.D=d;S.W=W}catch(e){if(n!==S.run)return;S.D=null;S.err=e.message||"The search did not work. Try again."}
  S.busy=false;if(here())results()}
VIEWS.talksearch=async()=>{if(!BOOT)await reboot();if(!office()){$("#view").innerHTML=ph("Customers","Search conversations")+"<p>Your role does not have access to this page.</p>";return}
  $("#view").innerHTML=ph("Customers","Search conversations","")+`<form class="ts-f" id="ts_f"><input id="ts_q" type="search" placeholder="Words from a call, text, email or note" aria-label="Words to find" value="${E(S.q)}"><select data-chg="tsk" data-k="kind" aria-label="Where">${opt(ALL,S.kind)}</select><select data-chg="tsk" data-k="days" aria-label="Time">${opt(PER,S.days)}</select><button class="btn pri">Search</button></form><div id="ts_r"></div>`;
  $("#ts_f").addEventListener("submit",e=>{e.preventDefault();S.q=$("#ts_q").value.trim();go2()});results();if(!S.D)$("#ts_q").focus()};
CHG.tsk=el=>{S[el.dataset.k]=el.value;S.q=$("#ts_q").value.trim();if(S.q)go2()};
/* from Ctrl+K */
window.crmTalk=q=>{if(!office())return;S.q=q;S.kind="";S.D=null;if(here())route();else location.hash="talksearch";setTimeout(go2,60)};
ACT.tsopen=()=>{location.hash="talksearch"};
const st=document.createElement("style");st.textContent=".ts-f{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px}.ts-f input{flex:1 1 280px;min-width:0}.ts-f select{width:auto}#view .card.ts-c{margin-bottom:10px;padding:12px 16px}.ts-h{display:flex;justify-content:space-between;gap:6px 14px;flex-wrap:wrap}.ts-c p{margin:7px 0 0;max-width:100ch;overflow-wrap:anywhere}.ts-c mark{background:#ffe08a;color:#1b1b1b;border-radius:2px;padding:0 1px}.ts-o{border:0;background:none;padding:0;font:inherit;font-weight:600;color:var(--accent,#2a78d6);cursor:pointer;text-align:left}.ts-o:hover,.ts-o:focus-visible{text-decoration:underline}";
document.head.appendChild(st);
if(here()&&$("#view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
