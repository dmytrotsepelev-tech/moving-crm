/* Morning Briefing (#briefing) and Revenue Forecast (#forecast), Dec 26, 2026. Office logins only; the server checks it too.
   Briefing: today's and tomorrow's moves with crew and trucks, what needs a call, new leads, balances, weather (National Weather
   Service, by city only). Admins can have it emailed every morning; that is OFF until someone switches it on.
   Forecast: booked revenue by month against the same date last year, and how a month filled up. RPCs crm_briefing, crm_pacing. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),B={d:null},F={d:null,m:null},$0=n=>money0(num(n));
const office=()=>/^(admin|dispatcher|dispatch|office)$/i.test((BOOT&&BOOT.me&&BOOT.me.role)||"");
window.crmBriefLinks=()=>office()?`<button class="btn" data-act="bfgo" data-h="briefing">Morning Briefing</button> <button class="btn" data-act="bfgo" data-h="forecast">Revenue Forecast</button> `:"";
const pd0=s=>new Date(String(s).slice(0,10)+"T12:00:00"),fd=(s,o)=>pd0(s).toLocaleDateString("en-US",o);
const css=document.createElement("style");css.textContent=`
.bf{max-width:1452px;margin:0 auto;--s1:#257de0;--s2:#f47230}:root[data-ui="dark"] .bf{--s1:#338ced;--s2:#e76624}
.bf-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px;margin:14px 0}.bf-c{background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);padding:16px 18px;margin-bottom:14px;min-width:0}
.bf-k .bf-c{margin:0}.bf-c small{color:var(--muted);font-size:12.5px;display:block}.bf-k b{display:block;font-size:24px;font-weight:500;margin:3px 0}
.bf-g{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:14px;align-items:start}.bf-c h3{margin:0 0 8px;font-size:17px;font-weight:500}
.bf-r{display:flex;gap:12px;border-top:1px solid var(--line);padding:10px 0}.bf-r>div:first-child{flex:1;min-width:0;overflow-wrap:anywhere}.bf-r .r{text-align:right;flex:none}
.bf-n summary{display:flex;justify-content:space-between;gap:10px;cursor:pointer;padding:9px 0;border-top:1px solid var(--line);list-style:none}.bf-n summary::-webkit-details-marker{display:none}.bf-n summary b.hot{color:var(--bad)}.bf-n .in{padding:0 0 10px;font-size:13.5px}.bf-n .in div{padding:3px 0;overflow-wrap:anywhere}
.bf-w{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;text-align:center;font-size:13px}.bf-t{overflow-x:auto}.bf-t table{width:100%}.bf-t td,.bf-t th{white-space:nowrap}.bf-t tr.on td{background:var(--accent-soft)}
.bf-lg{display:flex;gap:16px;font-size:13px;margin-bottom:6px;flex-wrap:wrap}.bf-lg i{display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-right:6px}
.bf-ch{position:relative}.bf-ch svg{display:block;width:100%;height:auto}.bf-ch text{fill:var(--muted);font-size:12px}.bf-tip{position:absolute;pointer-events:none;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:0 6px 18px rgba(0,0,0,.16);padding:7px 10px;font-size:12.5px;white-space:nowrap;top:6px}
@media(max-width:980px){.bf-k{grid-template-columns:1fr 1fr}.bf-g{grid-template-columns:1fr}}@media(max-width:480px){.bf-k b{font-size:19px}.bf-w{grid-template-columns:1fr 1fr}}
@media print{#rail,.topbar,.ph .btn,.bf-noprint{display:none!important}.bf-g{grid-template-columns:1fr}}`;document.head.appendChild(css);
const here=r=>(location.hash||"").slice(1)===r,nav=()=>$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="home"));
const link=(id,t)=>`<a href="#" data-act="open" data-id="${E(id)}">${E(t)}</a>`;

/* ---------- briefing ---------- */
VIEWS.briefing=async()=>{
  const v=$("#view"),btn=`<button class="btn" data-act="bfprint">Print</button> ${BOOT.me.role==="admin"?'<button class="btn" data-act="bfmail">Email settings</button>':""}`;
  nav();if(!B.d)v.innerHTML=ph("Home","Morning Briefing",btn)+'<p class="mut" style="padding:20px">Loading…</p>';
  const d=B.d=await restCall("crm_briefing",{action:"get",p:{}},true);if(!here("briefing"))return;
  const td=d.jobs.filter(j=>j.sd===d.today),tm=d.jobs.filter(j=>j.sd!==d.today),sum=L=>L.reduce((s,x)=>s+num(x.amt),0);
  const tt=n=>{if(n==null||n==="")return "";let h=Math.floor(+n),m=Math.round((+n-h)*60);return ((h+11)%12+1)+(m?":"+String(m).padStart(2,"0"):"")+(h%24<12?" AM":" PM")};
  const job=j=>{const due=num(j.amt)-num(j.paid);return `<div class="bf-r"><div><b>${link(j.id,"#"+j.q+" "+(j.cust||""))}</b><small>${E([j.win||tt(j.start),j.svc,j.size].filter(Boolean).join(" · "))}</small>${E([j.from,j.to].filter(Boolean).join(" to "))}
     <small>${j.crew?"Crew: "+E(j.crew):'<span style="color:var(--bad)">No crew assigned</span>'}${j.trucks?" · "+E(j.trucks):""}</small></div><div class="r">${$0(j.amt)}<small>${due>1?$0(due)+" due":"Paid"}</small></div></div>`};
  const jobs=(t,L)=>`<div class="bf-c"><h3>${t} <span class="mut" style="font-size:13px">${L.length} job${L.length===1?"":"s"}, ${$0(sum(L))}</span></h3>${L.map(job).join("")||'<p class="mut" style="margin:0">No moves.</p>'}</div>`;
  const row=(t,L,f,cold)=>{L=L||[];return `<details class="bf-n"><summary><span>${t}</span><b class="${L.length&&!cold?"hot":""}">${L.length}</b></summary><div class="in">${L.slice(0,40).map(x=>`<div>${f(x)}</div>`).join("")||'<div class="mut">Nothing here.</div>'}${L.length>40?`<div class="mut">and ${L.length-40} more</div>`:""}</div></details>`};
  const c=(x,t)=>link(x.id,"#"+(x.q||x.quote||"")+" "+(x.cust||""))+(t?" "+E(t):""),dd=s=>s?fd(s,{month:"short",day:"numeric"}):"";
  v.innerHTML=ph("Home","Morning Briefing",btn)+`<div class="bf"><p class="mut" style="margin:0">${fd(d.today,{weekday:"long",month:"long",day:"numeric",year:"numeric"})}</p>
   <div class="bf-k"><div class="bf-c"><small>Today</small><b>${td.length} job${td.length===1?"":"s"}</b><small>${$0(sum(td))}</small></div><div class="bf-c"><small>Tomorrow</small><b>${tm.length} job${tm.length===1?"":"s"}</b><small>${$0(sum(tm))}</small></div>
    <div class="bf-c"><small>This week</small><b>${$0(d.week.amt)}</b><small>${d.week.n} jobs, ${dd(d.week.from)} to ${dd(d.week.to)}</small></div><div class="bf-c"><small>Booked yesterday</small><b>${$0(d.booked_y.amt)}</b><small>${d.booked_y.n} job${d.booked_y.n===1?"":"s"}</small></div></div>
   <div class="bf-g"><div>${jobs("Today",td)}${jobs("Tomorrow",tm)}</div><div>
    <div class="bf-c" id="bf_wx"><h3>Weather</h3><p class="mut" style="margin:0">Loading…</p></div>
    <div class="bf-c"><h3>Needs attention</h3><div id="bf_la"></div><div id="bf_na"></div><div id="bf_dr"></div><div id="bf_gc"></div><div id="bf_ft"></div>${row("Customers not confirmed (today, tomorrow)",d.cust_unconf,x=>c(x,dd(x.sd)))}${row("No crew assigned (7 days)",d.no_crew,x=>c(x,dd(x.sd)))}${row("Crew not confirmed",d.crew_unconf,x=>E(x.name)+" "+dd(x.day))}
     ${row("Dispatch not published",d.unpublished,x=>`${fd(x.day,{weekday:"short",month:"short",day:"numeric"})}: ${x.n} job${x.n===1?"":"s"}`)}${row("Follow-ups due today",d.due_today,x=>c(x,[x.title,x.who].filter(Boolean).join(", ")))}${row("Overdue follow-ups",d.followups,x=>c(x,x.title))}
     ${row("Balance due (60 days)",d.balance,x=>c(x,$0(x.amt)))}${row("Booked, no deposit (14 days)",d.no_deposit,x=>c(x,dd(x.sd)))}${row("Holds running out",d.holds,x=>c(x,dd(x.sd)))}<div id="bf_hl"></div><div id="bf_cc"></div></div>
    <div class="bf-c"><h3>New leads since yesterday <span class="mut" style="font-size:13px">${d.new_leads.length}</span></h3>${d.new_leads.slice(0,15).map(x=>`<div class="bf-r"><div>${c(x)}<small>${E([x.src,x.sd?"moving "+dd(x.sd):"",x.rep].filter(Boolean).join(" · "))}</small></div></div>`).join("")||'<p class="mut" style="margin:0">None.</p>'}</div>
   </div></div></div>`;
  weather();
  /* admins: background checks that are overdue, due in 30 days or flagged (crewchecks.js) */
  /* customers who wrote and got no answer (noanswer.js), open jobs that fill the way back of a booked long move (filltruck.js) */
  if(window.crmNoAnswer)window.crmNoAnswer().then(L=>{const b=$("#bf_na");if(b)b.innerHTML=row("Customers waiting for an answer",L,x=>(x.opp_id?link(x.opp_id,(x.quote?"#"+x.quote+" ":"")+(x.name||x.phone)):E(x.name||x.phone))+" "+E(String(x.text||"Voicemail").slice(0,90)))+(L.length?'<div class="sml"><a href="#noanswer">Open the list</a></div>':"")}).catch(()=>{});
  /* typed in this browser more than an hour ago and never sent (drafts.js) */
  if(window.crmDrafts){const L=window.crmDrafts().filter(x=>(x.k==="text"||x.k==="email")&&Date.now()-x.at>36e5),b=$("#bf_dr");if(b)b.innerHTML=row("Your unsent messages",L,x=>link(x.id,(x.q?"#"+x.q+" ":"")+(x.n||"Open the job"))+" "+E(x.t.slice(0,90)))+(L.length?'<div class="sml"><a href="#drafts">Open the list</a></div>':"")}
  if(window.crmQuietQuotes)window.crmQuietQuotes().then(L=>{const b=$("#bf_gc");if(b)b.innerHTML=row("Quotes with no contact for 4 days",L,x=>`${link(x.id,"#"+x.q+" "+(x.name||""))} ${$0(x.est)}${x.sd?", moves "+dd(x.sd):""}`)+(L.length?`<div class="sml">${$0(sum(L.map(x=>({amt:x.est}))))} in all. <a href="#cold">Open the list</a></div>`:"")}).catch(()=>{});
  if(window.crmFillTruck)window.crmFillTruck().then(L=>{const b=$("#bf_ft");if(b)b.innerHTML=row("Open jobs that fit a booked long move",L,x=>`${link(x.b.id,"#"+x.b.quote_number+" "+(x.b.customer_name||""))} ${dd(x.b.service_date)}, ${x.k==="back"?"the other way from":"the same way as"} ${link(x.a.id,"#"+x.a.quote_number)} ${dd(x.a.service_date)}`)+(L.length?'<div class="sml"><a href="#filltruck">Open the list</a></div>':"")}).catch(()=>{});
  if(window.crmLeadIssues)window.crmLeadIssues().then(L=>{const b=$("#bf_la");if(b&&L.length)b.innerHTML=row("Leads stopped coming in",L,x=>E(x.t))}).catch(()=>{});
  if(window.crmHealthIssues)window.crmHealthIssues().then(L=>{const b=$("#bf_hl");if(b&&L.length)b.innerHTML=row("CRM problems",L,x=>`<a href="#health">${E(x.t)}</a>`)}).catch(()=>{});
  if(window.crmCrewChecksDue)window.crmCrewChecksDue().then(L=>{const b=$("#bf_cc");if(b&&BOOT.me.role==="admin")b.innerHTML=row("Crew background checks",L,x=>`<a href="#crewchecks">${E(x.name)}</a> ${E(x.s[1])}${x.n?" "+dd(x.n):""}`)}).catch(()=>{});
};
let WX=null;
async function weather(){
  if(!WX||Date.now()-WX.at>36e5){const L=await Promise.all([["San Diego","32.7157,-117.1611"],["San Jose","37.3382,-121.8863"]].map(async([n,p])=>{try{
      const a=await (await fetch("https://api.weather.gov/points/"+p)).json(),f=await (await fetch(a.properties.forecast)).json();return {n,p:f.properties.periods.slice(0,4)}}catch(_){return null}}));
    if(L.some(Boolean))WX={at:Date.now(),L:L.filter(Boolean)}}
  const b=$("#bf_wx");if(!b)return;
  b.innerHTML=`<h3>Weather</h3>${WX?WX.L.map(x=>`<div style="margin:6px 0 4px"><b>${x.n}</b></div><div class="bf-w">${x.p.map(p=>{const r=p.probabilityOfPrecipitation&&p.probabilityOfPrecipitation.value;return `<div><small>${E(p.name)}</small><b>${E(p.temperature)}°</b><small>${E(p.shortForecast)}${r?`, ${r}% rain`:""}</small></div>`}).join("")}</div>`).join(""):'<p class="mut" style="margin:0">The forecast is not available right now.</p>'}`;
}
function mailForm(){const s=(B.d&&B.d.settings)||{on:false,time:"06:00",to:[]},me=(B.d&&B.d.me_email)||"";
  modal(`<h2>Briefing by email</h2><p class="mut">One email a day with today's and tomorrow's moves and what needs attention. It goes only to the addresses below, never to customers.</p>
   <label class="chk"><input type="checkbox" id="bf_on" ${s.on?"checked":""}> Send it every morning</label>
   <div class="grid" style="margin-top:10px"><label>Time (Pacific)<input type="time" id="bf_time" step="900" value="${E(s.time||"06:00")}"></label><label class="w2">Send to (separate with commas)<input id="bf_to" value="${E((s.to&&s.to.length?s.to:[me]).join(", "))}"></label></div>
   ${s.last?`<p class="mut sml">Last sent ${E(s.last)}: ${E(s.result||"")}</p>`:""}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap"><button class="btn" data-act="bfsendme">Send me one now</button><span style="flex:1"></span><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="bfsave">Save</button></div>`)}
