/* Moving CRM — Sales module (owned by the "Sales" chat).
   Loaded after index.html's main script. Replaces the Sales tab and the lead page so they work like Smart Moving:
   Sales: Dashboard · New Leads (All / Hot) · My Leads (by salesperson) · Follow-ups (3-2-1 and 5x) · Sales Goals
   Lead page: progress steps · Customer Profile · Sales · Estimate · Storage · Files & Photos · Accounting · Claims,
   system events, emails, Mailchimp, review requests, route legs with miles, Zillow links, survey, box delivery, tasks. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"){console.warn("sales.js: main CRM script not found");return}

/* ---------- small helpers ---------- */
async function sapi(action,p={}){
  setBusy(1);
  try{
    if(MODE!=="rest") throw new Error("Open the CRM from its web address to use the sales pages.");
    return await restCall("crm_sales",{action,p},true);
  }finally{setBusy(-1)}
}
const SS={leads:{mode:"new_all",rep:"",source:"",q:"",sort:"created",off:0,stat:"all"},fu:{rep:"",track:"all"},goals:{month:""}};
const X={id:null,data:null,loading:false};           // extra data for the open lead
const cap=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):"";
const fire=`<span title="Hot lead" style="color:var(--orange)">●</span>`;
const zurl=a=>"https://www.zillow.com/homes/"+encodeURIComponent(String(a||"").trim())+"_rb/";
const addrOf=(o,p)=>o[p+"_address"]||[o[p+"_city"],o[p+"_zip"]].filter(Boolean).join(", ");
const zlink=a=>a?`<a href="${esc(zurl(a))}" target="_blank" rel="noopener" title="Open this address on Zillow">${esc(a)}</a>`:'<span class="mut">not entered</span>';
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const DEFAULT_GOALS={revenue:60000,bookings:40,hot_days:14,review_url:"https://g.page/r/CfHBZLkNrD3OEBM/review",rates:{"Quote Runner":5,"Facebook":20,"Postcards":50,"Your Website":25,"Web site number":25,"_other":20}};
function goalsOf(g){g=g||{};return {...DEFAULT_GOALS,...g,rates:{...DEFAULT_GOALS.rates,...(g.rates||{})}}}
const rateFor=(G,src)=>G.rates[src]!=null?num(G.rates[src]):num(G.rates._other);
const meRep=()=>BOOT&&BOOT.me?BOOT.me.name:"";

/* ---------- styles (scoped with .sx) ---------- */
const css=document.createElement("style");
css.textContent=`
.sx-pills{display:flex;gap:6px;flex-wrap:wrap;margin:0 0 12px}
.sx-pill{border:1px solid var(--line);background:var(--panel);border-radius:999px;padding:5px 13px;font-weight:600;cursor:pointer;font-size:13px}
.sx-pill.on{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
.sx-pill i{font-style:normal;opacity:.75;margin-left:4px}
.sx-split{display:grid;grid-template-columns:230px 1fr;gap:14px;align-items:start}
.sx-reps .line{cursor:pointer;border-radius:6px;padding:7px 8px}
.sx-reps .line.on{background:var(--accent-soft);color:var(--link);font-weight:700}
.sx-steps{display:flex;margin:10px 0 4px;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--panel)}
.sx-steps div{flex:1;text-align:center;padding:7px 4px;font-size:12.5px;font-weight:600;color:var(--muted);border-right:1px solid var(--line);position:relative}
.sx-steps div:last-child{border-right:0}
.sx-steps div.done{background:var(--accent-soft);color:var(--link)}
.sx-steps div.cur{background:var(--accent);color:var(--accent-ink)}
.sx-steps div.lost{background:var(--bad);color:#fff}
.sx-leg{display:grid;grid-template-columns:22px 1fr auto;gap:8px;padding:8px 0;border-bottom:1px dashed var(--line);align-items:start}
.sx-leg:last-child{border-bottom:0}
.sx-leg .dot2{width:12px;height:12px;border-radius:50%;margin-top:4px;background:var(--muted)}
.sx-leg .dot2.o{background:var(--accent)} .sx-leg .dot2.d{background:var(--bad)}
.sx-drive{font-size:12px;color:var(--muted);padding:2px 0 2px 30px}
.sx-bar{height:10px;border-radius:5px;background:var(--panel2);overflow:hidden;border:1px solid var(--line)}
.sx-bar i{display:block;height:100%;background:var(--accent)}
.sx-good{color:var(--accent);font-weight:700} .sx-badc{color:var(--bad);font-weight:700} .sx-warnc{color:var(--warn);font-weight:700}
.sx-cad{display:flex;gap:4px} .sx-cad span{width:20px;height:20px;border-radius:4px;border:1px solid var(--line);font-size:11px;display:inline-flex;align-items:center;justify-content:center;color:var(--muted)}
.sx-cad span.done{background:var(--accent-soft);color:var(--link);border-color:transparent}
.sx-cad span.now{background:var(--orange);color:#fff;border-color:transparent}
.sx-files{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.sx-files a{display:block;border:1px solid var(--line);border-radius:8px;padding:10px;background:var(--panel);word-break:break-word;font-size:12.5px}
.sx-sys{font-size:12.5px;padding:5px 0;border-bottom:1px solid var(--line);display:flex;gap:8px}
.sx-sys:last-child{border-bottom:0} .sx-sys b{font-weight:600}
@media(max-width:900px){.sx-split{grid-template-columns:1fr}}
`;
document.head.appendChild(css);

/* =====================================================================
   SALES TAB
   ===================================================================== */
const SALES_TABS=[["dashboard","Dashboard"],["new","New Leads"],["my","My Leads"],["followups","Follow-ups"],["goals","Sales Goals"]];
VIEWS.sales=async()=>{
  await reboot(); let tab=ST.sales.tab; if(!SALES_TABS.some(t=>t[0]===tab)) tab=ST.sales.tab="dashboard";
  const title=Object.fromEntries(SALES_TABS)[tab];
  const head=ph("Sales",title)+subtabs("stab",tab,SALES_TABS);
  if(tab==="dashboard") return salesDash(head);
  if(tab==="followups") return sxFollowups(head);
  if(tab==="goals") return sxGoals(head);
  return sxLeads(head,tab);
};
/* keep the old dashboard links working with the new tabs */
const oldDashgo=ACT.dashgo;
ACT.dashgo=el=>{const v=el.dataset.v,t=el.dataset.t;
  if(t==="new"){ST.sales.tab="new";SS.leads.mode="new_all";SS.leads.off=0;return route()}
  if(t==="followups"){ST.sales.tab="followups";return route()}
  return oldDashgo?oldDashgo(el):route()};

/* ---------- New Leads + My Leads ---------- */
async function sxLeads(head,tab){
  const s=SS.leads;
  if(tab==="new"&&!/^new_/.test(s.mode)) s.mode="new_all";
  if(tab==="my") s.mode="my";
  if(tab==="my"&&s.rep===""&&!s._repSet){s._repSet=true}
  const d=await sapi("leads",{mode:s.mode,rep:tab==="my"?s.rep:"",source:s.source,q:s.q,sort:s.sort,limit:50,offset:s.off});
  let rows=d.rows;
  if(tab==="my"&&s.stat!=="all") rows=rows.filter(o=>o.status===s.stat);
  const th=(label,k,cls)=>`<th class="${cls||""} srt" data-act="sxsort" data-k="${k}" title="Sort">${label}<i>${s.sort===k?"▲":"↕"}</i></th>`;
  const table=`<div class="tw"><table class="tight"><thead><tr>${th("Quote #","created")}<th></th>${th("Customer","name")}<th>Phone</th>${th("Move date","service")}<th>Move size</th><th>From → To</th><th>Source</th><th>Lead status</th>${th("Est.","total","r")}<th>Salesperson</th><th>Created</th></tr></thead><tbody>
   ${rows.map(o=>`<tr class="row" data-act="open" data-id="${o.id}"><td><a href="#" data-act="open" data-id="${o.id}">${o.quote_number}</a></td><td>${o.hot?fire:""}</td>
    <td class="clip"><b>${who(o)}</b><div class="mut sml">${bdg(o.status)}${o.signed_at?' <span class="sml" style="color:var(--accent)">signed</span>':o.sent_at?' <span class="mut sml">quote sent</span>':""}</div></td>
    <td class="nw">${esc(o.phone||"")}</td><td class="nw">${sdate(o.service_date)}</td><td>${esc(o.move_size||(o.volume?o.volume+" cuft":"–"))}</td>
    <td class="clip">${esc(cap(o.origin_city||""))}${o.dest_city?" → "+esc(cap(o.dest_city)):""}</td><td class="clip">${esc(o.source||"")}</td>
    <td class="clip">${esc(o.lead_status||"")}${o.follow_up_at?` <span class="sml" style="color:${o.follow_up_at<=BOOT.today?"var(--bad)":"var(--muted)"}">· ${mdate(o.follow_up_at)}</span>`:""}</td>
    <td class="r">${o.est_total!=null?money0(o.est_total):"–"}</td>
    <td class="clip" data-stop="1">${tab==="new"?`<select data-chg="sxassign" data-id="${o.id}" aria-label="Assign salesperson" style="padding:3px 6px">${opts(repNames(),o.sales_rep)}</select>`:esc(o.sales_rep||"")}</td>
    <td class="nw">${sdate(String(o.created_at||"").slice(0,10))}</td></tr>`).join("")||'<tr><td colspan="12" class="mut">No leads here.</td></tr>'}
   </tbody></table></div>${pager("sxpage",s.off,d.total)}`;
  const filters=`<div class="filters"><select data-chg="sxf" data-f="source" aria-label="Source"><option value="">Any source</option>${opts(BOOT.sources,s.source,false)}</select>
    <input type="search" placeholder="Search name, phone, email or quote #" value="${esc(s.q)}" data-chg="sxf" data-f="q" aria-label="Search leads" style="margin-left:auto;max-width:320px"></div>`;
  if(tab==="new"){
    $("#view").innerHTML=head+`<div class="sx-pills">
      <button class="sx-pill ${s.mode==="new_all"?"on":""}" data-act="sxmode" data-m="new_all">All<i>${d.counts.new_all}</i></button>
      <button class="sx-pill ${s.mode==="new_hot"?"on":""}" data-act="sxmode" data-m="new_hot">${fire} Hot<i>${d.counts.new_hot}</i></button>
      <span class="mut sml" style="align-self:center">Hot = move date in the next ${d.hot_days} days, or the lead came in during the last 24 hours.</span></div>`+filters+table;
    return;
  }
  const reps=d.reps||[], tot=reps.reduce((a,r)=>a+r.leads+r.opps,0);
  const repLine=(name,label,n,h)=>`<div class="line ${s.rep===name?"on":""}" data-act="sxrep" data-r="${esc(name)}"><span>${esc(label)}</span><span>${n}${h?` <span class="sml" style="color:var(--orange)">· ${h} hot</span>`:""}</span></div>`;
  $("#view").innerHTML=head+`<div class="sx-split"><div class="card sx-reps"><h3 style="margin-bottom:6px">Salesperson</h3>
     ${repLine("","Everyone",tot,0)}${reps.map(r=>repLine(r.rep,r.rep,r.leads+r.opps,r.hot)).join("")}</div>
   <div><div class="sx-pills">${[["all","All"],["lead","Leads"],["opportunity","Opportunities"]].map(x=>`<button class="sx-pill ${s.stat===x[0]?"on":""}" data-act="sxstat" data-s="${x[0]}">${x[1]}</button>`).join("")}</div>${filters}${table}</div></div>`;
}
Object.assign(ACT,{
 sxmode:el=>{SS.leads.mode=el.dataset.m;SS.leads.off=0;route()},
 sxrep:el=>{SS.leads.rep=el.dataset.r;SS.leads.off=0;route()},
 sxstat:el=>{SS.leads.stat=el.dataset.s;route()},
 sxsort:el=>{SS.leads.sort=el.dataset.k;SS.leads.off=0;route()},
 sxpage:el=>{SS.leads.off=Math.max(0,SS.leads.off+ +el.dataset.d);route()}
});
CHG.sxf=el=>{SS.leads[el.dataset.f]=el.value.trim();SS.leads.off=0;route()};
CHG.sxassign=async el=>{try{await api("save_opp",{id:el.dataset.id,patch:{sales_rep:el.value||null}});BOOT_AT=0;toast("Assigned to "+(el.value||"nobody"))}catch(e){fail(e)}};
/* a click on the assign dropdown must not open the lead */
document.addEventListener("click",e=>{if(e.target.closest("[data-stop]")&&e.target.tagName==="SELECT")e.stopPropagation()},true);

