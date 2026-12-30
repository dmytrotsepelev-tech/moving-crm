/* Which texts get answers (Dec 26, 2026), like the template and sequence reports of HubSpot, Outreach and Close. Marketing, Text results.
   Texts to customers with the same words are counted together (a sales template by its name): how many were sent, how many customers wrote back
   within 48 hours, how fast, and how many asked to stop. Reads only, from the texts copied in from RingCentral. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),FEW=20;let D=null,days=365,by="sent";
const pct=r=>r.sent?Math.round(100*r.rep/r.sent):0;
const time=m=>m==null?"":m<60?Math.max(1,m)+" min":m<1440?Math.round(m/60)+" h":Math.round(m/1440)+" days";
function draw(){const v=$("#view");if(!v||!D)return;const a=D.all||{},L=[...(D.rows||[])].sort((x,y)=>by==="rep"?((y.sent>=FEW)-(x.sent>=FEW))||pct(y)-pct(x)||y.sent-x.sent:y.sent-x.sent);
  v.innerHTML=ph("Marketing","Text results",`<select data-chg="txdays" aria-label="Period">${[[30,"Last 30 days"],[90,"Last 90 days"],[365,"Last 12 months"]].map(x=>`<option value="${x[0]}"${x[0]===days?" selected":""}>${x[1]}</option>`).join("")}</select>`)
   +`<div class="card"><p style="margin:0 0 4px"><b>${(+a.sent||0).toLocaleString()}</b> texts to customers, <b>${a.sent?Math.round(100*a.rep/a.sent):0}%</b> got an answer within 48 hours.</p><p class="mut sml" style="margin:0 0 14px">Texts with the same words are counted together, from 5 sent. An answer after a text does not prove that the text caused it. With fewer than ${FEW} sent it is too early to judge.</p>
   ${L.length?`<div class="tw"><table><thead><tr><th>Text</th><th style="text-align:right"><button class="tx-s" data-act="txsort" data-k="sent" aria-pressed="${by==="sent"}">Sent</button></th><th style="text-align:right"><button class="tx-s" data-act="txsort" data-k="rep" aria-pressed="${by==="rep"}">Answered</button></th><th style="text-align:right">Usual wait</th><th style="text-align:right">Asked to stop</th><th>Last sent</th></tr></thead><tbody>${L.map(r=>`<tr><td class="tx-t">${r.tpl?`<b>${E(r.tpl)}</b><br>`:""}<span class="${r.tpl?"mut sml":""}">${E(r.sample)}</span></td><td class="tx-n">${(+r.sent).toLocaleString()}</td><td class="tx-n">${r.sent<FEW?`<span class="mut">${+r.rep} of ${+r.sent}</span>`:`<b>${pct(r)}%</b>`}</td><td class="tx-n">${E(time(r.mins))}</td><td class="tx-n">${+r.stop||""}</td><td style="white-space:nowrap">${sdate(new Date(r.last).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}))}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut">No text was sent five times or more in this period.</p>'}</div>`}
async function load(){const v=$("#view");if(!v)return;const d=days;v.innerHTML=ph("Marketing","Text results","")+'<p class="mut">Loading…</p>';
  try{const r=await restCall("crm_text_results",{p:{days:d}},true);if(d!==days||(location.hash||"").slice(1).split("/")[0]!=="textresults")return;D=r;draw()}
  catch(e){v.innerHTML=ph("Marketing","Text results","")+`<p role="alert">${E(e.message||"The page could not load.")}</p>`}}
VIEWS.textresults=load;
CHG.txdays=el=>{days=+el.value;load()};
ACT.txsort=el=>{by=el.dataset.k;draw()};
const st=document.createElement("style");st.textContent=".tx-t{min-width:260px;max-width:640px;white-space:normal}.tx-n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}@media(max-width:600px){.tx-t{min-width:150px}}.tx-s{border:0;background:none;font:inherit;color:inherit;text-transform:inherit;cursor:pointer;padding:0}.tx-s[aria-pressed=true]{text-decoration:underline;text-underline-offset:3px}";
document.head.appendChild(st);
if((location.hash||"").replace("#","").split("/")[0]==="textresults"&&$("#view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
