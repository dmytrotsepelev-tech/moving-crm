/* Marketing > Sales report: speed to lead, contact rate, follow-ups, estimate rate, booking rate, revenue, spend and ROI,
   by lead source and by salesperson, for any dates, with a salesperson filter (All or one person).
   Data: RPC crm_sales_report(p) gives one row per lead created in the dates (no names or phones):
   [quote, SM source, salesperson, status, created (Pacific), minutes to first call, contacted, calls, texts, emails, estimate, booked, revenue, has phone]
   Calls/texts come from RingCentral (calls to and from the lead's phone), texts and emails a person sent also from the SmartMoving activity log.
   Source names, spend and ROI follow the Marketing report (window.crmMarketingSpendFor in marketing.js). */
(()=>{
"use strict";
if(typeof VIEWS==="undefined")return;
const S={per:(()=>{try{return localStorage.getItem("sr_per")||"mtd"}catch(_){return "mtd"}})(),sp:(()=>{try{return localStorage.getItem("sr_sp")||""}catch(_){return ""}})(),from:"",to:"",d:null,key:""};
const PER=[["today","Today"],["yday","Yesterday"],["7d","Last 7 days"],["30d","Last 30 days"],["mtd","Month to date"],["lm","Last month"],["custom","Pick dates"]];
const e=s=>esc(s==null?"":String(s));
const pt=()=>new Date(new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles"}));
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const fmtD=s=>{const[y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})};
function range(){const t=pt();let a=new Date(t),b=new Date(t);
  if(S.per==="yday"){a.setDate(a.getDate()-1);b=new Date(a)}else if(S.per==="7d")a.setDate(a.getDate()-6);else if(S.per==="30d")a.setDate(a.getDate()-29);
  else if(S.per==="mtd")a=new Date(t.getFullYear(),t.getMonth(),1);else if(S.per==="lm"){a=new Date(t.getFullYear(),t.getMonth()-1,1);b=new Date(t.getFullYear(),t.getMonth(),0)}
  else if(S.per==="custom"&&S.from&&S.to)return{from:S.from<=S.to?S.from:S.to,to:S.from<=S.to?S.to:S.from};
  return{from:iso(a),to:iso(b)}}
const n0=n=>(+n||0).toLocaleString("en-US");
const n1=n=>n==null||!isFinite(n)?"NA":(Math.round(n*10)/10).toLocaleString("en-US");
const m2=n=>n==null||!isFinite(n)?"NA":(n<0?"-$":"$")+Math.abs(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const pc=n=>n==null||!isFinite(n)?"NA":(n*100).toFixed(1)+"%";
const dv=(a,b)=>b?a/b:null;
const mins=m=>m==null?"NA":m<1?Math.round(m*60)+" sec":m<60?n1(m)+" min":m<1440?n1(m/60)+" hr":n1(m/1440)+" days";
const med=a=>{if(!a.length)return null;const s=[...a].sort((x,y)=>x-y),h=s.length>>1;return s.length%2?s[h]:(s[h-1]+s[h])/2};
const isAdm=()=>typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin";

async function load(){const r=range();const x=await restCall("crm_sales_report",{p:{from:r.from,to:r.to}},true);
  const L=(x&&x.leads)||[];let mk=null;
  try{if(typeof window.crmMarketingSpendFor==="function")mk=await window.crmMarketingSpendFor(r.from,r.to,L.map(l=>[l[0],l[1]]))}catch(_){mk=null}
  const leads=L.map((l,i)=>({q:l[0],src:mk?mk.src[i]:l[1],sp:l[2]||"(none)",st:l[3],c:l[4],spd:l[5],talk:!!l[6],calls:+l[7]||0,texts:+l[8]||0,emails:+l[9]||0,vms:+l[14]||0,est:!!l[10],bk:!!l[11],rev:+l[12]||0,ph:!!l[13]}))
    .filter(l=>!/^exclude/i.test(l.src||""));
  S.d={r,leads,mk};S.key=r.from+"|"+r.to}

function agg(list){const o={leads:list.length,bad:0,lost:0,open:0,est:0,bk:0,rev:0,calls:0,texts:0,emails:0,vms:0,talk:0,ph:0,fast:0,never:0,spd:[]};
  list.forEach(l=>{if(l.st===50)o.bad++;if(l.st===30)o.lost++;if([0,1,2,3].includes(l.st)||l.st==null)o.open++;if(l.est)o.est++;if(l.bk){o.bk++;o.rev+=l.rev}
    o.calls+=l.calls;o.texts+=l.texts;o.emails+=l.emails;o.vms+=l.vms;if(l.talk)o.talk++;
    if(l.ph){o.ph++;if(l.spd==null)o.never++;else{o.spd.push(+l.spd);if(+l.spd<=5)o.fast++}}});
  o.fu=Math.max(0,o.calls+o.texts+o.emails-(o.ph-o.never));return o}

function table(title,key,list,withSpend){const groups={};list.forEach(l=>{const k=l[key]||"(none)";(groups[k]=groups[k]||[]).push(l)});
  let names=Object.keys(groups);
  if(key==="src"&&S.d.mk&&S.d.mk.order){const ord=S.d.mk.order;names.sort((a,b)=>{const i=ord.indexOf(a),j=ord.indexOf(b);return(i<0?999:i)-(j<0?999:j)||groups[b].length-groups[a].length})}
  else names.sort((a,b)=>groups[b].length-groups[a].length);
  const spend=s=>withSpend&&S.d.mk?(s==="Total"?Object.values(S.d.mk.spend).reduce((a,b)=>a+(+b||0),0):+(S.d.mk.spend[s]||0)):null;
  if(withSpend&&S.d.mk)Object.entries(S.d.mk.spend).forEach(([s,v])=>{if(+v&&!groups[s]){groups[s]=[];names.push(s)}});
  const H=["Leads","Bad","Speed to lead (median)","Called within 5 min","Never called","Contact rate","Calls per lead","Voicemails per lead","Emails per lead","Texts per lead","Follow-ups per lead (C+M+E+T)","Estimates","Estimate rate","Booked","Booking rate","Lost","Lost rate","Still open","Booked revenue","Average booked job"];
  const HS=["Spend","Cost per lead","Cost per booking","ROI %","Marketing Spend %"];
  const td=(v,cl)=>`<td class="r${cl?" "+cl:""}">${v}</td>`;
  const tr=(name,ls,tot)=>{const a=agg(ls),L=a.leads;const sp=spend(name);
    let h=`<tr${tot?' class="mk-tot"':""}><td class="nw"><b>${e(name)}</b></td>${td(n0(L))}${td(n0(a.bad))}${td(mins(med(a.spd)))}${td(a.ph?pc(a.fast/a.ph):"NA")}${td(n0(a.never))}${td(pc(dv(a.talk,L)))}${td(n1(dv(a.calls,L)))}${td(n1(dv(a.vms,L)))}${td(n1(dv(a.emails,L)))}${td(n1(dv(a.texts,L)))}${td(n1(dv(a.fu,L)))}${td(n0(a.est))}${td(pc(dv(a.est,L)))}${td(n0(a.bk))}${td(pc(dv(a.bk,L)),"mk-b")}${td(n0(a.lost))}${td(pc(dv(a.lost,L)))}${td(n0(a.open))}${td(m2(a.rev))}${td(a.bk?m2(a.rev/a.bk):"NA")}`;
    if(withSpend){const roi=sp?(a.rev-sp)/sp:null;h+=`${td(m2(sp))}${td(L?m2(sp/L):"NA")}${td(a.bk?m2(sp/a.bk):"NA")}${td(pc(roi),roi==null?"":roi>=0?"mk-g":"mk-n")}${td(a.rev?pc(sp/a.rev):"NA")}`}
    return h+"</tr>"};
  return `<h2 class="mk-h">${e(title)}</h2><div class="tw mk-tw"><table class="mk-t"><thead><tr><th>${key==="src"?"Lead source":"Salesperson"}</th>${[...H,...(withSpend?HS:[])].map(x=>`<th class="r">${x}</th>`).join("")}</tr></thead>
   <tbody>${names.map(n=>tr(n,groups[n])).join("")}${tr("Total",list,true)}</tbody></table></div>`}

function css(){if(document.getElementById("sr-css"))return;const s=document.createElement("style");s.id="sr-css";s.textContent=`
#view .mk-t td,#view .mk-t th{padding:7px 9px;font-size:12.5px;border-bottom:1px solid var(--line);vertical-align:top}
#view .mk-t th{white-space:normal;min-width:64px;line-height:1.25}#view .mk-t th:first-child{min-width:150px}
#view .mk-t tr.mk-tot td{background:var(--panel2);font-weight:700;border-top:2px solid var(--line)}
.mk-b{font-weight:700}.mk-g{color:#1f8a4c}.mk-n{color:#c0392b}.mk-h{font-size:16px;margin:22px 0 6px}
.sr-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.sr-bar select,.sr-bar input{width:auto}
.sr-kpi{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:4px 0 6px}
.sr-kpi .card{padding:10px 12px}.sr-kpi .k{font-size:12px;color:var(--muted)}.sr-kpi .v{font-size:22px;font-weight:700;margin-top:2px}
@media print{.sr-bar{display:none!important}.mk-tw{overflow:visible!important}}`;document.head.appendChild(s)}

async function render(reload){const v=$("#view");if(!v)return;css();
  if(!isAdm()&&typeof window.can==="function"&&!window.can("ReportMarketing")){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>No access</h2><p class="mut">Your role does not include the Marketing reports. Ask an admin to add it in Settings → Roles &amp; Permissions.</p></div>`;return}
  const r=range();
  if(reload||!S.d||S.key!==r.from+"|"+r.to){v.innerHTML=ph("Marketing","Sales report")+'<p class="mut">Loading…</p>';
    try{await load()}catch(err){v.innerHTML=ph("Marketing","Sales report")+`<div class="banner bad">${e(typeof friendly==="function"?friendly(err):err.message)} <button class="btn sm" data-act="srreload">Try again</button></div>`;return}}
  if((location.hash||"").replace("#","").split("/")[0]!=="salesreport")return;
  const all=S.d.leads,people=[...new Set(all.map(l=>l.sp))].sort();
  if(S.sp&&!people.includes(S.sp))people.push(S.sp);
  const list=S.sp?all.filter(l=>l.sp===S.sp):all,a=agg(list),L=a.leads;
  const right=`<div class="sr-bar"><select data-chg="srper" aria-label="Dates">${PER.map(([k,l])=>`<option value="${k}" ${S.per===k?"selected":""}>${e(l)}</option>`).join("")}</select>
    ${S.per==="custom"?`<input type="date" data-chg="srfrom" value="${e(S.from||r.from)}" aria-label="From"><input type="date" data-chg="srto" value="${e(S.to||r.to)}" aria-label="To">`:""}
    <select data-chg="srsp" aria-label="Salesperson"><option value="">All salespeople</option>${people.map(p=>`<option ${p===S.sp?"selected":""}>${e(p)}</option>`).join("")}</select>
    <button class="btn sm" data-act="srcsv">Download CSV</button><button class="btn sm" data-act="srprint">Print</button></div>`;
  const kpi=(k,val)=>`<div class="card"><div class="k">${k}</div><div class="v">${val}</div></div>`;
  const spT=S.d.mk&&!S.sp?Object.values(S.d.mk.spend).reduce((x,y)=>x+(+y||0),0):null;
  v.innerHTML=ph("Marketing","Sales report"+(S.sp?": "+e(S.sp):""),right)+
   `<p class="mut sml" style="margin:-4px 0 10px">Leads created ${e(fmtD(r.from))}${r.from===r.to?"":" to "+e(fmtD(r.to))} (Pacific)${S.sp?", assigned to "+e(S.sp):", all salespeople"}.</p>
   <div class="sr-kpi">${kpi("Leads",n0(L))}${kpi("Speed to lead (median)",mins(med(a.spd)))}${kpi("Called within 5 min",a.ph?pc(a.fast/a.ph):"NA")}${kpi("Contact rate",pc(dv(a.talk,L)))}${kpi("Follow-ups per lead (C+M+E+T)",n1(dv(a.fu,L)))}${kpi("Calls / voicemails / emails / texts",n0(a.calls)+" / "+n0(a.vms)+" / "+n0(a.emails)+" / "+n0(a.texts))}${kpi("Estimate rate",pc(dv(a.est,L)))}${kpi("Booking rate",pc(dv(a.bk,L)))}${kpi("Booked revenue",m2(a.rev))}${spT!=null?kpi("ROI %",pc(spT?(a.rev-spT)/spT:null))+kpi("Marketing Spend %",a.rev?pc(spT/a.rev):"NA"):""}</div>`+
   table("By lead source"+(S.sp?" ("+S.sp+")":""),"src",list,!S.sp)+
   (S.sp?"":table("By salesperson","sp",all,false))+
   `<div class="card" style="margin-top:18px"><h2 class="mk-h" style="margin-top:0">How it's counted</h2><ul class="mk-ul" style="margin:0;padding-left:18px;font-size:13px;line-height:1.5">
    <li><b>Leads</b>: SmartMoving quotes created in these dates, under the same source names as the Marketing report (source fixes and Exclude included). The salesperson is the one the lead is assigned to. Eugene and Emmanuel share one seat, so they show together.</li>
    <li><b>Speed to lead</b>: time from the lead coming in to the first call to the customer's phone through RingCentral (the automatic call-out counts, since it connects a salesperson). If the customer called in and talked when the lead was made, it counts as instant. <b>Never called</b>: leads with a phone number and no call at all.</li>
    <li><b>Contact rate</b>: leads where we actually reached the customer: a call of a minute or more either way, or the customer texted back.</li>
    <li><b>Follow-ups (C+M+E+T)</b>: Calls, Messages (voicemails left), Emails and Texts to the customer, from the lead coming in until it was booked, lost or marked bad (60 days at most). Automatic texts and emails and texts that failed to send are left out. A voicemail is a call where the salesperson left a message, so it is counted inside calls too; the follow-up total is calls + emails + texts after the first call. Voicemails come from the call outcome picked in SmartMoving (up to Dec 8) or logged in the CRM.</li>
    <li><b>Estimate rate</b>: leads that got an estimate (quote sent or a job created). <b>Booking rate</b>: leads booked or completed, out of all leads.</li>
    <li><b>Booked revenue</b>: the final total of the booked leads (payments received once a job is done). ${S.sp?"Spend and ROI are left out when one salesperson is picked, since ad spend can't be split by person.":`<b>Spend</b>: the Marketing report's spend for these dates, by source${S.d.mk&&S.d.mk.note?" ("+e(S.d.mk.note)+")":""}. <b>ROI %</b> = (booked revenue − spend) ÷ spend; <b>Marketing Spend %</b> = spend ÷ booked revenue.`}</li></ul></div>`}

VIEWS.salesreport=async()=>{await render(false)};
Object.assign(CHG,{
  srper:el=>{S.per=el.value;try{localStorage.setItem("sr_per",S.per)}catch(_){}if(S.per==="custom"&&!S.from){const r=range();S.from=r.from;S.to=r.to}render(false)},
  srfrom:el=>{S.from=el.value;render(false)},
  srto:el=>{S.to=el.value;render(false)},
  srsp:el=>{S.sp=el.value;try{localStorage.setItem("sr_sp",S.sp)}catch(_){}render(false)}
});
Object.assign(ACT,{
  srreload:()=>render(true),
  srprint:()=>window.print(),
  srcsv:()=>{if(!S.d)return;const list=S.sp?S.d.leads.filter(l=>l.sp===S.sp):S.d.leads;
    const H=["Group","Name","Leads","Bad","Speed to lead median (min)","Called within 5 min %","Never called","Contact rate %","Calls per lead","Voicemails per lead","Emails per lead","Texts per lead","Follow-ups per lead (C+M+E+T)","Estimates","Estimate rate %","Booked","Booking rate %","Lost","Still open","Booked revenue","Spend","ROI %","Marketing Spend %"];
    const rows=[];const p=(a,b)=>b?(a/b*100).toFixed(1):"";
    const add=(g,key,ls,sp)=>{const G={};ls.forEach(l=>{(G[l[key]]=G[l[key]]||[]).push(l)});[...Object.keys(G),"Total"].forEach(n=>{const a=agg(n==="Total"?ls:G[n]),s=sp?(n==="Total"?Object.values(S.d.mk.spend).reduce((x,y)=>x+(+y||0),0):+(S.d.mk.spend[n]||0)):"";
      const m=med(a.spd);rows.push([g,n,a.leads,a.bad,m==null?"":m.toFixed(1),p(a.fast,a.ph),a.never,p(a.talk,a.leads),a.leads?(a.calls/a.leads).toFixed(1):"",a.leads?(a.vms/a.leads).toFixed(1):"",a.leads?(a.emails/a.leads).toFixed(1):"",a.leads?(a.texts/a.leads).toFixed(1):"",a.leads?(a.fu/a.leads).toFixed(1):"",a.est,p(a.est,a.leads),a.bk,p(a.bk,a.leads),a.lost,a.open,a.rev.toFixed(2),s===""?"":s.toFixed(2),s?((a.rev-s)/s*100).toFixed(1):"",s&&a.rev?(s/a.rev*100).toFixed(1):""])})};
    add("Lead source","src",list,!S.sp&&S.d.mk);if(!S.sp)add("Salesperson","sp",list,false);
    const csv=[H,...rows].map(a=>a.map(v=>{const s=String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(",")).join("\n");
    const x=document.createElement("a");x.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));x.download="Sales report "+S.d.r.from+" to "+S.d.r.to+".csv";x.click();setTimeout(()=>URL.revokeObjectURL(x.href),2000)}
});
if((location.hash||"").replace("#","").split("/")[0]==="salesreport"&&document.getElementById("view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