/* ---------- Follow-ups: 3-2-1 and 5x ---------- */
const PLAN321=[3,2,1];                       // touches per day, until the customer picks up
const PLAN5=[{n:1,day:0,t:"Quote call"},{n:2,day:0,t:"Later the same day"},{n:3,day:1,t:"Next morning"},{n:4,day:3,t:"Skip a day"},{n:5,day:4,t:"One day after #4"}];
function daysSince(t){if(!t)return 0;const a=new Date(new Date(t).toLocaleString("en-US",{timeZone:"America/Los_Angeles"}));a.setHours(0,0,0,0);return Math.round((pd(BOOT.today)-a)/864e5)}
function cadence(x){
  const done=num(x.calls_today)+num(x.texts_today);
  if(x.track==="321"){
    const day=Math.min(daysSince(x.created_at),3), need=day<3?PLAN321[day]:0;
    return {track:"3-2-1",label:day<3?`Day ${day+1} of 3`:"3-2-1 finished",need,done,boxes:PLAN321.map((n,i)=>`<span class="${i<day?"done":i===day?"now":""}" title="Day ${i+1}: ${n} touch${n>1?"es":""}">${n}</span>`).join(""),
      next:day<3?`${need} call+message touch${need>1?"es":""} today (call, voicemail, email, text)`:"No pickup after 3 days: keep on 5x if they replied, or mark lost"};
  }
  const start=x.f5_start||x.created_at, day=daysSince(start);
  const cur=PLAN5.filter(s=>s.day===day), nextS=PLAN5.find(s=>s.day>day);
  const need=cur.length, step=cur.length?cur[cur.length-1].n:(nextS?null:6);
  return {track:"5x",label:step===6?"5x finished":cur.length?`Follow-up #${cur.map(c=>c.n).join(" & #")}`:`Next: #${nextS.n} on ${mdate(addDays(BOOT.today,nextS.day-day))}`,need,done,
    boxes:PLAN5.map(s=>`<span class="${s.day<day?"done":s.day===day?"now":""}" title="#${s.n}: ${s.t}">${s.n}</span>`).join(""),
    next:step===6?"All 5 follow-ups done: mark as lost with a reason if no answer":cur.length?cur.map(c=>"#"+c.n+" "+c.t).join(", ")+" (call, message, email, text)":"Nothing due today"};
}
async function sxFollowups(head){
  const f=SS.fu, d=await sapi("followups",{rep:f.rep});
  const rows=d.map(x=>({...x,c:cadence(x)})).filter(x=>f.track==="all"||(f.track==="321"&&x.c.track==="3-2-1")||(f.track==="5x"&&x.c.track==="5x"));
  const due=rows.filter(x=>x.c.need>0), behind=due.filter(x=>x.c.done<x.c.need);
  const tbl=list=>`<div class="tw"><table class="tight"><thead><tr><th>Quote #</th><th>Customer</th><th>Phone</th><th>Plan</th><th>Where they are</th><th>Today</th><th>What to do</th><th>Move date</th><th class="r">Est.</th><th>Salesperson</th></tr></thead><tbody>
   ${list.map(x=>{const c=x.c,ok=c.need===0||c.done>=c.need;return `<tr class="row" data-act="open" data-id="${x.id}"><td><a href="#" data-act="open" data-id="${x.id}">${x.quote_number}</a></td><td class="clip"><b>${who(x)}</b><div class="mut sml">${esc(x.lead_status||"")}</div></td><td class="nw">${esc(x.phone||"")}</td>
    <td><b>${c.track}</b></td><td><div class="sx-cad">${c.boxes}</div><div class="sml mut">${esc(c.label)}</div></td>
    <td class="nw">${c.need?`<span class="${ok?"sx-good":"sx-badc"}">${c.done} / ${c.need}</span>`:'<span class="mut">—</span>'}${x.talked_today?' <span class="sml sx-good">talked</span>':""}</td>
    <td class="sml">${esc(c.next)}${x.task?`<div class="mut">Task: ${esc(x.task)}${x.task_due?" · "+sdate(x.task_due):""}</div>`:""}</td>
    <td class="nw">${sdate(x.service_date)}</td><td class="r">${x.est_total!=null?money0(x.est_total):"–"}</td><td class="clip">${esc(x.sales_rep||"")}</td></tr>`}).join("")||'<tr><td colspan="10" class="mut">Nothing here.</td></tr>'}</tbody></table></div>`;
  const reps=[...new Set(d.map(x=>x.sales_rep||"(Unassigned)"))];
  $("#view").innerHTML=head+`<div class="cards">
    <div class="card stat"><span class="l">Follow-ups due today</span><b>${due.length}</b><span class="s">leads with a touch planned today</span></div>
    <div class="card stat"><span class="l">Behind today</span><b style="color:${behind.length?"var(--bad)":"var(--accent)"}">${behind.length}</b><span class="s">fewer calls/texts than the plan asks</span></div>
    <div class="card stat"><span class="l">On 3-2-1</span><b>${rows.filter(x=>x.c.track==="3-2-1").length}</b><span class="s">haven't spoken yet</span></div>
    <div class="card stat"><span class="l">On 5x</span><b>${rows.filter(x=>x.c.track==="5x").length}</b><span class="s">spoke to them / quoted</span></div></div>
   <div class="filters"><div class="sx-pills" style="margin:0">${[["all","All"],["321","3-2-1 (not reached)"],["5x","5x (quoted)"]].map(t=>`<button class="sx-pill ${f.track===t[0]?"on":""}" data-act="sxtrack" data-t="${t[0]}">${t[1]}</button>`).join("")}</div>
    <select data-chg="sxfurep" aria-label="Salesperson" style="margin-left:auto;width:auto"><option value="">Any salesperson</option>${opts(reps,f.rep,false)}</select></div>
   <div class="card" style="margin-bottom:12px"><div class="sml"><b>3-2-1</b> (until the customer picks up): day 1 = 3 touches (right away, ~15 min later, once more before 8 pm), day 2 = 2 (morning, afternoon), day 3 = 1 (morning). &nbsp; <b>5x</b> (after they pick up): #1 the quote call, #2 later that day, #3 next morning, #4 skip a day, #5 the day after. Every touch is a call + voicemail + email + text. "Today" counts outgoing RingCentral calls and texts since midnight.</div></div>
   <h3 style="margin:4px 0 8px">Due today</h3>${tbl(due)}
   <h3 style="margin:18px 0 8px">Everyone else on a follow-up plan</h3>${tbl(rows.filter(x=>x.c.need===0))}`;
}
Object.assign(ACT,{sxtrack:el=>{SS.fu.track=el.dataset.t;route()}});
CHG.sxfurep=el=>{SS.fu.rep=el.value;route()};

