/* Ask us (Dec 26, 2026), like the comments on a quote in PandaDoc, Qwilr and HubSpot. A card on the customer's estimate page: a question, a new date, a change in the items, the price, or
   "I chose another mover". It becomes a task for the salesperson, due today, a line in the job's activity and one in the bell (crm_portal_ask). Nothing is sent to anybody.
   portal.js calls window.crmAsk; it must load before portal.js. */
(function(){
"use strict";
const E=s=>String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const KINDS=[["question","I have a question","What would you like to know?"],["date","My date changed","What is the new date?"],["items","My items changed","What should we add or take off?"],["price","About the price","Tell us what you were hoping for"],["no","I am not moving with you","What made you decide? A few words help us (optional)"]];
let C=null,kind="",text="",sent=false,busy=false,err="";
const tokOf=()=>window.__estPortal;
/* o: {booked, phone}; the text stays while the page draws itself again */
window.crmAsk=o=>{C=o;if(!tokOf())return "";return `<div class="cp-card noprint" id="cp-ask">${inner()}</div>`};
function inner(){if(sent)return `<h2 style="margin-top:0">Thank you, we got it</h2><p style="margin:0">${kind==="no"?"We wish you a good move.":`Your moving consultant will get back to you.${C.phone?` If it is urgent, call ${E(C.phone)}.`:""}`}</p>`;
  const k=KINDS.find(x=>x[0]===kind);
  return `<h2 style="margin-top:0">Questions or changes?</h2><div class="ak-k" role="group" aria-label="What is it about?">${KINDS.filter(x=>x[0]!=="no"||!C.booked).map(x=>`<button type="button" data-ask="${x[0]}" aria-pressed="${x[0]===kind}">${x[1]}</button>`).join("")}</div>
   ${k?`<label class="cp-lab" for="ak_t">${k[2]}</label><textarea class="cp-inp" id="ak_t" rows="3" maxlength="1000">${E(text)}</textarea><div id="ak_e" class="cp-err" role="alert" ${err?"":"hidden"}>${E(err)}</div><button type="button" class="cp-btn pri full" data-asksend style="margin-top:10px">Send</button>`:""}`}
const draw=()=>{const b=document.getElementById("cp-ask");if(b)b.innerHTML=inner()};
document.addEventListener("input",e=>{if(e.target.id==="ak_t"){text=e.target.value;err="";const x=document.getElementById("ak_e");if(x)x.hidden=true}});
document.addEventListener("click",async e=>{const t=e.target.closest&&e.target.closest("[data-ask],[data-asksend]");if(!t||!C)return;
  if(t.dataset.ask){kind=t.dataset.ask;err="";draw();const x=document.getElementById("ak_t");if(x)x.focus();return}
  if(busy)return;if(kind!=="no"&&text.trim().length<2){err="Please write a few words.";return draw()}
  busy=true;t.disabled=true;t.textContent="Sending…";
  try{await restCall("crm_portal_ask",{token:tokOf(),p:{kind,text:text.trim()}},false);sent=true;err=""}
  catch(x){const m=String(x&&x.message||"");err=/^(Please|We have)/.test(m)?m:`It did not go through. Please try again${C.phone?" or call "+C.phone:""}.`}
  busy=false;draw()});
const st=document.createElement("style");
st.textContent=`.ak-k{display:flex;flex-wrap:wrap;gap:8px}.cp .ak-k button{border:1.5px solid var(--ln);background:none;color:inherit;border-radius:22px;padding:10px 14px;font:inherit;font-size:14px;min-height:44px;cursor:pointer}.cp .ak-k button[aria-pressed=true]{border-color:var(--g);color:var(--g);font-weight:700}.cp #ak_t{width:100%;box-sizing:border-box;font:inherit;font-size:16px;height:auto;padding:10px 12px}`;
document.head.appendChild(st);
})();
