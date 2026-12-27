/* Marketing tab, laid out like Daniel's "Marketing report <Month> 2026" Google Sheets (owner: thread claude/project-thread-en06du).
   Data: RPC crm_marketing(p) (supabase/migrations/20261212240000_crm_marketing.sql) gives leads created, jobs moved and incoming
   calls for the month; month settings live in crm_settings:
     mkt:config   {map:{SM source: report source}, sources:[row order], lines:{last 4 of company line: visibility channel}, channels:[...]}
     mkt:YYYY-MM  {he_share, lines:[[date, description, amount, assign to, note]], overrides:{quote: SM source}, vis:{channel:[views, clicks, note]},
                   notes:[...], thoughts:[...], srcnotes:{source: note}}
   October and November 2026 were copied from the sheets. Edits are saved with the CRM's setting_save action (admins).
   Reports show counts and money only, never customer names, addresses or phone numbers. */
(()=>{
"use strict";
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;
IC.mkt="M3 10v4h3l6 4V6L6 10H3zM16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13";
if(!NAV.some(n=>n[0]==="marketing")){const i=NAV.findIndex(n=>n[0]==="insights");NAV.splice(i<0?NAV.length-1:i,0,["marketing","Marketing","mkt"]);
  const r=document.getElementById("rail");if(r&&!r.querySelector('[data-r="marketing"]')){const a=document.createElement("a");a.href="#marketing";a.dataset.r="marketing";a.innerHTML=ic("mkt")+"<span>Marketing</span>";const b=r.querySelector('[data-r="insights"]');r.insertBefore(a,b||null);if(typeof window.cxFolderRail==="function")window.cxFolderRail()}}

const ASSIGN_SPECIAL=["Quote Runner + Home Expert","Spread by spend","Split evenly","Exclude"];
const DEF_SOURCES=["Quote Runner","Facebook / Instagram ads","Home Expert","Website","Business card + Craigslist","Repeat customers and other","Postcards","Google Maps","Billy.com","Network Moving Leads"];
const VIS_LEADS={"Facebook / Instagram ads":"Facebook / Instagram ads","Google Maps (5 profiles)":"Google Maps","Website":"Website","Postcards":"Postcards","Business card + Craigslist":"Business card + Craigslist"};
const M={ym:null,basis:localStorage.getItem("mkt_basis")||"pay",view:localStorage.getItem("mkt_view")||"move",d:null,busy:false};
/* three ways to count the jobs and revenue columns; leads, spend and visibility stay the same */
const VIEWS3=[["paid","Money received (P&L)"],["booked","Booked date"],["move","Move date (your sheet)"]];
/* Period: the whole month (pick a month), or yesterday / today / last 7 days / month to date (Pacific time) */
const PERIODS=[["yday","Yesterday"],["today","Today"],["7d","Last 7 days"],["mtd","Month to date"],["month","Whole month"]];
M.per=(()=>{try{return localStorage.getItem("mkt_per")||"month"}catch(_){return "month"}})();
const iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const fmtD=s=>{const[y,m,d]=s.split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("en-US",{month:"short",day:"numeric"})};
function prange(per){const t=pt();let a=new Date(t),b=new Date(t);
  if(per==="yday"){a.setDate(a.getDate()-1);b=new Date(a)}else if(per==="7d")a.setDate(a.getDate()-6);else if(per==="mtd")a=new Date(t.getFullYear(),t.getMonth(),1);
  const from=iso(a),to=iso(b),days=Math.round((new Date(to)-new Date(from))/864e5)+1;
  return{from,to,days,last:days,cur:true,per,label:from===to?fmtD(from):fmtD(from)+" to "+fmtD(to)}}
const rng=()=>M.per==="custom"&&M.cr?M.cr:M.per&&M.per!=="month"?prange(M.per):range(M.ym);
const perName=()=>(PERIODS.find(x=>x[0]===M.per)||[,""])[1];
const vw=()=>VIEWS3.some(v=>v[0]===M.view)?M.view:"move";
const jobsHead=mm=>({paid:"Jobs paid in ",booked:"Jobs booked in ",move:"Jobs moved in "})[vw()]+mm;
const revHead=()=>vw()==="paid"?"Money received":"Actual Revenue";
const e=s=>esc(s==null?"":String(s));
const pt=()=>{const s=new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles"});return new Date(s)};
const ymOf=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");
const mName=ym=>{const[y,m]=ym.split("-");return new Date(+y,+m-1,1).toLocaleDateString("en-US",{month:"long",year:"numeric"})};
const mShort=ym=>{const[y,m]=ym.split("-");return new Date(+y,+m-1,1).toLocaleDateString("en-US",{month:"long"})};
const m2=n=>n==null||!isFinite(n)?"NA":(n<0?"-$":"$")+Math.abs(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const pc=n=>n==null||!isFinite(n)?"NA":(n*100).toFixed(1)+"%";
const n0=n=>(+n||0).toLocaleString("en-US");
const dv=(a,b)=>b?a/b:null;
const r2=n=>Math.round((+n||0)*100)/100;
const isAdm=()=>typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin";
const cfgAll=()=>(M.d&&M.d.cfg)||{};
const conf=()=>Object.assign({map:{},sources:DEF_SOURCES,lines:{},channels:[]},cfgAll()["mkt:config"]||{});
const mcfg=ym=>cfgAll()["mkt:"+(ym||M.ym)]||null;
const range=ym=>{const[y,m]=ym.split("-").map(Number);const last=new Date(y,m,0).getDate();const t=pt();const cur=ymOf(t)===ym;
  return{from:ym+"-01",to:ym+"-"+String(cur?t.getDate():last).padStart(2,"0"),last,cur,days:cur?t.getDate():last}};

const getDaily=async r=>{try{const x=await restCall("crm_mkt_daily_get",{p_from:r.from,p_to:r.to},true);return Array.isArray(x)?x:[]}catch(_){return []}};
async function load(){const r=rng();const[d,dl]=await Promise.all([restCall("crm_marketing",{p:{from:r.from,to:r.to}},true),getDaily(r),window.crmSpendReady&&window.crmSpendReady()]);M.d=d;M.d.daily=dl}
/* Daily numbers pulled every morning (crm_mkt_daily): which pull feeds which Visibility row */
const KIND_OF=ch=>/facebook.*ads|instagram ads/i.test(ch)?"fb":/instagram organic/i.test(ch)?"ig":/google maps/i.test(ch)?"gbp":/^website/i.test(ch)?"ga4":/seo|google search/i.test(ch)?"gsc":/google ads/i.test(ch)?"gads":null;
const dailyOf=(d,ch)=>{const k=KIND_OF(ch);return k?(d.daily||[]).find(x=>x.kind===k)||null:null};
/* per channel: impressions, clicks, calls, unique callers for the loaded range */
function visData(d,vis){const C=conf();const chans=(C.channels&&C.channels.length?C.channels:Object.keys(vis||{}));const by={};chans.forEach(ch=>by[ch]={n:0,u:new Set()});
  (d.calls||[]).forEach(([l4,h,n])=>{const ch=C.lines[l4];if(!ch||!by[ch]||!n)return;by[ch].n+=n;if(h)by[ch].u.add(h)});
  const out={};chans.forEach(ch=>{const v=(vis||{})[ch]||[],a=dailyOf(d,ch);out[ch]={imp:v[0]!=null?+v[0]:a&&a.impressions!=null?+a.impressions:null,clk:v[1]!=null?+v[1]:a&&a.clicks!=null?+a.clicks:null,auto:v[0]==null&&!!a,calls:by[ch].n,uniq:by[ch].u.size,note:v[2]||""}});return out}
const SRC_CH=s=>{const C=conf();const chans=(C.channels&&C.channels.length?C.channels:[]);return chans.filter(ch=>VIS_LEADS[ch]===s||ch===s||(s==="Website"&&/seo|google search/i.test(ch)))};

/* every quote's source fix, from every month's settings (a job can move in a later month than its lead) */
function overrides(){const o={};Object.entries(cfgAll()).forEach(([k,v])=>{if(/^mkt:\d{4}-\d{2}$/.test(k)&&v&&v.overrides)Object.assign(o,v.overrides)});return o}
function repSrc(q,sm){const C=conf(),ov=overrides();const s=ov[String(q)]||sm;const m=C.map[s];return m===undefined?s:m}
const excluded=s=>/^exclude/i.test(s||"");

function compute(){
  const C=conf(),d=M.d,mc=mcfg()||{},src=[...(C.sources||DEF_SOURCES)];const R={};
  const row=s=>{if(!R[s]){R[s]={s,leads:0,est:0,booked:0,comp:0,lost:0,canc:0,bad:0,open:0,jobs:0,rev:0,direct:0,shared:0,reasons:{},noreason:0};if(!src.includes(s))src.push(s)}return R[s]};
  src.forEach(row);
  (d.leads||[]).forEach(([q,sm,st,est,reason])=>{const s=repSrc(q,sm);if(excluded(s))return;const r=row(s);r.leads++;if(est)r.est++;
    if([4,10,11].includes(st))r.booked++;if([10,11].includes(st))r.comp++;if(st===30)r.lost++;if(st===20)r.canc++;if(st===50)r.bad++;if([0,1,2,3].includes(st)||st==null)r.open++;
    if(st===30||st===50){if(reason)r.reasons[reason]=(r.reasons[reason]||0)+1;else r.noreason++}});
  if(vw()==="paid"){const seen={};
    (d.paid||[]).forEach(([q,sm,st,amt])=>{const s=repSrc(q,sm);if(excluded(s))return;const r=row(s);r.rev+=+amt||0;
      if(q&&+amt>0&&!seen[q]){seen[q]=1;r.jobs++}})}
  else (vw()==="booked"?(d.booked||[]):(d.jobs||[])).forEach(([q,sm,st,pay,fin])=>{const s=repSrc(q,sm);if(excluded(s))return;const r=row(s);r.jobs++;
    r.rev+=M.basis==="fin"||st===4?+fin:+pay});
  /* spend */
  let spendNote="",sharedPool=0,even=0,excl=0,total=0;const lines=mc.lines;
  const PR=rng();let LL=null;
  if(M.per!=="month"){LL=[];const a=new Date(PR.from+"T12:00"),b=new Date(PR.to+"T12:00");
    for(let d=new Date(a.getFullYear(),a.getMonth(),1);d<=b;d=new Date(d.getFullYear(),d.getMonth()+1,1)){const ym=ymOf(d),dim=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
      const s0=Math.max(a,d),e0=Math.min(b,new Date(d.getFullYear(),d.getMonth(),dim,12));const days=Math.round((e0-s0)/864e5)+1;const mm=cfgAll()["mkt:"+ym]||{};
      (Array.isArray(mm.lines)?mm.lines:[]).forEach(l=>LL.push([l[0],l[1],(+l[2]||0)*days/dim,l[3],l[4]]))}}
  const useLines=M.per==="month"?lines:LL;
  if(Array.isArray(useLines)&&useLines.length){const he=+(mc.he_share??0.148);
    useLines.forEach(([,, amt,to])=>{amt=+amt||0;total+=amt;
      if(to==="Exclude"){excl+=amt;return}
      if(to==="Spread by spend"){sharedPool+=amt;return}
      if(to==="Split evenly"){even+=amt;return}
      if(to==="Quote Runner + Home Expert"){row("Quote Runner").direct+=amt*(1-he);row("Home Expert").direct+=amt*he;return}
      row(to||"Unassigned").direct+=amt});
    spendNote=`${useLines.length} spend lines${M.per==="month"?"":" (prorated by day)"}, ${m2(total)}${excl?`, ${m2(excl)} excluded`:""}`;
  }else if(typeof window.crmMarketingSpend==="function"){const r=rng();const sp=window.crmMarketingSpend(r.from,r.to);let any=0;
    const nl={};(d.leads||[]).forEach(([q,sm])=>{if(repSrc(q,sm)===repSrc(0,sm))nl[sm]=(nl[sm]||0)+1});
    Object.entries(sp||{}).forEach(([sm,o])=>{const s=repSrc(0,sm);if(excluded(s)||!o)return;const amt=(+o.monthly||0)+(+o.cpl||0)*(nl[sm]||0);if(!amt)return;row(s).direct+=amt;any+=amt});
    spendNote=any?"No spend lines for this period, so spend is the monthly marketing spend from Settings > Smart Reputation > Marketing Spend (monthly costs prorated to date, plus the cost per lead).":"No spend lines for this month yet.";
  }else spendNote="No spend lines for this month yet.";
  if(!total){const fb=(d.daily||[]).find(x=>x.kind==="fb"),ga=(d.daily||[]).find(x=>x.kind==="gads");let got=0;
    if(fb&&+fb.spend&&!row("Facebook / Instagram ads").direct){row("Facebook / Instagram ads").direct+=+fb.spend;got+=+fb.spend}
    const gs=src.find(x=>/google ads/i.test(x));if(ga&&+ga.spend&&gs&&!row(gs).direct){row(gs).direct+=+ga.spend;got+=+ga.spend}
    if(got)spendNote="Ad spend straight from Facebook"+(gs&&ga&&+ga.spend?" and Google Ads":"")+" ("+m2(got)+"). Other spend is not entered for this period."}
  const rows=src.map(s=>R[s]);const dsum=rows.reduce((a,r)=>a+r.direct,0);
  if(sharedPool){rows.forEach(r=>{r.shared+=dsum?sharedPool*r.direct/dsum:0})}
  if(even){rows.forEach(r=>r.shared+=even/rows.length)}
  const T={s:"Total",reasons:{},noreason:0};["leads","est","booked","comp","lost","canc","bad","open","jobs","rev","direct","shared"].forEach(k=>T[k]=rows.reduce((a,r)=>a+r[k],0));
  rows.forEach(r=>{Object.entries(r.reasons).forEach(([k,v])=>T.reasons[k]=(T.reasons[k]||0)+v);T.noreason+=r.noreason});
  /* drop extra rows with nothing in them (unmapped SM sources show only when they have something) */
  const shown=rows.filter(r=>(C.sources||DEF_SOURCES).includes(r.s)||r.leads||r.jobs||r.rev||r.direct||r.shared);
  return{rows:shown,T,spendNote,total,excl};
}

function metrics(r){const sp=r.direct+r.shared;return{sp,cpl:r.leads?sp/r.leads:0,roi:sp?(r.rev-sp)/sp:null,msp:r.rev?sp/r.rev:(sp?null:null),avg:r.jobs?r.rev/r.jobs:0,acq:r.jobs?sp/r.jobs:0}}

function table1(c){const mc=mcfg()||{},sn=mc.srcnotes||{},mm=mShort(M.ym);
  const tr=(r,tot)=>{const x=metrics(r),L=r.leads;const td=(v,cl)=>`<td class="r${cl?" "+cl:""}">${v}</td>`;const note=tot?(sn.Total||c.spendNote):(sn[r.s]||"");
    return `<tr${tot?' class="mk-tot"':""}><td class="nw"><b>${e(r.s)}</b></td>${td(n0(L))}${td(n0(r.est))}${td(pc(dv(r.est,L)??0))}${td(n0(r.booked))}${td(pc(dv(r.booked,L)??0))}${td(n0(r.comp))}${td(pc(dv(r.comp,L)??0))}${td(n0(r.lost))}${td(pc(dv(r.lost,L)??0))}${td(n0(r.canc))}${td(pc(dv(r.canc,L)??0))}${td(n0(r.bad))}${td(pc(dv(r.bad,L)??0))}${td(n0(r.open))}${td(n0(r.jobs))}${td(m2(r.rev))}${td(m2(r.direct))}${td(m2(r.shared))}${td(m2(x.sp),"mk-b")}${td(m2(x.cpl))}${td(pc(x.roi),x.roi==null?"":x.roi>=0?"mk-g":"mk-n")}${td(r.rev?pc(x.sp/r.rev):"NA")}${td(m2(x.avg))}${td(m2(x.acq))}<td class="mk-note" title="${e(note)}">${e(note)}</td></tr>`};
  return `<div class="tw mk-tw"><table class="mk-t"><thead><tr><th>Source</th><th class="r">Potential Opportunities (leads)</th><th class="r">Estimates</th><th class="r">Estimate %</th><th class="r">Booked</th><th class="r">Booked %</th><th class="r">Completed</th><th class="r">Completed %</th><th class="r">Lost</th><th class="r">Lost %</th><th class="r">Cancelled</th><th class="r">Cancelled %</th><th class="r">Bad</th><th class="r">Bad %</th><th class="r">Still open</th><th class="r">${e(jobsHead(mm))}</th><th class="r">${e(revHead())}</th><th class="r">Spend (direct)</th><th class="r">Spend (shared)</th><th class="r">Marketing Spent</th><th class="r">Cost Per Lead</th><th class="r">ROI %</th><th class="r">Marketing Spend %</th><th class="r">Average Move</th><th class="r">Acquisition Cost</th><th>Note</th></tr></thead>
   <tbody>${c.rows.map(r=>tr(r)).join("")}${tr(c.T,true)}</tbody></table></div>`}

function table2(c){const mc=mcfg()||{},vis=M.per==="month"?(mc.vis||{}):{},d=M.d,r=rng(),V=visData(d,vis);
  const all=new Set();let allN=0;const C=conf();(d.calls||[]).forEach(([l4,h,n])=>{const ch=C.lines[l4];if(!ch||!V[ch]||!n)return;allN+=n;if(h&&l4!=="6372")all.add(h)});
  const lr={};c.rows.forEach(x=>lr[x.s]=x.leads);let ti=0,tc=0,tl=0;const ne='<span class="mut">No data</span>';
  const rows=Object.keys(V).map(ch=>{const v=V[ch],ld=VIS_LEADS[ch]?lr[VIS_LEADS[ch]]||0:0;ti+=v.imp||0;tc+=v.clk||0;tl+=ld;
    return `<tr><td class="nw"><b>${e(ch)}</b></td><td class="r">${v.imp==null?ne:n0(v.imp)}</td><td class="r">${v.clk==null?ne:n0(v.clk)}</td><td class="r">${n0(v.calls)}</td><td class="r">${n0(v.uniq)}</td><td class="r">${n0(ld)}</td><td class="mk-note" title="${e(v.note)}">${e(v.note||(v.auto?"Pulled automatically":""))}</td></tr>`}).join("");
  const last=(d.daily||[]).map(x=>x.last).sort().pop();
  return `<h2 class="mk-h">Visibility, ${M.per==="month"?e(mShort(M.ym))+" 1 to "+r.days+(r.cur?" (to date)":""):e(perName()+", "+r.label)}</h2>
   <p class="mut sml">Calls come live from RingCentral (incoming calls on each tracking line; speed-to-lead dialer call-outs on the Postcard flyers and Dispatcher lines are left out). Impressions and clicks for Facebook ads, Instagram, Google Maps, Website, Google Search and Google Ads are pulled automatically every morning${last?" (latest day: "+e(fmtD(last))+")":""}; today's numbers arrive tomorrow. Postcards, Yelp and the rest have no automatic feed${isAdm()?' — type them for the month with <a href="#" data-act="mkvis">Edit views and clicks</a> (a typed number replaces the automatic one)':""}.</p>
   <div class="tw mk-tw"><table class="mk-t"><thead><tr><th>Channel</th><th class="r">Impressions / views (postcards: sent)</th><th class="r">Clicks / actions</th><th class="r">Incoming calls</th><th class="r">Incoming unique callers</th><th class="r">Leads</th><th>Note</th></tr></thead>
   <tbody>${rows}<tr class="mk-tot"><td><b>Total</b></td><td class="r">${n0(ti)}</td><td class="r">${n0(tc)}</td><td class="r">${n0(allN)}</td><td class="r">${n0(all.size)}</td><td class="r">${n0(tl)}</td><td></td></tr></tbody></table></div>`}
function table3(c){const top=o=>Object.entries(o).sort((a,b)=>b[1]-a[1]);
  const tr=(r,tot)=>{const n=r.lost+r.bad,t=top(r.reasons),a=t[0]||["NA",0],b=t[1]||["NA",0];
    return `<tr${tot?' class="mk-tot"':""}><td class="nw"><b>${e(r.s)}</b></td><td class="r">${n0(n)}</td><td class="r">${n0(r.noreason)}</td><td>${e(a[0])}</td><td class="r">${n0(a[1])}</td><td class="r">${n?pc(a[1]/n):"NA"}</td><td>${e(b[0])}</td><td class="r">${n0(b[1])}</td><td class="r">${n?pc(b[1]/n):"NA"}</td></tr>`};
  return `<h2 class="mk-h">Main reason leads didn't book, by source</h2><p class="mut sml">Lost and Bad leads created this month, with the reason picked in SmartMoving.</p>
   <div class="tw mk-tw"><table class="mk-t"><thead><tr><th>Source</th><th class="r">Lost + Bad leads</th><th class="r">No reason entered</th><th>Top reason</th><th class="r">Leads</th><th class="r">% of lost + bad</th><th>2nd reason</th><th class="r">Leads</th><th class="r">% of lost + bad</th></tr></thead>
   <tbody>${c.rows.map(r=>tr(r)).join("")}${tr(c.T,true)}</tbody></table></div>`}

function notesBlock(c){const mc=mcfg()||{},n=mc.notes||[],th=mc.thoughts||[];
  return `<div class="mk-two"><div class="card"><h2 class="mk-h" style="margin-top:0">Notes</h2>${n.length?`<ul class="mk-ul">${n.map(x=>`<li>${e(x)}</li>`).join("")}</ul>`:`<p class="mut sml">Leads = SmartMoving quotes created this month (Pacific). Estimates = leads with an estimate given. Booked includes completed. Revenue = jobs that moved this month, whatever month the lead came in; booked jobs not yet closed use the final total. ${e(c.spendNote)}</p>`}</div>
   <div class="card"><h2 class="mk-h" style="margin-top:0">What do I think about it</h2>${isAdm()?`<textarea id="mk-th" rows="7" placeholder="Your notes for this month">${e(th.join("\n"))}</textarea><div style="margin-top:8px"><button class="btn sm" data-act="mkth">Save notes</button></div>`:(th.length?`<ul class="mk-ul">${th.map(x=>`<li>${e(x)}</li>`).join("")}</ul>`:'<p class="mut sml">No notes yet.</p>')}</div></div>`}

function months(){const t=pt(),out=[];for(let i=0;i<24;i++){const d=new Date(t.getFullYear(),t.getMonth()-i,1);out.push(ymOf(d))}return out}

function css(){if(document.getElementById("mk-css"))return;const s=document.createElement("style");s.id="mk-css";s.textContent=`
.mk-t td,.mk-t th{padding:7px 9px;font-size:12.5px;border-bottom:1px solid var(--line);vertical-align:top}
.mk-t th{white-space:normal;min-width:64px;line-height:1.25}.mk-t th:first-child{min-width:150px}
.mk-t tr.mk-tot td{background:var(--panel2);font-weight:700;border-top:2px solid var(--line)}
.mk-t td.mk-note{min-width:240px;max-width:360px;color:var(--muted);font-size:12px;white-space:normal}
.mk-b{font-weight:700}.mk-g{color:#1f8a4c}.mk-n{color:#c0392b}
.mk-h{font-size:16px;margin:22px 0 6px}.mk-two{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:22px}
.mk-ul{margin:0;padding-left:18px;font-size:13px;line-height:1.45}.mk-ul li{margin-bottom:5px}
.mk-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.mk-bar select{width:auto}
.mk-sub{margin:-4px 0 10px;font-size:13px}
.mk-tabs{display:flex;gap:4px;flex-wrap:wrap;margin:0 0 8px}.mk-tab{border:1px solid var(--line,#d0d5dd);background:transparent;border-radius:999px;padding:5px 12px;font-size:13px;cursor:pointer;color:inherit}
.mk-tab.on{background:var(--ink,#1d2939);color:#fff;border-color:var(--ink,#1d2939)}
.mk-sp td{padding:4px 6px;font-size:12.5px}.mk-sp input,.mk-sp select{padding:4px 6px;font-size:12.5px}
@media(max-width:900px){.mk-two{grid-template-columns:1fr}}
@media print{.mk-bar{display:none!important}.mk-tw{overflow:visible!important;box-shadow:none}.mk-t td.mk-note{max-width:none}}`;document.head.appendChild(s)}

function subLine(r,mc,c,syn){const mo=mShort(M.ym),span=M.per==="month"?mo+" 1 to "+r.days+(r.cur?" (so far)":""):r.label;
  const rev=vw()==="paid"?"Money received = payments dated "+span+" for any job, refunds taken off (SmartMoving Payments report"+(M.d.paid_report_to?", through "+M.d.paid_report_to+", then payments on each job":"")+"). This is the cash view, like your P&L."
    :vw()==="booked"?"Revenue = jobs booked "+span+", whatever month they move ("+(M.basis==="fin"?"final total":"payments received; booked jobs not yet closed use the final total")+")."
    :"Revenue = jobs that moved "+span+", from any lead month ("+(M.basis==="fin"?"final total":"payments received; booked jobs not yet closed use the final total")+"). This is how your sheet counts it.";
  const sp=M.per==="month"&&mc&&mc.lines&&mc.lines.length?mo+" Advertising lines ("+c.spendNote+")":c.spendNote;
  return "Leads created "+span+" (SmartMoving). "+rev+" Spend = "+sp+(syn?" · SmartMoving copy updated "+syn:"")}

async function render(reload){const v=$("#view");if(!v)return;css();
  if(!isAdm()&&typeof window.can==="function"&&!window.can("ReportMarketing")){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>No access</h2><p class="mut">Your role does not include the Marketing report. Ask an admin to add it in Settings → Roles &amp; Permissions.</p></div>`;return}
  if(!M.ym)M.ym=localStorage.getItem("mkt_ym")||ymOf(pt());
  if(reload||!M.d||M.d.from!==rng().from||M.d.to!==rng().to){v.innerHTML=ph("Marketing","Marketing report, "+e(mName(M.ym)))+'<p class="mut">Loading…</p>';
    try{await load()}catch(err){v.innerHTML=ph("Marketing","Marketing report")+`<div class="banner bad">${e(friendly(err))} <button class="btn sm" data-act="mkreload">Try again</button></div>`;return}}
  if((location.hash||"").replace("#","").split("/")[0]!=="marketing")return;
  const c=compute(),r=rng(),mc=mcfg(),syn=M.d.synced?new Date(M.d.synced).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"";
  const right=`<div class="mk-bar"><select data-chg="mkper" aria-label="Period">${PERIODS.map(([k,l])=>`<option value="${k}" ${M.per===k?"selected":""}>${e(l)}</option>`).join("")}</select>${M.per!=="month"?"":`<select data-chg="mkym" aria-label="Month">${months().map(m=>`<option value="${m}" ${m===M.ym?"selected":""}>${e(mName(m))}</option>`).join("")}</select>`}
    ${vw()==="paid"?"":`<label class="sml mut" style="display:flex;gap:6px;align-items:center;white-space:nowrap">Revenue basis <select data-chg="mkbasis"><option value="pay" ${M.basis==="pay"?"selected":""}>Payments received</option><option value="fin" ${M.basis==="fin"?"selected":""}>Final total</option></select></label>`}
    ${isAdm()?'<button class="btn sm" data-act="mkspend">Spend lines</button><button class="btn sm" data-act="mkov">Source fixes</button>':""}
    <button class="btn sm" data-act="mkcsv">Download CSV</button><button class="btn sm" data-act="mkprint">Print</button></div>`;
  const title=M.per==="month"?"Marketing report, "+e(mName(M.ym))+(r.cur?" (to date)":""):"Marketing report, "+e(perName())+" ("+e(r.label)+")";
  v.innerHTML=ph("Marketing",title,right)+glanceBlock()+
   `<div class="mk-tabs" role="tablist">${VIEWS3.map(([k,l])=>`<button class="mk-tab${vw()===k?" on":""}" role="tab" aria-selected="${vw()===k}" data-act="mkview" data-v="${k}">${e(l)}</button>`).join("")}</div>`+
   `<p class="mut mk-sub">${e(subLine(r,mc,c,syn))}</p>`+
   table1(c)+table2(c)+notesBlock(c)+table3(c);
}

/* At a glance: every source for yesterday, the last 7 days and month to date; or one source with every column */
M.gl=null;M.src=(()=>{try{return localStorage.getItem("mkt_src")||""}catch(_){return ""}})();
function glanceBlock(){const key=iso(pt())+"|"+vw()+"|"+M.basis;const P=["yday","7d","mtd"];
  if(!M.gl||M.gl.key!==key){M.gl={key,busy:true};(async()=>{const out={};
    try{const ds=await Promise.all(P.map(async p=>{const r=prange(p);const[d,dl]=await Promise.all([restCall("crm_marketing",{p:{from:r.from,to:r.to}},true),getDaily(r),window.crmSpendReady&&window.crmSpendReady()]);d.daily=dl;return d}));
      const keep=M.d,keepPer=M.per;try{P.forEach((p,i)=>{M.d=ds[i];M.per=p;out[p]=compute();out[p].V=visData(ds[i],{})})}finally{M.d=keep;M.per=keepPer}}catch(err){out.err=friendly(err)}
    M.gl={key,res:out};const b=$("#mk-gl");if(b)b.outerHTML=glanceBlock()})()}
  if(M.gl.busy)return `<div id="mk-gl" class="card" style="margin-bottom:12px"><h2 class="mk-h" style="margin-top:0">At a glance</h2><p class="mut">Loading yesterday, last 7 days and month to date…</p></div>`;
  const R=M.gl.res;if(R.err)return `<div id="mk-gl" class="banner bad">At a glance: ${e(R.err)}</div>`;
  const srcs=[];P.forEach(p=>R[p].rows.forEach(x=>{if(!srcs.includes(x.s))srcs.push(x.s)}));
  const get=(p,s)=>s==="Total"?R[p].T:(R[p].rows.find(x=>x.s===s)||{leads:0,est:0,booked:0,comp:0,lost:0,canc:0,bad:0,open:0,jobs:0,rev:0,direct:0,shared:0});
  const vis=(p,s)=>{const V=R[p].V,chs=s==="Total"?Object.keys(V):SRC_CH(s);if(!chs.length)return null;let imp=null,clk=null,calls=0,uniq=0;chs.forEach(ch=>{const v=V[ch];if(!v)return;if(v.imp!=null)imp=(imp||0)+v.imp;if(v.clk!=null)clk=(clk||0)+v.clk;calls+=v.calls;uniq+=v.uniq});return{imp,clk,calls,uniq}};
  const dash='<span class="mut">–</span>',nv=x=>x==null?dash:n0(x);
  const show=srcs.filter(s=>P.some(p=>{const r=get(p,s),v=vis(p,s);return r.leads||r.jobs||r.rev||r.direct||r.shared||(v&&(v.imp||v.calls))}));
  const pick=`<label class="sml mut" style="display:flex;gap:6px;align-items:center">Source <select data-chg="mksrc"><option value="">All sources</option>${[...show,"Total"].map(x=>`<option ${M.src===x?"selected":""}>${e(x)}</option>`).join("")}</select></label>`;
  const head=`<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><h2 class="mk-h" style="margin:0">At a glance${M.src?": "+e(M.src):""}</h2>${pick}</div>`;
  const foot=`<p class="mut sml">Counted the same way as the report below (${e((VIEWS3.find(v=>v[0]===vw())||[,""])[1])}). Impressions and clicks come in every morning for the day before; a dash means that source has no automatic feed. Spend is the month's spend spread over its days, or the ad spend straight from Facebook when nothing is entered.</p>`;
  if(M.src&&[...show,"Total"].includes(M.src)){const s0=M.src;
    const tr=p=>{const r=get(p,s0),x=metrics(r),v=vis(p,s0)||{},L=r.leads;const td=(h,cl)=>`<td class="r${cl?" "+cl:""}">${h}</td>`;
      return `<tr><td class="nw"><b>${e(PERIODS.find(z=>z[0]===p)[1])}</b> <span class="mut sml">${e(prange(p).label)}</span></td>${td(nv(v.imp))}${td(nv(v.clk))}${td(v.calls==null?dash:n0(v.calls))}${td(v.uniq==null?dash:n0(v.uniq))}${td(n0(L))}${td(n0(r.est))}${td(pc(dv(r.est,L)??0))}${td(n0(r.booked))}${td(pc(dv(r.booked,L)??0))}${td(n0(r.comp))}${td(pc(dv(r.comp,L)??0))}${td(n0(r.lost))}${td(pc(dv(r.lost,L)??0))}${td(n0(r.canc))}${td(n0(r.bad))}${td(pc(dv(r.bad,L)??0))}${td(n0(r.open))}${td(m2(r.rev))}${td(m2(x.sp),"mk-b")}${td(m2(x.cpl))}${td(pc(x.roi),x.roi==null?"":x.roi>=0?"mk-g":"mk-n")}${td(r.rev?pc(x.sp/r.rev):"NA")}${td(m2(x.avg))}${td(m2(x.acq))}</tr>`};
    return `<div id="mk-gl" class="card" style="margin-bottom:12px;padding:10px 12px">${head}<div class="tw mk-tw" style="margin-top:8px"><table class="mk-t"><thead><tr><th>Period</th>${["Impressions / views","Clicks","Incoming calls","Unique callers","Leads","Estimates","Estimate %","Booked","Booked %","Completed","Completed %","Lost","Lost %","Cancelled","Bad","Bad %","Still open","Revenue","Marketing Spent","Cost Per Lead","ROI %","Marketing Spend %","Average Move","Acquisition Cost"].map(h=>`<th class="r">${h}</th>`).join("")}</tr></thead><tbody>${P.map(tr).join("")}</tbody></table></div>${foot}</div>`}
  const cell=(p,s)=>{const r=get(p,s),x=metrics(r),v=vis(p,s)||{};return `<td class="r" style="border-left:2px solid var(--line)">${nv(v.imp)}</td><td class="r">${nv(v.clk)}</td><td class="r">${v.calls==null?dash:n0(v.calls)}</td><td class="r">${n0(r.leads)}</td><td class="r">${n0(r.booked)}</td><td class="r">${m2(r.rev)}</td><td class="r">${m2(x.sp)}</td><td class="r">${m2(x.cpl)}</td><td class="r ${x.roi==null?"":x.roi>=0?"mk-g":"mk-n"}">${pc(x.roi)}</td><td class="r">${r.rev?pc(x.sp/r.rev):"NA"}</td>`};
  const hd=["Impressions","Clicks","Calls","Leads","Booked","Revenue","Spend","Cost Per Lead","ROI %","Marketing Spend %"];
  return `<div id="mk-gl" class="card" style="margin-bottom:12px;padding:10px 12px">${head}
   <div class="tw mk-tw" style="margin-top:8px"><table class="mk-t"><thead><tr><th rowspan="2">Source</th>${P.map(p=>`<th colspan="${hd.length}" style="text-align:center;border-left:2px solid var(--line)">${e(PERIODS.find(x=>x[0]===p)[1])} <span class="mut sml">(${e(prange(p).label)})</span></th>`).join("")}</tr>
   <tr>${P.map(()=>hd.map((h,i)=>`<th class="r"${i===0?' style="border-left:2px solid var(--line)"':""}>${h}</th>`).join("")).join("")}</tr></thead>
   <tbody>${[...show,"Total"].map(s=>`<tr${s==="Total"?' class="mk-tot"':""}><td class="nw"><b><a href="#" data-act="mksrcgo" data-s="${e(s)}">${e(s)}</a></b></td>${P.map(p=>cell(p,s)).join("")}</tr>`).join("")}</tbody></table></div>${foot}</div>`}
const glRedraw=()=>{const b=$("#mk-gl");if(b)b.outerHTML=glanceBlock()};

VIEWS.marketing=async()=>{await render(false)};

async function saveMonth(patch){const k="mkt:"+M.ym;const cur=Object.assign({},mcfg()||{},patch);await api("setting_save",{key:k,value:cur});M.d.cfg=M.d.cfg||{};M.d.cfg[k]=cur}

Object.assign(CHG,{
  mksrc:el=>{M.src=el.value;try{localStorage.setItem("mkt_src",M.src)}catch(_){}glRedraw()},
  mkper:el=>{M.per=el.value;try{localStorage.setItem("mkt_per",M.per)}catch(_){}render(true)},
  mkym:el=>{M.ym=el.value;try{localStorage.setItem("mkt_ym",M.ym)}catch(_){}render(true)},
  mkbasis:el=>{M.basis=el.value;try{localStorage.setItem("mkt_basis",M.basis)}catch(_){}render(false)}
});
Object.assign(ACT,{
  mksrcgo:el=>{M.src=el.dataset.s;try{localStorage.setItem("mkt_src",M.src)}catch(_){}glRedraw()},

  mkreload:()=>render(true),
  mkview:el=>{M.view=el.dataset.v;try{localStorage.setItem("mkt_view",M.view)}catch(_){}render(false)},
  mkprint:()=>window.print(),
  mkcsv:()=>{const c=compute();const H=["Source","Potential Opportunities (leads)","Estimates","Estimate %","Booked","Booked %","Completed","Completed %","Lost","Lost %","Cancelled","Cancelled %","Bad","Bad %","Still open",jobsHead("").trim(),revHead(),"Spend (direct)","Spend (shared)","Marketing Spent","Cost Per Lead","ROI %","Marketing Spend %","Average Move","Acquisition Cost"];
    const f=(a,b)=>b?(a/b*100).toFixed(1)+"%":"0.0%";
    const L=[...c.rows,c.T].map(r=>{const x=metrics(r);return[r.s,r.leads,r.est,f(r.est,r.leads),r.booked,f(r.booked,r.leads),r.comp,f(r.comp,r.leads),r.lost,f(r.lost,r.leads),r.canc,f(r.canc,r.leads),r.bad,f(r.bad,r.leads),r.open,r.jobs,r2(r.rev),r2(r.direct),r2(r.shared),r2(x.sp),r2(x.cpl),x.roi==null?"NA":(x.roi*100).toFixed(1)+"%",r.rev?(x.sp/r.rev*100).toFixed(1)+"%":"NA",r2(x.avg),r2(x.acq)]});
    const csv=[H,...L].map(a=>a.map(v=>{const s=String(v);return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}).join(",")).join("\n");
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="Marketing report "+M.ym+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)},
  mkth:async()=>{if(!isAdm())return toast("Only an admin can change this.",true);const t=($("#mk-th")||{}).value||"";
    try{await saveMonth({thoughts:t.split("\n").map(x=>x.trim()).filter(Boolean)});toast("Notes saved")}catch(err){fail(err)}},
  mkspend:()=>{if(!isAdm())return;const mc=mcfg()||{};M.sp=JSON.parse(JSON.stringify(mc.lines||[]));M.he=mc.he_share??0.148;spendModal()},
  mksadd:()=>{readSpend();M.sp.push([range(M.ym).from,"",0,"Spread by spend",""]);spendModal()},
  mksdel:el=>{readSpend();M.sp.splice(+el.dataset.i,1);spendModal()},
  mkssave:async()=>{readSpend();try{await saveMonth({lines:M.sp,he_share:M.he});closeModal();toast("Spend saved");render(false)}catch(err){fail(err)}},
  mkvis:()=>{if(!isAdm())return;const C=conf(),vis=(mcfg()||{}).vis||{};const ch=C.channels&&C.channels.length?C.channels:Object.keys(vis);
    modal(`<h2>Views and clicks, ${e(mName(M.ym))}</h2><p class="mut sml">Calls and leads fill in by themselves. Leave a box empty if you didn't check it.</p>
     <div class="tw"><table class="mk-sp"><thead><tr><th>Channel</th><th>Impressions / views</th><th>Clicks / actions</th><th>Note</th></tr></thead><tbody>${ch.map((c,i)=>{const v=vis[c]||[];return `<tr><td>${e(c)}</td><td><input id="mkv-i-${i}" type="number" value="${v[0]??""}"></td><td><input id="mkv-c-${i}" type="number" value="${v[1]??""}"></td><td><input id="mkv-n-${i}" value="${e(v[2]||"")}"></td></tr>`}).join("")}</tbody></table></div>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="mclose">Cancel</button><button class="btn pri" data-act="mkvsave">Save</button></div>`,true)},
  mkvsave:async()=>{const C=conf(),old=(mcfg()||{}).vis||{};const ch=C.channels&&C.channels.length?C.channels:Object.keys(old);const vis={};
    ch.forEach((c,i)=>{const g=id=>{const x=$("#"+id);return x?x.value:""};const im=g("mkv-i-"+i),cl=g("mkv-c-"+i);vis[c]=[im===""?null:+im,cl===""?null:+cl,g("mkv-n-"+i)]});
    try{await saveMonth({vis});closeModal();toast("Saved");render(false)}catch(err){fail(err)}},
  mkov:()=>{if(!isAdm())return;M.ov=Object.entries((mcfg()||{}).overrides||{});ovModal()},
  mkoadd:()=>{readOv();M.ov.push(["",""]);ovModal()},
  mkodel:el=>{readOv();M.ov.splice(+el.dataset.i,1);ovModal()},
  mkosave:async()=>{readOv();const o={};M.ov.forEach(([q,s])=>{q=String(q).replace(/\D/g,"");if(q&&s)o[q]=s});try{await saveMonth({overrides:o});closeModal();toast("Source fixes saved");render(false)}catch(err){fail(err)}}
});
if(!ACT.mclose)ACT.mclose=()=>closeModal();

function assignList(){const C=conf();return[...(C.sources||DEF_SOURCES),...ASSIGN_SPECIAL]}
function readSpend(){(M.sp||[]).forEach((l,i)=>{const g=k=>{const x=$(`#mks-${k}-${i}`);return x?x.value:null};const d=g("d");if(d==null)return;l[0]=d;l[1]=g("t");l[2]=+g("a")||0;l[3]=g("s");l[4]=g("n")});const h=$("#mks-he");if(h)M.he=(+h.value||0)/100}
function spendModal(){const L=assignList();const tot=M.sp.reduce((a,l)=>a+(+l[2]||0),0);
  modal(`<h2>Spend lines, ${e(mName(M.ym))}</h2><p class="mut sml">The Advertising lines from your P&amp;L. Assign To works like the sheet's Spend tab: a report source, Quote Runner + Home Expert (split by the Home Expert share), Spread by spend (shared by each source's direct spend), Split evenly, or Exclude. Total ${m2(tot)}.</p>
   <label class="sml" style="max-width:260px;display:block;margin-bottom:8px">Home Expert share of Quote Runner charges (%)<input id="mks-he" type="number" step="any" value="${r2((+M.he||0)*100)}"></label>
   <div class="tw" style="max-height:55vh;overflow:auto"><table class="mk-sp"><thead><tr><th>Date</th><th>Description</th><th>Amount</th><th>Assign To</th><th>Note</th><th></th></tr></thead><tbody>${M.sp.map((l,i)=>`<tr><td><input id="mks-d-${i}" type="date" value="${e(l[0])}"></td><td><input id="mks-t-${i}" value="${e(l[1])}"></td><td><input id="mks-a-${i}" type="number" step="any" value="${e(l[2])}" style="width:90px"></td><td><select id="mks-s-${i}">${[...new Set([...L,l[3]].filter(Boolean))].map(x=>`<option ${x===l[3]?"selected":""}>${e(x)}</option>`).join("")}</select></td><td><input id="mks-n-${i}" value="${e(l[4]||"")}"></td><td><button class="btn sm" data-act="mksdel" data-i="${i}" title="Remove line">✕</button></td></tr>`).join("")}</tbody></table></div>
   <div style="display:flex;gap:8px;margin-top:12px"><button class="btn" data-act="mksadd">Add line</button><span class="sp" style="flex:1"></span><button class="btn" data-act="mclose">Cancel</button><button class="btn pri" data-act="mkssave">Save</button></div>`,true)}
function readOv(){(M.ov||[]).forEach((o,i)=>{const q=$("#mko-q-"+i),s=$("#mko-s-"+i);if(q)o[0]=q.value;if(s)o[1]=s.value})}
function ovModal(){const C=conf();const sm=[...new Set([...Object.keys(C.map||{}),...(M.d.leads||[]).map(x=>x[1])])].sort();
  modal(`<h2>Source fixes, ${e(mName(M.ym))}</h2><p class="mut sml">Quotes whose lead source is wrong in SmartMoving (for example from the RingCentral cross-check). Pick the SmartMoving source the quote should count under; Test leaves it out of the report.</p>
   <div class="tw" style="max-height:55vh;overflow:auto"><table class="mk-sp"><thead><tr><th>Quote #</th><th>Count as (SmartMoving source)</th><th></th></tr></thead><tbody>${M.ov.map((o,i)=>`<tr><td><input id="mko-q-${i}" value="${e(o[0])}" style="width:110px"></td><td><select id="mko-s-${i}"><option></option>${sm.map(x=>`<option ${x===o[1]?"selected":""}>${e(x)}</option>`).join("")}</select></td><td><button class="btn sm" data-act="mkodel" data-i="${i}" title="Remove">✕</button></td></tr>`).join("")}</tbody></table></div>
   <div style="display:flex;gap:8px;margin-top:12px"><button class="btn" data-act="mkoadd">Add quote</button><span class="sp" style="flex:1"></span><button class="btn" data-act="mclose">Cancel</button><button class="btn pri" data-act="mkosave">Save</button></div>`)}


/* Marketing > Affiliates map: Daniel's map of referral partners (storages, realtors, senior living, furniture stores, apartments),
   shown inside the CRM. The page is affmap/index.html (map code + street tiles); its places, visits, notes and yard signs
   come from the CRM database through RPC crm_affmap (admins only). */
window.crmAuth=async()=>{if(SESS&&SESS.expires_at-Date.now()<60000)await refreshSess();return {url:CFG.url,key:CFG.key,tok:SESS.access_token}};
VIEWS.affmap=async()=>{const v=$("#view");if(!v)return;css();
  if(!isAdm()){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>No access</h2><p class="mut">The affiliates map is open to admins only.</p></div>`;return}
  v.innerHTML=ph("Marketing","Affiliates map",`<button class="btn sm" data-act="affshare" title="A link that opens the map for someone without a CRM sign-in. It stops working after 24 hours.">Share link</button> <a class="btn sm" href="affmap/index.html?v=5" data-act="affull">Full screen</a>`)+`<iframe id="affframe" src="affmap/index.html?v=5" title="Affiliates map" allow="geolocation; fullscreen; microphone" style="width:100%;height:calc(100vh - 150px);min-height:520px;border:1px solid var(--line);border-radius:8px;background:#101814"></iframe>`};
ACT.affshare=async el=>{el.disabled=true;try{const a=await window.crmAuth(),r=await fetch(a.url+"/rest/v1/rpc/crm_affmap",{method:"POST",headers:{apikey:a.key,Authorization:"Bearer "+a.tok,"Content-Type":"application/json"},body:JSON.stringify({p:{action:"share"}})}),j=await r.json();if(!r.ok)throw new Error(j.message||"The link could not be made");
    const url=location.origin+location.pathname.replace(/[^/]*$/,"")+"affmap/index.html?s="+j.token,till=new Date(j.expires_at).toLocaleString("en-US",{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
    modal(`<h2>Share the affiliates map</h2><p class="sml">Anyone with this link can open the map, mark visits and add notes, with no CRM sign-in. It works until <b>${e(till)}</b>; after that make a new link here.</p><label>Link<input id="aff_sl" readonly value="${e(url)}"></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn pri" data-act="copyfrom" data-src="aff_sl">Copy link</button><button class="btn" data-act="closemodal">Close</button></div>`)}catch(x){toast(x.message||"The link could not be made",true)}finally{el.disabled=false}};
ACT.affull=()=>{const f=document.getElementById("affframe");if(f&&f.requestFullscreen)f.requestFullscreen()};
/* for the Sales report: spend per report source for any dates, and each lead's report source (same rules as this report) */
window.crmMarketingSpendFor=async(from,to,pairs)=>{const[d,dl]=await Promise.all([restCall("crm_marketing",{p:{from,to}},true),getDaily({from,to})]);d.daily=dl;
  const keep=[M.d,M.per,M.cr];try{M.d=d;M.per="custom";M.cr={from,to,days:Math.round((new Date(to)-new Date(from))/864e5)+1,cur:false,per:"custom",label:""};
    const c=compute(),spend={};c.rows.forEach(r=>spend[r.s]=r.direct+r.shared);
    return{spend,order:c.rows.map(r=>r.s),src:(pairs||[]).map(([q,sm])=>repSrc(q,sm)),note:c.spendNote}}finally{[M.d,M.per,M.cr]=keep}};
window.crmMarketingReport=async ym=>{const keep=[M.ym,M.d];M.ym=ym;try{await load();return compute()}finally{[M.ym,M.d]=keep}};
if(["marketing","affmap"].includes((location.hash||"").replace("#","").split("/")[0])&&document.getElementById("view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{route()}catch(_){}},50);
})();