/* ---------- Sales Goals ---------- */
async function sxGoals(head){
  const g=SS.goals, d=await sapi("goals",{month:g.month}), G=goalsOf(d.goals), t=d.totals, adm=BOOT.me.role==="admin";
  let dash={}; try{dash=await api("sales_dash")}catch(_){}
  const a=dash.actions||{};
  const bar=(v,goal)=>`<div class="sx-bar"><i style="width:${Math.min(100,pct(v,goal))}%"></i></div>`;
  const rate=t.leads?pct(t.booked,t.leads):0;
  const [yy,mm]=d.month.split("-").map(Number), prev=new Date(yy,mm-2,1), next=new Date(yy,mm,1), mkey=x=>x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0");
  const mname=new Date(yy,mm-1,1).toLocaleDateString("en-US",{month:"long",year:"numeric"});
  const dim=new Date(yy,mm,0).getDate(), isNow=d.month===BOOT.today.slice(0,7), dayN=isNow?+BOOT.today.slice(8,10):dim, pace=dayN/dim;
  const srcRows=(d.sources||[]).map(s=>{const r=pct(s.booked,s.leads),goal=rateFor(G,s.source);return `<tr><td>${esc(s.source)}</td><td class="r">${s.leads}</td><td class="r">${s.quoted}</td><td class="r">${s.booked}</td><td class="r">${s.lost}</td><td class="r">${money0(s.booked_amt)}</td><td class="r"><span class="${r>=goal?"sx-good":r>=goal/2?"sx-warnc":"sx-badc"}">${r}%</span></td><td class="r">${goal}%</td></tr>`}).join("");
  const repRows=(d.reps||[]).map(r=>{const br=pct(r.booked,r.leads);return `<tr><td>${esc(r.rep)}</td><td class="r">${r.leads}</td><td class="r">${r.quotes}</td><td class="r">${r.booked}</td><td class="r">${money0(r.booked_amt)}</td><td class="r">${br}%</td><td class="r">${money0(r.booked_amt*0.04+r.booked*4)}</td></tr>`}).join("");
  const mx=Math.max(1,...(d.daily||[]).map(x=>num(x.amt)));
  const byDay=Object.fromEntries((d.daily||[]).map(x=>[x.d,x]));
  const bars=Array.from({length:dim},(_,i)=>{const k=d.month+"-"+String(i+1).padStart(2,"0"),x=byDay[k];return `<div title="${k}: ${x?x.n+" booked, "+money0(x.amt):"nothing booked"}"><i style="height:${x?Math.max(4,Math.round(num(x.amt)/mx*100)):0}%"></i><span>${(i+1)%5===0||i===0?i+1:""}</span></div>`}).join("");
  const arow=(label,k)=>{const v=a[k]||[0,0,0];return `<tr><td>${label}</td><td class="r">${v[0]}</td><td class="r">${v[1]}</td><td class="r">${v[2]}</td></tr>`};
  $("#view").innerHTML=head+`<div class="filters"><button class="btn sm" data-act="sxmonth" data-m="${mkey(prev)}">‹</button><b style="font-size:16px">${mname}</b><button class="btn sm" data-act="sxmonth" data-m="${mkey(next)}">›</button><span class="sp"></span>${adm?`<button class="btn sm" data-act="sxgoaledit">${ic("edit")}Edit goals</button>`:""}</div>
  <div class="cards">
   <div class="card stat"><span class="l">Booked revenue vs goal</span><b>${money0(t.booked_amt)} <span class="mut sml">/ ${money0(G.revenue)}</span></b>${bar(t.booked_amt,G.revenue)}<span class="s">${pct(t.booked_amt,G.revenue)}% of goal${isNow?` · on pace for ${money0(pace?t.booked_amt/pace:0)}`:""}</span></div>
   <div class="card stat"><span class="l">Jobs booked vs goal</span><b>${t.booked} <span class="mut sml">/ ${G.bookings}</span></b>${bar(t.booked,G.bookings)}<span class="s">${pct(t.booked,G.bookings)}% of goal</span></div>
   <div class="card stat"><span class="l">Leads this month</span><b>${t.leads}</b><span class="s">${t.lost} lost or bad · booking rate ${rate}%</span></div>
   <div class="card stat"><span class="l">Moves this month</span><b>${t.moves} / ${money0(t.moves_amt)}</b><span class="s">jobs with a move date in ${esc(mname.split(" ")[0])}</span></div></div>
  <div class="cols">
   <div class="card" style="grid-column:1/-1"><h3>Booked by day</h3><div class="bars">${bars}</div></div>
   <div class="card"><h3>Booking rate by source</h3><div class="tw"><table class="tight"><thead><tr><th>Source</th><th class="r">Leads</th><th class="r">Quoted</th><th class="r">Booked</th><th class="r">Lost</th><th class="r">Booked $</th><th class="r">Rate</th><th class="r">Goal</th></tr></thead><tbody>${srcRows||'<tr><td colspan="8" class="mut">No leads this month.</td></tr>'}</tbody></table></div></div>
   <div class="card"><h3>Salespeople</h3><div class="tw"><table class="tight"><thead><tr><th>Salesperson</th><th class="r">Leads</th><th class="r">Quotes</th><th class="r">Booked</th><th class="r">Booked $</th><th class="r">Rate</th><th class="r">Commission*</th></tr></thead><tbody>${repRows||'<tr><td colspan="7" class="mut">Nothing yet.</td></tr>'}</tbody></table></div>
     <p class="mut sml" style="margin:8px 0 0">*4% of booked estimates + $4 per booked job. Hourly pay ($4 per Tahometer hour) is not included.</p></div>
   <div class="card"><h3>Sales report · activity</h3><table><thead><tr><th></th><th class="r">Today</th><th class="r">Week</th><th class="r">Month</th></tr></thead><tbody>${arow("Calls","call")}${arow("Texts","text")}${arow("Emails","email")}${arow("Notes","note")}${arow("Quotes sent","quote")}</tbody></table>
     <p class="mut sml" style="margin:8px 0 0">Today's leads: ${num((BOOT.kpi||{}).leads_today)} · last 7 days: ${num((BOOT.kpi||{}).leads_7d)}. The evening sales report email uses the same numbers.</p></div>
  </div>`;
}
Object.assign(ACT,{
 sxmonth:el=>{SS.goals.month=el.dataset.m;route()},
 sxgoaledit:async()=>{let d;try{d=await sapi("goals",{month:SS.goals.month})}catch(e){return fail(e)}const G=goalsOf(d.goals);
   const srcs=[...new Set([...Object.keys(G.rates).filter(k=>k!=="_other"),...(BOOT.sources||[]).slice(0,10)])];
   modal(`<h2>Sales goals</h2><div class="grid" style="margin-top:8px">${fld("Booked revenue goal per month $","g_rev",G.revenue,"number")}${fld("Jobs booked goal per month","g_book",G.bookings,"number")}${fld("Hot lead = move within (days)","g_hot",G.hot_days,"number")}${fld("Google review link (for review requests)","g_rev_url",G.review_url,"text","w2")}</div>
    <h3 style="margin:12px 0 6px">Booking-rate goal by source (%)</h3><div class="grid">${srcs.map((s,i)=>fld(s,"g_src_"+i,G.rates[s]??"","number")).join("")}${fld("All other sources","g_src_other",G.rates._other,"number")}</div>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxgoalsave" data-n="${srcs.length}" data-srcs="${esc(JSON.stringify(srcs))}">Save goals</button></div>`,true)},
 sxgoalsave:async el=>{const srcs=JSON.parse(el.dataset.srcs),rates={_other:num($("#g_src_other").value)};srcs.forEach((s,i)=>{const v=$("#g_src_"+i).value;if(v!=="")rates[s]=num(v)});
   const goals={revenue:num($("#g_rev").value),bookings:num($("#g_book").value),hot_days:Math.max(1,num($("#g_hot").value)||14),review_url:$("#g_rev_url").value.trim(),rates};
   try{await sapi("goals_save",{goals});closeModal();toast("Goals saved");route()}catch(e){fail(e)}}
});

/* =====================================================================
   LEAD PAGE
   ===================================================================== */
const OTABS=[["profile","Customer Profile"],["sales","Sales"],["estimate","Estimate"],["storage","Storage"],["files","Files & Photos"],["accounting","Accounting"],["claims","Claims"]];
const origTabSales=window.tabSales, origTabEstimate=window.tabEstimate, origTimeline=window.timeline, origInfoCard=window.infoCard, origPayCard=window.payCard;

async function loadX(force){
  const id=P&&P.opp.id; if(!id) return;
  if(!force&&X.id===id&&X.data) return;
  if(X.loading===id) return; X.loading=id;
  try{X.data=await sapi("opp_extra",{id});X.id=id}catch(e){X.data={system:[],emails:[],files:[],claims:[],reviews:[],automations:[]};X.id=id;console.warn(e)}
  finally{X.loading=false}
  if((location.hash||"").slice(1)==="opp"&&P&&P.opp.id===id) renderOpp();
}
const XD=()=>X.id===(P&&P.opp.id)&&X.data?X.data:null;