/* ---------- forecast ---------- */
VIEWS.forecast=async()=>{
  const v=$("#view");nav();if(!F.d)v.innerHTML=ph("Home","Revenue Forecast","")+'<p class="mut" style="padding:20px">Loading…</p>';
  const d=F.d=await restCall("crm_pacing",{p:F.m?{month:F.m}:{}},true);if(!here("forecast"))return;drawF(d)};
const mn=(m,l)=>fd(m,{month:l?"long":"short",year:"numeric"});
/* what is booked now plus what last year still added to the same month after today's date */
const exp=x=>x.past?num(x.amt):num(x.ly_end_n)>=5?num(x.amt)+Math.max(0,num(x.ly_end)-num(x.ly_amt)):null;
function pace(x){const base=x.past?num(x.ly_end):num(x.ly_amt);if(base<=0)return '<span class="mut">--</span>';const p=Math.round((num(x.amt)/base-1)*100);return `<span style="color:var(--${p<0?"bad":"link"})">${p<0?"▼":"▲"} ${Math.abs(p)}%</span>`}
function drawF(d){
  const now=d.months.find(x=>x.m.slice(0,7)===d.today.slice(0,7)),i=d.months.indexOf(now),nx=d.months[i+1],y=d.years.find(x=>String(x.y)===d.today.slice(0,4))||{},ly=d.years.find(x=>String(x.y)===String(d.today.slice(0,4)-1))||{};
  const k=(t,b,s)=>`<div class="bf-c"><small>${t}</small><b>${b}</b><small>${s}</small></div>`;
  $("#view").innerHTML=ph("Home","Revenue Forecast",'<button class="btn" data-act="bfprint">Print</button>')+`<div class="bf"><div class="bf-k">
    ${k(mn(now.m,1)+", booked",$0(now.amt),`${now.n} moves. Last year at this date ${$0(now.ly_amt)}`)}${k(mn(nx.m,1)+", booked",$0(nx.amt),`${nx.n} moves. Last year at this date ${$0(nx.ly_amt)}`)}
    ${k(mn(nx.m,1)+", expected",exp(nx)==null?"--":$0(exp(nx)),"If the rest fills in as it did last year")}${k("Year to date",$0(y.amt_td),`Last year at this date ${$0(ly.amt_td)}`)}</div>
   <div class="bf-c"><h3>By month</h3><div class="bf-t"><table class="tight"><thead><tr><th>Month</th><th class="r">Moves booked</th><th class="r">Booked now</th><th class="r">Same date last year</th><th class="r">Pace</th><th class="r">Last year, final</th><th class="r">Expected</th></tr></thead><tbody>
    ${d.months.map(x=>`<tr class="row${x.m===d.sel?" on":""}" data-act="bfmonth" data-m="${E(x.m)}"><td>${mn(x.m)}</td><td class="r">${x.n}</td><td class="r">${$0(x.amt)}</td><td class="r">${x.past?"--":$0(x.ly_amt)}</td><td class="r">${pace(x)}</td><td class="r">${$0(x.ly_end)}</td><td class="r">${exp(x)==null?"--":$0(exp(x))}</td></tr>`).join("")}</tbody></table></div>
    <p class="mut sml" style="margin:8px 0 0">Expected is what is booked now plus what last year still added to that month after this date. It is an estimate, not a promise. Pick a month to see how it filled up.</p></div>
   <div class="bf-c"><h3>How ${mn(d.sel,1)} is filling up</h3><div class="bf-lg"><span><i style="background:var(--s1)"></i>This year</span><span><i style="background:var(--s2)"></i>Last year</span></div><div class="bf-ch" id="bf_ch">${chart(d)}</div></div>
   <div class="bf-c"><h3>By year</h3><div class="bf-t"><table class="tight"><thead><tr><th>Year</th><th class="r">Moves</th><th class="r">Total</th><th class="r">Moves by ${fd(d.today,{month:"short",day:"numeric"})}</th><th class="r">Total by ${fd(d.today,{month:"short",day:"numeric"})}</th></tr></thead><tbody>${[...d.years].reverse().map(x=>`<tr><td>${x.y}</td><td class="r">${x.n}</td><td class="r">${$0(x.amt)}</td><td class="r">${x.n_td}</td><td class="r">${$0(x.amt_td)}</td></tr>`).join("")}</tbody></table></div></div></div>`;
  hover(d)}
