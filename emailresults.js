/* Which emails get opened (Dec 26, 2026), like the template reports of HubSpot, Mailchimp and Pipedrive. Marketing, Email results.
   Emails with the same subject are counted together (names and dates in it left out): sent, opened, answered within three days, came back. Smart Moving records the opens,
   so emails sent from this CRM are not counted. Reads only (crm_email_results). */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),FEW=50;let D=null,days=365,by="sent";
const pc=(n,s)=>s?100*n/s:0,show=(n,s)=>{const x=pc(n,s);return x&&x<1?"under 1%":Math.round(x)+"%"},day=t=>sdate(new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}));
const head=x=>ph("Marketing","Email results",x||"");
function draw(){const v=$("#view");if(!v||!D)return;const a=D.all||{},r0=(x,y)=>y.sent-x.sent,L=[...(D.rows||[])].sort((x,y)=>by==="sent"?r0(x,y):((y.sent>=FEW)-(x.sent>=FEW))||pc(y[by],y.sent)-pc(x[by],x.sent)||r0(x,y));
  const th=(k,t)=>`<th style="text-align:right"><button class="er-s" data-act="ersort" data-k="${k}" aria-pressed="${by===k}">${t}</button></th>`,cell=(r,k)=>r.sent<FEW?`<span class="mut">${+r[k]} of ${+r.sent}</span>`:show(+r[k],+r.sent);
  v.innerHTML=head(`<select data-chg="erdays" aria-label="Period">${[[30,"Last 30 days"],[90,"Last 90 days"],[365,"Last 12 months"]].map(x=>`<option value="${x[0]}"${x[0]===days?" selected":""}>${x[1]}</option>`).join("")}</select>`)
   +`<div class="card"><p style="margin:0 0 4px"><b>${(+a.sent||0).toLocaleString()}</b> emails to customers, <b>${show(+a.op||0,+a.sent)}</b> opened${+a.bn?`, ${(+a.bn).toLocaleString()} came back`:""}.</p>
   <p class="mut sml" style="margin:0 0 14px">Emails with the same subject are counted together, from 10 sent. Only emails sent from Smart Moving${D.upto?`, copied up to ${day(D.upto)}`:""}. Some email apps open every email by themselves and some hide it, so compare the subjects with each other, not with 100%.</p>
   ${L.length?`<div class="tw"><table><thead><tr><th>Subject</th>${th("sent","Sent")}${th("op","Opened")}${th("rep","Answered")}<th style="text-align:right">Came back</th><th>Last sent</th></tr></thead><tbody>${L.map(r=>`<tr><td class="er-t">${E(r.sample)}</td><td class="er-n">${(+r.sent).toLocaleString()}</td><td class="er-n"><b>${cell(r,"op")}</b></td><td class="er-n">${cell(r,"rep")}</td><td class="er-n">${+r.bn||""}</td><td style="white-space:nowrap">${day(r.last)}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut">No subject was sent ten times or more in this period.</p>'}</div>`}
async function load(){const v=$("#view");if(!v)return;const d=days;v.innerHTML=head()+'<p class="mut">Loading…</p>';
  try{const r=await restCall("crm_email_results",{p:{days:d}},true);if(d!==days||(location.hash||"").slice(1).split("/")[0]!=="emailresults")return;D=r;draw()}
  catch(e){if((location.hash||"").slice(1).split("/")[0]==="emailresults")v.innerHTML=head()+`<p role="alert">${E(e.message||"The page could not load.")}</p>`}}
VIEWS.emailresults=load;
CHG.erdays=el=>{days=+el.value;load()};
ACT.ersort=el=>{by=el.dataset.k;draw()};
const st=document.createElement("style");st.textContent=".er-t{min-width:200px;max-width:560px;white-space:normal}.er-n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}@media(max-width:600px){.er-t{min-width:140px}}.er-s{border:0;background:none;font:inherit;color:inherit;text-transform:inherit;cursor:pointer;padding:0}.er-s[aria-pressed=true]{text-decoration:underline;text-underline-offset:3px}";
document.head.appendChild(st);
if((location.hash||"").replace("#","").split("/")[0]==="emailresults"&&$("#view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
