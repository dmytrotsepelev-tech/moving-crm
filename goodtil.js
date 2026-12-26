/* Price good until (Dec 26, 2026), like the expiry date on a quote in HubSpot, Stripe and PandaDoc. The salesperson can give one estimate an end date (Estimate tab, card "Price Good Until").
   The customer sees the date under the price. After that day the page asks them to call, and it cannot be signed online until the office gives a new date or takes the date off (portal.js).
   Kept in the job's extra field "good_until". No date means no limit, and nothing is sent to anybody. */
(function(){
"use strict";
if(typeof ACT==="undefined")return;
const today=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const long=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric"});
const card=o=>{const d=(o.extra||{}).good_until||"",t=today(),past=d&&d<t;
  return `<h3 style="margin:0 0 8px;font-size:16px">Price Good Until</h3>
   ${d?`<p style="margin:0 0 10px"><b${past?' style="color:var(--bad)"':""}>${esc(long(d))}</b><br><span class="mut sml">${past?"This day has passed. The customer cannot sign online and is asked to call.":d===t?"Today is the last day. The customer sees this under the price.":"The customer sees this under the price."}</span></p>`
     :'<p class="mut sml" style="margin:0 0 10px">No end date. Give the customer a reason to decide: they see the date under the price, and after it they have to call.</p>'}
   <div class="gt-b">${[["Tomorrow",1],["3 days",3],["7 days",7]].map(x=>`<button class="btn sm" data-act="gtset" data-d="${addDays(t,x[1])}">${x[0]}</button>`).join("")}<input type="date" data-chg="gtpick" min="${t}" value="${esc(d)}" aria-label="Another day">${d?'<button class="btn link sml" data-act="gtset" data-d="">Remove</button>':""}</div>`};
window.crmGoodCard=o=>!o||o.signed_at||!/^(lead|opportunity|booked)$/.test(o.status||"")?"":`<div class="card" id="gt_c">${card(o)}</div>`;
async function save(d){const id=P.opp.id;if(d&&!/^20\d\d-\d\d-\d\d$/.test(d))return;if(d&&d<today())return toast("Pick today or a later day",true);
  $$("#gt_c button,#gt_c input").forEach(x=>x.disabled=true);
  try{const ex={...(P.opp.extra||{})};if(d)ex.good_until=d;else delete ex.good_until;
    if(typeof saveEstimate==="function")await saveEstimate(true);if(P.opp.id!==id)return;
    setBundle(await api("save_opp",{id,patch:{extra:ex}}));toast(d?"The customer sees: good until "+long(d)+".":"The end date is off.")}catch(e){fail(e)}
  const b=$("#gt_c");if(b&&P.opp.id===id)b.innerHTML=card(P.opp)}
ACT.gtset=el=>save(el.dataset.d);
CHG.gtpick=el=>{if(el.value)save(el.value)};
const st=document.createElement("style");
st.textContent=".gt-b{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.gt-b input{width:auto;min-width:0}";
document.head.appendChild(st);
})();