function progress(o){
  const steps=[["new","New Lead"],["lead","Lead In Progress"],["opportunity","Opportunity"],["booked","Booked"],["completed","Completed"],["closed","Closed"]];
  const lostish=["lost","cancelled","bad_lead"].includes(o.status);
  let cur=o.status==="lead"&&(!o.lead_status||/new lead/i.test(o.lead_status))&&daysSince(o.created_at)<1?"new":o.status;
  const idx=steps.findIndex(s=>s[0]===cur);
  return `<div class="sx-steps" aria-label="Progress">${steps.map((s,i)=>`<div class="${lostish?"":i<idx?"done":i===idx?"cur":""}">${s[1]}</div>`).join("")}${lostish?`<div class="lost">${esc(STAT[o.status]||o.status)}</div>`:""}</div>`;
}
window.oppHead=function(){
  const o=P.opp,nt=nextTask(),xd=XD();
  const rc="+1"+String(o.phone||"").replace(/\D/g,"").slice(-10);
  if(!OTABS.some(t=>t[0]===ST.otab)) ST.otab="sales";
  return `<a href="#" class="kick" data-act="backsales">‹ Back to Sales</a>
  <div class="ohead"><div><h1>${who(o)} <button class="btn link sml" data-act="editcust" title="Edit customer">${ic("edit")}</button></h1>
    <div style="margin-top:4px">${ic("phone")} ${o.phone?`<a href="tel:${esc(o.phone)}">${esc(o.phone)}</a> <a class="btn sm" style="padding:2px 8px" target="_blank" rel="noopener" href="https://app.ringcentral.com/r/call?number=${encodeURIComponent(rc)}">Call in RingCentral</a>`:'<span class="mut">no phone</span>'} &nbsp; ${ic("mail")} ${o.email?`<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>`:'<span class="mut">no email</span>'}
     ${xd&&xd.lead_price?` &nbsp; <span class="chip gray">Lead price $${esc(xd.lead_price)}</span>`:""}</div></div><span class="sp"></span>
    <div style="text-align:right"><div class="sml mut">Quote #</div><div style="font-size:20px;font-weight:700">${o.quote_number}</div></div>
    <div class="sml" style="min-width:150px;padding-left:14px;border-left:1px solid var(--line)"><div class="mut">Next follow-up</div>${nt?`<b style="color:${nt.due_at<=BOOT.today?"var(--bad)":"var(--link)"}">${esc(cap(nt.task_type||"Follow up"))} ${sdate(nt.due_at)}</b>`:'<span class="mut">none scheduled</span>'}
     <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="btn soft sm" data-act="followmodal">${ic("clock")}Create follow-up</button><button class="btn sm" data-act="sxreview">★ Review request</button></div></div></div>
  ${progress(o)}
  ${subtabs("otab",ST.otab,OTABS)}`;
};
window.renderOpp=function(){
  $("#view").innerHTML=`<div class="owrap">`+oppHead()+`<div id="obody"></div></div>`;
  ({profile:tabProfile,sales:origTabSales,estimate:sxEstimate,storage:tabStorage,files:tabFiles,accounting:window.tabAccounting,claims:tabClaims})[ST.otab]();
  if(!XD()) loadX();
};
ACT.backsales=()=>{go("sales")};

/* timeline: add Smart Moving system events and emails */
window.timeline=function(){
  const ev=origTimeline(), xd=XD(); if(!xd) return ev;
  const seen=new Set(ev.map(e=>String(e.t).slice(0,16)+"|"+String(e.body||"").slice(0,40)));
  (xd.system||[]).forEach(a=>{const k=String(a.at).slice(0,16)+"|"+String(a.body||"").slice(0,40);if(seen.has(k))return;seen.add(k);
    ev.push({t:a.at,kind:"status",title:a.author==="System User"?"System":a.author==="Customer"?"Customer":"Update",body:a.body,who:a.author,src:"Smart Moving"})});
  (xd.emails||[]).forEach(m=>ev.push({t:m.at,kind:"email",dir:String(m.direction||"").toLowerCase(),title:cap(m.direction||"")+" email"+(m.subject?": "+m.subject:""),body:m.body,who:[m.from&&"from "+m.from,m.to&&"to "+m.to].filter(Boolean).join(" · "),src:m.mailbox||"Email"}));
  return ev.sort((a,b)=>String(b.t).localeCompare(String(a.t)));
};

/* information column */
window.infoCard=function(){
  const o=P.opp,ex=o.extra||{},xd=XD();
  const txt=(k,v,ph)=>`<input data-chg="sxextra" data-k="${k}" value="${esc(v||"")}" placeholder="${esc(ph||"")}" aria-label="${esc(k)}">`;
  let h=origInfoCard();
  const add=`<span>Branch</span>${txt("branch",ex.branch||"National City (San Diego)")}
   <span>Assigned estimator</span><select data-chg="sxextra" data-k="estimator" aria-label="Estimator">${opts(repNames(),ex.estimator||o.sales_rep)}</select>
   <span>Referral</span>${txt("referral",ex.referral,"Who referred them")}
   ${xd&&xd.routed_to?`<span>Lead routed to</span><span>${esc(xd.routed_to)}</span>`:""}
   ${xd&&xd.lead_price?`<span>Lead price</span><span>$${esc(xd.lead_price)}</span>`:""}
   <span>Created</span><span>${fts(o.created_at)}</span>`;
  return h.replace(/<\/div>\s*(<p class="mut sml"[^>]*>Copied from Smart Moving<\/p>)?\s*<\/div>\s*$/,m=>add+m);
};
CHG.sxextra=async el=>{try{setBundle(await sapi("extra_save",{id:P.opp.id,key:el.dataset.k,value:el.value}));toast("Saved")}catch(e){fail(e)}};

function mailchimpCard(){
  const xd=XD(),o=P.opp; if(!xd) return `<div class="card"><h3>Mailchimp</h3><p class="mut sml">Loading…</p></div>`;
  const m=xd.mailchimp;
  const body=!o.email?'<p class="mut sml" style="margin:0">No email on this lead, so it can\'t be in Mailchimp.</p>'
   :!m?`<p class="sml" style="margin:0"><span class="dot" style="background:var(--muted)"></span> Not connected: <b>${esc(o.email)}</b> is not on the Mailchimp list.</p>`
   :`<div class="kv"><span>Status</span><span><span class="dot" style="background:${m.status==="subscribed"?"var(--accent)":"var(--bad)"}"></span>${esc(cap(m.status))}</span><span>Audience</span><span>${esc(m.list_name||"")}</span><span>Rating</span><span>${"★".repeat(num(m.member_rating))}${"☆".repeat(Math.max(0,5-num(m.member_rating)))}</span><span>Opens / clicks</span><span>${num(m.opens)}% / ${num(m.clicks)}%</span><span>Last change</span><span>${fts(m.last_changed)}</span></div>`;
  return `<div class="card"><div class="ch"><h3>${ic("mail")} Mailchimp</h3><span class="sp"></span>${m?'<span class="chip">Connected</span>':""}</div>${body}${xd.mailchimp_synced?`<p class="mut sml" style="margin:8px 0 0">List copied ${fts(xd.mailchimp_synced)}</p>`:""}</div>`;
}
function automationCard(){
  const xd=XD(); if(!xd||!(xd.automations||[]).length) return "";
  return `<div class="card"><h3>${ic("flag")} Automations</h3>${xd.automations.map(a=>`<div class="line"><span>${esc(a)}</span><span class="chip gray">started</span></div>`).join("")}</div>`;
}
const origRelated=window.relatedCard;
window.relatedCard=function(){return mailchimpCard()+automationCard()+origRelated()};

/* stops with Zillow links */
window.stopsCard=function(){
  const o=P.opp,x=(o.extra||{}).stops||{},d=(p,k)=>{const e=x[k]||{};return [o[p+"_type"],e.unit?"Unit "+e.unit:"",e.parking?"Parking: "+e.parking:"",num(e.flights)?num(e.flights)+" flight(s)":"",e.elevator?"Elevator: Yes":"",num(e.walk)?"Long walk":""].filter(Boolean).join(" | ")};
  return `<div class="card"><div class="ch"><h3>${ic("pin")} Stops</h3><span class="sp"></span><button class="btn link sml" data-act="editstops">Edit</button></div>
   <div class="stop"><div><div class="k">Dispatch</div><span class="mut">${esc(SET.company.address||"")}</span></div></div>
   <div class="stop"><div><div class="k">Pick-up · origin</div>${zlink(addrOf(o,"origin"))}<div class="mut sml">${esc(d("origin","origin"))}</div></div></div>
   <div class="stop"><div><div class="k">Drop-off · destination</div>${zlink(addrOf(o,"dest"))}<div class="mut sml">${esc(d("dest","dest"))}</div></div></div>
   <div class="sml" style="margin-top:8px">${num(EST.rt_miles)?`Round trip <b>${num(EST.rt_miles)} mi</b>`:'<span style="color:var(--warn)">Round-trip miles not entered</span>'} · <a href="${esc(mapsUrl())}" target="_blank" rel="noopener">Route in Google Maps</a></div></div>`;
};

/* ---------- Customer Profile ---------- */
function tabProfile(){
  const o=P.opp,xd=XD()||{},ex=o.extra||{};
  const quotes=[{id:o.id,quote_number:o.quote_number,status:o.status,service_date:o.service_date,est_total:o.est_total,actual_total:o.actual_total,origin_city:o.origin_city,dest_city:o.dest_city,cur:1},...P.related];
  $("#obody").innerHTML=`<div class="two"><div class="stack">
   <div class="card"><div class="ch"><h3>${ic("users")} Customer</h3><span class="sp"></span><button class="btn sm" data-act="editcust">${ic("edit")}Edit</button></div>
    <div class="kv"><span>Name</span><span><b>${who(o)}</b></span><span>Phone</span><span>${esc(o.phone||"—")}</span><span>Email</span><span>${esc(o.email||"—")}</span>
    <span>Source</span><span>${esc(o.source||"—")}</span><span>Customer since</span><span>${sdate(String(quotes.map(q=>q.created_at||o.created_at).sort()[0]||"").slice(0,10))}</span>
    <span>Smart Moving customer</span><span>${esc(o.sm_customer_id||"—")}</span></div></div>
   <div class="card"><h3>Opportunities and jobs (${quotes.length})</h3><div class="tw"><table class="tight"><thead><tr><th>Quote #</th><th>Status</th><th>Move date</th><th>From → To</th><th class="r">Total</th></tr></thead><tbody>
    ${quotes.map(q=>`<tr class="row" data-act="open" data-id="${q.id}"><td>${q.cur?"<b>"+q.quote_number+"</b> (this one)":q.quote_number}</td><td>${bdg(q.status)}</td><td>${sdate(q.service_date)}</td><td>${esc(cap(q.origin_city||""))}${q.dest_city?" → "+esc(cap(q.dest_city)):""}</td><td class="r">${money0(q.actual_total??q.est_total)}</td></tr>`).join("")}</tbody></table></div></div>
   <div class="card"><h3>★ Reviews</h3>${(xd.reviews||[]).map(r=>`<div class="line"><span><b>${"★".repeat(Math.round(num(r.rating)))}</b> ${esc(r.platform||"")}<small>${esc(r.comment||"")}</small></span><span class="sml">${sdate(String(r.at||"").slice(0,10))}</span></div>`).join("")||'<p class="mut sml">No review from this customer found yet.</p>'}
    ${ex.review_request?`<p class="sml" style="margin:8px 0 0">Review requested ${fts(ex.review_request.at)} by ${esc(ex.review_request.by||"")} (${esc(ex.review_request.channel||"")})</p>`:""}
    <button class="btn sm" data-act="sxreview" style="margin-top:8px">★ Send review request</button></div>
  </div><div class="stack">${infoCard()}${mailchimpCard()}${stopsCard()}</div></div>`;
}

