/* Leads stopped (Dec 26, 2026), like the anomaly alerts of HubSpot and Google Ads. A line on Home and in the Morning Briefing when a lead source that normally brings leads has gone quiet, or when
   all leads together fell far below normal. Lead companies stop without a word when a budget runs out, a card is declined or somebody pressed pause.
   Rule: the source brought at least 0.7 leads a day in the four weeks before its last lead, and by now at least five would have come. Quiet for more than 45 days counts as given up.
   Reads the "New Leads" report (crm_insights) at most every three hours and keeps only the counts by day in this browser. Office people only, nothing is sent. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof restCall!=="function")return;
const E=s=>esc(s==null?"":String(s)),KEY="crm_leadcount",HID="crm_leadhide",SKIP=/^(test|other source|repeated customer|business cards|)$/i;
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(_){return d}},put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(_){}};
const ok=()=>!!(BOOT&&BOOT.me&&BOOT.me.role!=="sales"),D=x=>Date.parse(x+"T00:00:00Z")/864e5,add=(d,n)=>new Date((D(d)+n)*864e5).toISOString().slice(0,10);
const nice=d=>new Date(D(d)*864e5).toLocaleDateString("en-US",{timeZone:"UTC",month:"long",day:"numeric"});
let busy=null;
async function counts(){const c=get(KEY,null),today=BOOT.today;if(c&&c.today===today&&Date.now()-c.at<108e5)return c;
  if(!busy)busy=restCall("crm_insights",{action:"run",p:{report:"new_leads",from:add(today,-75),to:today}},true).then(d=>{const n={};((d&&d.rows)||[]).forEach(r=>{const s=String(r["Referral Source"]||""),t=String(r["Received At"]||"").slice(0,10);if(/^\d{4}-/.test(t)){(n[s]=n[s]||{})[t]=(n[s][t]||0)+1}});
    const v={at:Date.now(),today,n};put(KEY,v);return v}).finally(()=>{busy=null});
  return busy}
/* [{k, t}] */
function find(c){const T=D(c.today),out=[],sum=(m,a,b)=>Object.entries(m).reduce((s,[d,n])=>D(d)>=a&&D(d)<=b?s+n:s,0);
  Object.entries(c.n).forEach(([s,m])=>{if(SKIP.test(s))return;const last=Object.keys(m).sort().pop(),L=D(last),gap=T-L,rate=sum(m,L-27,L)/28;
    if(rate>=.7&&gap<=45&&(gap-1)*rate>=5)out.push({k:s+"|"+last,s,r:rate,t:`No leads from ${s} since ${nice(last)}. Before that it brought about ${Math.round(rate*7)} a week.`})});
  out.sort((a,b)=>b.r-a.r);
  const all={};Object.entries(c.n).forEach(([s,m])=>{if(!/^test$/i.test(s))Object.entries(m).forEach(([d,n])=>all[d]=(all[d]||0)+n)});
  const now=sum(all,T-7,T-1),was=sum(all,T-35,T-8)/4;if(was>=20&&now<was*.4)out.unshift({k:"all|"+add(c.today,-((new Date(T*864e5).getUTCDay()+6)%7)),all:1,t:`Only ${now} new lead${now===1?"":"s"} in the last 7 days. The four weeks before had about ${Math.round(was)} a week.`});
  return out}
window.crmLeadIssues=async()=>{if(!ok())return[];const h=get(HID,[]);return find(await counts()).filter(x=>!h.includes(x.k))};
window.crmLeadFind=find;
/* Home: home.js puts this above the tiles */
const box=L=>L.length?`<div class="la-b" role="status"><b>Leads stopped coming in</b>${L.map(x=>`<div class="la-r"><span>${E(x.t)}</span><button class="btn sm" data-act="lahide" data-k="${E(x.k)}" title="Hides this line on this computer until it happens again">Hide</button></div>`).join("")}<small>If nobody paused it, check the budget, the card on file and the pause button at the lead company.</small></div>`:"";
const fill=()=>window.crmLeadIssues().then(L=>{const b=document.getElementById("hm_la");if(b)b.innerHTML=box(L)}).catch(()=>{});
window.crmLeadAlert=()=>{if(!ok())return "";setTimeout(fill,0);return '<div id="hm_la"></div>'};
ACT.lahide=el=>{put(HID,[el.dataset.k,...get(HID,[]).filter(x=>x!==el.dataset.k)].slice(0,60));fill()};
const st=document.createElement("style");st.textContent=".la-b{border:1px solid var(--line);border-left:4px solid #e8590c;background:var(--panel);border-radius:4px;padding:12px 16px;margin:0 0 16px;font-size:14px}.la-b small{color:var(--muted)}.la-r{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:5px 0}.la-r .btn{flex:none}";
document.head.appendChild(st);
})();