const W=900,H=280,L0=58,R0=70,T0=12,B0=30;
function geo(d){const C=d.curve,a=C[0].d,b=C[C.length-1].d,mx=Math.max(1000,...C.map(c=>Math.max(num(c.ty),num(c.ly)))),st=[1e3,2e3,5e3,1e4,2e4,25e3,5e4,1e5,2e5,5e5].find(s=>mx/s<=5)||1e6,top=Math.ceil(mx/st)*st;
  return {st,top,x:n=>L0+(n-a)/(b-a)*(W-L0-R0),y:n=>H-B0-n/top*(H-T0-B0)}}
const cday=(d,n)=>{const t=pd0(d.sel);t.setDate(t.getDate()+n);return t.toLocaleDateString("en-US",{month:"short",day:"numeric"})};
function chart(d){const g=geo(d),C=d.curve,line=k=>C.filter(c=>c[k]!=null).map((c,i)=>(i?"L":"M")+g.x(c.d).toFixed(1)+" "+g.y(num(c[k])).toFixed(1)).join(""),end=k=>{const c=[...C].reverse().find(c=>c[k]!=null);return c?{x:g.x(c.d),y:g.y(num(c[k])),v:num(c[k])}:null},a=end("ty"),b=end("ly");
  let grid="";for(let t=0;t<=g.top;t+=g.st)grid+=`<line x1="${L0}" x2="${W-R0}" y1="${g.y(t)}" y2="${g.y(t)}" stroke="var(--line)"/><text x="${L0-8}" y="${g.y(t)+4}" text-anchor="end">$${t>=1e3?t/1e3+"K":t}</text>`;
  const near=a&&b&&Math.abs(a.y-b.y)<14&&Math.abs(a.x-b.x)<70,dot=(e,s,dy)=>e?`<circle cx="${e.x}" cy="${e.y}" r="4.5" fill="var(${s})" stroke="var(--panel)" stroke-width="2"/><text x="${e.x+9}" y="${e.y+4+dy}" style="fill:var(--text)">${$0(e.v)}</text>`:"";
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Booked revenue for ${mn(d.sel,1)} by booking date, this year and last year">${grid}${[-60,-45,-30,-15,0,15].map(n=>`<text x="${g.x(n)}" y="${H-8}" text-anchor="middle">${cday(d,n)}</text>`).join("")}
   <path d="${line("ly")}" fill="none" stroke="var(--s2)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="${line("ty")}" fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>${dot(b,"--s2",near?(b.y<=a.y?-8:8):0)}${dot(a,"--s1",near?(a.y<b.y?-8:8):0)}<line id="bf_x" y1="${T0}" y2="${H-B0}" stroke="var(--muted)" visibility="hidden"/></svg><div class="bf-tip" id="bf_tip" hidden></div>`}
function hover(d){const box=$("#bf_ch"),g=geo(d);if(!box)return;const tip=$("#bf_tip"),ln=$("#bf_x");
  const move=e=>{const r=box.getBoundingClientRect(),px=(e.clientX-r.left)/r.width*W;let c=d.curve[0];d.curve.forEach(q=>{if(Math.abs(g.x(q.d)-px)<Math.abs(g.x(c.d)-px))c=q});const x=g.x(c.d);ln.setAttribute("x1",x);ln.setAttribute("x2",x);ln.setAttribute("visibility","visible");
    tip.hidden=false;tip.innerHTML=`<b>Booked by ${cday(d,c.d)}</b><br>This year: ${c.ty==null?"not yet":$0(c.ty)}<br>Last year: ${$0(c.ly)}`;const l=x/W*r.width;tip.style.left=(l>r.width/2?l-tip.offsetWidth-12:l+12)+"px"};
  box.addEventListener("pointermove",move);box.addEventListener("pointerdown",move);box.addEventListener("pointerleave",()=>{tip.hidden=true;ln.setAttribute("visibility","hidden")})}
Object.assign(ACT,{
  bfgo:el=>go(el.dataset.h), bfprint:()=>window.print(), bfmail:()=>mailForm(),
  bfmonth:async el=>{F.m=el.dataset.m;try{F.d=await restCall("crm_pacing",{p:{month:F.m}},true);if(here("forecast"))drawF(F.d)}catch(e){fail(e)}},
  bfsave:async el=>{el.disabled=true;try{const s=await restCall("crm_briefing",{action:"save",p:{on:$("#bf_on").checked,time:$("#bf_time").value.slice(0,5),to:$("#bf_to").value.split(/[,;\s]+/).filter(Boolean)}},true);if(B.d)B.d.settings=s;closeModal();toast(s.on?"The briefing will be emailed every morning":"Saved. The email is off")}catch(e){el.disabled=false;fail(e)}},
  bfsendme:async el=>{el.disabled=true;try{const r=await restCall("crm_briefing",{action:"send_me",p:{}},true);toast("Sent to "+r.to)}catch(e){fail(e)}el.disabled=false}
});
})();