/* ---------- Storage ---------- */
function tabStorage(){
  const s=(P.opp.extra||{}).storage||{};
  const f=(l,k,t)=>fld(l,"sto_"+k,s[k],t||"text");
  $("#obody").innerHTML=`<div class="two"><div class="stack"><div class="card"><div class="ch"><h3>${ic("box")} Storage</h3><span class="sp"></span>${s.active?'<span class="chip">In storage</span>':'<span class="chip gray">Not in storage</span>'}</div>
   <div class="grid">${f("Facility","facility")}${f("Unit / vault numbers","unit")}${f("Vaults","vaults","number")}${f("Cubic feet","cuft","number")}${f("Monthly rate $","rate","number")}${f("Move-in date","start","date")}${f("Move-out date","end","date")}${f("Next bill date","next_bill","date")}${fld("Notes","sto_note",s.note,"text","w2")}
   <label class="chk"><input type="checkbox" id="sto_active" ${s.active?"checked":""}> Items are in storage now</label></div>
   <div style="margin-top:10px"><button class="btn pri sm" data-act="sxstosave">Save storage</button></div></div></div>
   <div class="stack">${infoCard()}</div></div>`;
}
ACT.sxstosave=async()=>{const v={};["facility","unit","vaults","cuft","rate","start","end","next_bill"].forEach(k=>v[k]=$("#sto_"+k).value);v.note=$("#sto_note").value;v.active=$("#sto_active").checked;
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"storage",value:v,log:"Storage details updated"}));toast("Storage saved");renderOpp()}catch(e){fail(e)}};

/* ---------- Files & Photos ---------- */
function tabFiles(){
  const xd=XD(), links=((P.opp.extra||{}).files)||[];
  const all=[...((xd&&xd.files)||[]),...links];
  const docs=(P.signatures||[]);
  $("#obody").innerHTML=`<div class="stack">
   <div class="card"><div class="ch"><h3>${ic("doc")} Signed documents</h3></div>${P.opp.signed_at?`<div class="line"><span>Estimate signed by ${esc(P.opp.signed_name||"")}<small>${fts(P.opp.signed_at)}</small></span><button class="btn sm" data-act="signedview">Open</button></div>`:""}
    ${docs.map(g=>`<div class="line"><span>${esc(g.doc_title||"Document")}<small>${esc(g.signed_name||"")} · ${fts(g.signed_at)}</small></span><span>${money(g.total)}</span></div>`).join("")||(P.opp.signed_at?"":'<p class="mut sml" style="margin:0">Nothing signed yet.</p>')}</div>
   <div class="card"><div class="ch"><h3>Files &amp; photos (${all.length})</h3><span class="sp"></span><button class="btn sm" data-act="sxfileadd">${ic("plus")}Add a link</button></div>
    ${!xd?'<p class="mut">Loading…</p>':all.length?`<div class="sx-files">${all.map(f=>`<a href="${esc(f.url)}" target="_blank" rel="noopener">${/\.(jpe?g|png|gif|webp|heic)(\?|$)/i.test(f.url||f.name||"")?ic("box"):ic("doc")} ${esc(f.name||"File")}<div class="mut sml">${esc(f.category||"")}${f.at?" · "+sdate(String(f.at).slice(0,10)):""}</div></a>`).join("")}</div>`
     :'<p class="mut sml" style="margin:0">No files or photos yet. Photos from Smart Moving copy over here once the Smart Moving export is in. You can add a link to a photo, video or Google Drive folder now.</p>'}</div></div>`;
}
ACT.sxfileadd=()=>modal(`<h2>Add a file link</h2><div class="grid" style="grid-template-columns:1fr;margin-top:8px">${fld("Name","fl_name","")}${fld("Link (Google Drive, photo, video)","fl_url","")}<label>Kind<select id="fl_cat"><option>Photo</option><option>Video</option><option>Document</option><option>Inventory</option></select></label></div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxfilesave">Add</button></div>`);
ACT.sxfilesave=async()=>{const url=$("#fl_url").value.trim();if(!/^https?:\/\//.test(url))return toast("Paste a full link starting with https://",true);
  const list=[...(((P.opp.extra||{}).files)||[]),{name:$("#fl_name").value.trim()||"File",url,category:$("#fl_cat").value,at:new Date().toISOString(),by:meRep()}];
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"files",value:list,log:"File added: "+($("#fl_name").value.trim()||url)}));closeModal();toast("Added");renderOpp()}catch(e){fail(e)}};

/* ---------- Claims ---------- */
function tabClaims(){
  const xd=XD(), mine=((P.opp.extra||{}).claims)||[], cases=(xd&&xd.claims)||[];
  $("#obody").innerHTML=`<div class="stack"><div class="card"><div class="ch"><h3>${ic("flag")} Claims</h3><span class="sp"></span><button class="btn sm" data-act="sxclaimadd">${ic("plus")}New claim</button></div>
   <div class="tw"><table class="tight"><thead><tr><th>Opened</th><th>Claim / case</th><th>Status</th><th>What happened</th><th class="r">Amount</th></tr></thead><tbody>
   ${[...mine.map(c=>({opened_at:c.at,case_number:"CRM",subject:c.item,status:c.status,summary:c.note,amount:c.amount})),...cases].map(c=>`<tr><td class="nw">${sdate(String(c.opened_at||"").slice(0,10))}</td><td>${esc(c.case_number||"")}<div class="mut sml">${esc(c.subject||"")}</div></td><td>${esc(c.status||"")}</td><td class="sml">${esc(c.summary||"")}</td><td class="r">${c.amount!=null?money(c.amount):"—"}</td></tr>`).join("")||'<tr><td colspan="5" class="mut">No claims on this job.</td></tr>'}
   </tbody></table></div></div></div>`;
}
ACT.sxclaimadd=()=>modal(`<h2>New claim</h2><div class="grid" style="margin-top:8px">${fld("Damaged / missing item","cl_item","","text","w2")}${fld("Amount asked $","cl_amt","","number")}<label>Status<select id="cl_st"><option>Open</option><option>Waiting on customer</option><option>Paid</option><option>Denied</option><option>Closed</option></select></label>${fld("What happened","cl_note","","text","w2")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxclaimsave">Save claim</button></div>`,true);
ACT.sxclaimsave=async()=>{const c={item:$("#cl_item").value.trim(),amount:$("#cl_amt").value===""?null:num($("#cl_amt").value),status:$("#cl_st").value,note:$("#cl_note").value.trim(),at:new Date().toISOString(),by:meRep()};
  if(!c.item)return toast("Say what was damaged or missing",true);
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"claims",value:[...(((P.opp.extra||{}).claims)||[]),c],log:"Claim opened: "+c.item}));closeModal();toast("Claim saved");renderOpp()}catch(e){fail(e)}};

/* ---------- Review request ---------- */
ACT.sxreview=async()=>{
  let G=DEFAULT_GOALS; try{G=goalsOf((await sapi("goals",{})).goals)}catch(_){}
  const o=P.opp, first=String(o.customer_name||"").trim().split(/\s+/)[0]||"there", link=G.review_url||"";
  const msg=`Hey, ${first}! Please take a minute to rate the quality of the service by clicking the button below. When you submit your feedback you will be automatically entered into a monthly drawing to win $500. We value your input and will use this feedback to improve our services. \n\nJust a reminder that copy-paste to another platform is perfectly fine.\nhttps://www.yelp.com/biz/elite-furniture-moving-san-diego-3\n${link||"https://g.page/r/CfHBZLkNrD3OEBM/review"}`;
  modal(`<h2>Review request</h2><p class="mut sml" style="margin:6px 0 0">Smart Moving's "Move Review Survey" wording.</p>
   <label style="margin-top:8px">Message<textarea id="rv_msg" style="min-height:110px">${esc(msg)}</textarea></label>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap"><button class="btn" data-act="closemodal">Cancel</button>
    ${o.email?`<a class="btn" data-act="sxrevmail" href="#">Send by email</a>`:""}${o.phone?`<button class="btn pri" data-act="sxrevtext">Send text from (619) 731-0745</button>`:""}</div>`);
};
async function logReview(channel){try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"review_request",value:{at:new Date().toISOString(),by:meRep(),channel},log:"Review request sent by "+channel}))}catch(e){console.warn(e)}}
ACT.sxrevtext=async el=>{const body=$("#rv_msg").value.trim();el.disabled=true;el.textContent="Sending…";
  try{setBundle(await api("sms_send",{opp_id:P.opp.id,body}));await logReview("text");closeModal();toast("Review request texted");renderOpp()}catch(e){el.disabled=false;el.textContent="Send text from (619) 731-0745";fail(e)}};
ACT.sxrevmail=async()=>{const body=$("#rv_msg").value.trim(),o=P.opp;
  window.open("mailto:"+encodeURIComponent(o.email)+"?subject="+encodeURIComponent("How did your move go?")+"&body="+encodeURIComponent(body),"_blank");
  await logReview("email");closeModal();toast("Email opened and logged");renderOpp()};

/* =====================================================================
   ESTIMATE TAB additions: route legs, Zillow, survey, box delivery, tasks, payment options
   ===================================================================== */
