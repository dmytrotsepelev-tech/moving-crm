/* System check (Dec 26, 2026): #health, admins only. Opened from Settings, Company Audit Activity.
   One page that says in plain words whether the parts that run by themselves are working: data coming in, card payments,
   scheduled work, and errors people met on a page. Reads crm_health, changes nothing.
   The Morning Briefing shows a line when something needs a look (window.crmHealthIssues). */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof VIEWS==="undefined")return;
const E=s=>esc(s==null?"":String(s)),adm=()=>!!(BOOT&&BOOT.me&&BOOT.me.role==="admin"),here=()=>(location.hash||"").slice(1)==="health";
let D=null;
/* id: [name, what it means when it is quiet] */
const SRC={smartmoving:["Jobs copied from Smart Moving","New and changed jobs are not being copied."],smhistory:["Message and billing history from Smart Moving","Only a signed-in Smart Moving page can copy it, and that page is closed. Messages and bills made there since then are missing here."],comms:["Calls and texts from RingCentral","New calls and texts are not showing on jobs."],
  mail:["Office mailbox","New customer emails are not showing on jobs."],gps:["Truck positions from Motive","The map and arrival times are out of date."],
  marketing:["Ad costs and results","The marketing report is out of date."],backup:["Job record backup","Call recordings and GPS maps are not being saved."]};
const when=t=>new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const late=(s,now)=>!s.at||Date.parse(now)-Date.parse(s.at)>s.max_h*36e5;
/* scheduled work that failed once and has worked since is not a problem any more */
const broken=j=>!j.last_ok||Date.parse(j.last_bad)>Date.parse(j.last_ok);
const issues=d=>[...d.pay_stuck.map(p=>({t:`Card payment on #${p.q} ${p.n||""} could not be checked`,id:p.id})),
  ...d.sources.filter(s=>late(s,d.now)).map(s=>({t:SRC[s.id][0]+" stopped"})),
  ...d.jobs.filter(broken).map(j=>({t:`Scheduled work "${j.name}" is failing`}))];
const KIND={date:"Move date",paid:"Paid",status:"Status"},val=(k,v)=>k==="date"?v?sdate(v):"None":k==="paid"?money(v):E(String(v||"").replace("_"," ").replace(/^./,c=>c.toUpperCase()));
const read=()=>restCall("crm_health",{},true);
window.crmHealthIssues=async()=>adm()?issues(await read()):[];
const dot=ok=>`<span class="hl-d ${ok?"ok":"bad"}">${ok?"Working":"Needs a look"}</span>`;
function draw(){if(!here())return;const d=D,I=issues(d);
  const errs=d.errors.map(e=>`<tr><td class="nw">${when(e.last)}</td><td>${E(e.msg)}${e.n>1?`<small>${e.n} times</small>`:""}</td><td>${E([e.page==="server"?"Server":e.page,e.screen].filter(Boolean).join(" "))}</td><td>${E(e.who)}</td></tr>`).join("");
  $("#view").innerHTML=ph("Settings","System Check",'<button class="btn" data-act="hlre">Check again</button>')+`<div class="cl ca">
   <div class="cl-card"><h3>${I.length?`${I.length} thing${I.length===1?" needs":"s need"} a look`:"Everything is working"}</h3>${I.map(x=>`<p style="margin:6px 0 0">${x.id?`<a href="#" data-act="open" data-id="${E(x.id)}">${E(x.t)}</a>`:E(x.t)}</p>`).join("")||`<p class="mut" style="margin:0">Checked ${when(d.now)}.</p>`}</div>
   <div class="cl-card"><h3>Data coming in</h3><div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>What</th><th>Last update</th><th>State</th></tr></thead><tbody>
    ${d.sources.map(s=>{const bad=late(s,d.now);return `<tr><td>${SRC[s.id][0]}${bad?`<small>${SRC[s.id][1]}</small>`:""}</td><td class="nw">${s.at?when(s.at):"Never"}</td><td>${dot(!bad)}</td></tr>`}).join("")}
    <tr><td>Card payments from Stripe${d.pay_stuck.length?"<small>Look the customer up in Stripe before asking for the money again.</small>":""}</td><td class="nw">Every minute</td><td>${dot(!d.pay_stuck.length)}</td></tr>
    <tr><td>Scheduled work${d.jobs.map(j=>`<small>${E(j.name)}: failed ${j.failed} of ${j.runs} times in 24 hours${broken(j)?"":", working again"}</small>`).join("")}</td><td class="nw">All day</td><td>${dot(!d.jobs.some(broken))}</td></tr></tbody></table></div></div>
   <div class="cl-card"><h3>Different in Smart Moving <span class="mut" style="font-size:14px">${d.differs.length||""}</span></h3>${d.differs.length?`<p class="mut" style="margin:0 0 10px">The same job says one thing here and another in Smart Moving. Nothing is changed by itself. Open the job and correct the side that is wrong.</p><div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Job</th><th>What</th><th>Here</th><th>Smart Moving</th></tr></thead><tbody>${d.differs.map(x=>`<tr><td><a href="#" data-act="open" data-id="${E(x.id)}">#${E(x.q)} ${E(x.n)}</a><small>${x.sd?"Moves "+sdate(x.sd):""}</small></td><td>${KIND[x.k]}</td><td class="nw">${val(x.k,x.crm)}</td><td class="nw">${val(x.k,x.sm)}</td></tr>`).join("")}</tbody></table></div>`:'<p class="mut" style="margin:0">None.</p>'}</div>
   <div class="cl-card"><h3>Errors people met in the last 7 days</h3>${errs?`<div style="overflow-x:auto"><table class="tight" style="width:100%"><thead><tr><th>Last time</th><th>Message</th><th>Where</th><th>Who</th></tr></thead><tbody>${errs}</tbody></table></div>`:'<p class="mut" style="margin:0">None.</p>'}</div></div>`}
VIEWS.health=async()=>{if(!BOOT)await reboot();$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="settings"));
  if(!adm()){$("#view").innerHTML=ph("Settings","System Check")+'<p class="mut">Only an admin can see this page.</p>';return}
  if(!D)$("#view").innerHTML=ph("Settings","System Check")+'<p class="mut">Checking…</p>';D=await read();D.differs=D.differs||[];draw()};
Object.assign(ACT,{hlopen:()=>go("health"),hlre:async el=>{el.disabled=true;try{D=await read();D.differs=D.differs||[]}catch(e){fail(e)}draw()}});
const css=document.createElement("style");css.textContent=`.hl-d{white-space:nowrap;font-weight:500}.hl-d.ok{color:var(--teal)}.hl-d.bad{color:var(--bad)}#view .cl-card td small{display:block;color:var(--muted);font-size:12.5px}`;document.head.appendChild(css);
})();