const OFFICE=()=>SET.company.address||"1720 Cleveland Ave, National City, CA 91950";
function legsHtml(){
  const o=P.opp,L=((o.extra||{}).legs)||null, a1=addrOf(o,"origin"), a2=addrOf(o,"dest");
  const leg=(lbl,i)=>{const l=L&&L.legs&&L.legs[i];return `<div class="sx-drive">↓ ${lbl}: ${l?`<b>${l.mi} mi</b> · ${l.min} min`:"—"}</div>`};
  const tot=L?L.legs.reduce((s,l)=>s+num(l.mi),0):0, tmin=L?L.legs.reduce((s,l)=>s+num(l.min),0):0;
  return `<div class="card"><div class="ch"><h3>${ic("truck")} Stops &amp; route</h3><span class="sp"></span><button class="btn sm" data-act="sxlegs">Calculate miles</button><button class="btn link sml" data-act="editstops" style="margin-left:8px">Edit stops</button></div>
   <div class="sx-leg"><span class="dot2"></span><div><div class="k sml mut">DISPATCH</div>${esc(OFFICE())}</div><span></span></div>${leg("Office to origin",0)}
   <div class="sx-leg"><span class="dot2 o"></span><div><div class="k sml mut">PICK-UP</div>${zlink(a1)}</div>${o.origin_type?`<span class="chip gray">${esc(o.origin_type)}</span>`:"<span></span>"}</div>${leg("Origin to destination",1)}
   <div class="sx-leg"><span class="dot2 d"></span><div><div class="k sml mut">DELIVERY</div>${zlink(a2)}</div>${o.dest_type?`<span class="chip gray">${esc(o.dest_type)}</span>`:"<span></span>"}</div>${leg("Destination to office",2)}
   <div class="sx-leg"><span class="dot2"></span><div><div class="k sml mut">DISPATCH</div>${esc(OFFICE())}</div><span></span></div>
   <div class="kv" style="margin-top:8px"><span>Total travel</span><span>${L?`<b>${r1(tot)} mi</b> · ${Math.floor(tmin/60)} h ${Math.round(tmin%60)} min driving`:'<span style="color:var(--warn)">Press “Calculate miles”</span>'}</span>
   <span>Round-trip miles (used for fuel)</span><span>${num(EST.rt_miles)||"—"}</span><span>Map</span><span><a href="${esc(mapsUrl())}" target="_blank" rel="noopener">Open route in Google Maps</a></span></div>
   ${L?`<p class="mut sml" style="margin:6px 0 0">Calculated ${fts(L.at)}. Driving miles from OpenStreetMap; check against Google Maps for long trips.</p>`:""}</div>`;
}
async function geocode(q){
  const r=await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=us&q="+encodeURIComponent(q),{headers:{"Accept-Language":"en"}});
  const j=await r.json(); if(!j[0]) throw new Error("Couldn't find this address on the map: "+q); return [num(j[0].lon),num(j[0].lat)];
}
ACT.sxlegs=async el=>{
  const o=P.opp,a1=addrOf(o,"origin"),a2=addrOf(o,"dest");
  if(!a1||!a2) return toast("Enter the pick-up and delivery addresses first (Edit stops)",true);
  el.disabled=true;el.textContent="Calculating…";
  try{
    const pts=[]; for(const a of [OFFICE(),a1,a2]){pts.push(await geocode(a));await new Promise(r=>setTimeout(r,1100))}
    const seq=[pts[0],pts[1],pts[2],pts[0]];
    const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+seq.map(p=>p.join(",")).join(";")+"?overview=false");
    const j=await r.json(); if(j.code!=="Ok") throw new Error("The route service didn't answer. Try again in a minute.");
    const legs=j.routes[0].legs.map(l=>({mi:r1(l.distance/1609.344),min:Math.round(l.duration/60)}));
    const rt=Math.round(legs.reduce((s,l)=>s+l.mi,0)), od=Math.round(legs[1].mi);
    setBundle(await sapi("extra_save",{id:o.id,key:"legs",value:{legs,at:new Date().toISOString()},log:`Route calculated: ${rt} round-trip miles`}));
    EST.rt_miles=String(rt); EST.od_miles=String(od);
    if(typeof queueSave==="function") queueSave(); CALC=calcEstimate(EST,P.opp);
    toast(`Round trip ${rt} miles saved`); renderOpp();
  }catch(e){el.disabled=false;el.textContent="Calculate miles";fail(e)}
};
function surveyCard(){
  const s=((P.opp.extra||{}).survey)||{};
  return `<div class="card"><div class="ch"><h3>${ic("cal")} Survey</h3><span class="sp"></span>${s.date?`<span class="chip">${esc(s.kind||"Survey")} ${sdate(s.date)}</span>`:'<span class="chip gray">Not scheduled</span>'}</div>
   <div class="grid"><label>Type<select id="sv_kind">${opts(["Virtual (video call)","In person","Photos / video from customer"],s.kind)}</select></label>${fld("Date","sv_date",s.date,"date")}${fld("Time","sv_time",s.time,"time")}<label>Surveyor<select id="sv_by">${opts(repNames(),s.by)}</select></label>${fld("Notes","sv_note",s.note,"text","w2")}</div>
   <div style="margin-top:8px;display:flex;gap:6px"><button class="btn sm pri" data-act="sxsurvey">Save survey</button>${s.date?'<button class="btn sm" data-act="sxsurveydone">Mark done</button>':""}${s.done?'<span class="sml sx-good" style="align-self:center">Done</span>':""}</div></div>`;
}
ACT.sxsurvey=async()=>{const v={kind:$("#sv_kind").value,date:$("#sv_date").value,time:$("#sv_time").value,by:$("#sv_by").value,note:$("#sv_note").value};
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"survey",value:v,log:v.date?`Survey scheduled: ${v.kind} ${v.date} ${v.time||""}`:"Survey updated"}));toast("Survey saved");renderOpp()}catch(e){fail(e)}};
ACT.sxsurveydone=async()=>{const v={...(((P.opp.extra||{}).survey)||{}),done:true};try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"survey",value:v,log:"Survey done"}));renderOpp()}catch(e){fail(e)}};
function boxCard(){
  const b=((P.opp.extra||{}).box_delivery)||{};
  return `<div class="card"><div class="ch"><h3>${ic("box")} Box delivery</h3><span class="sp"></span>${b.date?`<span class="chip">${sdate(b.date)}</span>`:'<span class="chip gray">None</span>'}</div>
   <div class="grid">${fld("Delivery date","bx_date",b.date,"date")}${fld("Time window","bx_win",b.win,"text","",'placeholder="e.g. 9-11am"')}${fld("Small boxes","bx_s",b.s,"number")}${fld("Medium boxes","bx_m",b.m,"number")}${fld("Large boxes","bx_l",b.l,"number")}${fld("Wardrobe boxes","bx_w",b.w,"number")}${fld("Tape / paper / notes","bx_note",b.note,"text","w2")}</div>
   <div class="sml mut" style="margin-top:6px">Box prices: small $13 · medium $16 · large $19. Add the boxes as charges on the estimate.</div>
   <div style="margin-top:8px"><button class="btn sm pri" data-act="sxbox">Save box delivery</button></div></div>`;
}
ACT.sxbox=async()=>{const v={date:$("#bx_date").value,win:$("#bx_win").value,s:$("#bx_s").value,m:$("#bx_m").value,l:$("#bx_l").value,w:$("#bx_w").value,note:$("#bx_note").value};
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"box_delivery",value:v,log:v.date?`Box delivery set for ${v.date} ${v.win||""}`:"Box delivery updated"}));toast("Box delivery saved");renderOpp()}catch(e){fail(e)}};
function tasksCard(){
  const open=P.activities.filter(a=>a.kind==="task"&&!a.done).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at)));
  const done=P.activities.filter(a=>a.kind==="task"&&a.done).slice(0,3);
  return `<div class="card"><div class="ch"><h3>${ic("tasks")} Tasks</h3><span class="sp"></span><button class="btn sm" data-act="followmodal">${ic("plus")}Add task</button></div>
   ${open.map(a=>`<div class="line"><span>${esc(cap(a.task_type||"Task"))}: ${esc(a.body||"")}<small style="color:${a.due_at<=BOOT.today?"var(--bad)":"inherit"}">Due ${sdate(a.due_at)}</small></span><a href="#" class="sml" data-act="actdone" data-id="${a.id}">done</a></div>`).join("")||'<p class="mut sml" style="margin:0">No open tasks.</p>'}
   ${done.map(a=>`<div class="line mut"><span><s>${esc(a.body||a.task_type||"Task")}</s></span><span class="sml">done</span></div>`).join("")}</div>`;
}
function payOptionsHtml(){
  const c=CALC,paid=num(P.opp.payments_total),bal=Math.max(0,c.total-paid);
  return `<div class="card"><div class="ch"><h3>${ic("dollar")} Payment options</h3></div>
   <div class="line"><span>Deposit to reserve the date<small>card, no card fee · Stripe "Reserve your spot"</small></span><b>${money(c.deposit)}</b></div>
   <div class="line"><span>Balance on move day by card<small>includes the 5% card fee</small></span><b>${money(bal*1.05)}</b></div>
   <div class="line"><span>Balance on move day by cash, Zelle or check<small>no fee</small></span><b>${money(bal)}</b></div>
   <div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">
    <button class="btn sm" data-act="sxaddcard">${ic("plus")}Add card</button>
    <button class="btn sm" data-act="sxtakepay">${ic("dollar")}Take payment</button>
    <button class="btn sm" data-act="sxaddpay">${ic("plus")}Payment</button></div></div>`;
}
ACT.sxaddcard=()=>{toast("Opening the Stripe card form: the customer enters the card there");const f=ACT.reservelink;if(f)f()};
ACT.sxtakepay=()=>{const f=ACT.reservelink;if(f)f()};
ACT.sxaddpay=()=>{const el=$("#p_amount");if(el){el.scrollIntoView({behavior:"smooth",block:"center"});el.focus()}else{ST.otab="accounting";renderOpp()}};

function sxEstimate(){
  origTabEstimate();
  const ob=$("#obody"); if(!ob) return;
  const T=SET.tariff||{}, m=EST.method, tname=m==="guaranteed"?(T.name||"Guaranteed price"):m==="hourly"?"Hourly":"Flat price";
  const head=$(".ph h2",ob); if(head) head.insertAdjacentHTML("afterend",`<span class="chip" title="The tariff decides how this job is priced">${esc(tname)}</span><span class="chip gray">${esc(P.opp.move_type||"Local")}</span>`);
  const stacks=$$(".two > .stack",ob);
  if(stacks[0]){const cards=$("#es_cards",ob); (cards||stacks[0].firstElementChild).insertAdjacentHTML("afterend",legsHtml())}
  if(stacks[1]){
    const pay=[...stacks[1].children].find(c=>/Payments/.test(c.textContent||""));
    (pay||stacks[1].lastElementChild).insertAdjacentHTML("afterend",payOptionsHtml());
    stacks[1].insertAdjacentHTML("beforeend",surveyCard()+boxCard()+tasksCard());
  }
}

/* =====================================================================
   BOOK menu (like Smart Moving): Book · Hold this spot · Preview estimate · Send estimate · Mark closed · Send invoice · Duplicate
   ===================================================================== */
const REVIEW_DEFAULT="https://g.page/r/CfHBZLkNrD3OEBM/review";
function bookMenu(){
  const o=P.opp, hold=(o.extra||{}).hold;
  const next={lead:["booked","Book"],opportunity:["booked","Book"],booked:["completed","Mark completed"],completed:["closed","Close job"]}[o.status];
  return `<span class="sx-bm" style="position:relative;display:inline-flex">
   ${next?`<button class="btn pri" data-act="book" data-s="${next[0]}" style="border-radius:6px 0 0 6px">${next[1]}</button>`:bdg(o.status)}
   <button class="btn pri" data-act="sxbm" aria-label="More actions" style="border-radius:0 6px 6px 0;margin-left:1px;padding:7px 9px">▾</button>
   <div id="sxbm" class="card" style="display:none;position:absolute;right:0;top:110%;z-index:30;min-width:220px;padding:6px">
    ${[["sxhold",hold&&hold.on?"Release the held spot":"Hold this spot"],["preview","Preview estimate"],["sendest","Send estimate"],["sxclose","Mark closed"],["sxinvoice","Send invoice"],["sxdup","Duplicate opportunity"]]
      .map(a=>`<div class="line" style="cursor:pointer;padding:7px 8px" data-act="${a[0]}">${a[1]}</div>`).join("")}</div></span>
   ${hold&&hold.on?`<span class="chip" title="Held by ${esc(hold.by||"")}">Spot held ${sdate(hold.date)}</span>`:""}`;
}
ACT.sxbm=()=>{const m=$("#sxbm");if(m)m.style.display=m.style.display==="none"?"block":"none"};
document.addEventListener("click",e=>{const m=$("#sxbm");if(m&&m.style.display!=="none"&&!e.target.closest(".sx-bm"))m.style.display="none"});
ACT.sxhold=async()=>{const o=P.opp,h=(o.extra||{}).hold||{};
  if(h.on){try{setBundle(await sapi("extra_save",{id:o.id,key:"hold",value:{on:false},log:"Held spot released"}));renderOpp();toast("Spot released")}catch(e){fail(e)}return}
  if(!o.service_date) return toast("Set the move date first",true);
  try{setBundle(await sapi("extra_save",{id:o.id,key:"hold",value:{on:true,date:o.service_date,by:meRep(),at:new Date().toISOString()},log:"Spot held for "+o.service_date+" (not booked yet)"}));renderOpp();toast("Spot held for "+sdate(o.service_date))}catch(e){fail(e)}};
ACT.sxclose=()=>modal(`<h2>Mark closed?</h2><p>This closes quote #${P.opp.quote_number}. Use it when the job is done and paid.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxcloseyes">Mark closed</button></div>`);
ACT.sxcloseyes=()=>{closeModal();patchOpp({status:"closed"},"Marked closed")};
ACT.sxdup=async()=>{try{const r=await sapi("duplicate",{id:P.opp.id});toast("Copied to a new quote");openOpp(r.id,"estimate")}catch(e){fail(e)}};

/* =====================================================================
   DOCUMENTS → PDF (Smart Moving wording from Settings → Documents)
   ===================================================================== */
function docPage(title,inner){
  const C=SET.company||{},o=P.opp;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)} #${o.quote_number}</title><style>
   body{font:13px/1.5 Arial,Helvetica,sans-serif;color:#111;margin:28px 34px}h1{font-size:20px;margin:0}h2{font-size:15px;margin:18px 0 6px;border-bottom:1px solid #999;padding-bottom:3px}
   table{width:100%;border-collapse:collapse;margin:6px 0}th,td{border:1px solid #bbb;padding:5px 7px;text-align:left;vertical-align:top}th{background:#eee}.r{text-align:right}.mut{color:#555}
   .hd{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1b8a4b;padding-bottom:10px;margin-bottom:12px}.hd img{height:54px}
   .kv{display:grid;grid-template-columns:150px 1fr 150px 1fr;gap:3px 10px}.kv b{font-weight:600}.sig{margin-top:30px;display:flex;gap:40px}.sig div{flex:1;border-top:1px solid #000;padding-top:4px}
   input{border:0;border-bottom:1px solid #000;width:60px} @media print{.np{display:none}}</style></head><body>
   <div class="np" style="background:#fffbe6;border:1px solid #e0c200;padding:8px;margin-bottom:14px">To save as PDF: press <b>Ctrl+P</b> (Cmd+P on Mac) and choose <b>Save as PDF</b>. <button onclick="print()">Print / Save PDF</button></div>
   <div class="hd"><div>${typeof LOGO!=="undefined"?`<img src="${LOGO}" alt="">`:""}<div><b>Elite Furniture Moving</b><br>${esc(C.address||"")}<br>${esc(C.phone||"(619) 731-0745")} · ${esc(C.email||"info@elitefurnituremoving.com")}</div></div>
    <div style="text-align:right"><h1>${esc(title)}</h1><div>Quote #${o.quote_number}</div><div>${new Date().toLocaleDateString("en-US")}</div></div></div>
   <div class="kv"><b>Customer</b><span>${esc(o.customer_name||"")}</span><b>Move date</b><span>${sdate(o.service_date)}</span><b>Phone</b><span>${esc(o.phone||"")}</span><b>Email</b><span>${esc(o.email||"")}</span>
    <b>Pick-up</b><span>${esc(addrOf(o,"origin"))}</span><b>Delivery</b><span>${esc(addrOf(o,"dest"))}</span></div>${inner}</body></html>`;
}
function chargesTable(){const c=CALC;return `<table><thead><tr><th>Charge</th><th>Rate</th><th class="r">Total</th></tr></thead><tbody>${c.lines.map(l=>`<tr><td>${esc(l.label)}</td><td class="mut">${esc(l.detail||"")}</td><td class="r">${money(l.amount)}</td></tr>`).join("")}${c.discount?`<tr><td>Discount</td><td></td><td class="r">-${money(c.discount)}</td></tr>`:""}<tr><td colspan="2"><b>Total</b></td><td class="r"><b>${money(c.total)}</b></td></tr></tbody></table>`}
function invTable(){const rooms=(EST.rooms||[]).filter(r=>(r.items||[]).length);if(!rooms.length)return '<p class="mut">No inventory list entered. Volume: '+CALC.vol+' cu ft.</p>';
  return `<table><thead><tr><th>Room</th><th>Item</th><th class="r">Qty</th><th class="r">Cu ft</th><th>Condition / notes</th></tr></thead><tbody>${rooms.map(r=>(r.items||[]).map(it=>`<tr><td>${esc(r.name)}</td><td>${esc(it.n||"")}</td><td class="r">${num(it.q)}</td><td class="r">${r1(num(it.c)*num(it.q))}</td><td></td></tr>`).join("")).join("")}</tbody></table>`}
function openDocWindow(title,inner){const w=window.open("","_blank");if(!w)return toast("Allow pop-ups for this page to open documents",true);w.document.write(docPage(title,inner));w.document.close()}
function smDocs(){return Array.isArray(SET.docs)?SET.docs:[]}
const EXTRA_DOCS=[["estimate","Estimate"],["invoice","Invoice"],["inventory","Descriptive Inventory"],["survey","Customer Survey"],["premove","Pre-Move Checklist"],["claim","Post-Move Claim Form"]];
ACT.sxdoc=el=>{
  const k=el.dataset.k, o=P.opp, paid=num(o.payments_total), bal=Math.max(0,CALC.total-paid);
  const sm=smDocs().find(d=>d.id===k);
  if(sm){const ctx=docContext(oppFull(),SET,portalLink()||"");return openDocWindow(sm.title,`<div style="margin-top:12px">${renderDoc(sm.body,ctx,"pdf",false)}</div><div class="sig"><div>Customer signature</div><div>Date</div></div>`)}
  if(k==="estimate") return openDocWindow("Moving Estimate",`<h2>Charges</h2>${chargesTable()}<p>Deposit to reserve the date: <b>${money(CALC.deposit)}</b></p><h2>Inventory</h2>${invTable()}<div class="sig"><div>Customer signature</div><div>Date</div></div>`);
  if(k==="invoice") return openDocWindow("Invoice",`<h2>Charges</h2>${chargesTable()}<h2>Payments</h2><table><thead><tr><th>Date</th><th>Type</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>${P.payments.map(p=>`<tr><td>${sdate(p.paid_at)}</td><td>${esc(p.kind)}</td><td>${esc(p.method||"")}</td><td class="r">${money(p.amount)}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No payments yet</td></tr>'}</tbody></table><p style="font-size:15px">Balance due: <b>${money(bal)}</b></p>`);
  if(k==="inventory") return openDocWindow("Descriptive Inventory",`<h2>Items</h2>${invTable()}<p class="mut">Condition codes: BR broken · CH chipped · D dented · F faded · G gouged · M marred · R rubbed · SC scratched · SO soiled · T torn · W badly worn.</p><div class="sig"><div>Customer (origin)</div><div>Crew lead (origin)</div></div><div class="sig"><div>Customer (delivery)</div><div>Crew lead (delivery)</div></div>`);
  const sv=((o.extra||{}).survey)||{};
  if(k==="survey") return openDocWindow("Customer Survey",`<h2>Survey</h2><table><tr><th>Type</th><td>${esc(sv.kind||"")}</td><th>Date</th><td>${sdate(sv.date)} ${esc(sv.time||"")}</td></tr><tr><th>Surveyor</th><td>${esc(sv.by||"")}</td><th>Volume</th><td>${CALC.vol} cu ft · ${CALC.weight.toLocaleString()} lbs</td></tr><tr><th>Notes</th><td colspan="3">${esc(sv.note||"")}</td></tr></table><h2>Access</h2>${(()=>{const x=(o.extra||{}).stops||{};return ["origin","dest"].map(p=>{const e=x[p]||{};return `<p><b>${p==="origin"?"Pick-up":"Delivery"}:</b> ${esc(o[p+"_type"]||"")} · stairs ${num(e.flights)} · elevator ${e.elevator?"yes":"no"} · parking ${esc(e.parking||"")} · long walk ${num(e.walk)?"yes":"no"}</p>`}).join("")})()}<h2>Inventory</h2>${invTable()}`);
  if(k==="premove") return openDocWindow("Pre-Move Checklist",`<h2>Before move day</h2><ul><li>Move date ${sdate(o.service_date)}, arrival window ${esc(((o.extra||{}).arrival_window)||"")}</li><li>Deposit paid: ${paid?money(paid):"not yet"}</li><li>Elevator / loading dock reserved at both addresses if needed</li><li>Parking for the truck at both addresses</li><li>Boxes packed, sealed and labeled by room</li><li>Drawers emptied; valuables, cash, jewelry, documents and medicine set aside to move yourself</li><li>Hazardous items (gas, propane, paint, chemicals) removed — we can't move them</li><li>Fragile and high-value items pointed out to the crew lead</li><li>Someone over 18 present at pick-up and delivery to sign</li></ul><p>Balance due on move day: <b>${money(bal)}</b> (card adds 5%).</p>`);
  if(k==="claim") return openDocWindow("Post-Move Claim Form",`<h2>Claim details</h2><table><tr><th style="width:30%">Date damage was noticed</th><td></td></tr><tr><th>Item(s)</th><td style="height:60px"></td></tr><tr><th>Describe the damage</th><td style="height:90px"></td></tr><tr><th>Amount claimed $</th><td></td></tr><tr><th>Valuation chosen</th><td>${esc(CALC.valuation||"")}</td></tr></table><p class="mut">Please attach photos of the damage and send this form to info@elitefurnituremoving.com.</p><div class="sig"><div>Customer signature</div><div>Date</div></div>`);
};
function docsListCard(){
  const sm=smDocs();
  return `<div class="card"><div class="ch"><h3>${ic("doc")} Documents</h3><span class="sp"></span><span class="mut sml">opens a PDF</span></div>
   ${sm.map(d=>`<div class="line"><span>${esc(d.title)}<small>Smart Moving wording</small></span><button class="btn sm" data-act="sxdoc" data-k="${esc(d.id)}">Create document</button></div>`).join("")}
   ${EXTRA_DOCS.map(d=>`<div class="line"><span>${d[1]}</span><button class="btn sm" data-act="sxdoc" data-k="${d[0]}">Create document</button></div>`).join("")}</div>`;
}
ACT.sxinvoice=async()=>{
  const o=P.opp,link=portalLink(),body=`The invoice for your recent move is available online: ${link||"(link)"}`;
  modal(`<h2>Send invoice</h2><p class="mut sml">Smart Moving's "Send Invoice" wording. The invoice PDF opens in a new tab so you can save or attach it.</p><label>Message<textarea id="iv_msg">${esc(body)}</textarea></label>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap"><button class="btn" data-act="sxdoc" data-k="invoice">Open invoice PDF</button>${o.email?`<button class="btn" data-act="sxinvmail">Send by email</button>`:""}${o.phone?`<button class="btn pri" data-act="sxinvtext">Send text</button>`:""}</div>`);
};
ACT.sxinvmail=async()=>{const o=P.opp;window.open("mailto:"+encodeURIComponent(o.email)+"?subject="+encodeURIComponent("Invoice For Your Move")+"&body="+encodeURIComponent($("#iv_msg").value),"_blank");
  try{await api("activity_add",{opp_id:o.id,kind:"email",body:"Invoice sent by email"})}catch(_){};closeModal()};
ACT.sxinvtext=async el=>{el.disabled=true;try{setBundle(await api("sms_send",{opp_id:P.opp.id,body:$("#iv_msg").value}));closeModal();toast("Invoice texted");renderOpp()}catch(e){el.disabled=false;fail(e)}};

/* put the Book menu + Documents card into the Estimate tab */
const _sxEstimate=sxEstimate;
sxEstimate=function(){
  _sxEstimate();
  const ob=$("#obody"); if(!ob) return;
  const bk=$('.ph [data-act="book"]',ob)||null, ph=$(".ph",ob);
  if(bk) bk.remove(); else if(ph){const b=$(".ph .bdg",ob); if(b) b.remove()}
  if(ph) ph.insertAdjacentHTML("beforeend",bookMenu());
  const st=$$(".two > .stack",ob); if(st[1]) st[1].insertAdjacentHTML("afterbegin",docsListCard());
};

/* Accounting: add profitability + claims like Smart Moving */
const origAcc=window.tabAccounting;
window.tabAccounting=function(){
  origAcc();
  const ob=$("#obody"); if(!ob) return; const c=CALC,T=SET.tariff||{},xd=XD()||{},cl=((P.opp.extra||{}).claims||[]).length+((xd.claims||[]).length);
  const bill=num(P.opp.actual_total??c.total), lead=num(xd.lead_price);
  const prof=`<div class="card"><h3>${ic("chart")} Profitability</h3><div class="kv">
   <span>Revenue</span><span>${money(bill)}</span><span>Crew labor (est.)</span><span>${money(c.labor)} <span class="mut sml">(${num(c.laborPct).toFixed(0)}% of moving charge, target ${esc(T.labor_target_pct||30)}%)</span></span>
   <span>Lead cost</span><span>${lead?money(lead):"—"}</span><span>Est. profit</span><span><b style="color:${num(c.profitPct)<30?"var(--bad)":"var(--accent)"}">${money(num(c.profit)-lead)} (${num(c.profitPct).toFixed(0)}%)</b></span>
   <span>Crew · trucks · hours</span><span>${c.men} movers · ${c.trucks} truck(s) · ~${c.hours} h</span></div></div>
   <div class="card"><div class="ch"><h3>${ic("flag")} Claims</h3><span class="sp"></span><button class="btn sm" data-act="otab" data-t="claims">Open claims</button></div><p class="sml" style="margin:0">${cl?cl+" claim(s) on this job":"No claims on this job."}</p></div>`;
  const st=$$(".two > .stack",ob); (st[1]||ob).insertAdjacentHTML("beforeend",prof);
};

/* =====================================================================
   FORGOT PASSWORD on the sign-in page
   ===================================================================== */
const backUrl=()=>location.origin+location.pathname+"?reset=1";
function addForgot(){
  const f=$("#lform"); if(!f||$("#l_forgot")) return;
  f.insertAdjacentHTML("afterend",`<p style="margin:8px 0 0;text-align:center"><a href="#" id="l_forgot">Forgot password?</a></p><div id="l_fmsg"></div>`);
  $("#l_forgot").addEventListener("click",async e=>{e.preventDefault();
    const email=($("#l_email").value||"").trim(), box=$("#l_fmsg");
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){box.innerHTML='<div class="banner bad" style="margin-top:8px">Type your email above first, then press “Forgot password?”.</div>';return}
    try{const r=await fetch(CFG.url+"/auth/v1/recover?redirect_to="+encodeURIComponent(backUrl()),{method:"POST",headers:{apikey:CFG.key,"Content-Type":"application/json"},body:JSON.stringify({email})});
      if(!r.ok&&r.status!==429){const j=await r.json().catch(()=>({}));throw new Error(j.msg||j.error_description||"Couldn't send the email")}
      box.innerHTML=`<div class="banner ok" style="margin-top:8px">${r.status===429?"An email was sent a moment ago. Check your inbox (and spam), or wait a minute and try again.":"If <b>"+esc(email)+"</b> is on the CRM user list, a reset link is on its way. Open it, and the CRM will ask you for a new password."}</div>`}
    catch(err){box.innerHTML=`<div class="banner bad" style="margin-top:8px">${esc(err.message)}</div>`}});
}
const origShowLogin=window.showLogin;
window.showLogin=function(msg){origShowLogin(msg);addForgot()};
addForgot();
/* coming back from the reset email: signed in already, ask for the new password */
(function waitReset(n){
  if(!/[?&]reset=1/.test(location.search)) return;
  if(typeof BOOT==="undefined"||!BOOT){ if(n<60) setTimeout(()=>waitReset(n+1),500); return }
  try{history.replaceState(null,"",location.pathname+location.hash)}catch(_){}
  if(ACT.pwmodal){ACT.pwmodal();toast("Choose your new password")}
})(0);

/* make sure an open lead re-renders with the new tabs once this file loads */
if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp") renderOpp();
else if((location.hash||"").slice(1)==="sales"&&typeof BOOT!=="undefined"&&BOOT) route();
console.info("Sales module loaded");
})();
