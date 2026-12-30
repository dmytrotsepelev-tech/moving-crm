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
window.crmLeadsAll=()=>{SS.leads.mode="new_all";SS.leads.off=0};
const SS={leads:{mode:"new_all",rep:"",source:"",q:"",sort:"created",off:0,stat:"all"},fu:{rep:"",track:"all"},goals:{month:""}};
const X={id:null,data:null,loading:false};           // extra data for the open lead
const cap=s=>s?String(s)[0].toUpperCase()+String(s).slice(1):"";
const fire=`<span title="Hot lead" style="color:var(--orange)">●</span>`;
const zurl=a=>"https://www.zillow.com/homes/"+encodeURIComponent(String(a||"").trim())+"_rb/";
/* street + city + ZIP: a street alone can be found in another state (wrong miles) */
const addrOf=(o,p)=>{let a=String(o[p+"_address"]||"").trim();const c=o[p+"_city"],z=o[p+"_zip"];if(c&&!a.toLowerCase().includes(String(c).toLowerCase()))a+=(a?", ":"")+c;if(z&&!a.includes(String(z)))a+=(a?" ":"")+z;return a};
const zlink=a=>a?`<a href="${esc(zurl(a))}" target="_blank" rel="noopener" title="Open this address on Zillow">${esc(a)}</a>`:'<span class="mut">not entered</span>';
const pct=(a,b)=>b?Math.round(a/b*1000)/10:0;
const DEFAULT_GOALS={revenue:60000,bookings:40,hot_days:14,review_url:"https://g.page/r/CfHBZLkNrD3OEBM/review",rates:{"Quote Runner":5,"Facebook":20,"Postcards":50,"Your Website":25,"Web site number":25,"_other":20}};
function goalsOf(g){g=g||{};return {...DEFAULT_GOALS,...g,rates:{...DEFAULT_GOALS.rates,...(g.rates||{})}}}
const rateFor=(G,src)=>G.rates[src]!=null?num(G.rates[src]):num(G.rates._other);
const meRep=()=>BOOT&&BOOT.me?BOOT.me.name:"";

/* ---------- styles (scoped with .sx) ---------- */
const css=document.createElement("style");
css.textContent=`
.card .kv{grid-template-columns:max-content minmax(0,1fr);gap:1px 14px}.card .kv select,.card .kv input{padding:2px 6px;min-height:26px}.card .kv>span{line-height:26px}.card .kv>span:nth-child(even){padding-left:6px;line-height:1.35;align-self:center}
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
.sx-steps div.done{background:var(--panel2);color:var(--muted)}
.sx-steps div.done::before{content:"✓ "}
.sx-steps div.cur{color:#fff;font-weight:700;box-shadow:inset 0 -3px 0 rgba(0,0,0,.25)}
.sx-steps div.cur.s-new{background:#6b7280}.sx-steps div.cur.s-lead{background:#d97706}.sx-steps div.cur.s-opportunity{background:#2563eb}
.sx-steps div.cur.s-booked{background:#16a34a}.sx-steps div.cur.s-completed{background:#0f766e}.sx-steps div.cur.s-closed{background:#374151}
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
  if(tab==="followups") return sxFollowups(head).catch(e=>{if(!onTab("followups"))return;console.error(e);$("#view").innerHTML=ph("Sales",'<span class="ll-ttl">Follow-ups</span><span class="ll-tot"></span>')+subtabs("stab","followups",SALES_TABS)+`<div class="ll-wrap"><div class="ll-side"></div><div class="ll-main"><div class="ll-bar"></div><p><span class="ll-dn">${esc(friendly(e))}</span> <button class="btn sm" data-act="llagain">Try again</button></p></div></div>`});
  if(tab==="my") return sxMyLeads(head);
  if(tab==="goals") return sxGoals(ph("Sales",'<span class="ll-ttl">Goals Dashboard</span><span class="ll-tot"></span>',BOOT.me.role==="admin"?'<button class="btn pri" data-act="sxgoaledit">Setup Sales Goals</button>':"")+subtabs("stab",tab,SALES_TABS));
  return sxLeads(head,tab);
};
/* is this Sales tab still the one on screen: an answer that comes late must not draw over another page */
const onTab=t=>($("#view")||{}).dataset.cur==="sales"&&ST.sales.tab===t;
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
/* the database file sales_match brings one row per follow-up, emails with bold and links, a typed estimate message and the inventory lock.
   Until it is in, crm_fu_list does not exist and the older ways below are used. Resolves to true or false, asked once */
let SM5=null;
window.crmSalesDb=()=>SM5||(SM5=restCall("crm_fu_list",{p:{rep:"(none)"}},true).then(r=>window.crmSalesDbOn=Array.isArray(r),e=>{if(!/could not find|does not exist|PGRST202/i.test(String(e&&e.message||e)))SM5=null;return false}));
async function fuList(f){
  if(localStorage.getItem("crm_fu_plan")==="1"||!await window.crmSalesDb())return null;
  const get=done=>restCall("crm_fu_list",{p:{rep:f.rep,done}},true).then(r=>(r||[]).map(x=>({...x,fin:done})));
  return (f.view==="all"?(await Promise.all([get(false),get(true)])).flat():await get(f.view==="done")).map(x=>({...x,task_id:x.fid,task:x.title,task_who:x.who,task_due:x.due,nc:{need:0,done:0,next:"",label:"",boxes:""}}));
}
let FUN=0,FUK="",FUD=null;
/* what each heading sorts by; the whole list is sorted, then 50 rows are shown */
const FUS={num:x=>+x.quote_number||null,st:x=>x.status,ls:x=>x.lead_status,name:x=>x.customer_name,title:x=>x.task||x.c.next,day:x=>x.day,who:x=>x.task_who||x.sales_rep,sd:x=>x.service_date,last:x=>x.last_contact,own:x=>x.sales_rep};
const fuCmp=(k,up)=>(a,b)=>{const x=FUS[k](a)||null,y=FUS[k](b)||null;return x===null||y===null?(x===null)-(y===null):(typeof x==="number"?x-y:String(x).localeCompare(String(y),"en",{numeric:true}))*(up?1:-1)};
async function sxFollowups(head,again){
  const f=SS.fu,my=++FUN;document.querySelectorAll('#view .ll-side [data-act="sxfuview"]').forEach(b=>b.classList.toggle("on",b.dataset.v===(f.view||"open")));let nl,d;if(again&&FUD)[nl,d]=FUD;else{nl=await fuList(f);if(!nl&&f.view==="done")f.view="open";d=nl||await sapi("followups",{rep:f.rep})}const DN=f.view==="done";if(my!==FUN||!onTab("followups"))return;FUD=[nl,d];
  const rows=d.map(x=>({...x,c:x.nc||cadence(x)})).filter(x=>f.track==="all"||(f.track==="321"&&x.c.track==="3-2-1")||(f.track==="5x"&&x.c.track==="5x"));
  const today=BOOT.today,wk=addDays(today,7),tday=x=>x.task_due?ptDay(x.task_due):(x.c.need?today:"");
  rows.forEach(x=>{x.day=tday(x)});
  const PL=localStorage.getItem("crm_fu_plan")==="1";if(!PL&&f.track!=="all")f.track="all";
  const VW=[["open","Open",()=>true],["today","Due Today",x=>x.day===today||x.c.need>0],["week","Due This Week",x=>x.day&&x.day<=wk],["over","Overdue",x=>x.day&&x.day<today],...(PL?[["behind","Behind Today",x=>x.c.done<x.c.need]]:[])],AL=["all","All",()=>true];
  const cur=DN?["done","Completed",()=>true]:(f.view==="all"?AL:VW.find(v=>v[0]===f.view))||VW[0],q=(f.q||"").trim().toLowerCase();
  const list=rows.filter(cur[2]).filter(x=>!q||[x.quote_number,x.customer_name,x.phone,x.task,x.lead_status].join(" ").toLowerCase().includes(q)).sort((a,b)=>!!a.fin-!!b.fin||(DN||a.fin?(b.day||"").localeCompare(a.day||""):(a.day||"9").localeCompare(b.day||"9")));
  const so=f.srt;if(so)list.sort(fuCmp(so.k,so.up));f.pg=Math.min(Math.max(1,f.pg||1),Math.ceil(list.length/50)||1);const shown=list.slice((f.pg-1)*50,f.pg*50);
  const th=(k,l,c)=>`<th class="${c||""} thsort ${so?(so.k===k?(so.up?"up":"dn"):""):k==="day"?(DN?"dn":"up"):""}" data-act="sxfusort" data-k="${k}">${l}</th>`;
  const reps=[...new Set([...repNames(),...d.map(x=>x.sales_rep).filter(Boolean),...(f.rep&&f.rep!=="(Unassigned)"?[f.rep]:[])])].sort().concat("(Unassigned)");
  const sel=(act,label,val,arr)=>`<select class="ll-dds" data-chg="${act}" aria-label="${label}">${arr.map(o=>`<option value="${esc(o[0])}" ${o[0]===val?"selected":""}>${esc(o[1])}</option>`).join("")}</select>`;
  const row=x=>{const c=x.c,fin=DN||x.fin,late=!fin&&x.day&&x.day<today,ok=c.done>=c.need;return `<tr><td class="ck">${x.task_id&&!fin?`<input type="checkbox" class="fu-ck" value="${esc(x.task_id)}" data-src="${esc(x.src||"crm")}" data-opp="${esc(x.id)}" data-chg="sxfuck" aria-label="Select">`:""}</td><td><a class="q" href="#" data-act="open" data-id="${x.id}">${esc(x.quote_number)}</a></td><td>${bdg(x.status)}</td><td>${esc(x.lead_status||"--")}</td><td>${who(x)}</td>
    <td class="fu-t" title="${esc(x.task||c.next)}">${ic({text:"sms",email:"mail"}[x.ftype]||(x.ftype&&x.ftype!=="call"?"check":"phone"))}${esc((x.task||c.next).replace(/^\w+: /,""))}</td><td data-s="${x.day||"--"}" class="${late?"fu-late":""}">${x.day?sdate(x.day):"--"}</td><td>${esc(x.task_who||x.sales_rep||"(Unassigned)")}</td><td data-s="${esc(x.service_date||"--")}">${x.service_date?sdate(x.service_date):"--"}</td><td data-s="${esc(x.last_contact||"--")}">${x.last_contact?agoL(x.last_contact):"--"}</td><td>${esc(x.sales_rep||"--")}</td>${PL?`
    <td title="${esc(c.label+". "+c.next)}"><span class="fu-p"><b>${c.track}</b><span class="sx-cad">${c.boxes}</span></span></td><td>${c.need?`<span class="${ok?"sx-good":"sx-badc"}">${c.done} / ${c.need}</span>`:"--"}</td><td>${esc(x.phone||"")}</td><td class="r">${x.est_total!=null?money0(x.est_total):"--"}</td>`:""}<td class="fu-m"><button class="fu-k" data-act="sxfumenu" aria-label="More" data-id="${esc(x.task_id||"")}" data-src="${esc(x.src||"crm")}" data-opp="${esc(x.id)}" data-tel="${esc(x.phone||"")}" data-on="${fin?1:0}">⋮</button></td></tr>`};
  const key=JSON.stringify([f.view||"open",f.rep,f.q||"",f.track,f.pg,so]),same=FUK===key;FUK=key;crmKeep(same,()=>{$("#view").innerHTML=ph("Sales",`<span class="ll-ttl">Follow-ups</span><span class="ll-tot">${list.length.toLocaleString()} TOTAL</span>`)+subtabs("stab","followups",SALES_TABS)+`<div class="ll-wrap"><div class="ll-side">${VW.map(v=>`<button class="${v===cur?"on":""}" data-act="sxfuview" data-v="${v[0]}">${v[1]}</button>`).join("")}${nl?`<button class="${DN?"on":""}" data-act="sxfuview" data-v="done">Completed</button>`:'<button data-act="sxfudone">Completed</button>'}<button class="${cur===AL?"on":""}" data-act="sxfuview" data-v="all">All</button></div>
   <div class="ll-main"><div class="ll-bar"><button class="ll-dd" data-act="sxfurepm" data-k="furep">${esc(f.rep||"Any User")} <i><svg viewBox="0 0 448 512" width="8" height="8" aria-hidden="true"><path fill="currentColor" d="M207 381.5L12.7 187.1c-9.4-9.4-9.4-24.6 0-33.9l22.7-22.7c9.4-9.4 24.5-9.4 33.9 0L224 284.5l154.7-154c9.4-9.3 24.5-9.3 33.9 0l22.7 22.7c9.4 9.4 9.4 24.6 0 33.9L241 381.5c-9.4 9.4-24.6 9.4-34 0z"/></svg></i></button>${PL?sel("sxfutrack","Plan",f.track,[["all","Any Plan"],["321","3-2-1 (not reached)"],["5x","5x (quoted)"]]):""}<div class="ll-sb"><input type="search" placeholder="Search leads..." value="${esc(f.q||"")}" data-chg="sxfuq" aria-label="Search follow-ups"><span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg></span></div></div>
   <div class="ll-tw"><table class="ll-t ll-fu"><thead><tr class="ll-bulk" id="fu_bk" hidden><th class="ck"><input type="checkbox" data-chg="sxfuall" aria-label="Select all"></th><th colspan="15"><div class="bb"><b></b><button data-act="sxfuasg">${window.crmBarIcon("people")}Assign to User</button><button data-act="sxfubulk">${ic("check")}Mark Complete</button><button class="fu-dl" data-act="sxfudel"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>Delete</button></div></th></tr><tr><th class="ck"><input type="checkbox" data-chg="sxfuall" aria-label="Select all"></th>${[["num","#"],["st","Opp Status"],["ls","Lead Status"],["name","Name","fu-n"],["title","Title"],["day","Date"],["who","Assigned To"],["sd","Service Date"],["last","Last Contact"],["own","Lead Owner"]].map(x=>th(...x)).join("")}${PL?`<th>Plan</th><th title="Calls and texts sent today, out of what the plan asks">Today</th><th>Phone</th><th class="r">Est.</th>`:""}<th style="width:58px"></th></tr></thead><tbody>${shown.map(row).join("")||'<tr><td colspan="16" class="ll-empty">No leads match your filters. Try choosing a different filter or changing your search.</td></tr>'}</tbody></table></div>${window.crmPages(f.pg,list.length,50,"sxfupage")}
   <p style="margin:12px 0 0"><a href="#" class="sml" data-act="sxfuplan">${PL?"Hide":"Show"} the 3-2-1 and 5x call plan</a></p>${PL?`<p class="mut sml" style="margin:6px 0 0"><b>3-2-1</b> (until the customer picks up): 3 touches on day 1, 2 on day 2, 1 on day 3. <b>5x</b> (after they pick up): the quote call, later that day, next morning, skip a day, the day after. Every touch is a call, voicemail, email and text.</p>`:""}</div></div>`});
  FUR=[["","Any User"],...reps.map(r=>[r,r])];
}
let FUR=[];
ACT.sxfurepm=el=>window.crmMenu(el,FUR,SS.fu.rep,v=>{SS.fu.rep=v;SS.fu.pg=1;route()});
ACT.sxfupage=el=>{SS.fu.pg=+el.dataset.p;sxFollowups("",1);window.scrollTo(0,0)};
ACT.sxfusort=el=>{const f=SS.fu,k=el.dataset.k,now=f.srt||{k:"day",up:f.view!=="done"};f.srt={k,up:now.k===k?!now.up:true};f.pg=1;sxFollowups("",1)};
ACT.sxfumenu=el=>{const d=el.dataset,on=d.on==="1";window.crmMenu(el,[...(d.id&&!(on&&d.src==="sm")?[["edit","Edit"],["done",on?"Mark Incomplete":"Mark Complete"]]:[]),...(d.id?[["del","Delete"]]:[]),["open","Open"],...(d.tel?[["tel","Call "+d.tel]]:[])],null,v=>{if(v==="edit")fuEdit(d);else if(v==="del")fuDel([[d.id,d.src,d.opp]]);else if(v==="open"){const a=el.closest("tr").querySelector('a[data-act="open"]');a?a.click():openOpp(d.opp)}else if(v==="tel")location.href="tel:"+d.tel.replace(/[^0-9+]/g,"");else ACT.sxfuone(el)})};
document.addEventListener("search",e=>{const t=e.target;if(t&&t.dataset&&t.dataset.chg==="sxfuq")CHG.sxfuq(t)});
/* the whole follow-up as the job keeps it: the list does not bring the notes, and a save without them would empty them */
async function fuFull(id,src,opp){
  if(src==="sm"){const f=((await restCall("crm_sm_sales",{p:{id:opp}},true)||{}).fu||[]).find(x=>x.id===id);return f&&{src,id,type:f.type||"Call",title:f.title,who:f.who,due:f.due,hasTime:!!f.dt,notes:f.notes}}
  const t=((await restCall("crm_sales_tab",{p:{opp_id:opp,action:"get"}},true)||{}).tasks||[]).find(x=>x.id===id);return t&&{src:"crm",id,type:t.type||"call",title:t.title,who:t.who,due:t.ts||t.due,hasTime:!!t.ts,notes:t.notes}}
const GONE="This follow-up is not there any more. Refresh the page.";
let FUE=0;
async function fuEdit(d){const n=++FUE;try{const f=await fuFull(d.id,d.src,d.opp);if(n!==FUE||!onTab("followups"))return;if(!f)return toast(GONE,true);window.crmFuPanel(f,d.opp)}catch(e){fail(e)}}
let FUL=[]; /* the rows the open question is about */
const fuPick=()=>fuSel().map(x=>[x.value,x.dataset.src,x.dataset.opp]),fuN=n=>n===1?"1 follow-up":n+" follow-ups";
function fuDel(L){if(!L.length)return;FUL=L;modal(`<div class="ll-dlg"><h2>Delete ${L.length===1?"follow-up":fuN(L.length)}?</h2><p>This removes ${L.length===1?"the follow-up from its job":"the follow-ups from their jobs"} in the CRM.</p><div class="ft"><a href="#" data-act="closemodal">Not Now</a><button data-act="sxfudelgo">Yes, Proceed</button></div></div>`)}
ACT.sxfudel=()=>fuDel(fuPick());
ACT.sxfuasg=()=>{const L=fuPick();if(!L.length)return;FUL=L;modal(`<div class="ll-dlg"><h2>Reassign ${L.length===1?"this follow-up":"these follow-ups"}?</h2><p>Who would you like to reassign ${fuN(L.length)} to?</p><select id="fu_to" aria-label="Salesperson"><option value="">Please select one...</option>${repNames().map(u=>`<option>${esc(u)}</option>`).join("")}</select><div class="ft"><a href="#" data-act="closemodal">Not Now</a><button data-act="sxfuasgo">Yes, Proceed</button></div></div>`)};
/* one after the other; what is done stays done when the server stops in between, and the list shows it */
async function fuEach(el,one,word){if(el.disabled)return;el.disabled=true;const L=FUL,box=el.closest(".mbox");let n=0,er=null;try{for(const x of L){await one(...x);n++}}catch(e){er=e}
  if(box.isConnected)closeModal();if(n)toast(fuN(n)+" "+word);if(er)fail(er);BOOT_AT=0;if(onTab("followups"))route()}
ACT.sxfudelgo=el=>fuEach(el,(id,src,opp)=>restCall("crm_sales_tab",{p:src==="sm"?{opp_id:opp,action:"mark",act:id,kind:"fuhide"}:{opp_id:opp,action:"fu_delete",id}},true),"deleted");
/* like Edit on the job: one copied from Smart Moving is made here first, then the copy is hidden. FUM: made already, only the hiding failed */
const FUM=new Map();
ACT.sxfuasgo=el=>{const who=($("#fu_to")||{}).value;if(!who)return toast("Pick a salesperson first",true);
  return fuEach(el,async(id,src,opp)=>{const call=p=>restCall("crm_sales_tab",{p:{opp_id:opp,...p}},true),sm=src==="sm";
    if(FUM.has(id)&&FUM.get(id)!==who)throw new Error("Already made for "+FUM.get(id)+". Pick the same person to finish.");
    if(!FUM.has(id)){const f=await fuFull(id,src,opp);if(!f)throw new Error(GONE);const at=f.hasTime?new Date(f.due):null;
      await call({action:sm?"fu_create":"fu_edit",id:sm?undefined:id,type:f.type,title:f.title||"Follow-up",who,due:at?at.toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}):String(f.due||"").slice(0,10),time:at?at.toLocaleTimeString("en-GB",{timeZone:"America/Los_Angeles",hour:"2-digit",minute:"2-digit"}):"",notes:f.notes||""});if(sm)FUM.set(id,who)}
    if(sm)await call({action:"mark",act:id,kind:"fuhide"})},"assigned to "+who)};
const agoL=t=>{const m=Math.max(0,(Date.now()-new Date(t))/6e4),p=(n,u)=>{n=Math.floor(n);return `${n} ${u}${n===1?"":"s"} ago`};return m<60?p(m,"minute"):m<1440?p(m/60,"hour"):p(m/1440,"day")};
const fuSel=()=>[...document.querySelectorAll(".fu-ck:checked")];
/* like the lead lists: with something ticked the headings make place for the count and what can be done */
CHG.sxfuck=()=>{const n=fuSel().length,b=$("#fu_bk"),all=n>0&&n===document.querySelectorAll(".fu-ck").length;b.hidden=!n;b.nextElementSibling.hidden=!!n;b.querySelector("b").textContent=n+" SELECTED";document.querySelectorAll('[data-chg="sxfuall"]').forEach(x=>{x.checked=all})};
CHG.sxfuall=el=>{document.querySelectorAll(".fu-ck").forEach(x=>{x.checked=el.checked});CHG.sxfuck()};
/* a follow-up copied from Smart Moving is ticked off with a mark on the job, one made here on the task itself */
const fuMark=(id,src,opp,done)=>src==="sm"?restCall("crm_sales_tab",{p:{opp_id:opp,action:"mark",act:id,kind:"fudone"}},true):api("activity_done",{id,done});
ACT.sxfuone=async el=>{const on=el.dataset.on==="1";el.disabled=true;try{await fuMark(el.dataset.id,el.dataset.src,el.dataset.opp,!on);toast(on?"Follow-up is open again":"Follow-up done")}catch(e){el.disabled=false;return fail(e)}BOOT_AT=0;route()};
ACT.sxfubulk=async el=>{const L=fuSel().map(x=>[x.value,x.dataset.src,x.dataset.opp]);if(!L.length)return;el.disabled=true;let n=0;try{for(const x of L){await fuMark(...x,true);n++}toast(n+(n===1?" follow-up":" follow-ups")+" marked complete")}catch(e){fail(e)}BOOT_AT=0;route()};
ACT.sxfuplan=()=>{const on=localStorage.getItem("crm_fu_plan")==="1";localStorage.setItem("crm_fu_plan",on?"":"1");if(on&&SS.fu.view==="behind")SS.fu.view="open";route()};
const ptDay=t=>/^\d{4}-\d\d-\d\d$/.test(t)?t:new Date(t).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
Object.assign(ACT,{sxfuview:el=>{Object.assign(SS.fu,{view:el.dataset.v,pg:1,srt:null});route()},sxfudone:()=>{const b=document.createElement("button");b.dataset.t="tasksdone";ACT.cxtab(b)}});
CHG.sxfutrack=el=>{SS.fu.track=el.value;SS.fu.pg=1;route()};
CHG.sxfuq=el=>{if((SS.fu.q||"")===el.value)return;SS.fu.q=el.value;SS.fu.pg=1;route()};

/* ---------- Sales Goals ---------- */

/* ---------- Smart Moving style KPI goals per salesperson ---------- */
const KPI={BookedRevenue:{l:"Booked Revenue $",u:"$"},BookingRatePercent:{l:"Booking Rate %",u:"%"},SentEstimatePercent:{l:"Sent Estimate %",u:"%"},SpeedToLead:{l:"Speed to Lead",u:"min",low:1},SpeedToQuote:{l:"Speed to Quote",u:"min",low:1}};
const MON=["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const kpiFmt=(k,v)=>v==null||v===""?"—":KPI[k].u==="$"?money0(v):KPI[k].u==="%"?(Math.round(num(v)*10)/10)+"%":(Math.round(num(v)*10)/10)+" min";
function kpiActual(k,a){if(!a)return k==="SpeedToLead"||k==="SpeedToQuote"?null:0;
  if(k==="BookedRevenue")return num(a.sm_rev!=null?a.sm_rev:a.booked_amt);if(k==="BookingRatePercent")return a.leads?Math.round(a.leads_booked/a.leads*1000)/10:0;
  if(k==="SentEstimatePercent")return a.leads?Math.round(a.sent/a.leads*1000)/10:0;if(k==="SpeedToLead")return a.stl_avg!=null?a.stl_avg:a.stl;return a.stq_avg!=null?a.stq_avg:a.stq}
const kpiMonthOk=(it,yy,mm)=>num(it.year)===yy&&(it.months==="all"||!it.months||(Array.isArray(it.months)?it.months.map(Number).includes(mm):Number(it.months)===mm));
function kpiRows(G,act,yy,mm){const by={},order=[];(G.kpi||[]).forEach(g=>(g.people||[]).forEach(person=>(g.items||[]).forEach(it=>{if(!KPI[it.kpi]||!kpiMonthOk(it,yy,mm))return;
  if(!by[person]){by[person]=[];order.push(person)}by[person].push({kpi:it.kpi,goal:num(it.value),act:kpiActual(it.kpi,act[person])})})));return order.map(p=>({person:p,rows:by[p],a:act[p]}))}
function kpiProg(r){const k=KPI[r.kpi];if(r.act==null)return {w:0,cls:"",txt:"No data yet"};
  if(k.low){const ok=r.act<=r.goal;return {w:ok?100:Math.round(r.goal/Math.max(r.act,.01)*100),cls:ok?"sx-good":"sx-badc",txt:ok?"On goal":"Over goal"}}
  const w=r.goal?Math.round(r.act/r.goal*100):0;return {w:Math.min(100,w),cls:w>=100?"sx-good":w>=50?"sx-warnc":"sx-badc",txt:w+"% of goal"}}
let KE=[];   // goals being edited
function kpiReadForm(){document.querySelectorAll("[data-kg]").forEach(el=>{const g=KE[+el.dataset.kg];if(!g)return;const f=el.dataset.kf;
  if(f==="person"){g.people=g.people||[];const n=el.value;if(el.checked&&!g.people.includes(n))g.people.push(n);if(!el.checked)g.people=g.people.filter(x=>x!==n);return}
  const it=g.items[+el.dataset.ki];if(!it)return;if(f==="kpi")it.kpi=el.value;else if(f==="value")it.value=el.value===""?"":num(el.value);else if(f==="months")it.months=el.value==="all"?"all":[+el.value];else if(f==="year")it.year=num(el.value)})}
function kpiEditorHtml(){const names=[...new Set([...repNames(),...KE.flatMap(g=>g.people||[])])];
  return KE.map((g,gi)=>`<div class="card" style="margin:0 0 10px;padding:10px"><div style="display:flex;gap:8px;align-items:center"><b>Sales person(s)</b><span class="sp"></span><button class="btn sm" data-act="sxkpigdel" data-g="${gi}">Remove</button></div>
   <div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin:6px 0 8px">${names.map(n=>`<label style="display:flex;gap:5px;align-items:center;font-weight:400"><input type="checkbox" data-kg="${gi}" data-kf="person" value="${esc(n)}"${(g.people||[]).includes(n)?" checked":""}>${esc(n)}</label>`).join("")}</div>
   <table class="tight"><thead><tr><th>KPI</th><th>Goal</th><th>Month</th><th>Year</th><th></th></tr></thead><tbody>${(g.items||[]).map((it,ii)=>`<tr>
    <td><select data-kg="${gi}" data-ki="${ii}" data-kf="kpi">${Object.entries(KPI).map(([k,v])=>`<option value="${k}"${it.kpi===k?" selected":""}>${v.l}</option>`).join("")}</select></td>
    <td><input type="number" step="any" style="width:100px" data-kg="${gi}" data-ki="${ii}" data-kf="value" value="${esc(it.value??"")}"> <span class="mut sml">${KPI[it.kpi]?KPI[it.kpi].u:""}</span></td>
    <td><select data-kg="${gi}" data-ki="${ii}" data-kf="months"><option value="all">All months</option>${MON.map((m,i)=>`<option value="${i+1}"${Array.isArray(it.months)&&+it.months[0]===i+1?" selected":""}>${m}</option>`).join("")}</select></td>
    <td><input type="number" style="width:80px" data-kg="${gi}" data-ki="${ii}" data-kf="year" value="${esc(it.year||"")}"></td>
    <td><button class="btn sm" data-act="sxkpidel" data-g="${gi}" data-i="${ii}" title="Delete goal">✕</button></td></tr>`).join("")}</tbody></table>
   <button class="btn sm" data-act="sxkpiadd" data-g="${gi}" style="margin-top:6px">+ Add Goal</button></div>`).join("")+`<button class="btn" data-act="sxkpinew">+ Add New Goal</button>`}
const kpiRedraw=()=>{kpiReadForm();const b=document.getElementById("kpi_ed");if(b)b.innerHTML=kpiEditorHtml()};
async function sxGoals(head){
  const g=SS.goals,my=g.run=(g.run||0)+1,d=await sapi("goals",{month:g.month}), G=goalsOf(d.goals), t=d.totals, adm=BOOT.me.role==="admin";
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
  let act={}; try{const ga=await restCall("crm_sales_goal_actuals",{p_month:d.month},true);(ga&&ga.reps||[]).forEach(r=>act[r.rep]=r)}catch(_){}
  const kr=kpiRows(G,act,yy,mm);
  const kpiHtml=kr.length?`<div class="card" style="grid-column:1/-1"><h3>Goals by salesperson</h3><div class="tw"><table class="tight"><thead><tr><th>Salesperson</th><th>KPI</th><th class="r">Goal</th><th class="r">Actual</th><th style="width:30%">Progress</th></tr></thead><tbody>${kr.map(p=>p.rows.map((r,i)=>{const pr=kpiProg(r);return `<tr>${i?"<td></td>":`<td><b>${esc(p.person)}</b>${p.a?`<div class="mut sml">${p.a.leads} leads · ${p.a.sent} estimates sent · ${p.a.booked} booked</div>`:'<div class="mut sml">No leads this month</div>'}</td>`}<td>${KPI[r.kpi].l}</td><td class="r">${KPI[r.kpi].low?"≤ ":""}${kpiFmt(r.kpi,r.goal)}</td><td class="r"><span class="${pr.cls}">${kpiFmt(r.kpi,r.act)}</span></td><td><div class="sx-bar"><i style="width:${pr.w}%"></i></div><span class="mut sml">${pr.txt}</span></td></tr>`}).join("")).join("")}</tbody></table></div>
   <p class="mut sml" style="margin:8px 0 0">Same goals as Smart Moving's Sales Goals. Booking rate = leads from this month that booked. Sent estimate = leads that got an estimate. Speed to lead and to quote are average minutes from the lead coming in to the first call, text or email, and to the first estimate.</p></div>`:"";
  const arow=(label,k)=>{const v=a[k]||[0,0,0];return `<tr><td>${label}</td><td class="r">${v[0]}</td><td class="r">${v[1]}</td><td class="r">${v[2]}</td></tr>`};
  if(my!==g.run||!onTab("goals"))return;
  $("#view").innerHTML=head+`<div class="filters"><button class="btn sm" data-act="sxmonth" data-m="${mkey(prev)}">‹</button><b style="font-size:16px">${mname}</b><button class="btn sm" data-act="sxmonth" data-m="${mkey(next)}">›</button></div>
  <div class="cards">
   <div class="card stat"><span class="l">Booked revenue vs goal</span><b>${money0(t.booked_amt)} <span class="mut sml">/ ${money0(G.revenue)}</span></b>${bar(t.booked_amt,G.revenue)}<span class="s">${pct(t.booked_amt,G.revenue)}% of goal${isNow?` · on pace for ${money0(pace?t.booked_amt/pace:0)}`:""}</span></div>
   <div class="card stat"><span class="l">Jobs booked vs goal</span><b>${t.booked} <span class="mut sml">/ ${G.bookings}</span></b>${bar(t.booked,G.bookings)}<span class="s">${pct(t.booked,G.bookings)}% of goal</span></div>
   <div class="card stat"><span class="l">Leads this month</span><b>${t.leads}</b><span class="s">${t.lost} lost or bad · booking rate ${rate}%</span></div>
   <div class="card stat"><span class="l">Moves this month</span><b>${t.moves} / ${money0(t.moves_amt)}</b><span class="s">jobs with a move date in ${esc(mname.split(" ")[0])}</span></div></div>
  <div class="cols">${kpiHtml}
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
   KE=JSON.parse(JSON.stringify(G.kpi||[]));
   const srcs=[...new Set([...Object.keys(G.rates).filter(k=>k!=="_other"),...(BOOT.sources||[]).slice(0,10)])];
   modal(`<h2>Setup Sales Goals</h2><h3 style="margin:10px 0 6px">Goals by salesperson</h3><p class="mut sml" style="margin:0 0 8px">Pick one or more salespeople, then add their goals. Speed to lead and to quote are in minutes, and lower is better.</p><div id="kpi_ed">${kpiEditorHtml()}</div>
    <details style="margin-top:14px"><summary><b>Team goals</b></summary><div class="grid" style="margin-top:8px">${fld("Booked revenue goal per month $","g_rev",G.revenue,"number")}${fld("Jobs booked goal per month","g_book",G.bookings,"number")}${fld("Hot lead = move within (days)","g_hot",G.hot_days,"number")}${fld("Google review link (for review requests)","g_rev_url",G.review_url,"text","w2")}</div>
    <h3 style="margin:12px 0 6px">Booking-rate goal by source (%)</h3><div class="grid">${srcs.map((s,i)=>fld(s,"g_src_"+i,G.rates[s]??"","number")).join("")}${fld("All other sources","g_src_other",G.rates._other,"number")}</div></details>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxgoalsave" data-n="${srcs.length}" data-srcs="${esc(JSON.stringify(srcs))}">Save</button></div>`,true)},
 sxkpiadd:el=>{kpiReadForm();const g=KE[+el.dataset.g];g.items=g.items||[];g.items.push({kpi:"BookedRevenue",value:"",months:"all",year:+BOOT.today.slice(0,4)});kpiRedraw()},
 sxkpinew:()=>{kpiReadForm();KE.push({people:[],items:[{kpi:"BookedRevenue",value:"",months:"all",year:+BOOT.today.slice(0,4)}]});kpiRedraw()},
 sxkpidel:el=>{kpiReadForm();KE[+el.dataset.g].items.splice(+el.dataset.i,1);kpiRedraw()},
 sxkpigdel:el=>{kpiReadForm();KE.splice(+el.dataset.g,1);kpiRedraw()},
 sxgoalsave:async el=>{kpiReadForm();const srcs=JSON.parse(el.dataset.srcs),rates={_other:num($("#g_src_other").value)};srcs.forEach((s,i)=>{const v=$("#g_src_"+i).value;if(v!=="")rates[s]=num(v)});
   const kpi=KE.map(g=>({people:(g.people||[]).filter(Boolean),items:(g.items||[]).filter(it=>KPI[it.kpi]&&it.value!==""&&!isNaN(num(it.value))).map(it=>({kpi:it.kpi,value:num(it.value),months:it.months||"all",year:num(it.year)||+BOOT.today.slice(0,4)}))})).filter(g=>g.people.length&&g.items.length);
   const goals={revenue:num($("#g_rev").value),bookings:num($("#g_book").value),hot_days:Math.max(1,num($("#g_hot").value)||14),review_url:$("#g_rev_url").value.trim(),rates,kpi};
   try{await sapi("goals_save",{goals});closeModal();toast("Goals saved");route()}catch(e){fail(e)}}
});

/* =====================================================================
   LEAD PAGE
   ===================================================================== */
const OTABS=[["profile","Customer Profile"],["sales","Sales"],["estimate","Estimate"],["storage","Storage"],["files","Files & Photos"],["accounting","Accounting"],["profit","Profitability"],["claims","Claims"]];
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
window.salesXD=XD;

function progress(o){
  const steps=[["new","New Lead"],["lead","Lead In Progress"],["opportunity","Opportunity"],["booked","Booked"],["completed","Completed"],["closed","Closed"]];
  const lostish=["lost","cancelled","bad_lead"].includes(o.status);
  // New until a person reaches out; automatic thank-you texts/emails don't count (same rule as the leads list)
  const autoMsg=t=>/thank you for thinking of us for your upcoming move|relocation specialist will contact you asap/i.test(String(t||""));
  const touched=((P&&P.opp&&P.opp.id===o.id&&P.activities)||[]).some(a=>["call","text","email"].includes(a.kind)&&!a.deleted&&!a.auto_rule&&!["","Stripe","System","system"].includes(String(a.created_by||""))&&!autoMsg(a.body))
    ||((P&&P.opp&&P.opp.id===o.id&&P.comms)||[]).some(c=>{const d=String(c.direction||"").toLowerCase();return c.channel==="call"?(d==="outbound"&&c.rep&&c.result!=="Call Failed")||(d==="inbound"&&c.result==="Accepted"&&c.dur>0):c.channel==="sms"&&d==="outbound"&&!/fail/i.test(c.result||"")&&!autoMsg(c.text)})
    ||((P&&P.opp&&P.opp.id===o.id&&P.sm)||[]).some(x=>["call","text","email"].includes(x.kind)&&String(x.direction||"").toLowerCase()==="outbound"&&x.author&&!autoMsg(x.body));
  let cur=o.status==="lead"&&/^(|new lead|haven.?t spoken day 1)$/i.test(String(o.lead_status||"").trim())&&!touched?"new":o.status;
  const idx=steps.findIndex(s=>s[0]===cur);
  return `<div class="sx-steps" aria-label="Progress">${steps.map((s,i)=>`<div class="${lostish?"":i<idx?"done":i===idx?"cur s-"+s[0]:""}">${s[1]}</div>`).join("")}${lostish?`<div class="lost">${esc(STAT[o.status]||o.status)}</div>`:""}</div>`;
}
window.oppHead=function(){
  const o=P.opp,nt=nextTask(),xd=XD();
  const rc="+1"+String(o.phone||"").replace(/\D/g,"").slice(-10);
  if(!OTABS.some(t=>t[0]===ST.otab)) ST.otab="sales";
  return `<a href="#" class="kick" data-act="backsales">‹ Back to Sales</a>
  <div class="ohead"><div><h1>${who(o)} <button class="btn link sml" data-act="editcust" title="Edit customer">${ic("edit")}</button></h1>
    <div style="margin-top:4px">${ic("phone")} ${o.phone?`<a href="tel:${esc(o.phone)}">${esc((d=>d.length===10?"("+d.slice(0,3)+") "+d.slice(3,6)+"-"+d.slice(6):o.phone)(String(o.phone).replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"")))}</a> <button class="btn pri sm" style="padding:2px 10px" data-act="sxcall">${ic("phone")}Call</button> <a href="#" class="sml mut" data-act="sxcallpick" title="Choose which of your phones rings first">${esc(ringLabel())}</a>`:'<span class="mut">no phone</span>'} &nbsp; ${ic("mail")} ${o.email?`<a href="#" data-act="stmailto">${esc(o.email)}</a>`:'<span class="mut">no email</span>'}
     ${xd&&xd.lead_price?` &nbsp; <span class="chip gray">Lead price $${esc(xd.lead_price)}</span>`:""}</div></div><span class="sp"></span>
    <div style="text-align:right"><div class="sml mut">Quote #</div><div style="font-size:20px;font-weight:700">${o.quote_number}</div></div>
    <div class="sml" style="min-width:150px;padding-left:14px;border-left:1px solid var(--line)"><div class="mut">Next follow-up</div>${nt?`<b style="color:${nt.due_at<=BOOT.today?"var(--bad)":"var(--link)"}">${esc(cap(nt.task_type||"Follow up"))} ${sdate(nt.due_at)}${/T\d\d:\d\d/.test(String(nt.due_at))&&!/T00:00/.test(String(nt.due_at))?" at "+new Date(nt.due_at).toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}):""}</b>`:(smNextFollow()||'<span class="mut">none scheduled</span>')}
     <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap"><button class="btn soft sm" data-act="followmodal">${ic("clock")}Create follow-up</button><button class="btn sm" data-act="sxreview">★ Review request</button></div></div></div>
  ${progress(o)}
  ${subtabs("otab",ST.otab,OTABS)}`;
};
window.renderOpp=function(){
  $("#view").innerHTML=`<div class="owrap">`+oppHead()+`<div id="obody"></div></div>`;
  if(ST.otab==="sales"&&window.smSalesTab){/* salestab.js draws the Sales tab; skip the old one */}else
  ({profile:tabProfile,sales:origTabSales,estimate:sxEstimate,storage:tabStorage,files:tabFiles,accounting:window.tabAccounting,profit:window.tabProfit||tabProfit,claims:tabClaims})[ST.otab]();
  if(!XD()) loadX();
  autoLegs();
};
ACT.backsales=()=>{go("sales")};

/* timeline: add Smart Moving system events and emails */
window.timeline=function(){
  const ev=origTimeline(), xd=XD(); if(!xd) return ev;
  const seen=new Set(ev.map(e=>String(e.t).slice(0,16)+"|"+String(e.body||"").slice(0,40)));
  (xd.system||[]).forEach(a=>{const k=String(a.at).slice(0,16)+"|"+String(a.body||"").slice(0,40);if(seen.has(k))return;seen.add(k);
    ev.push({t:a.at,kind:"status",title:a.author==="System User"?"System":a.author==="Customer"?"Customer":"Update",body:a.body,who:a.author,src:"Smart Moving"})});
  (xd.emails||[]).forEach(m=>ev.push({t:m.at,kind:"email",dir:String(m.direction||"").toLowerCase(),title:cap(m.direction||"")+" email"+(m.subject?": "+m.subject:""),body:m.body,who:[m.from&&"from "+m.from,m.to&&"to "+m.to].filter(Boolean).join(" · "),src:m.mailbox||"Email",em:{subj:m.subject,from:m.from,to:m.to,by:m.from}}));
  return ev.sort((a,b)=>String(b.t).localeCompare(String(a.t)));
};

/* information column */
window.infoCard=function(){
  const o=P.opp,ex=o.extra||{},xd=XD();
  const txt=(k,v,ph)=>`<input data-chg="sxextra" data-k="${k}" value="${esc(v||"")}" placeholder="${esc(ph||"")}" aria-label="${esc(k)}">`;
  let h=origInfoCard();
  const cm=ex.card_mismatch;
  const cu=ex.card_unverified;
  const ld=/inter|intra|long/i.test(o.move_type||""),w=ex.windows||{};
  const wd=(k,l)=>`<label style="flex:1;min-width:120px">${l}<input type="date" data-chg="sxwin" data-k="${k}" value="${esc(w[k]||"")}"></label>`;
  if(ld) h+=`<div class="card" style="margin-top:10px"><div class="ch"><h3>Pick-up and delivery windows</h3></div><div class="sml mut" style="margin-bottom:6px">Printed on the long distance estimate and contract.</div><div style="display:flex;gap:8px;flex-wrap:wrap">${wd("pu_from","Pick-up from")}${wd("pu_to","Pick-up to")}${wd("de_from","Delivery from")}${wd("de_to","Delivery to")}</div></div>`;
  if(ex.lost_reason&&["lost","bad_lead"].includes(o.status)) h=`<div class="banner" style="background:var(--panel2,#2a2a2a);border:1px solid var(--line,#444);border-radius:10px;padding:8px 12px;margin-bottom:10px"><b>${o.status==="lost"?"Lost":"Bad lead"}:</b> ${esc(ex.lost_reason)}${ex.lost_by?` <span class="sml mut">· ${esc(ex.lost_by)}</span>`:""}</div>`+h;
  const cr=ex.card_reject;
  if(o.service_date&&!/inter|intra|long/i.test(o.move_type||"")&&!["lost","bad_lead","completed","closed"].includes(o.status)){h=`<div id="sx_dayload" class="sml mut" style="border:1px solid var(--line,#444);border-radius:10px;padding:8px 12px;margin-bottom:10px">Checking how full the move date is…</div>`+h;setTimeout(()=>sxDayLoad(o),0)}
  if(cr) h=`<div class="banner" style="background:#7f0000;color:#fff;border-radius:10px;padding:10px 12px;margin-bottom:10px"><b>DO NOT ACCEPT THIS CHARGE</b><div class="sml" style="margin-top:4px">The ID says <b>${esc(cr.id_name||"")}</b> but the card says <b>${esc(cr.card_name||"")}</b>.</div></div>`+h;
  if(cu&&!cu.cleared) h=`<div class="banner" style="background:#b71c1c;color:#fff;border-radius:10px;padding:10px 12px;margin-bottom:10px"><b>Payment pending verification</b> · the bank did not verify the cardholder<div class="sml" style="margin-top:4px">${money(cu.amount)} on ${esc(cu.card||"")} · name on card: <b>${esc(cu.holder||"")}</b><br>Get a photo of the card's last 4 and name, and a photo ID.</div>${BOOT.me.role==="admin"?`<div style="margin-top:8px"><button class="btn sm" data-act="sxidcheck">ID + selfie link</button> <button class="btn sm" data-act="sxcardok">Checked by hand, clear warning</button></div>`:""}</div>`+h;
  if(cm&&!cm.cleared) h=`<div class="banner" style="background:#b71c1c;color:#fff;border-radius:10px;padding:10px 12px;margin-bottom:10px"><b>Card name does not match</b><div class="sml" style="margin-top:4px">Card: ${esc(cm.card||"")} · name on card: <b>${esc(cm.holder||"")}</b> · ZIP ${esc(cm.zip||"")}<br>Customer on the job: <b>${esc(cm.customer||"")}</b></div>${BOOT.me.role==="admin"?`<div style="margin-top:8px"><button class="btn sm" data-act="sxidcheck">ID + selfie link</button> <button class="btn sm" data-act="sxcardok">Cardholder confirmed, clear warning</button></div>`:""}</div>`+h;
  const add=`<span>Branch</span>${txt("branch",ex.branch||"National City (San Diego)")}
   <span>Assigned estimator</span><select data-chg="sxextra" data-k="estimator" aria-label="Estimator">${opts(repNames(),ex.estimator||o.sales_rep)}</select>
   <span>Referral</span>${txt("referral",ex.referral,"Who referred them")}
   ${xd&&xd.routed_to?`<span>Lead routed to</span><span>${esc(xd.routed_to)}</span>`:""}
   ${xd&&xd.lead_price?`<span>Lead price</span><span>$${esc(xd.lead_price)}</span>`:""}
   <span>Items to take apart / assemble</span><span>${txt("items_to_assemble",ex.items_to_assemble,"0")}</span>
   <span>Glass, marble or granite items</span><span>${txt("glass_items",ex.glass_items,"0")}</span>
   <span>Created</span><span>${fts(o.created_at)}</span>`;
  return h.replace(/<\/div>\s*(<p class="mut sml"[^>]*>Copied from Smart Moving<\/p>)?\s*<\/div>\s*$/,m=>add+m);
};
ACT.sxidcheck=async el=>{el.disabled=true;try{const r=await sapi("id_check",{id:P.opp.id});
  modal(`<h2>ID and selfie check</h2><p class="sml">Send this link to the cardholder. They photograph their ID and take a selfie on their phone (about 2 minutes). The result shows on this job by itself. If they cannot finish it, have the driver photograph the ID in the movers portal and clear the warning by hand.</p><label>Link<input id="pc_url" readonly value="${esc(r.url)}"></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="copyfrom" data-src="pc_url">Copy link</button><button class="btn pri" data-act="closemodal">Done</button></div>`)}catch(e){fail(e)}el.disabled=false};
CHG.sxwin=async el=>{const w=Object.assign({},(P.opp.extra||{}).windows||{});w[el.dataset.k]=el.value;if(w.pu_from&&w.pu_to&&w.pu_to<w.pu_from)return toast("Pick-up 'to' is before 'from'",true);if(w.de_from&&w.de_to&&w.de_to<w.de_from)return toast("Delivery 'to' is before 'from'",true);try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"windows",value:w}));toast("Saved")}catch(e){fail(e)}};
ACT.sxrefund=el=>{const amt=Number(el.dataset.amt)||0;modal(`<h2>Refund to card</h2><p class="sml">The money goes back to the card the customer paid with. This cannot be undone. Stripe keeps its processing fee.</p><label>Amount (up to ${money(amt)})<input id="rf_amt" type="number" step="0.01" min="0.01" max="${amt}" value="${amt}"></label><label>Reason (for the record)<input id="rf_why" maxlength="200"></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="sxrefundgo" data-id="${esc(el.dataset.id)}">Refund</button></div>`)};
ACT.sxrefundgo=async el=>{const a=Number($("#rf_amt").value);if(!(a>0))return toast("Enter the amount",true);if(el.dataset.sure!=="1"){el.dataset.sure="1";el.textContent="Click again: refund "+money(a);return}el.disabled=true;try{const r=await restCall("crm_pay",{action:"refund_card",p:{id:el.dataset.id,amount:a,reason:$("#rf_why").value}},true);if(r&&r.bundle)setBundle(r.bundle);closeModal();renderOpp();toast("Refunded "+money(a)+" to the card")}catch(e){el.disabled=false;fail(e)}};
let LOSTR=null;
ACT.mllostgo=async el=>{const k=el.dataset.k,v=$("#ml_reason").value;if(!v)return toast("Pick a reason",true);el.disabled=true;try{const r=await sapi("bulk",{ids:[...ML.sel],status:k,reason:v});ML.sel.clear();BOOT_AT=0;closeModal();toast(r.changed+" lead"+(r.changed===1?"":"s")+" updated");route()}catch(e){el.disabled=false;fail(e)}};
/* dispatch calendar: CRM load and the "locked for another crew" mark on each day (cells are drawn by dispatch.js) */
(function(){let busy=false,tm=null;const run=async()=>{const cells=[...document.querySelectorAll(".dx-c[data-d]:not([data-sxl])")];if(!cells.length||busy)return;busy=true;cells.forEach(c=>c.dataset.sxl="1");
  try{const ds=cells.map(c=>c.dataset.d).sort(),today=new Date(Date.now()-8*36e5).toISOString().slice(0,10),r=await sapi("days_load",{from:ds[0],to:ds[ds.length-1]});
    cells.forEach(c=>{const l=r&&r[c.dataset.d];if(!l||c.dataset.d<today)return;const d=document.createElement("div");d.className="dx-r";
      d.title=`CRM: ${l.jobs} local job${l.jobs===1?"":"s"}, ${sxMH(l.man_hours)} of ${sxMH(l.capacity_man_hours)} man-hours (${l.crews_used} of ${l.crews} crews)${l.locked?". Locked for another crew until the empty day next to it has a job.":""}`;
      d.innerHTML=l.locked?`<span style="color:#ff6b6b;font-weight:700">LOCKED</span><span>${l.pct||0}%</span>`:`<span>CRM load</span><span>${l.pct||0}%</span>`;
      const pb=c.querySelector(".dx-pb");if(pb)c.insertBefore(d,pb);else c.appendChild(d);if(l.locked)c.style.outline="2px solid #d33"})}catch(e){}busy=false};
  new MutationObserver(()=>{clearTimeout(tm);tm=setTimeout(run,400)}).observe(document.documentElement,{childList:true,subtree:true})})();
/* day box on the lead page: one short line (how full the day is) and, when the day is locked, one short line saying which day to book first.
   The lock rule itself is on the server (crm_book_check); this only shows its answer. */
const sxMH=n=>{const x=Number(n)||0;return String(Math.round(x*10)/10)};
async function sxDayLoad(o){const el=document.getElementById("sx_dayload");if(!el)return;try{const r=await sapi("day_load",{date:o.service_date,id:o.id});const el2=document.getElementById("sx_dayload");if(!el2)return;
  const d=new Date(o.service_date+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"}),pct=Number(r.pct)||0;
  const first=r.block&&(String(r.block).match(/Book (.+?) first/)||[])[1];
  el2.title=`${r.jobs} local job${r.jobs===1?"":"s"}, ${sxMH(r.man_hours)} of ${sxMH(r.capacity_man_hours)} man-hours, ${r.crews_used} of ${r.crews} crew${r.crews===1?"":"s"}${o.status==="booked"?", not counting this job":""}${r.block?". A day can't take another crew while the day next to it is empty.":""}`;
  el2.innerHTML=`<b style="color:${pct>=100?"#d33":pct>=75?"#c77700":"inherit"}">${esc(d)}: ${pct}% booked</b> · ${sxMH(r.man_hours)} of ${sxMH(r.capacity_man_hours)} man-hours${r.block?`<div style="margin-top:4px;color:#d33"><b>Locked:</b> book ${esc(first||"the empty day next to it")} first</div>`:""}`}catch(e){const el3=document.getElementById("sx_dayload");if(el3)el3.remove()}}
ACT.sxcardok=async()=>{const note=prompt("How did the cardholder confirm? (for the record)","Cardholder confirmed by phone");if(note===null)return;try{setBundle(await sapi("card_ok",{id:P.opp.id,note}));renderOpp();toast("Warning cleared")}catch(e){fail(e)}};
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
  const o=P.opp, first=String(o.customer_name||"").trim().split(/\s+/)[0]||"there", L=SET.cs_review_links||{}, link=L.google||G.review_url||"";
  const msg=(window.crmTplSms&&window.crmTplSms("90db5509-d094-469e-b456-327d65b05b85",o,{ReviewUrl:link||"https://g.page/r/CfHBZLkNrD3OEBM/review"}))||`Hey, ${first}! Please take a minute to rate the quality of the service by clicking the button below. When you submit your feedback you will be automatically entered into a monthly drawing to win $500. We value your input and will use this feedback to improve our services. \n\nJust a reminder that copy-paste to another platform is perfectly fine.\n${L.yelp||"https://www.yelp.com/biz/elite-furniture-moving-san-diego-3"}\n${link||"https://g.page/r/CfHBZLkNrD3OEBM/review"}`;
  modal(`<h2>Review request</h2><p class="mut sml" style="margin:6px 0 0">Smart Moving's "Move Review Survey" wording.</p>
   <label style="margin-top:8px">Message<textarea id="rv_msg" style="min-height:110px">${esc(msg)}</textarea></label>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap"><button class="btn" data-act="closemodal">Cancel</button>
    ${o.email?`<a class="btn" data-act="sxrevmail" href="#">Send by email</a>`:""}${o.phone?`<button class="btn pri" data-act="sxrevtext">Send text from (619) 731-0745</button>`:""}</div>`);
};
async function logReview(channel){try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"review_request",value:{at:new Date().toISOString(),by:meRep(),channel},log:"Review request sent by "+channel}))}catch(e){console.warn(e)}}
ACT.sxrevtext=async el=>{const body=$("#rv_msg").value.trim();el.disabled=true;el.textContent="Sending…";
  try{setBundle(await api("sms_send",{opp_id:P.opp.id,body}));await logReview("text");closeModal();toast("Review request texted");renderOpp()}catch(e){el.disabled=false;el.textContent="Send text from (619) 731-0745";fail(e)}};
ACT.sxrevmail=async()=>{const body=$("#rv_msg").value.trim(),o=P.opp;
  if(!o.email)return toast("This customer has no email address",true);
  try{setBundle(await api("mail_send",{opp_id:o.id,mail_to:o.email,subject:"How did your move go?",body}));await logReview("email");closeModal();toast("Review request emailed from info@elitefurnituremoving.com");renderOpp()}catch(e){fail(e)}};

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
  const N="https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=1&countrycodes=us&",H={headers:{"Accept-Language":"en"}},wait=()=>new Promise(r=>setTimeout(r,1100));
  const zm=[...String(q).matchAll(/\b\d{5}\b/g)].filter(x=>x.index>0||!/[A-Za-z]/.test(q)),zip=zm.length?zm[zm.length-1][0]:"";
  /* Dec 17, 2026: "la grange 95329" was found as La Grange, Texas, and OpenStreetMap's own ZIP search put 92092 in Mississippi,
     so trips showed 1,700+ miles. Now the ZIP decides: it is looked up in a US ZIP list (town, state, point), and a street or town
     answer is used only when it is in that state and within 50 miles of the ZIP. */
  const SN={california:"ca",nevada:"nv",arizona:"az",oregon:"or",texas:"tx",washington:"wa",utah:"ut","new york":"ny",florida:"fl",idaho:"id",colorado:"co","new mexico":"nm"};
  const stOf=t=>{const m=String(t||"").match(/\b(california|nevada|arizona|oregon|texas|washington|utah|new york|florida|idaho|colorado|new mexico)\b/i)||String(t||"").match(/,\s*(ca|nv|az|or|tx|wa|ut|ny|fl|id|co|nm)\b/i);return m?(SN[m[1].toLowerCase()]||m[1].toLowerCase()):""};
  const hSt=h=>{const a=(h&&h.address)||{};const c=String(a["ISO3166-2-lvl4"]||"").replace(/^US-/,"").toLowerCase();return c||stOf(a.state)};
  const mi=(a,b)=>{const R=3958.8,t=x=>x*Math.PI/180,dl=t(num(b.lat)-num(a.lat)),dn=t(num(b.lon)-num(a.lon)),x=Math.sin(dl/2)**2+Math.cos(t(num(a.lat)))*Math.cos(t(num(b.lat)))*Math.sin(dn/2)**2;return 2*R*Math.asin(Math.sqrt(x))};
  const ok=h=>h&&(!st||!hSt(h)||hSt(h)===st)&&(!z||mi(h,z)<=50);
  let z=null;
  if(zip){try{const r=await fetch("https://api.zippopotam.us/us/"+zip);if(r.ok){const p=((await r.json()).places||[])[0];if(p)z={lat:p.latitude,lon:p.longitude,town:p["place name"],st:String(p["state abbreviation"]||"").toLowerCase()}}}catch(_){}}
  const st=stOf(q.replace(/\b\d{5}\b.*$/,""))||(z&&z.st)||"";
  let h=null;
  if(/[A-Za-z]/.test(q)){try{const j=await (await fetch(N+"q="+encodeURIComponent(q),H)).json();h=j&&j[0]||null}catch(_){}await wait();if(!ok(h))h=null}
  /* PO-box ZIPs (92092 La Jolla, 91976 Spring Valley) have only a county point in the list, so look up the ZIP's own town too */
  if(!h&&z&&z.town){try{const j=await (await fetch(N+"city="+encodeURIComponent(z.town)+"&state="+z.st,H)).json();h=j&&j[0]||null}catch(_){}await wait();if(!ok(h))h=null}
  if(!h&&zip&&/[A-Za-z]/.test(q.replace(/\b\d{5}\b/g,""))){const q2=q.replace(/\b\d{5}(-\d{4})?\b/g,"").replace(/[\s,]+$/,"");try{const j=await (await fetch(N+"q="+encodeURIComponent(q2),H)).json();h=j&&j[0]||null}catch(_){}await wait();if(!ok(h))h=null}
  if(!h&&!z&&zip){try{const j=await (await fetch(N+"postalcode="+zip+(st?"&state="+st:""),H)).json();h=j&&j[0]||null}catch(_){}await wait();if(!ok(h))h=null}
  if(!h)h=z;
  if(!h) throw new Error("Couldn't find this address on the map: "+q); return [num(h.lon),num(h.lat)];
}
/* job type from the addresses, Smart Moving's rule: another state = Interstate; same state and over 250 miles origin to destination = Intrastate; otherwise Local */
function moveTypeFor(od){const o=P.opp;if(!(od>0))return o.move_type||"Local";
  const SL=typeof window.crmStopList==="function"?window.crmStopList(o):[],stn=k=>{const x=SL.find(s=>s.k===k)||{};const v=String(x.state||"").trim().toLowerCase();return v==="california"?"ca":v};
  const a=stn("origin"),b=stn("dest");return a&&b&&a!==b?"Interstate":od>250?"Intrastate":"Local"}
async function autoMoveType(od){const o=P.opp;if(!["lead","opportunity"].includes(o.status)||!(od>0))return;const t=moveTypeFor(od);
  if((o.move_type||"Local")===t)return;
  try{setBundle(await api("save_opp",{id:o.id,patch:{move_type:t}}));CALC=calcEstimate(EST,P.opp);toast("Job type set to "+t+" ("+od+" miles origin to destination)")}catch(e){console.warn(e)}}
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
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"survey",value:v,log:v.date?`Survey scheduled: ${v.kind} ${v.date} ${v.time||""}`:"Survey updated"}));toast("Survey saved");renderOpp();return true}catch(e){fail(e)}};
ACT.sxsurveydone=async()=>{const v={...(((P.opp.extra||{}).survey)||{}),done:true};try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"survey",value:v,log:"Survey done"}));renderOpp()}catch(e){fail(e)}};
function boxCard(){
  const b=((P.opp.extra||{}).box_delivery)||{};
  return `<div class="card"><div class="ch"><h3>${ic("box")} Box delivery</h3><span class="sp"></span>${b.date?`<span class="chip">${sdate(b.date)}</span>`:'<span class="chip gray">None</span>'}</div>
   <div class="grid">${fld("Delivery date","bx_date",b.date,"date")}${fld("Time window","bx_win",b.win,"text","",'placeholder="e.g. 9-11am"')}${fld("Small boxes","bx_s",b.s,"number")}${fld("Medium boxes","bx_m",b.m,"number")}${fld("Large boxes","bx_l",b.l,"number")}${fld("Wardrobe boxes","bx_w",b.w,"number")}${fld("Tape / paper / notes","bx_note",b.note,"text","w2")}</div>
   <div class="sml mut" style="margin-top:6px">Box prices: small $13 · medium $16 · large $19. Add the boxes as charges on the estimate.</div>
   <div style="margin-top:8px"><button class="btn sm pri" data-act="sxbox">Save box delivery</button></div></div>`;
}
ACT.sxbox=async()=>{const v={date:$("#bx_date").value,win:$("#bx_win").value,s:$("#bx_s").value,m:$("#bx_m").value,l:$("#bx_l").value,w:$("#bx_w").value,note:$("#bx_note").value};if($("#bx_by"))v.by=$("#bx_by").value;
  try{setBundle(await sapi("extra_save",{id:P.opp.id,key:"box_delivery",value:v,log:v.date?`Box delivery set for ${v.date} ${v.win||""}`:"Box delivery updated"}));toast("Box delivery saved");renderOpp();return true}catch(e){fail(e)}};
function tasksCard(){
  const open=P.activities.filter(a=>a.kind==="task"&&!a.done).sort((a,b)=>String(a.due_at).localeCompare(String(b.due_at)));
  const done=P.activities.filter(a=>a.kind==="task"&&a.done).slice(0,3);
  return `<div class="card"><div class="ch"><h3>${ic("tasks")} Tasks</h3><span class="sp"></span><button class="btn link sml" data-act="${window.crmTaskNew?"eptask":"followmodal"}">${ic("plus")}Add Task</button></div>
   ${open.map(a=>`<div class="line"><span>${esc(cap(a.task_type||"Task"))}: ${esc(a.body||"")}<small style="color:${a.due_at<=BOOT.today?"var(--bad)":"inherit"}">Due ${sdate(a.due_at)}</small></span><a href="#" class="sml" data-act="actdone" data-id="${a.id}">done</a></div>`).join("")||(done.length?"":'<p class="mut" style="margin:0;text-align:center;font-size:14px">No Tasks Added</p>')}
   ${done.map(a=>`<div class="line mut"><span><s>${esc(a.body||a.task_type||"Task")}</s></span><span class="sml">done</span></div>`).join("")}</div>`;
}
function payOptionsHtml(){
  const c=CALC,paid=num(P.opp.payments_total),bal=Math.max(0,c.total+depFee()-paid);
  return `<div class="card"><div class="ch"><h3>${ic("dollar")} Payment options</h3></div>
   <div class="line"><span>Deposit to reserve the date<small>card · Stripe "Reserve your spot"</small></span><b>${money(c.deposit)}</b></div>
   <div class="line"><span>Balance on move day by card<small>includes the ${feePct()}% card fee</small></span><b>${money(bal*(1+feePct()/100))}</b></div>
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
  const T=SET.tariff||{}, m=EST.method, tname=m==="guaranteed"?(T.name||"Guaranteed price"):m==="hourly"?"Hourly":EST.ld==="shared"?"Shared truck":EST.ld==="dedicated"?"Expedited truck":EST.ld==="mile"?"$5 per mile":"Flat price";
  const head=$(".ph h2",ob); if(head) head.insertAdjacentHTML("afterend",`<span class="chip" title="The tariff decides how this job is priced">${esc(tname)}</span><span class="chip gray">${esc(P.opp.move_type||"Local")}</span>`);
  const stacks=$$(".two > .stack",ob);
  if(stacks[1]){
    stacks[1].insertAdjacentHTML("beforeend",surveyCard()+boxCard()+tasksCard());
  }
}

/* =====================================================================
   BOOK menu (like Smart Moving): Book · Hold this spot · Preview estimate · Send estimate · Mark closed · Send invoice · Duplicate
   ===================================================================== */
const REVIEW_DEFAULT="https://g.page/r/CfHBZLkNrD3OEBM/review";
function bookMenu(){
  const o=P.opp, hold=(o.extra||{}).hold;
  const next={lead:["booked","Book"],opportunity:["booked","Book"],booked:["completed","Mark completed"],completed:["closed","Open Accounting"]}[o.status];
  return `<span class="sx-bm" style="position:relative;display:inline-flex">
   ${next?`<button class="btn pri" data-act="book" data-s="${next[0]}" style="border-radius:6px 0 0 6px">${next[1]}</button>`:bdg(o.status)}
   <button class="btn pri" data-act="sxbm" aria-label="More actions" style="border-radius:0 6px 6px 0;margin-left:1px;padding:7px 9px">▾</button>
   <div id="sxbm" class="card" style="display:none;position:absolute;right:0;top:110%;z-index:30;min-width:220px;padding:6px">
    ${[["sxhold",hold&&hold.on?"Release the held spot":"Hold this spot"],["preview","Preview estimate"],["sendest","Send estimate"],["sxinvoice","Send invoice"],["sxdup","Duplicate opportunity"]]
      .map(a=>`<div class="line" style="cursor:pointer;padding:7px 8px" data-act="${a[0]}">${a[1]}</div>`).join("")}</div></span>
   ${hold&&hold.on?`<span class="chip" title="Held by ${esc(hold.by||"")}">Spot held ${sdate(hold.date)}</span>`:""}`;
}
ACT.sxbm=()=>{const m=$("#sxbm");if(m)m.style.display=m.style.display==="none"?"block":"none"};
document.addEventListener("click",e=>{const m=$("#sxbm");if(m&&m.style.display!=="none"&&!e.target.closest(".sx-bm"))m.style.display="none"});
ACT.sxhold=async()=>{const o=P.opp,h=(o.extra||{}).hold||{};
  if(h.on){try{setBundle(await sapi("extra_save",{id:o.id,key:"hold",value:{on:false},log:"Held spot released"}));renderOpp();toast("Spot released")}catch(e){fail(e)}return}
  if(!o.service_date) return toast("Set the move date first",true);
  try{setBundle(await sapi("extra_save",{id:o.id,key:"hold",value:{on:true,date:o.service_date,by:meRep(),at:new Date().toISOString()},log:"Spot held for "+o.service_date+" (not booked yet)"}));renderOpp();toast("Spot held for "+sdate(o.service_date))}catch(e){fail(e)}};
ACT.sxdup=async()=>{try{if(typeof estFlush==="function")await estFlush();const r=await sapi("duplicate",{id:P.opp.id});toast("Copied to a new quote");openOpp(r.id,"estimate")}catch(e){fail(e)}};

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
async function smDocPdf(doc){
  const w=window.open("","_blank"); if(!w) return toast("Allow pop-ups for this page to open documents",true);
  w.document.write("<p style='font:15px Arial;padding:30px'>Creating the document…</p>");
  try{await saveEstimate(true); const d=await api("portal_preview",{id:P.opp.id}), box=document.createElement("div");
    renderPortal(box,d,doc.stage==="job"?{inPerson:true,doc,sign:async()=>{}}:{inPerson:true,sign:async()=>{}});
    box.querySelectorAll("button,canvas,[data-act]").forEach(x=>x.remove());
    const css=[...document.querySelectorAll("style")].map(x=>x.textContent).join("\n");
    w.document.open();w.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(doc.title)} #${P.opp.quote_number}</title><style>${css}
      html,body{background:#fff!important;color:#111!important}body{margin:18px 24px;max-width:900px}.doc,.card{box-shadow:none!important;background:#fff!important;color:#111!important;border-color:#bbb!important}
      @media print{.np{display:none}}</style></head><body class="light"><div class="np" style="background:#fffbe6;border:1px solid #e0c200;padding:8px;margin-bottom:14px;font:13px Arial">To save as PDF: press <b>Ctrl+P</b> and choose <b>Save as PDF</b>. <button onclick="print()">Print / Save PDF</button></div>${box.innerHTML}</body></html>`);w.document.close()}
  catch(e){try{w.close()}catch(_){}fail(e)}
}
ACT.sxdoc=el=>{
  const k=el.dataset.k, o=P.opp, paid=num(o.payments_total), bal=Math.max(0,CALC.total+depFee()-paid);
  const sm=smDocs().find(d=>d.id===k);
  if(sm) return smDocPdf(sm);
  if(k==="estimate") return openDocWindow("Moving Estimate",`<h2>Charges</h2>${chargesTable()}<p>Deposit to reserve the date: <b>${money(CALC.deposit)}</b></p><h2>Inventory</h2>${invTable()}<div class="sig"><div>Customer signature</div><div>Date</div></div>`);
  if(k==="invoice") return openDocWindow("Invoice",`<h2>Charges</h2>${chargesTable()}<h2>Payments</h2><table><thead><tr><th>Date</th><th>Type</th><th>Method</th><th class="r">Amount</th></tr></thead><tbody>${P.payments.map(p=>`<tr><td>${sdate(p.paid_at)}</td><td>${esc(p.kind)}</td><td>${esc(p.method||"")}</td><td class="r">${money(p.amount)}</td></tr>`).join("")||'<tr><td colspan="4" class="mut">No payments yet</td></tr>'}</tbody></table><p style="font-size:15px">Balance due: <b>${money(bal)}</b></p>`);
  if(k==="inventory") return openDocWindow("Descriptive Inventory",`<h2>Items</h2>${invTable()}<p class="mut">Condition codes: BR broken · CH chipped · D dented · F faded · G gouged · M marred · R rubbed · SC scratched · SO soiled · T torn · W badly worn.</p><div class="sig"><div>Customer (origin)</div><div>Crew lead (origin)</div></div><div class="sig"><div>Customer (delivery)</div><div>Crew lead (delivery)</div></div>`);
  const sv=((o.extra||{}).survey)||{};
  if(k==="survey") return openDocWindow("Customer Survey",`<h2>Survey</h2><table><tr><th>Type</th><td>${esc(sv.kind||"")}</td><th>Date</th><td>${sdate(sv.date)} ${esc(sv.time||"")}</td></tr><tr><th>Surveyor</th><td>${esc(sv.by||"")}</td><th>Volume</th><td>${CALC.vol} cu ft · ${CALC.weight.toLocaleString()} lbs</td></tr><tr><th>Notes</th><td colspan="3">${esc(sv.note||"")}</td></tr></table><h2>Access</h2>${(()=>{const x=(o.extra||{}).stops||{};return ["origin","dest"].map(p=>{const e=x[p]||{};return `<p><b>${p==="origin"?"Pick-up":"Delivery"}:</b> ${esc(o[p+"_type"]||"")} · stairs ${num(e.flights)} · elevator ${e.elevator?"yes":"no"} · parking ${esc(e.parking||"")} · long walk ${num(e.walk)?"yes":"no"}</p>`}).join("")})()}<h2>Inventory</h2>${invTable()}`);
  if(k==="premove") return openDocWindow("Pre-Move Checklist",`<h2>Before move day</h2><ul><li>Move date ${sdate(o.service_date)}, arrival window ${esc(((o.extra||{}).arrival_window)||"")}</li><li>Deposit paid: ${paid?money(paid):"not yet"}</li><li>Elevator / loading dock reserved at both addresses if needed</li><li>Parking for the truck at both addresses</li><li>Boxes packed, sealed and labeled by room</li><li>Drawers emptied; valuables, cash, jewelry, documents and medicine set aside to move yourself</li><li>Hazardous items (gas, propane, paint, chemicals) removed — we can't move them</li><li>Fragile and high-value items pointed out to the crew lead</li><li>Someone over 18 present at pick-up and delivery to sign</li></ul><p>Balance due on move day: <b>${money(bal)}</b> (card adds ${feePct()}%).</p>`);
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
ACT.sxinvmail=async()=>{const o=P.opp;if(!o.email)return toast("This customer has no email address",true);try{setBundle(await api("mail_send",{opp_id:o.id,mail_to:o.email,subject:"Invoice For Your Move",body:$("#iv_msg").value}));toast("Invoice email sent from info@elitefurnituremoving.com")}catch(e){return fail(e)}
  try{await api("activity_add",{opp_id:o.id,kind:"email",body:"Invoice sent by email"})}catch(_){toast("The email was sent, but the note about it was not saved on the job",true)};closeModal()};
ACT.sxinvtext=async el=>{el.disabled=true;try{setBundle(await api("sms_send",{opp_id:P.opp.id,body:$("#iv_msg").value}));closeModal();toast("Invoice texted");renderOpp()}catch(e){el.disabled=false;fail(e)}};

/* put the Book menu + Documents card into the Estimate tab */
const _sxEstimate=sxEstimate;
sxEstimate=function(){
  _sxEstimate();
  const ob=$("#obody"); if(!ob) return;
  const bk=$('.ph [data-act="book"]',ob)||null, ph=$(".ph",ob);
  if(bk) bk.remove(); else if(ph){const b=$(".ph .bdg",ob); if(b) b.remove()}
  if(ph) ph.insertAdjacentHTML("beforeend",bookMenu());
  ldCard(ob);
  $$(".card h3",ob).forEach(h=>{if(/Stops\s*&\s*route/i.test(h.textContent))h.textContent="Access: stairs, elevator, long walk"});
};

/* =====================================================================
   v4: Smart Moving-style stops & route, payments panel, accounting, profitability, files & photos, survey/box widgets
   ===================================================================== */
const hm=m=>{m=Math.round(num(m));return m<60?m+"m":Math.floor(m/60)+"h "+(m%60)+"m"};
const stopDetail=(o,p)=>{const e=(((o.extra||{}).stops)||{})[p]||{};return [o[p+"_type"],e.unit?"Unit "+e.unit:"",e.parking?"Parking: "+e.parking:"",num(e.flights)?"Stairs: "+num(e.flights):"",e.elevator?"Elevator: Yes":"",num(e.walk)?"Long walk":""].filter(Boolean).join(" | ")};
window.stopsCard=function(){
  const o=P.opp,L=((o.extra||{}).legs)||null,g=L&&L.legs,a1=addrOf(o,"origin"),a2=addrOf(o,"dest");
  const st=(lbl,l)=>`<span style="white-space:nowrap"><b>${lbl}</b> ${l?hm(l.min)+" / "+l.mi+"mi":"—"}</span>`;
  const sum=(...x)=>({min:x.reduce((s,l)=>s+num(l.min),0),mi:r2(x.reduce((s,l)=>s+num(l.mi),0))});
  const box=(k,body,right)=>`<div style="display:flex;align-items:center;gap:14px;background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:14px 16px;margin-top:10px"><span style="font-size:18px;color:${k?"var(--info)":"var(--muted)"}">●</span><div style="flex:1;min-width:0">${body}</div>${right||""}</div>`;
  const zb=a=>a?`<a class="btn sm" href="${esc(zurl(a))}" target="_blank" rel="noopener" title="Open this address on Zillow">Zillow</a>`:"";
  const lab=(t,c)=>`<div class="sml" style="letter-spacing:.06em;font-weight:700;color:${c||"var(--muted)"};margin-bottom:3px">${t}</div>`;
  return `<div class="card" style="background:var(--panel2);padding:18px"><div style="display:flex;flex-wrap:wrap;gap:8px 22px;align-items:baseline"><h3 style="margin:0">Stops</h3>
    ${g?st("RT",sum(g[0],g[1],g[2]))+st("O → O",g[0])+st("O → D",g[1])+st("D → O",g[2])+st("Travel",sum(g[0],g[2])):`<span class="mut sml">Miles not calculated yet</span>`}</div>
   <div style="display:flex;gap:8px;flex-wrap:wrap;margin:14px 0 6px"><button class="btn soft sm" data-act="editstops">${ic("plus")}Add / edit stops</button><a class="btn soft sm" href="${esc(mapsUrl())}" target="_blank" rel="noopener">${ic("pin")}Map</a><button class="btn soft sm" data-act="sxcopystops">Copy stops</button><button class="btn soft sm" data-act="sxlegs">${g?"Recalculate miles":"Calculate miles"}</button></div>
   ${box(0,lab("DISPATCH")+esc(OFFICE()))}
   ${box(1,lab('PICK-UP - <span style="color:var(--info)">ORIGIN</span>')+(a1?`<div style="font-size:15px">${esc(a1)}</div>`:'<span class="mut">not entered</span>')+`<div class="mut sml" style="margin-top:3px">${esc(stopDetail(o,"origin"))}</div>`,zb(a1))}
   ${box(1,lab('DROP-OFF - <span style="color:var(--info)">DESTINATION</span>')+(a2?`<div style="font-size:15px">${esc(a2)}</div>`:'<span class="mut">not entered</span>')+`<div class="mut sml" style="margin-top:3px">${esc(stopDetail(o,"dest"))}</div>`,zb(a2))}
   ${box(0,lab("DISPATCH")+esc(OFFICE()))}
   <p class="mut sml" style="margin:12px 0 0">RT = round trip · O → O = office to origin · O → D = origin to destination · D → O = destination to office · Travel = office to origin plus destination to office.${num(EST.rt_miles)?" Fuel uses "+num(EST.rt_miles)+" round-trip miles.":""}</p></div>`;
};
ACT.sxcopystops=async()=>{const o=P.opp,t=["Dispatch: "+OFFICE(),"Pick-up: "+addrOf(o,"origin"),"Drop-off: "+addrOf(o,"dest")].join("\n");try{await navigator.clipboard.writeText(t);toast("Stops copied")}catch(_){toast("Couldn't copy",true)}};
/* peek = only work the miles out and show them (nothing is saved); known = miles already worked out, now being saved */
async function calcLegs(silent,peek,known){
  const o=P.opp,a1=addrOf(o,"origin"),a2=addrOf(o,"dest"),SL=typeof window.crmStopList==="function"?window.crmStopList(o):[],mids=SL.filter(x=>x.k==="mid").map(x=>window.crmStopAddress(x)).filter(Boolean),mk=SL.map(x=>window.crmStopAddress(x)).join(" | ");
  if(!a1||!a2){if(!silent)toast("Enter the pick-up and delivery addresses first (Add / edit stops)",true);return}
  try{
    let legs,rt,od;
    if(known&&known.mk===mk&&known.a1===a1&&known.a2===a2)({legs,rt,od}=known);else{
    const pts=[]; for(const a of [OFFICE(),a1,...mids,a2]){pts.push(await geocode(a));await new Promise(r=>setTimeout(r,1100))}
    const seq=[...pts,pts[0]];
    const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+seq.map(p=>p.join(",")).join(";")+"?overview=false");
    const j=await r.json(); if(j.code!=="Ok") throw new Error("The route service didn't answer. Try again in a minute.");
    const raw=j.routes[0].legs.map(l=>({mi:r2(l.distance/1609.344),min:Math.round(l.duration/60)}));
    /* office → origin, origin → (extra stops) → destination, destination → office */
    const midL=raw.slice(1,-1);legs=[raw[0],{mi:r2(midL.reduce((s,l)=>s+l.mi,0)),min:midL.reduce((s,l)=>s+l.min,0)},raw[raw.length-1]];
    rt=Math.round(legs.reduce((s,l)=>s+l.mi,0)); od=Math.round(legs[1].mi)}
    if(!P||P.opp.id!==o.id) return;
    if(peek){PEEK={id:o.id,legs,rt,od,a1,a2,mk};return drawPeek()}
    PEEK=null;
    setBundle(await sapi("extra_save",{id:o.id,key:"legs",value:{legs,at:new Date().toISOString(),a1,a2,m:mk}}));
    if(!num(EST.rt_miles)||(!silent&&!known)){EST.rt_miles=String(rt);EST.od_miles=String(od);if(typeof queueSave==="function")queueSave();CALC=calcEstimate(EST,P.opp)}
    if(!silent)toast(`Round trip ${rt} miles saved`); if(P.opp.id===o.id)await autoMoveType(num(EST.od_miles)||od); if((location.hash||"").slice(1)==="opp")renderOpp();
  }catch(e){if(!silent)fail(e);else console.warn(e)}
}
/* Miles worked out by the CRM itself are only shown, with the price they would give. They are saved when someone presses Save. */
let PEEK=null;
function peekPrice(){const o=P.opp,ex={...(o.extra||{}),legs:{legs:PEEK.legs,a1:PEEK.a1,a2:PEEK.a2,m:PEEK.mk}},E=JSON.parse(JSON.stringify(EST));
  if(!num(E.rt_miles)){E.rt_miles=String(PEEK.rt);E.od_miles=String(PEEK.od)}
  const open=["lead","opportunity"].includes(o.status),t=open?moveTypeFor(num(E.od_miles)||PEEK.od):"";
  return {type:t&&t!==(o.move_type||"Local")?t:"",now:num(calcEstimate(EST,o).total),then:num(calcEstimate(E,{...o,extra:ex,...(t?{move_type:t}:{})}).total)}}
function drawPeek(){const old=document.getElementById("sx_peek");if(old)old.remove();
  if(!PEEK||!P||!P.opp||PEEK.id!==P.opp.id||ST.otab!=="estimate"||(location.hash||"").slice(1)!=="opp")return;const b=document.getElementById("obody");if(!b)return;
  let p;try{p=peekPrice()}catch(e){console.warn(e);return}
  b.insertAdjacentHTML("beforebegin",`<div id="sx_peek" class="sx-peek" role="status"><span>${ic("pin")} Driving is <b>${PEEK.rt} miles</b> round trip from the office. It is not on this estimate yet.${p.type?` The job type would become <b>${esc(p.type)}</b>.`:""} ${Math.abs(p.then-p.now)>0.004?`Total now <b>${money(p.now)}</b>, with the miles <b>${money(p.then)}</b>.`:"The total stays the same."}</span><span class="sp"></span><button class="btn pri sm" data-act="sxpeeksave">Save miles</button><button class="btn sm" data-act="sxpeekno">Not now</button></div>`)}
ACT.sxpeeksave=async el=>{const k=PEEK;if(!k)return;el.disabled=true;await calcLegs(false,false,k);drawPeek()};
ACT.sxpeekno=()=>{PEEK=null;drawPeek()};
{const st=document.createElement("style");st.textContent=".sx-peek{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;margin:0 0 16px;padding:12px 16px;border-radius:4px;background:var(--panel);border:1px solid var(--line);border-left:3px solid #5096eb;font-size:14px;line-height:21px}.sx-peek .sp{flex:1}.sx-peek svg{width:16px;height:16px;vertical-align:-3px}";document.head.appendChild(st)}
{const q=window.queueSave;if(typeof q==="function")window.queueSave=function(){const r=q.apply(this,arguments);if(PEEK)drawPeek();return r}}
ACT.sxlegs=async el=>{el.disabled=true;el.textContent="Calculating…";await calcLegs(false);if(el.isConnected){el.disabled=false;el.textContent="Calculate miles"}};
const triedLegs=new Set();
function autoLegs(){const o=P&&P.opp;if(!o||ST.otab!=="estimate")return;if(!["lead","opportunity","booked"].includes(o.status))return;/* finished, lost and cancelled jobs are left alone */
  const L=(o.extra||{}).legs,a1=addrOf(o,"origin"),a2=addrOf(o,"dest");
  if(!a1||!a2||!/\d/.test(a1)||!/\d/.test(a2))return;
  /* Smart Moving's own miles (copied with the estimate) and miles typed in Change Distance are kept */
  if(L&&(L.src==="sm"||L.src==="manual"))return;
  const mk=typeof window.crmStopList==="function"?window.crmStopList(o).map(x=>window.crmStopAddress(x)).join(" | "):"";
  if(PEEK){if(PEEK.id===o.id&&PEEK.a1===a1&&PEEK.a2===a2&&PEEK.mk===mk)return drawPeek();PEEK=null}
  if(L&&L.a1===a1&&L.a2===a2&&(L.m==null||L.m===mk))return; const k=o.id+a1+a2+mk; if(triedLegs.has(k))return; triedLegs.add(k); calcLegs(true,true)}
window.crmCalcLegs=calcLegs;

/* ---- Survey and Box delivery: small widgets with "+ Schedule", like Smart Moving ---- */
surveyCard=function(){const s=((P.opp.extra||{}).survey)||{};
  return `<div class="card"><div class="ch"><h3>${ic("cal")} Survey</h3><span class="sp"></span><button class="btn link sml" data-act="sxsurveyform">${ic("plus")}${s.date?"Edit":"Schedule"}</button></div>
   ${s.date?`<div class="line"><span>${esc(s.kind||"Survey")}<small>${sdate(s.date)} ${esc(s.time||"")}${s.by?" · "+esc(s.by):""}${s.note?" · "+esc(s.note):""}</small></span>${s.done?'<span class="sx-good sml">Done</span>':'<a href="#" class="sml" data-act="sxsurveydone">mark done</a>'}</div>`:'<p class="mut" style="margin:0;text-align:center;font-size:14px">No Survey Scheduled</p>'}</div>`};
ACT.sxsurveyform=()=>{const s=((P.opp.extra||{}).survey)||{};modal(`<h2>Schedule survey</h2><div class="grid" style="margin-top:8px"><label>Type<select id="sv_kind">${opts(["Virtual (video call)","In person","Photos / video from customer"],s.kind)}</select></label>${fld("Date","sv_date",s.date,"date")}${fld("Time","sv_time",s.time,"time")}<label>Surveyor<select id="sv_by">${opts(repNames(),s.by)}</select></label>${fld("Notes","sv_note",s.note,"text","w2")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxsurvey">Save</button></div>`,true)};
const _sv=ACT.sxsurvey; ACT.sxsurvey=async()=>{if(await _sv())closeModal()};
boxCard=function(){const b=((P.opp.extra||{}).box_delivery)||{},n=num(b.s)+num(b.m)+num(b.l)+num(b.w);
  return `<div class="card"><div class="ch"><h3>${ic("box")} Box Delivery</h3><span class="sp"></span><button class="btn link sml" data-act="sxboxform">${ic("plus")}${b.date?"Edit":"Schedule"}</button></div>
   ${b.date?`<div class="line"><span>${sdate(b.date)} ${esc(b.win||"")}<small>${n} boxes (free)${b.note?" · "+esc(b.note):""}</small></span></div>`:'<p class="mut" style="margin:0;text-align:center;font-size:14px">No Box Delivery Scheduled</p>'}</div>`};
ACT.sxboxform=()=>{const b=((P.opp.extra||{}).box_delivery)||{};modal(`<h2>Schedule box delivery</h2><p class="mut sml" style="margin:4px 0 8px">Boxes are free: up to 50, depending on the size of the move. There is no delivery charge. Only packing is charged, on the estimate.</p>
  <div class="grid">${fld("Delivery date","bx_date",b.date,"date")}${fld("Time window","bx_win",b.win,"text","",'placeholder="e.g. 9-11am"')}${fld("Small boxes","bx_s",b.s,"number")}${fld("Medium boxes","bx_m",b.m,"number")}${fld("Large boxes","bx_l",b.l,"number")}${fld("Wardrobe boxes","bx_w",b.w,"number")}${fld("Notes","bx_note",b.note,"text","w2")}</div>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxbox">Save</button></div>`,true)};
const _bx=ACT.sxbox; ACT.sxbox=async()=>{const n=["s","m","l","w"].reduce((t,k)=>t+num($("#bx_"+k).value),0);if(n>50)return toast("Free boxes go up to 50. Lower the count.",true);if(await _bx())closeModal()};

/* ---- Payments: list + "Payment" button that opens a Customer Payments panel, like Smart Moving ---- */
const balanceDue=()=>Math.max(0,r2(num(P.opp.actual_total??CALC.total)+depFee()-num(P.opp.payments_total)));
window.payCard=function(){const adm=BOOT.me.role==="admin";
  return `<div class="card"><div class="ch"><h3>${ic("dollar")} Payments</h3><span class="sp"></span><button class="btn link sml" data-act="sxpay">${ic("plus")}Payment</button></div>
   <div class="sml mut" style="margin-bottom:6px">Transactions</div>
   ${P.payments.map(p=>`<div class="line"><span>${esc(p.method||"Payment")} <span class="chip gray">${esc(cap(p.kind))}</span><small>${sdate(p.paid_at)}${p.note?" · "+esc(p.note):""}</small></span><span><b>${money(p.amount)}</b>${adm&&Number(p.amount)>0&&/stripe/i.test(p.method||"")&&/(cs_|pi_)/.test(p.note||"")?` <a href="#" class="sml" data-act="sxrefund" data-id="${p.id}" data-amt="${p.amount}">refund to card</a>`:""}${adm?` <a href="#" class="sml" data-act="delpay" data-id="${p.id}">remove</a>`:""}</span></div>`).join("")||`<p class="mut sml" style="margin:0">No payments yet.${num(P.opp.payments_total)?" "+money(P.opp.payments_total)+" was paid in Smart Moving.":""}</p>`}</div>`};
const PAYOPT=[["Credit Card","mail"],["Debit Card","mail"],["Cash","dollar"],["Zelle","dollar"],["Check","doc"]];
function panel(html){let d=$("#sxpanel");if(!d){d=document.createElement("div");d.id="sxpanel";document.body.appendChild(d)}
  d.innerHTML=`<div data-act="sxpanelclose" style="position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:60"></div><div style="position:fixed;top:0;right:0;bottom:0;width:min(380px,100vw);background:var(--panel);z-index:61;display:flex;flex-direction:column;box-shadow:-4px 0 18px rgba(0,0,0,.25)"><div style="background:var(--accent);color:var(--accent-ink);padding:14px 16px;font-weight:700;font-size:16px;display:flex"><span>Customer Payments</span><span class="sp"></span><a href="#" data-act="sxpanelclose" style="color:inherit;font-size:20px;line-height:1">×</a></div>${html}</div>`}
ACT.sxpanelclose=(el,e)=>{if(e&&e.target.closest("[data-act]")!==el)return;if(sxCo){try{sxCo.destroy()}catch(_){}sxCo=null}const d=$("#sxpanel");if(d)d.remove();if(P&&(location.hash||"").slice(1)==="opp")api("opp",{id:P.opp.id}).then(b=>{setBundle(b);renderOpp()}).catch(()=>{})};
ACT.sxpay=()=>{if(sxCo){try{sxCo.destroy()}catch(_){}sxCo=null}loadStripe().catch(()=>{});panel(`<div style="padding:14px 16px;overflow:auto"><div class="sml mut" style="letter-spacing:.06em;font-weight:700;margin-bottom:8px">PAYMENT OPTIONS</div>
  ${PAYOPT.map(o=>`<div class="line" data-act="sxpayform" data-m="${o[0]}" style="cursor:pointer;border:1px solid var(--line);border-radius:6px;padding:16px;margin-bottom:8px"><span>${ic(o[1])} &nbsp;${o[0]}</span><span>→</span></div>`).join("")}</div>`)};
ACT.sxpayform=el=>{const m=el.dataset.m,card=/Card/.test(m),bal=balanceDue(),dep=num(CALC.deposit),paid=num(P.opp.payments_total),fin=P.opp.actual_total!=null||["completed","closed"].includes(P.opp.status),cat=paid||fin?"payment":"deposit"; /* a deposit is taken before the move; after it the money is Balance Due */
  panel(`<div style="padding:16px;overflow:auto;flex:1;display:grid;gap:12px;align-content:start"><div><b>${esc(m)}</b></div>
   <label>Payment Category<select id="pp_kind" data-chg="sxpaycat"><option value="deposit" ${cat==="deposit"?"selected":""}>Deposit</option><option value="payment" ${cat==="payment"?"selected":""}>${fin?"Balance Due":"Est. Balance Due"}</option><option value="tip">Tip</option><option value="refund">Refund</option></select></label>
   <label>Amount *<input id="pp_amt" type="number" step="any" value="${cat==="deposit"?dep:bal}" data-dep="${dep}" data-bal="${bal}" data-raw="${r2(num(P.opp.actual_total??CALC.total)+depFee()-num(P.opp.payments_total))}"></label>
   <label>Payment Date *<input id="pp_date" type="date" value="${BOOT.today}"></label>${fld("Note","pp_note","")}
   ${card?`${feeIn()?'<div class="banner" style="margin:0">The card fee is already in this job\'s charges, so nothing is added to the payment.</div>':`<label class="chk"><input type="checkbox" id="pp_fee" ${cat==="payment"?"checked":""}> Add the ${feePct()}% card fee to this payment (a deposit's fee goes on the bill by itself)</label>`}<div class="banner" style="margin:0">“Charge card” opens the card form right here in this panel. “Record only” is for a card already charged somewhere else.</div>`:""}</div>
   <div style="padding:12px 16px;border-top:1px solid var(--line);display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn link" data-act="sxpay">Back</button>${card?`<button class="btn" data-act="sxpaysave" data-m="${esc(m)}">Record only</button><button class="btn pri" data-act="sxpaycard">Charge card</button>`:`<button class="btn pri" data-act="sxpaysave" data-m="${esc(m)}">Save</button>`}</div>`)};
CHG.sxpaycat=el=>{const a=$("#pp_amt");if(a)a.value=el.value==="deposit"?a.dataset.dep:el.value==="payment"?a.dataset.bal:"";const f=$("#pp_fee");if(f)f.checked=el.value==="payment"};
function loadStripe(){return window.Stripe?Promise.resolve():new Promise((ok,no)=>{const sc=document.createElement("script");sc.src="https://js.stripe.com/v3/";sc.onload=ok;sc.onerror=()=>no(new Error("The card form could not load. Check the internet connection and try again."));document.head.appendChild(sc)})}
let sxCo=null;
ACT.sxpaycard=async el=>{const amt=num($("#pp_amt").value),kind=$("#pp_kind").value,fee=$("#pp_fee")&&$("#pp_fee").checked&&kind!=="deposit"?feePct():0;
  if(!amt||amt<1)return toast("Enter the amount",true); if(kind==="refund")return toast("To refund a card payment, use the ⋮ menu next to that payment",true);
  const tot=money(r2(amt*(1+fee/100)));
  panel(`<div style="padding:14px 16px;overflow:auto;flex:1"><b>Card payment · ${tot}</b>${fee?`<div class="sml mut">${money(amt)} + ${money(r2(amt*fee/100))} card fee</div>`:""}<div id="sx_co" style="margin-top:10px;min-height:260px"><p class="mut">Loading the secure card form…</p></div></div>
   <div style="padding:10px 16px;border-top:1px solid var(--line);display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn link" data-act="sxpay">Back</button><button class="btn sm" data-act="sxpaylink" data-a="${amt}" data-k="${kind}" data-f="${fee}">Text a payment link instead</button></div>`);
  try{const [d]=await Promise.all([sapi("stripe_charge",{id:P.opp.id,amount:amt,kind,fee_pct:fee,embed:true}),loadStripe()]);
    if(!$("#sx_co"))return; if(sxCo){try{sxCo.destroy()}catch(_){}}
    sxCo=await window.Stripe(d.pk).initEmbeddedCheckout({fetchClientSecret:async()=>d.secret,onComplete:async()=>{try{sxCo.destroy()}catch(_){}sxCo=null;
      const box=$("#sx_co");if(box)box.innerHTML=`<div class="banner ok">Payment received: ${tot}. Recording it on the job…</div>`;
      try{await api("stripe_sync")}catch(_){}
      try{setBundle(await api("opp",{id:P.opp.id}))}catch(_){}
      const d2=$("#sxpanel");if(d2)d2.remove();renderOpp();toast("Card payment recorded")}});
    $("#sx_co").innerHTML="";sxCo.mount("#sx_co")}
  catch(e){const box=$("#sx_co");if(box)box.innerHTML=`<div class="banner bad">${esc(e.message||String(e))}</div>`}};
ACT.sxpaylink=async el=>{el.disabled=true;el.textContent="Making the link…";if(sxCo){try{sxCo.destroy()}catch(_){}sxCo=null}
  try{const d=await sapi("stripe_charge",{id:P.opp.id,amount:num(el.dataset.a),kind:el.dataset.k,fee_pct:num(el.dataset.f)});
    panel(`<div style="padding:16px;display:grid;gap:12px;align-content:start"><b>Payment link</b><p class="sml" style="margin:0">Send this to the customer. Once it's paid, it shows under Payments within about a minute. The link works for 24 hours.</p><label>Link<input id="pp_url" readonly value="${esc(d.url)}" onfocus="this.select()"></label>
     <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn" data-act="copyfrom" data-src="pp_url">Copy link</button><button class="btn pri" data-act="sxpanelclose">Done</button></div></div>`)}
  catch(e){el.disabled=false;el.textContent="Text a payment link instead";fail(e)}};
ACT.sxpaysave=async el=>{let amt=num($("#pp_amt").value);const kind=$("#pp_kind").value;if(!amt)return toast("Enter the amount",true);if(kind==="refund"&&amt>0)amt=-amt;el.disabled=true;
  try{setBundle(await api("payment_add",{opp_id:P.opp.id,amount:amt,kind,method:el.dataset.m,paid_at:$("#pp_date").value,note:$("#pp_note").value}));const d=$("#sxpanel");if(d)d.remove();renderOpp();toast("Payment recorded")}catch(e){el.disabled=false;fail(e)}};
ACT.sxaddcard=ACT.sxtakepay=ACT.sxaddpay=ACT.sxpay;
payOptionsHtml=function(){return ""};

/* ---- Accounting tab, Smart Moving layout ---- */
function oppTotalCard(){const o=P.opp,c=CALC,gt=num(o.actual_total??c.total)+depFee(),paid=num(o.payments_total);
  return `<div class="card"><div class="ch"><h3>Opportunity Total</h3></div><div class="line"><span>Subtotal</span><span>${money(c.subtotal)}</span></div><div class="line"><span>Discounts</span><span>${c.discount?"-"+money(c.discount):"—"}</span></div>${depFeeRow()}
   <div class="line"><span><b>Grand Total</b>${o.actual_total!=null?"<small>final bill</small>":"<small>estimate</small>"}</span><b>${money(gt)}</b></div><div class="line" style="background:var(--accent-soft);padding:8px;border-radius:4px"><span>Payments</span><span>${money(paid)}</span></div>
   <div class="line"><span><b>Outstanding Balance</b></span><b style="color:${gt-paid>0.005?"var(--bad)":"inherit"}">${money(Math.max(0,gt-paid))}</b></div></div>`}
window.tabAccounting=function(){
  const o=P.opp,c=CALC,fin=o.actual_total!=null;
  $("#obody").innerHTML=`<div class="two"><div class="stack"><div class="ph" style="margin:0"><h2>Accounting - #${o.quote_number}</h2></div>
   <div class="card"><div class="ch"><h3>Job Overview</h3><span class="sp"></span><span class="chip ${fin?"":"gray"}">${fin?"Finalized":"Not finalized"}</span></div>
    <div style="display:flex;gap:34px;flex-wrap:wrap;margin:6px 0 12px"><div><div class="sml mut">SCHEDULE</div><b>${sdate(o.service_date)}</b></div><div><div class="sml mut">ESTIMATED</div><b>${c.trucks} truck${c.trucks>1?"s":""} · ${c.men} crew · ~${c.hours} h</b></div><div><div class="sml mut">ESTIMATE</div><b>${money(c.total)}</b></div><div><div class="sml mut">INVOICED</div><b>${fin?money(o.actual_total):"—"}</b></div></div>
    <div style="display:flex;gap:8px;align-items:end;flex-wrap:wrap"><label style="max-width:200px">Final bill $<input id="p_actual" type="number" step="any" value="${esc(o.actual_total??"")}" placeholder="${c.total}"></label><button class="btn pri" data-act="saveactual">${fin?"Update final bill":"Finalize"}</button></div>
    ${fin?"":'<p class="mut sml" style="margin:10px 0 0">Job needs to be finalized: enter the final bill after the move. Until then the balance uses the estimate.</p>'}</div>
   <div class="card"><div class="ch"><h3>Charges</h3></div>${chargesHtml()}</div>
   <div class="card"><div class="ch"><h3>Crew Payroll Preview</h3></div><div class="kv"><span>Crew labor (estimated)</span><span>${money(c.labor)}</span><span>Crew</span><span>${esc(o.crew_names||"not assigned")}</span><span>Truck</span><span>${esc(o.truck_names||"not assigned")}</span></div></div>
  </div><div class="stack">${infoCard()}<div style="display:flex;gap:8px"><button class="btn sm" data-act="sxinvoice">${ic("doc")}Send Invoice</button><button class="btn sm" data-act="sxdoc" data-k="invoice">Invoice PDF</button></div>${oppTotalCard()}${payCard()}</div></div>`;
};
function tabProfit(){
  const o=P.opp,c=CALC,T=SET.tariff||{},xd=XD()||{},rev=num(o.actual_total??c.total),lead=num(xd.lead_price),labor=num(c.labor),profit=num(c.profit)-lead;
  const row=(a,b,cls)=>`<tr><td>${a}</td><td class="r ${cls||""}">${b}</td></tr>`;
  $("#obody").innerHTML=`<div class="two"><div class="stack"><div class="ph" style="margin:0"><h2>Profitability - #${o.quote_number}</h2></div>
   <div class="cards" style="margin:0"><div class="card stat"><span class="l">Revenue</span><b>${money(rev)}</b></div><div class="card stat"><span class="l">Est. profit</span><b style="color:${num(c.profitPct)<30?"var(--bad)":"var(--accent)"}">${money(profit)}</b></div><div class="card stat"><span class="l">Margin</span><b>${rev?Math.round(profit/rev*100):0}%</b></div><div class="card stat"><span class="l">Crew labor</span><b>${num(c.laborPct).toFixed(0)}%</b><span class="s">target ${esc(T.labor_target_pct||30)}%</span></div></div>
   <div class="card"><h3>Summary breakdown</h3><table><tbody>${row("Revenue",money(rev))}${row("Crew labor (estimated)","-"+money(labor))}${row("Other job costs (truck, fuel, materials)","-"+money(Math.max(0,rev-labor-num(c.profit))))}${row("Lead cost",lead?"-"+money(lead):"—")}${row("<b>Estimated profit</b>","<b>"+money(profit)+"</b>")}</tbody></table>
    <p class="mut sml" style="margin:8px 0 0">${c.men} movers · ${c.trucks} truck(s) · about ${c.hours} h. Costs come from the tariff's cost settings, the same ones the estimate's “Est. profit” box uses.</p></div>
  </div><div class="stack">${infoCard()}${oppTotalCard()}</div></div>`;
}

/* ---- Files & Photos, Smart Moving layout with upload ---- */
const FSEC=[["Documents",".doc,.docx,.xls,.xlsx,.pdf,.txt,.csv",1],["Customer"],["Survey"],["Pre-move"],["Descriptive Inventory"],["Post-move"],["Claims"]];
const IMGX=".png,.jpeg,.jpg", isImg=f=>!!f.thumb||/\.(jpe?g|png|gif|webp|heic)(\?|$)/i.test(f.path||f.url||f.name||"");
const fileSec=f=>{const c=String(f.category||"");const m=FSEC.find(x=>x[0].toLowerCase()===c.toLowerCase());return m?m[0]:(isImg(f)?"Customer":"Documents")};
function allFiles(){const xd=XD();return [...((xd&&xd.files)||[]).map(f=>({...f,sm:1})),...(((P.opp.extra||{}).files)||[])]}
tabFiles=function(){
  const xd=XD(),all=allFiles(),ph=all.filter(isImg).length,o=P.opp;
  $("#obody").innerHTML=`<div class="stack"><div class="ph" style="margin:0"><h2>Files &amp; Photos - #${o.quote_number}</h2><span class="sp"></span><div style="text-align:center;margin-right:18px"><div style="font-size:20px">${ph}</div><div class="sml mut">PHOTOS</div></div><div style="text-align:center"><div style="font-size:20px">${all.length-ph}</div><div class="sml mut">FILES</div></div></div>
   ${!xd?'<p class="mut">Loading…</p>':""}
   ${FSEC.map(s=>{const list=all.filter(f=>fileSec(f)===s[0]),acc=s[1]||IMGX;return `<div class="card"><div class="ch"><h3>${ic(s[2]?"doc":"box")} ${s[0]} <span class="mut sml" style="font-weight:400">${acc.replace(/,/g,", ")}</span></h3><span class="sp"></span><span class="sml">${list.length} ${s[2]?"Documents":"Photos"}</span></div>
     <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:stretch"><label data-sxdrop="${esc(s[0])}" style="width:110px;height:110px;border:2px dashed var(--line);border-radius:8px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;cursor:pointer;text-align:center;color:var(--muted)">${ic("plus")}<span class="sml">Drop ${s[2]?"documents":"photos"} here</span><input type="file" multiple accept="${acc}" data-chg="sxupload" data-sec="${esc(s[0])}" style="display:none"></label>
      ${list.map(f=>`<a href="${f.path?"#":esc(f.url)}" ${f.path?`data-act="sxfileopen" data-p="${esc(f.path)}" data-b="${esc(f.bucket||"crm-files")}"`:'target="_blank" rel="noopener"'} title="${esc(f.name||"")}" style="width:110px;height:110px;border:1px solid var(--line);border-radius:8px;overflow:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:6px;font-size:11.5px;text-align:center;word-break:break-word;background:var(--panel2)">${f.thumb?`<img src="${esc(f.thumb)}" loading="lazy" alt="" style="max-width:100%;max-height:70px;border-radius:4px">`:f.path&&isImg(f)&&!f.bucket?`<img data-thumb="${esc(f.path)}" alt="" style="max-width:100%;max-height:70px;border-radius:4px">`:ic(isImg(f)?"box":"doc")}<span style="max-height:30px;overflow:hidden">${esc(f.name||"File")}</span></a>`).join("")}</div></div>`}).join("")}
   <p class="mut sml">Photos and documents from Smart Moving show here too, including photos the customer texted. Files up to 25 MB. They are stored privately in the CRM; only signed-in users can open them. <a href="#" data-act="sxfileadd">Add a Google Drive link instead</a></p></div>`;
  loadThumbs();
};
const stg=(path,opt)=>fetch(CFG.url+"/storage/v1/"+path,{...opt,headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,...(opt&&opt.headers||{})}});
async function loadThumbs(){const im=$$("img[data-thumb]");if(!im.length)return;
  try{const r=await stg("object/sign/crm-files",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths:im.map(i=>i.dataset.thumb)})});const j=await r.json();
    (j||[]).forEach(x=>{const el=im.find(i=>i.dataset.thumb===x.path);if(el&&x.signedURL)el.src=CFG.url+"/storage/v1"+x.signedURL})}catch(e){console.warn(e)}}
ACT.sxfileopen=async el=>{const w=window.open("","_blank");try{const r=await stg("object/sign/"+(el.dataset.b||"crm-files")+"/"+el.dataset.p.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});const j=await r.json();if(!j.signedURL)throw new Error(j.message||"Couldn't open the file");w.location.href=CFG.url+"/storage/v1"+j.signedURL}catch(e){if(w)w.close();fail(e)}};
async function uploadFiles(files,sec){
  if(!files.length)return; if(MODE!=="rest")return toast("Open the CRM from its web address to upload files",true);
  const o=P.opp,added=[];setBusy(1);toast("Uploading "+files.length+" file"+(files.length>1?"s":"")+"…");
  try{await sapi("goals",{}); /* refreshes the sign-in if it is about to expire */
    for(const f of files){if(f.size>26214400){toast(f.name+" is over 25 MB, skipped",true);continue}
      const safe=f.name.replace(/[^A-Za-z0-9._ -]/g,"_"),path=o.quote_number+"/"+sec.toLowerCase().replace(/[^a-z]+/g,"-")+"/"+Date.now()+"-"+safe;
      const r=await stg("object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":f.type||"application/octet-stream"},body:f});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("Upload failed: "+(j.message||r.status))}
      added.push({name:f.name,path,category:sec,at:new Date().toISOString(),by:meRep()})}
    if(added.length){setBundle(await sapi("extra_save",{id:o.id,key:"files",value:[...(((P.opp.extra||{}).files)||[]),...added],log:added.length+" file(s) added to "+sec}));toast(added.length+" uploaded")}
  }catch(e){fail(e)}finally{setBusy(-1);if(ST.otab==="files")renderOpp()}
}
CHG.sxupload=el=>uploadFiles([...el.files],el.dataset.sec);
document.addEventListener("dragover",e=>{if(e.target.closest&&e.target.closest("[data-sxdrop]"))e.preventDefault()});
document.addEventListener("drop",e=>{const z=e.target.closest&&e.target.closest("[data-sxdrop]");if(!z)return;e.preventDefault();uploadFiles([...e.dataTransfer.files],z.dataset.sxdrop)});

/* ---- Click to call through RingCentral: your phone rings first, then it dials the customer ---- */
const ringGet=()=>{try{return JSON.parse(localStorage.getItem("crm_ring")||"null")}catch(_){return null}};
function ringLabel(){const r=ringGet();try{if((localStorage.getItem("crm_callmode")||"direct")==="direct")return "dials from your RingCentral app"}catch(_){}return r?"rings "+r.label:"choose my phone"}
ACT.sxcallpick=async(el,e,then)=>{let L;try{L=await sapi("call_lines")}catch(x){return fail(x)}const cur=ringGet();
  modal(`<h2>Which phone should ring?</h2><p class="mut sml" style="margin:4px 0 10px">When you press Call, RingCentral rings this phone first (your RingCentral app or desk phone rings if it's your RingCentral number). When you pick up, it dials the customer, and the customer sees (619) 731-0745. Saved on this computer.</p>
   <label>My phone<select id="rg_sel">${L.map(l=>`<option value="${esc(l.phone)}" ${cur&&cur.phone===l.phone?"selected":""}>${esc(l.label)} · ${esc(l.phone)}</option>`).join("")}</select></label>
   <label class="chk" style="margin-top:10px"><input type="checkbox" id="rg_mode" ${callMode()==="ringout"?"checked":""}> Ring my phone first (slower). Leave it off to dial straight from your RingCentral app.</label>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sxcallsave" data-then="${then?1:""}">Save${then?" and call":""}</button></div>`)};
ACT.sxcallsave=el=>{const o=$("#rg_sel").selectedOptions[0];try{localStorage.setItem("crm_ring",JSON.stringify({phone:o.value,label:o.textContent.split(" · ")[0]}))}catch(_){}try{localStorage.setItem("crm_callmode",$("#rg_mode")&&$("#rg_mode").checked?"ringout":"direct")}catch(_){}closeModal();if(el.dataset.then)ACT.sxcall();else renderOpp()};
/* Dec 16, 2026: Call dials straight from the salesperson's RingCentral app (no ring-me-first wait). The old ring-me-first way stays under "Ring my phone first". */
const callMode=()=>{try{return localStorage.getItem("crm_callmode")||"direct"}catch(_){return "direct"}};
function rcDial(phone){const d=String(phone||"").replace(/\D/g,"").slice(-10);if(d.length!==10)return toast("This phone number doesn't look right",true);
  const a=document.createElement("a");a.href="rcapp://r/call?number=%2B1"+d;a.style.display="none";document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),500);
  toast("Calling "+d.replace(/(\d{3})(\d{3})(\d{4})/,"($1) $2-$3")+" from your RingCentral app. If nothing opens, open the RingCentral app and sign in once.")}
ACT.sxcall=async()=>{if(callMode()==="direct"){if(!P.opp.phone)return toast("This lead has no phone number",true);return rcDial(P.opp.phone)}
  const r=ringGet();if(!r)return ACT.sxcallpick(null,null,true);if(!P.opp.phone)return toast("This lead has no phone number",true);
  toast("Calling: your phone ("+r.label+") will ring first…");
  try{await sapi("call",{id:P.opp.id,ring:r.phone});toast("Pick up your phone. It connects you to "+(P.opp.customer_name||"the customer")+".")}catch(e){fail(e)}};

/* ---- My Leads, Smart Moving layout: buckets on the left, filters on top, checkboxes with bulk actions ---- */
const ML={bucket:"active",rep:"",status:"",lead_status:"",source:"",q:"",sort:"created",off:0,sel:new Set()};
const BUCKETS=[["active","Active"],["inventory","Inventory Submitted"],["accepted","Accepted"],["booked","Booked"],["messages","Messages"],["closed","Closed"],["lost","Moves Lost / Bad"],["unassigned","Unassigned"]];
const ago=t=>{if(!t)return "—";const d=Math.floor((Date.now()-new Date(t))/864e5);return d<=0?"today":d===1?"yesterday":d+" days ago"};
async function sxMyLeads(head){
  const m=ML,d=await sapi("leads2",{bucket:m.bucket,rep:m.rep,status:m.status,lead_status:m.lead_status,source:m.source,q:m.q,sort:m.sort,limit:50,offset:m.off});
  const c=d.counts||{},th=(l,k,cls)=>k?`<th class="${cls||""} srt" data-act="mlsort" data-k="${k}">${l}<i>${m.sort===k?"▲":"↕"}</i></th>`:`<th class="${cls||""}">${l}</th>`;
  const ids=d.rows.map(r=>r.id); [...m.sel].forEach(i=>{if(!ids.includes(i))m.sel.delete(i)});
  const sel=(id,arr,cur,any)=>`<select data-chg="mlf" data-f="${id}" aria-label="${any}" style="width:auto"><option value="">${any}</option>${opts(arr,cur,false)}</select>`;
  $("#view").innerHTML=head+`<div class="sx-split" style="grid-template-columns:190px 1fr"><div class="card sx-reps" style="padding:8px">
    ${BUCKETS.map(b=>`<div class="line ${m.bucket===b[0]?"on":""}" data-act="mlbucket" data-b="${b[0]}"><span>${b[1]}</span><span>${c[b[0]]!=null?(b[0]==="messages"&&c.messages?`<b style="color:var(--orange)">${c.messages}</b>`:c[b[0]]):""}</span></div>`).join("")}</div>
   <div><div class="filters">${sel("rep",d.reps||[],m.rep,"Any salesperson")}${sel("status",["lead","opportunity"],m.status,"Any opp status")}${sel("lead_status",d.lead_statuses||[],m.lead_status,"Any lead status")}${sel("source",BOOT.sources||[],m.source,"Any source")}
     <input type="search" placeholder="Search leads…" value="${esc(m.q)}" data-chg="mlf" data-f="q" aria-label="Search leads" style="margin-left:auto;max-width:240px"></div>
    <div id="mlbulk" class="card" style="display:${m.sel.size?"flex":"none"};gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px;padding:8px 12px"><b><span id="mlcount">${m.sel.size}</span> selected</b>
      <select id="mlb_rep" style="width:auto" aria-label="Assign to"><option value="">Assign to…</option>${opts(repNames(),"",false)}</select><button class="btn sm" data-act="mlbulk" data-k="sales_rep">Assign</button>
      <select id="mlb_ls" style="width:auto" aria-label="Lead status"><option value="">Lead status…</option>${opts(d.lead_statuses||[],"",false)}</select><button class="btn sm" data-act="mlbulk" data-k="lead_status">Set status</button>
      <span class="sp"></span><button class="btn sm" data-act="mlbulk" data-k="lost">Mark lost</button><button class="btn sm" data-act="mlbulk" data-k="bad_lead">Mark bad lead</button></div>
    <div class="tw"><table class="tight"><thead><tr><th><input type="checkbox" data-chg="mlall" aria-label="Select all"></th>${th("#","created")}${th("Opp status")}${th("Lead status")}${th("Name","name")}${th("Type")}${th("Move size")}${th("Service date","service")}${th("Est. revenue","total","r")}${th("Est. profit","","r")}${th("Address")}${th("Messages")}${th("Create date")}${th("Last contact")}${th("Source")}${th("Assigned to")}</tr></thead><tbody>
     ${d.rows.map(o=>`<tr class="row" data-act="open" data-id="${o.id}"><td data-stop="1"><input type="checkbox" data-chg="mlone" data-id="${o.id}" ${m.sel.has(o.id)?"checked":""} aria-label="Select"></td>
      <td><a href="#" data-act="open" data-id="${o.id}">${o.quote_number}</a>${o.hot?" "+fire:""}</td><td>${bdg(o.status)}</td><td class="clip">${esc(o.lead_status||"")}</td><td class="clip"><b>${who(o)}</b></td><td>${esc(o.move_type||"")}</td>
      <td class="clip">${esc(o.move_size||(o.volume?o.volume+" cuft":""))}</td><td class="nw">${sdate(o.service_date)}</td><td class="r">${o.est_total!=null?money0(o.est_total):"–"}</td><td class="r">${o.est_profit!=null?money0(o.est_profit):"–"}</td>
      <td class="clip">${esc(cap(o.origin_address||o.origin_city||""))}</td><td>${o.unread?'<span class="chip" style="background:var(--orange);color:#fff">reply waiting</span>':""}</td>
      <td class="nw">${sdate(String(o.created_at||"").slice(0,10))}</td><td class="nw">${ago(o.last_contact)}</td><td class="clip">${esc(o.source||"")}</td><td class="clip">${esc(o.sales_rep||"")}</td></tr>`).join("")||'<tr><td colspan="16" class="mut">No leads match your filters. Try choosing a different filter or changing your search.</td></tr>'}
    </tbody></table></div>${pager("mlpage",m.off,d.total)}
    ${m.bucket==="messages"?'<p class="mut sml">Messages = active leads where the customer\'s last text or email came after our last call, text or email to them.</p>':""}</div></div>`;
}
const mlBar=()=>{const b=$("#mlbulk");if(b){b.style.display=ML.sel.size?"flex":"none";$("#mlcount").textContent=ML.sel.size}};
Object.assign(ACT,{
 mlbucket:el=>{ML.bucket=el.dataset.b;ML.off=0;ML.sel.clear();if(["booked","closed","lost"].includes(ML.bucket))ML.status="";route()},
 mlsort:el=>{ML.sort=el.dataset.k;ML.off=0;route()},
 mlpage:el=>{ML.off=Math.max(0,ML.off+ +el.dataset.d);route()},
 mlbulk:async el=>{const k=el.dataset.k,ids=[...ML.sel];let p={ids};
   if(k==="sales_rep"){const v=$("#mlb_rep").value;if(!v)return toast("Pick who to assign to",true);p.sales_rep=v}
   else if(k==="lead_status"){const v=$("#mlb_ls").value;if(!v)return toast("Pick a lead status",true);p.lead_status=v}
   else{try{LOSTR=LOSTR||await sapi("lost_reasons",{})}catch(e){return fail(e)}const L=(k==="lost"?LOSTR.lost:LOSTR.bad)||[];
     return modal(`<h2>${k==="lost"?"Mark lost":"Mark bad lead"}: ${ids.length} lead${ids.length===1?"":"s"}</h2><label>Reason<select id="ml_reason"><option value="">Pick a reason…</option>${L.map(x=>`<option>${esc(x)}</option>`).join("")}</select></label><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn bad" data-act="mllostgo" data-k="${k}">${k==="lost"?"Mark lost":"Mark bad lead"}</button></div>`)}
   try{const r=await sapi("bulk",p);ML.sel.clear();BOOT_AT=0;toast(r.changed+" lead"+(r.changed===1?"":"s")+" updated");route()}catch(e){fail(e)}}
});
CHG.mlf=el=>{ML[el.dataset.f]=el.value.trim();ML.off=0;route()};
CHG.mlone=el=>{el.checked?ML.sel.add(el.dataset.id):ML.sel.delete(el.dataset.id);mlBar()};
CHG.mlall=el=>{$$('input[data-chg="mlone"]').forEach(c=>{c.checked=el.checked;el.checked?ML.sel.add(c.dataset.id):ML.sel.delete(c.dataset.id)});mlBar()};
document.addEventListener("click",e=>{if(e.target.matches&&e.target.matches('input[type=checkbox][data-chg="mlone"]'))e.stopPropagation()},true);

/* ---- one Documents card: Smart Moving documents (sign, link, PDF) plus the extra forms ---- */
/* ---- which document applies to which job (copied from Smart Moving: Settings, Document Library, a document, Applies To) ---- */
let DOCAP=null, DOCAP_P=null;
const AP_TYPES=["Local","Intrastate","Interstate"];
const oppType=o=>{const m=String((o&&o.move_type)||"");return /inter/i.test(m)?"Interstate":/intra|long/i.test(m)?"Intrastate":"Local"};
/* which documents fit this job is decided by the database (opportunity type + tariff + binding, and any Applies To edit made in Settings, Document Library) */
let DOCFIT={key:"",ids:null,busy:""};
window.docFitReset=()=>{DOCFIT={key:"",ids:null,busy:""}};
function docFitKey(){const o=P.opp||{},E=(typeof EST!=="undefined"&&EST)||{};return [o.id,o.move_type||"",E.method||"",E.tariff_id||"",String((o.extra||{}).sm_is_binding)].join("|")}
function docFitLoad(){const k=docFitKey(),o=P.opp||{},E=(typeof EST!=="undefined"&&EST)||{};if(!o.id||DOCFIT.key===k||DOCFIT.busy===k)return;DOCFIT.busy=k;
  sapi("docs_for",{id:o.id,method:E.method||null,tariff_id:E.tariff_id||"",move_type:o.move_type||null}).then(r=>{DOCFIT={key:k,ids:new Set(r||[]),busy:""};try{if(typeof refreshEst==="function")refreshEst()}catch(_){}docsRedraw()}).catch(()=>{DOCFIT.busy="";if(DOCFIT.fail!==k){DOCFIT.fail=k;docsRedraw()}})}
/* the Documents panel (docpanel.js) waits for the list of papers of this job, so it never shows papers of another kind of job first */
const docsRedraw=()=>{try{if(window.crmDocsRedraw)window.crmDocsRedraw()}catch(_){}};
window.crmDocsReady=()=>{docFitLoad();const k=docFitKey();return !!(DOCFIT.ids&&DOCFIT.key===k)||DOCFIT.fail===k||DOCFIT.busy!==k};
const docFits=(d,typ)=>{docFitLoad();if(DOCFIT.ids&&DOCFIT.key===docFitKey())return DOCFIT.ids.has(d.id);const r=DOCAP&&DOCAP[d.id];return !r||!Array.isArray(r.types)||r.types.includes(typ)};
function apLoad(){return DOCAP_P||(DOCAP_P=sapi("doc_applies").then(r=>{DOCAP=r||{}}).catch(()=>{DOCAP={};DOCAP_P=null}))}
/* Settings, Document library: an "Applies To" row on every document, saved on its own */
function apRow(card){
  const id=card.dataset.id; if(!id||card.querySelector(".sx-ap")) return;
  const r=(DOCAP&&DOCAP[id])||{}, on=t=>!Array.isArray(r.types)||r.types.includes(t);
  card.querySelector(".grid").insertAdjacentHTML("afterend",`<div class="sx-ap" style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:8px;padding:8px 10px;border:1px dashed var(--line,#444);border-radius:8px">
    <b class="sml">Applies To</b>${AP_TYPES.map(t=>`<label class="chk sml" style="margin:0"><input type="checkbox" data-ap="${t}" ${on(t)?"checked":""}> ${t} jobs</label>`).join("")}
    <span class="mut sml">${r.sm?"Smart Moving: "+esc(r.sm)+(r.pricing?" · "+esc(r.pricing):""):"saved right away"}</span></div>`);
}
document.addEventListener("change",async e=>{
  const c=e.target; if(!c.matches||!c.matches("input[data-ap]")) return;
  const card=c.closest("[data-doc]"), id=card.dataset.id, types=[...card.querySelectorAll("input[data-ap]")].filter(x=>x.checked).map(x=>x.dataset.ap);
  if(!types.length){c.checked=true;return toast("Keep at least one kind of job checked, or switch the document to not active",true)}
  const rules={...(DOCAP||{})}; rules[id]={...(rules[id]||{}),types};
  try{DOCAP=await sapi("doc_applies_save",{rules});toast("Saved: applies to "+types.join(", "))}catch(err){fail(err)}
});
new MutationObserver(()=>{const box=document.getElementById("docbox"); if(!box||!box.querySelector("[data-doc]:not(:has(.sx-ap))")) return;
  apLoad().then(()=>box.querySelectorAll("[data-doc]").forEach(apRow))}).observe(document.body,{childList:true,subtree:true});
/* the CRM documents as data, for the Smart Moving-style Documents drawer (smx.js) */
window.crmDocsData=function(){
  if(!DOCAP){apLoad().then(()=>{try{if(typeof refreshEst==="function")refreshEst()}catch(_){}})}
  const typ=oppType(P.opp),all=(SET.docs||[]).filter(x=>x&&x.active!==false&&x.body&&docFits(x,typ)),sigs=P.signatures||[],o=P.opp;
  const rows=all.map(x=>{const job=x.stage==="job",s=job?sigs.filter(g=>g.doc_id===x.id):[];
    const cur=job?!!(s[0]&&(!x.multi||Math.abs(num(s[0].total)-CALC.total)<0.005)):signState()==="ok";
    const state=cur?"g":(job?s[0]:o.signed_at)?"y":"n";
    const by=job?(s[0]?s[0].signed_name+" · "+fts(s[0].signed_at):""):(o.signed_at?(o.signed_name||"")+" · "+fts(o.signed_at):"");
    return {id:x.id,title:x.title,job,state,by,sig:s[0]?s[0].id:null,signedOpp:!job&&!!o.signed_at}});
  return {typ,rows,extra:EXTRA_DOCS.filter(d=>d[0]!=="estimate"),link:!!portalLink(),adm:BOOT.me.role==="admin"}};
ACT.docclose=el=>{modal(`<h2>Complete this document?</h2><p><b>${esc(el.dataset.title||"Contract")}</b> will be locked with the charges as they are now. After this, nothing can be changed or added on it, and no more signatures can be collected.</p><p class="mut sml">Check first that the customer and the mover have signed everything.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="docclosego" data-sig="${esc(el.dataset.sig)}">Complete Document</button></div>`)};
ACT.docclosego=async el=>{el.disabled=true;try{if(typeof saveEstimate==="function")await saveEstimate(true);await restCall("crm_signed_doc",{p:{id:el.dataset.sig,action:"close"}},true);closeModal();setBundle(await api("opp",{id:P.opp.id}));renderOpp();toast("Document completed")}catch(e){el.disabled=false;fail(e)}};
/* ---------- Dec 22, 2026 (Daniel): more than one phone number per opportunity; sales logins kept out of the office pages like
   Smart Moving's Sales Person role; a completed contract can be reopened by an admin ---------- */
const SX_OFFICE=()=>/^(admin|dispatcher|dispatch|office)$/i.test((BOOT&&BOOT.me&&BOOT.me.role)||"");
const sxPhones=o=>{const x=(o&&o.extra)||{};return Array.isArray(x.phones)?x.phones.filter(p=>p&&p.n):(x.phone2?[{n:x.phone2,type:x.phone2_type||"Other"}]:[])};
window.crmPhones=sxPhones;
const SX_PT=["Mobile","Home","Office","Spouse / partner","Other"];
const sxPhoneRow=(p,i)=>`<label>Other phone ${i+1}<input class="sx_pn" type="tel" value="${esc((p&&p.n)||"")}" placeholder="(###) ###-####"></label><label>Whose / type<input class="sx_pt" list="sx_ptl" value="${esc((p&&p.type)||"")}" placeholder="Mobile, Home, spouse's name…"></label>`;
ACT.editcust=()=>{const o=P.opp,ph=sxPhones(o);
  const m=modal(`<div class="nl-h"><b>Edit ${esc(o.customer_name||"Customer")}</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="grid">${fld("Customer Name *","e_name",o.customer_name,"text","w2")}${fld("Email Address","e_email",o.email,"email","w2")}${fld("Phone Number","e_phone",o.phone,"tel")}<label>Phone Type<select id="e_ptype">${opts([...new Set(["Mobile","Home","Office","Other",(o.extra||{}).phone_type].filter(Boolean))],(o.extra||{}).phone_type||"Mobile",false)}</select></label></div>
   <datalist id="sx_ptl">${SX_PT.map(t=>`<option value="${t}">`).join("")}</datalist>
   <div class="grid" id="sx_prow" style="margin-top:8px">${(ph.length?ph:[]).map(sxPhoneRow).join("")}</div>
   <button class="btn link" data-act="sxaddphone" style="margin-top:8px;padding-left:0;align-self:flex-start">+ Add Phone</button>
   <div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="savecust">Update Customer</button></div>`);const mb=m&&m.querySelector(".mbox");if(mb)mb.classList.add("nl-side")};
ACT.sxaddphone=()=>{const box=document.getElementById("sx_prow");if(!box)return;const n=box.querySelectorAll(".sx_pn").length;if(n>=5)return toast("Up to 5 other numbers",true);box.insertAdjacentHTML("beforeend",sxPhoneRow(null,n));const a=box.querySelectorAll(".sx_pn");a[a.length-1].focus()};
{const prevSave=ACT.savecust;
ACT.savecust=async(...a)=>{const o=P.opp,ns=[...document.querySelectorAll("#modal .sx_pn")],ts=[...document.querySelectorAll("#modal .sx_pt")];
  const phones=ns.map((e,i)=>({n:e.value.trim(),type:(ts[i]&&ts[i].value.trim())||"Other"})).filter(p=>p.n);
  /* stop on an empty name, a short phone or a bad email, and keep the window open. Old values that were not touched may stay. */
  const gv=k=>((document.getElementById(k)||{}).value||"").trim(),short=n=>{const d=String(n).replace(/\D/g,"");return d.length<10};
  if(document.getElementById("e_name")&&!gv("e_name"))return toast("Type the customer's name",true);
  if(gv("e_phone")&&gv("e_phone")!==String(o.phone||"").trim()&&short(gv("e_phone")))return toast("The phone number is too short",true);
  if(phones.some(p=>short(p.n)&&!sxPhones(o).some(x=>x.n===p.n)))return toast("One of the other phone numbers is too short",true);
  if(gv("e_email")&&gv("e_email")!==String(o.email||"").trim()&&!/^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$/.test(gv("e_email")))return toast("That email address is not valid",true);
  const pt=(document.getElementById("e_ptype")||{}).value||null,was=(o.extra||{}).phone_type||"Mobile",changed=JSON.stringify(phones)!==JSON.stringify(sxPhones(o))||(pt&&pt!==was),id=o.id;
  /* one save for everything. The window stays open until it worked, so an error does not lose what was typed */
  if(document.getElementById("e_name")){const box=document.querySelector("#modal .mbox"),btn=box&&box.querySelector("[data-act=savecust]"),patch={customer_name:gv("e_name")||null,phone:gv("e_phone")||null,email:gv("e_email")||null};
    if(changed){const x={...(o.extra||{}),phones};if(pt)x.phone_type=pt;delete x.phone2;delete x.phone2_type;patch.extra=x}
    if(btn){if(btn.disabled)return;btn.disabled=true}
    try{const b=await api("save_opp",{id,patch});BOOT_AT=0;if(box&&box.isConnected)closeModal();if(P&&P.opp&&P.opp.id===id){setBundle(b);renderOpp()}toast("Customer saved");
      if(window.leadsCacheClear)leadsCacheClear();if(MODE==="rest"){const rf=()=>restCall("crm_leads",{action:"refresh",p:{}},true).catch(()=>{});rf();setTimeout(rf,16000)}}
    catch(e){if(btn)btn.disabled=false;fail(e)}return}
  if(changed){try{const x={...((P.opp&&P.opp.extra)||{}),phones};if(pt)x.phone_type=pt;delete x.phone2;delete x.phone2_type;await patchOpp({extra:x})}catch(e){fail(e)}}
  return prevSave?prevSave(...a):null}}
function sxPhonesDeco(){if((location.hash||"").slice(1)!=="opp"||typeof P==="undefined"||!P||!P.opp)return;const ph=sxPhones(P.opp),old=document.getElementById("sx_phones"),sig=JSON.stringify(ph)+P.opp.id;
  if(old&&old.dataset.sig===sig)return;if(old)old.remove();if(!ph.length||document.getElementById("sh-ct"))return;const a=document.querySelector('#view a[href^="tel:"]');if(!a)return;
  const s=document.createElement("span");s.id="sx_phones";s.dataset.sig=sig;s.style.cssText="margin-left:10px;font-size:12.5px";
  s.innerHTML=ph.map(p=>`<a href="tel:${esc(String(p.n).replace(/[^\d+]/g,""))}" title="${esc(p.type||"")}">${esc(p.n)}</a> <span class="mut">${esc(p.type||"")}</span>`).join(" · ");a.after(s)}
/* sales logins: no Home (company dashboard), Accounting, Customer Service, Smart Reputation, Insights or Sales report; no Accounting / Profitability tabs on a job */
const SX_BLOCK=/^(home|briefing|forecast|accounting|accjob|accper|smacct|crewpay|service|reputation|insights|salesreport)$/;
function sxSalesGuard(){if(typeof BOOT==="undefined"||!BOOT||!BOOT.me||SX_OFFICE())return;
  if(!document.getElementById("sx_salescss")){const s=document.createElement("style");s.id="sx_salescss";
    s.textContent=["home","accounting","service","reputation","insights","salesreport"].map(r=>`#rail a[href="#${r}"]`).join(",")+',[data-act="otab"][data-t="accounting"],[data-act="otab"][data-t="profit"]{display:none!important}';document.head.appendChild(s)}
  const r=(location.hash||"").slice(1).split("?")[0];
  if(SX_BLOCK.test(r)){location.hash="#sales";toast("That page is for the office. Ask an admin if you need something from it.",true)}
  else if(r==="opp"&&typeof ST!=="undefined"&&ST&&/^(accounting|profit)$/.test(ST.otab||"")&&typeof renderOpp==="function"){ST.otab="sales";renderOpp()}}
window.addEventListener("hashchange",sxSalesGuard);setTimeout(sxSalesGuard,300);setTimeout(sxSalesGuard,2500);
ACT.docreopen=el=>{modal(`<h2>Reopen this document?</h2><p><b>${esc(el.dataset.title||"Contract")}</b> was completed. Reopening lets you change the charges (for example a handicap found at delivery). The signatures and their times stay. Complete it again when you are done.</p>
  <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="docreopengo" data-sig="${esc(el.dataset.sig)}">Reopen Document</button></div>`)};
ACT.docreopengo=async el=>{el.disabled=true;try{await restCall("crm_signed_doc",{p:{id:el.dataset.sig,action:"reopen"}},true);closeModal();setBundle(await api("opp",{id:P.opp.id}));renderOpp();toast("Document reopened")}catch(e){el.disabled=false;fail(e)}};
/* Dec 22, 2026 (Daniel): friendly screens when something is office-only, like Smart Moving, instead of a bare red error */
const SX_NICE=[
 [/Only the office can cancel a booked job/i,"Canceling is done by the office","A booked job holds a crew and a truck, so only dispatch or an admin can cancel it.","Add a note with the customer's reason and let dispatch know. You can still move the job back to a lead status yourself."],
 [/This job is finished/i,"This job is finished","Finished jobs are locked so the paperwork and the pay stay as they were.","If something is wrong on it, ask the office to reopen it."],
 [/blocked off for booking/i,"That day is closed for booking","The office blocked this day off, so no new jobs can go on it.","Pick another day with the customer, or ask the office if this one can be opened."],
 [/has not signed the estimate/i,"Waiting for the customer's signature","A job can be booked as soon as the customer signs the estimate.","Press Send Estimate and stay on the phone while they sign. If they can't sign right now, the office can book it for you."],
 [/under the \$299 minimum/i,"Under the booking minimum","Jobs under $299 are booked by the office.","Check the hours and the rate on the estimate, or ask the office to book it."],
 [/Only an admin can delete|Deleting leads is locked/i,"Leads are not deleted","Leads and their history are kept so nothing is lost.","Mark the lead Lost or Bad Lead instead. An admin can delete it if it really must go."],
 [/Only the office \(admin or dispatcher\) can complete/i,"The office completes documents","The contract stays open after signing so charges can still be corrected.","When the job is done, dispatch or an admin presses Complete."],
 [/Only an admin can reopen/i,"Only an admin can reopen this","A completed contract is final for everyone except an admin.","Tell the office what needs to change."]];
(function(){const prev=window.friendly;if(typeof prev!=="function"||prev.__sx)return;
  const f=function(e){const m=prev(e);const n=SX_NICE.find(x=>x[0].test(m));if(!n)return m;
    try{modal(`<div style="text-align:center;padding:6px 4px 2px"><div style="width:52px;height:52px;border-radius:50%;background:#eaf2fb;color:var(--blue,#2b6cb0);display:inline-flex;align-items:center;justify-content:center;font-size:26px;margin-bottom:10px">i</div><h3 style="margin:0 0 8px">${esc(n[1])}</h3><p style="margin:0 0 10px">${esc(n[2])}</p><div class="banner" style="margin:0 0 14px;text-align:left"><b>What you can do:</b> ${esc(n[3])}</div><div class="sml mut" style="margin-bottom:12px">Nothing was changed.</div><button class="btn pri" onclick="closeModal()">OK, got it</button></div>`)}catch(_){return m}
    return n[1]};
  f.__sx=1;window.friendly=f})();
/* Dec 22, 2026 (Daniel): a place for the admin to paste a new Smart Moving API key when the copy stops */
ACT.smkey=()=>{modal(`<h3 style="margin-top:0">Smart Moving API key</h3><p class="sml" style="margin:0 0 10px">Paste the new key from Smart Moving (Settings → Integrations → API). It is saved in the CRM database and never shown again.</p><label>New API key<input id="smk_v" type="password" autocomplete="off" placeholder="Paste the key here"></label><div id="smk_msg" class="sml mut" style="margin:10px 0;min-height:18px"></div><div style="display:flex;gap:8px;justify-content:flex-end"><button class="btn" onclick="closeModal()">Cancel</button><button class="btn pri" data-act="smkeysave">Save and test</button></div>`)};
ACT.smkeysave=async el=>{const v=($("#smk_v").value||"").trim(),msg=t=>{const m=$("#smk_msg");if(m)m.textContent=t};if(!v)return msg("Paste the key first.");el.disabled=true;el.textContent="Testing…";msg("Saving and testing with Smart Moving. This takes up to 20 seconds…");
  try{await restCall("crm_sm_key",{p:{action:"set",key:v}},true);$("#smk_v").value="";
    for(let i=0;i<8;i++){await new Promise(r=>setTimeout(r,3000));const r=await restCall("crm_sm_key",{p:{action:"check"}},true);if(r&&r.pending)continue;
      if(r&&r.ok){const b=$("#sx_smkeybar");if(b)b.remove();modal(`<div style="text-align:center;padding:10px 6px"><div style="width:60px;height:60px;border-radius:50%;background:#e6f6ec;color:#1a8a45;display:inline-flex;align-items:center;justify-content:center;font-size:34px;margin-bottom:10px">✓</div><h3 style="margin:0 0 8px;color:#1a8a45">The key is good</h3><p style="margin:0 0 14px">Smart Moving accepted it. The copy has started and catches up over the next few hours.</p><button class="btn pri" onclick="closeModal()">Close</button></div>`);toast("Smart Moving key accepted");return}
      const m=$("#smk_msg");if(m){m.style.cssText="margin:10px 0;padding:10px;border-radius:6px;background:#fdecec;color:#b42318;font-weight:600";m.textContent="Smart Moving did NOT accept this key (answer "+(r&&r.status)+"). Check that you copied the whole key and try again."}el.disabled=false;return}
    msg("Saved. Smart Moving has not answered the test yet; the next hourly copy will use the new key.");el.textContent="Saved"}
  catch(e){el.disabled=false;msg((e&&e.message||String(e)).replace(/^.*ERROR:\s+\w+:\s+/,""))}};
(function(){let n=0;const t=setInterval(async()=>{n++;if(n>40)return clearInterval(t);if(!(window.BOOT||typeof BOOT!=="undefined"&&BOOT)||!BOOT.me)return;clearInterval(t);if(!/^admin$/i.test(BOOT.me.role||""))return;
  try{const r=await restCall("crm_sm_key",{p:{}},true);if(!r||!r.stale)return;const d=document.createElement("div");d.id="sx_smkeybar";d.style.cssText="position:fixed;left:60px;right:16px;bottom:10px;z-index:60;background:#fff4e5;border:1px solid #f0b35a;border-radius:8px;padding:10px 14px;display:flex;gap:12px;align-items:center;justify-content:space-between;box-shadow:0 2px 10px rgba(0,0,0,.12);font-size:13.5px";
    d.innerHTML=`<span><b>The Smart Moving copy has stopped.</b> Smart Moving is not accepting the API key${r.last_ok?" (last good copy "+new Date(r.last_ok).toLocaleDateString()+")":""}.</span><span style="display:flex;gap:8px"><button class="btn pri sm" data-act="smkey">Enter new API key</button><button class="btn sm" onclick="this.closest('#sx_smkeybar').remove()">Hide</button></span>`;document.body.appendChild(d)}catch(_){}},1500)})();
window.docsCard=function(){
  if(!DOCAP){apLoad().then(()=>{try{if(typeof refreshEst==="function")refreshEst()}catch(_){}})}
  const typ=oppType(P.opp), all=(SET.docs||[]).filter(x=>x&&x.active!==false&&x.body&&docFits(x,typ)),sigs=P.signatures||[],adm=BOOT.me.role==="admin",link=portalLink(),o=P.opp;
  const row=x=>{const job=x.stage==="job",s=job?sigs.filter(g=>g.doc_id===x.id):[];
    const cur=job?(s[0]&&(!x.multi||Math.abs(num(s[0].total)-CALC.total)<0.005)):signState()==="ok";
    /* contracts stay open after signing until the office (admin / dispatcher) completes them */
    const isOpen=job&&cur&&/-contract$/.test(x.id)&&s[0]&&("closed_at" in s[0])&&!s[0].closed_at, office=/^(admin|dispatcher|dispatch|office)$/i.test(BOOT.me.role||"");
    const st=cur?["g",isOpen?"Signed · open":"Signed"]:(job?s[0]:o.signed_at)?["g","Signed",1]:["n","Not signed"];
    const by=job?(s[0]?esc(s[0].signed_name)+" · "+fts(s[0].signed_at):""):(o.signed_at?esc(o.signed_name||"")+" · "+fts(o.signed_at):"");
    return `<div class="line" style="align-items:flex-start;gap:8px"><span><b>${esc(x.title)}</b> <span class="pill ${st[0]}"${st[2]?' data-chg="1"':""}>${st[1]}</span>${by?`<small>${by}</small>`:""}</span>
     <span class="dbtn" style="display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end"><button class="btn sm" data-act="sxdoc" data-k="${esc(x.id)}"${job?"":' data-now="1"'}>Create document</button>
      ${job?`${s[0]?`<button class="btn sm" data-act="docview" data-sig="${s[0].id}">View signed</button>`:""}${cur?"":`<button class="btn sm pri" data-act="docsign" data-doc="${esc(x.id)}">Sign here</button>${link?`<button class="btn sm" data-act="doclink" data-doc="${esc(x.id)}">Copy link</button>`:""}`}${job&&cur&&adm&&/-contract$/.test(x.id)&&s[0]&&s[0].closed_at?`<button class="btn sm" data-act="docreopen" data-sig="${s[0].id}" data-title="${esc(x.title)}">Reopen</button>`:""}${isOpen&&office?`<button class="btn sm pri" data-act="docclose" data-sig="${s[0].id}" data-title="${esc(x.title)}">Complete</button>`:""}${s[0]&&adm?`<button class="btn sm bad" data-act="docunsign" data-sig="${s[0].id}">Clear</button>`:""}`
          :`${o.signed_at?`<button class="btn sm" data-act="signedview">View signed</button>`:""}`}</span></div>`};
  return `<div class="card smdocs"><div class="ch"><h3>${ic("doc")} Documents</h3><span class="sp"></span><span class="chip gray" title="Only the documents set to apply to this kind of job are listed. Change it in Settings, Document library, Applies To.">${esc(typ)} job</span></div>${all.map(row).join("")||'<p class="mut sml">No document is set to apply to this kind of job. Settings, Document library, Applies To.</p>'}
   ${EXTRA_DOCS.filter(d=>d[0]!=="estimate").map(d=>`<div class="line"><span>${d[1]}</span><button class="btn sm" data-act="sxdoc" data-k="${d[0]}">Create document</button></div>`).join("")}</div>`;
};

/* ---- Long-distance (interstate / intrastate) jobs: truck tariff, never the guaranteed per-cu-ft price ---- */
const isLD=o=>/inter|intra|long/i.test(o.move_type||"");
const LDT=[["shared","Shared truck",1750,"half truck, under about 750 cu ft, 3-day pick-up and delivery windows"],["dedicated","Expedited truck",2750,"full truck, pick-up one day and delivery the next"]];
function ldCard(ob){
  const o=P.opp; if(!isLD(o)) return;
  const sel=$('select[data-f="method"]',ob); if(sel){const g=sel.querySelector('option[value="guaranteed"]');if(g&&EST.method!=="guaranteed")g.remove()}
  const od=num(EST.od_miles), far=od>550, cur=EST.ld||"";
  const html=`<div class="card" style="border-left:4px solid var(--info)"><div class="ch"><h3>${ic("truck")} ${esc(o.move_type)} tariff</h3><span class="sp"></span>${cur&&EST.method==="flat"?`<span class="chip">${esc(cur==="mile"?"$5 per mile":(LDT.find(t=>t[0]===cur)||[])[1]||"")} · ${money(EST.flat)}</span>`:""}</div>
   ${EST.method==="guaranteed"||!EST.method?`<div class="banner warn" style="margin:0 0 10px">This is ${/^i/i.test(o.move_type)?"an":"a"} ${esc(String(o.move_type).toLowerCase())} job, so the guaranteed per-cu-ft price doesn't apply. Pick the truck below.</div>`:""}
   <div style="display:flex;gap:8px;flex-wrap:wrap">${LDT.map(t=>`<button class="btn ${cur===t[0]&&EST.method==="flat"?"pri":""}" data-act="sxld" data-t="${t[0]}" title="${esc(t[3])}">${t[1]} · ${money0(t[2])}</button>`).join("")}
    <button class="btn ${cur==="mile"&&EST.method==="flat"?"pri":""}" data-act="sxld" data-t="mile" title="Farther than the Bay Area (over about 550 miles): expedited truck at $5 per mile">Over 500 miles · $5 per mile${od?" × "+od+" mi = "+money0(od*5):""}</button></div>
   <p class="mut sml" style="margin:8px 0 0">Shared truck: ${LDT[0][3]}. Expedited truck: ${LDT[1][3]}.${far?" This trip is over 550 miles, so use $5 per mile.":""} You can still change the price in “Flat price”.</p></div>`;
  const cards=$("#es_cards",ob); if(cards) cards.insertAdjacentHTML("afterend",html);
}
ACT.sxld=async el=>{const t=el.dataset.t,od=num(EST.od_miles);let amt;
  if(t==="mile"){if(!od)return toast("Calculate the miles first (Stops, Calculate miles)",true);amt=od*5}else amt=LDT.find(x=>x[0]===t)[2];
  EST.method="flat";EST.flat=amt;EST.ld=t;try{await saveEstimate(true);CALC=calcEstimate(EST,P.opp);renderOpp();toast("Price set to "+money0(amt))}catch(e){fail(e)}};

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

/* shared with estimate.js (Smart Moving-style estimate tab) */
function smNextFollow(){const I=((typeof P!=="undefined"&&P&&P.smx&&P.smx.info)||{}),n=I.next;if(!n||!n.due)return "";const d=new Date(n.due);if(isNaN(d))return "";
  const tz="America/Los_Angeles",dt=d.toLocaleDateString("en-US",{month:"2-digit",day:"2-digit",year:"numeric",timeZone:tz})+" at "+d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit",timeZone:tz});
  return `<b style="color:var(--link)" title="${esc(n.title||"")} · from Smart Moving${d<new Date()?" · overdue":""}">${esc(n.type||"Follow-up")} ${esc(dt)}</b><div>${esc(n.who||"")}</div>`}
/* ---------- Create Opportunity (3 steps) and Create New Lead, laid out like Smart Moving's ---------- */
const WZ={step:1,v:{},load:null};
/* the same choices as Edit Stop on the Estimate tab (estimate.js ST_FL and walkLabel), saved by their position */
const WZ_STAIRS=["No Stairs","One Flight","Two Flights","Three Flights","Four Flights","Five Flights","Six Flights"],WZ_WALK=["Less than 100 feet",...[1,2,3,4,5,6,7,8,9].map(i=>`${i*100} to ${i*100+99} feet`),"More than 1000 feet"],WZ_PHONE=["Mobile","Home","Office","Other"];
const wzSizes=()=>plist(SET.sizes).map(a=>a[0]),wzToday=()=>(BOOT&&BOOT.today)||new Date().toISOString().slice(0,10);
/* numbers of the extra phone rows: 2, 3, ... */
const wzMore=()=>[...Array((WZ.v.phones_n||1)-1).keys()].map(i=>i+2);
/* lead source "Affiliate": which affiliate sent the lead (the list from Reputation, Affiliates) */
let AFFS=null;const affLbl=a=>a.name&&a.company?a.name+" ("+a.company+")":a.name||a.company||a.email;
const wzAff=()=>WZ.v.source!=="Affiliate"?"":`<label class="w2" style="grid-column:1/-1">Affiliate<select data-wz="aff"><option value="">${AFFS?"Pick an affiliate":"Loading…"}</option>${(AFFS||[]).map(a=>`<option value="${esc(a.id)}" ${WZ.v.aff===a.id?"selected":""}>${esc(affLbl(a))}</option>`).join("")}</select></label>`;
const wzAffX=()=>{const a=WZ.v.source==="Affiliate"&&(AFFS||[]).find(x=>x.id===WZ.v.aff);return a?{affiliate:{id:a.id,name:affLbl(a)}}:{}};
window.crmAffLoad=async()=>{try{AFFS=(await window.crmAffiliates()).filter(a=>affLbl(a))}catch(e){AFFS=AFFS||[];fail(e)}return AFFS.map(a=>({id:a.id,name:affLbl(a)}))};
CHG.wzsrc=async()=>{const p=()=>{const b=$("#wz_aff");if(b)b.innerHTML=wzAff()};wzKeep();p();if(WZ.v.source==="Affiliate"&&!AFFS){await crmAffLoad();wzKeep();p()}};
function wzKeep(){document.querySelectorAll("#modal [data-wz]").forEach(e=>{WZ.v[e.dataset.wz]=e.type==="checkbox"?e.checked:e.value})}
(function(){const s=document.createElement("style");s.textContent="#x_topbar .xib{position:relative}.hm-flagm{min-width:230px}.hm-flagm a{white-space:nowrap}";document.head.appendChild(s)})();

function wzLoadHtml(){const v=WZ.v,L=WZ.load;if(v.tbd)return '<span class="mut sml">Move date to be decided</span>';if(!v.date)return '<span class="mut sml"><i>Choose a move date to see availability</i></span>';
  if(!L||L.date!==v.date||(!L.r&&!L.err))return '<span class="mut sml">Checking the day…</span>';if(L.err)return '<span class="mut sml">Day load not available</span>';
  const r=L.r,pct=Number(r.pct)||0,col=r.block?"var(--bad)":pct>=100?"var(--bad)":pct>=75?"var(--warn)":"var(--link)";
  return `<span style="color:${col};font-weight:600">${pct}% Booked${r.block?" · LOCKED":""}</span> <a href="#" data-act="wzmore" class="sml" style="margin-left:10px">See More</a>`}
function wzMoreHtml(){const L=WZ.load;if(!WZ.more||!L||L.err||!L.days)return "";const f=d=>new Date(d+"T12:00:00").toLocaleDateString("en-US",{weekday:"short",month:"short",day:"numeric"});
  return `<div class="sml" style="grid-column:1/-1;border:1px solid var(--line);border-radius:8px;padding:8px 10px"><b>Availability</b>${L.days.map(d=>`<div style="display:flex;gap:10px;justify-content:space-between;padding:3px 0;${d.date===WZ.v.date?"font-weight:600":""}"><span>${esc(f(d.date))}</span><span>${d.jobs} local job${d.jobs===1?"":"s"} · ${d.man_hours} of ${d.capacity_man_hours} man-hours · ${d.crews_used} of ${d.crews} crews</span><span style="color:${d.locked?"var(--bad)":"inherit"}">${d.pct}%${d.locked?" · LOCKED":""}</span></div>`).join("")}${L.r.block?`<div style="color:var(--bad);margin-top:6px">${esc(L.r.block)}</div>`:""}</div>`}
async function wzLoad(){const d=WZ.v.date;if(!d||WZ.v.tbd){WZ.load=null;return wzPaint()}WZ.load={date:d};wzPaint();
  try{const a=new Date(d+"T12:00:00"),iso=n=>{const x=new Date(a);x.setDate(x.getDate()+n);return x.toISOString().slice(0,10)};
    const [r,days]=await Promise.all([sapi("day_load",{date:d}),sapi("days_load",{from:iso(-1),to:iso(1)}).catch(()=>null)]);
    if(WZ.v.date!==d)return;const dl=days&&!Array.isArray(days)?Object.values(days.days||days).filter(x=>x&&x.date).sort((a,b)=>a.date<b.date?-1:1):days;const me=(dl||[]).find(x=>x.date===d);if(me&&me.locked&&!r.block)r.block="Two crews are already booked on this day while the day before or after is still empty. Offer the customer the day before or after; this day opens again once that day has a job.";WZ.load={date:d,r,days:dl&&dl.length?dl:null}}catch(e){if(WZ.v.date===d)WZ.load={date:d,err:1}}wzPaint()}
function wzPaint(){const a=document.getElementById("wz_load"),b=document.getElementById("wz_more");if(a)a.innerHTML=wzLoadHtml();if(b)b.innerHTML=wzMoreHtml()}
function wzStop(p){const v=WZ.v,k=n=>p+"_"+n,custom=!!v[k("custom")];
  return `<div class="grid" style="grid-template-columns:1fr 1fr">
   <label class="w2" style="grid-column:1/-1"><span style="display:flex;justify-content:space-between">Address<a href="#" data-act="wzcustom" data-p="${p}" class="sml">${custom?"Search Address":"Custom Address"}</a></span>
   ${custom?"":`<input data-wz="${k("addr")}" value="${esc(v[k("addr")]||"")}" placeholder="Enter a location" autocomplete="off">`}</label>
   ${custom?`<label style="grid-column:1/-1">Street<input data-wz="${k("street")}" value="${esc(v[k("street")]||"")}" placeholder="Street"></label>${wzf("City",k("city"))}${wzf("State",k("state"))}${wzf("Zip Code",k("zip"))}`:""}
   ${wzf("Property Name",k("pname"))}${wzf("Unit Number",k("unit"))}
   ${wzs("Property Type",k("type"),lines(SET.property_types),"House")}${wzs("Parking Type",k("parking"),window.crmList?window.crmList("parking-options"):lines(SET.parking),"Private Driveway")}
   <label style="grid-column:1/-1">Stairs<select data-wz="${k("stairs")}">${opts(WZ_STAIRS,v[k("stairs")]||"No Stairs",false)}</select></label>
   ${wzs("Walk Distance",k("walk"),WZ_WALK,"Less than 100 feet")}${wzs("Elevator(s)",k("elev"),["No","Yes"],"No")}</div>`}
const wzf=(label,key,cls="",type="text",ph="")=>`<label class="${cls}">${label}<input ${key==="phone"||key==="email"?`id="n_${key}" autocomplete="off"`:""} data-wz="${key}" type="${type}" value="${esc(WZ.v[key]||"")}" placeholder="${esc(ph||label.replace(" *",""))}"></label>`;
const wzs=(label,key,list,def,blank)=>`<label>${label}<select data-wz="${key}">${opts(list,WZ.v[key]||def||"",!!blank)}</select></label>`;
function wzRender(){const s=WZ.step,v=WZ.v,st=(n,t)=>`<div class="wz-st${s===n?" on":""}" data-act="wzgo" data-n="${n}" role="button" tabindex="0" ${s===n?'aria-current="step"':""}><i>${s>n?"✓":s===n?"●":""}</i><span><b>Step ${n}</b> ${t}</span></div>`;
  let body;
  if(s===1) body=`<div class="wz-br"><select data-wz="branch" aria-label="Branch">${opts(["San Diego","San Jose"],v.branch||"San Diego",false)}</select></div><div class="grid" style="grid-template-columns:1fr 1fr">
    <label style="grid-column:1/-1">Name *<input id="n_name" autocomplete="off" data-wz="name" value="${esc(v.name||"")}" placeholder="Name"></label>
    ${wzf("Phone Number","phone","","tel","(###) ###-####")}<label>Phone Type<span style="display:flex;gap:6px"><select data-wz="ptype" style="flex:1">${opts(WZ_PHONE,v.ptype||"Mobile",false)}</select>${(v.phones_n||1)>=6?"":`<button class="btn sm" data-act="wzphone" title="Add another phone number">+</button>`}</span></label>
    ${wzMore().map(i=>wzf("Phone Number "+i,"phone"+i,"","tel","(###) ###-####")+wzs("Phone Type","ptype"+i,WZ_PHONE,"Home")).join("")}
    <label style="grid-column:1/-1">Email<input id="n_email" autocomplete="off" data-wz="email" type="email" value="${esc(v.email||"")}" placeholder="example@email.com"></label>
    <label>Move Date *<input data-wz="date" data-chg="wzdate" type="date" value="${esc(v.date||"")}" ${v.tbd?"disabled":""}></label><div id="wz_load" style="align-self:end;padding-bottom:8px">${wzLoadHtml()}</div>
    <div id="wz_more" style="grid-column:1/-1;display:contents">${wzMoreHtml()}</div>
    <label class="chk" style="grid-column:1/-1"><input type="checkbox" data-wz="tbd" data-chg="wztbd" ${v.tbd?"checked":""}> Set Move Date to TBD</label>
    ${wzs("Type of Service *","service",(window.crmServices&&crmServices())||lines(SET.service_types),"",true)}${wzs("Move Size *","size",wzSizes(),"",true)}
    <label class="w2" style="grid-column:1/-1">Referral Source *<select data-wz="source" data-chg="wzsrc">${opts(crmSources(),v.source||"",true)}</select></label><div id="wz_aff" style="grid-column:1/-1;display:contents">${wzAff()}</div>
    ${wzs("Opportunity Type","mtype",["Local","Intrastate","Interstate"],"Local")}${wzs("Assigned To","rep",repNames(),MODE==="rest"?BOOT.me.name:"",true)}</div>`;
  else body=wzStop(s===2?"o":"d");
  const foot=s===1?`<button class="btn" data-act="closemodal">Cancel</button><span style="flex:1"></span><button class="btn" data-act="wzsave">Save &amp; Close</button><button class="btn pri" data-act="wznext">Next</button>`
    :s===2?`<button class="btn" data-act="wzback">Back</button><span style="flex:1"></span><button class="btn" data-act="wzsave">Save &amp; Close</button><button class="btn pri" data-act="wznext">Next</button>`
    :`<button class="btn" data-act="wzback">Back</button><span style="flex:1"></span><button class="btn pri" data-act="wzsave">Save &amp; Close</button>`;
  const m=modal(`<div class="wz"><div class="wz-s"><div class="sml">CREATE</div><h2>Opportunity</h2>${st(1,"Personal Info")}${st(2,"Origin")}${st(3,"Destination")}<svg class="wz-tr" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M14 12h12l18 82h62"/><circle cx="46" cy="106" r="8"/><path d="M50 84l-8-36 40-9 8 36zM46 40l-5-22 26-6 5 22zM60 45l3 13"/></svg></div>
   <div class="wz-b"><div style="flex:1">${body}</div><div class="wz-f">${foot}</div></div></div>`);
  const f=m.querySelector(s===1?'[data-wz="name"]':'[data-wz$="_addr"],[data-wz$="_street"]');if(f)f.focus()}
/* the window was closed while the server was still saving: the person stays where they are now */
const wzGone=(box,b,say,bad)=>{if(box&&box.isConnected)return false;toast(say+(b&&b.opp&&b.opp.quote_number?" (#"+b.opp.quote_number+")":""),bad);return true};
function wzNeed(){const v=WZ.v,miss=[];if(!String(v.name||"").trim())miss.push("Name");if(!v.tbd&&!v.date)miss.push("Move Date");if(!v.service)miss.push("Type of Service");if(!v.size)miss.push("Move Size");if(!v.source)miss.push("Referral Source");return miss}
/* the empty fields turn orange, like SmartMoving's, until something is typed in them */
const WZ_REQ={Name:"name","Customer Name":"name","Move Date":"date","Type of Service":"service","Move Size":"size","Referral Source":"source"};
function wzMark(miss){let f=null;document.querySelectorAll("#modal [data-wz].wz-m").forEach(e=>e.classList.remove("wz-m"));miss.forEach(m=>{const e=document.querySelector(`#modal [data-wz="${WZ_REQ[m]}"]`);if(!e)return;e.classList.add("wz-m");f=f||e});if(f)f.focus();
  toast("Fill in: "+miss.join(", "),true)}
["input","change"].forEach(n=>document.addEventListener(n,e=>{if(e.target.classList&&e.target.classList.contains("wz-m")&&e.target.value)e.target.classList.remove("wz-m")}));
document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.classList&&e.target.classList.contains("wz-st")){e.preventDefault();e.target.click()}});
function wzAddr(p){const v=WZ.v,g=k=>String(v[p+"_"+k]||"").trim()||null;if(v[p+"_custom"])return{street:g("street"),city:g("city"),state:g("state"),zip:g("zip")};
  const a=g("addr");if(!a)return{};const zm=a.match(/\b(\d{5})(?:-\d{4})?\b(?!.*\b\d{5}\b)/),parts=a.replace(/,?\s*(USA|United States)\s*$/i,"").split(",").map(x=>x.trim()).filter(Boolean);
  /* "123 Main St, Apt 5, San Diego": the unit stays with the street, it is not the city */
  if(parts.length>2&&/^(apt|apartment|unit|suite|ste|#|no\.)\W*\w*$/i.test(parts[1]))parts.splice(0,2,parts[0]+" "+parts[1]);
  const stm=a.match(/,\s*([A-Z]{2})\b(?:\s+\d{5})?/)||(/,\s*California\b/i.test(a)?[0,"CA"]:null);
  /* only a city, a ZIP or both ("San Diego, CA, USA", "92101"): no street */
  const p0=(parts[0]||"").replace(/\s*\d{5}(-\d{4})?$/,"").trim(),p0s=p0.replace(/\s+[A-Z]{2}$/,""),rest=parts.slice(1).join(" ");
  if(!/^\d+\s|\b(st|street|ave|avenue|blvd|rd|road|dr|drive|ln|lane|way|ct|court|pl|place|hwy|pkwy|cir|ter|unit|apt)\b\.?$/i.test(p0)&&/^([A-Z]{2}|California)?\s*(\d{5}(-\d{4})?)?$/.test(rest))return{street:null,city:p0s||null,state:stm?stm[1]:p0s!==p0?p0.slice(-2):null,zip:zm?zm[1]:null};
  return{street:parts[0]||a,city:parts.length>1?parts[1].replace(/\s+[A-Z]{2}(\s+\d{5}.*)?$/,"").replace(/\s*\d{5}.*$/,"").trim()||null:null,state:stm?stm[1]:null,zip:zm?zm[1]:null}}
/* a phone or email that cannot work is stopped, as in the customer window. Anything else is saved as typed */
const wzBad=()=>{const v=WZ.v,t=k=>String(v[k]||"").trim(),short=k=>t(k)&&t(k).replace(/\D/g,"").length<10;
  if(short("phone"))return "The phone number is too short";if(wzMore().some(i=>short("phone"+i)))return "One of the other phone numbers is too short";
  return t("email")&&!/^[^@\s,;<>]+@[^@\s,;<>]+\.[A-Za-z]{2,}$/.test(t("email"))?"That email address is not valid":""};
const wzStopExtra=p=>{const v=WZ.v,g=k=>v[p+"_"+k];return{unit:String(g("unit")||"").trim()||null,name:String(g("pname")||"").trim()||null,parking:g("parking")||"Private Driveway",flights:Math.max(0,WZ_STAIRS.indexOf(g("stairs")||"No Stairs")),walk:Math.max(0,WZ_WALK.indexOf(g("walk")||WZ_WALK[0])),walk_label:g("walk")||WZ_WALK[0],elevator:g("elev")==="Yes",state:wzAddr(p).state||null}};
/* for quickprice.js: the map lookup, and New Opportunity opened with fields already filled in */
window.crmGeo={geocode,office:OFFICE};window.crmWz=()=>WZ.v;window.crmNewOpp=v=>{ACT.sxnewopp();Object.assign(WZ.v,v);["o_stairs","d_stairs"].forEach(k=>{const n=parseInt(WZ.v[k]);if(n>0)WZ.v[k]=WZ_STAIRS[Math.min(6,n)]});wzRender();if(WZ.v.date)wzLoad()};
/* Create Estimate on a lead: the same three steps, filled in with what the lead already has; saving changes this lead, it does not make a second one */
const wzLines=(p,o,e)=>{const s=[o[p+"_address"],o[p+"_city"],[e.state,o[p+"_zip"]].filter(Boolean).join(" ")].map(x=>String(x||"").trim()).filter(Boolean);return s.length>1&&s[0].toLowerCase().includes(s[1].toLowerCase())?s[0]:s.join(", ")};
window.crmLeadEst=()=>{const o=P&&P.opp;if(!o)return;const x=o.extra||{},S=x.stops||{},v={_id:o.id,name:o.customer_name,phone:o.phone,email:o.email,ptype:x.phone_type||"Mobile",date:o.service_date||"",tbd:!!x.date_tbd&&!o.service_date,service:o.service_type,size:o.move_size,source:o.source,mtype:o.move_type||"Local",rep:o.sales_rep,branch:/san jose/i.test(x.branch||"")?"San Jose":"San Diego"};
  (x.phones||[]).slice(0,5).forEach((p,i)=>{v["phone"+(i+2)]=p.n;v["ptype"+(i+2)]=p.type;v.phones_n=i+2});
  if(x.affiliate)v.aff=x.affiliate.id;
  [["o","origin"],["d","dest"]].forEach(([k,p])=>{const e=S[p]||{};v[k+"_addr"]=wzLines(p,o,e);v[k+"_type"]=o[p+"_type"]||"House";v[k+"_unit"]=e.unit;v[k+"_pname"]=e.name;v[k+"_parking"]=e.parking;v[k+"_stairs"]=WZ_STAIRS[Math.min(6,num(e.flights))];v[k+"_walk"]=WZ_WALK.includes(e.walk_label)?e.walk_label:WZ_WALK[num(e.walk)]||WZ_WALK[0];v[k+"_elev"]=e.elevator?"Yes":"No"});
  WZ.step=1;WZ.load=null;WZ.more=false;WZ.v=v;wzRender();if(v.date)wzLoad()};
ACT.sxleadest=()=>window.crmLeadEst();
Object.assign(ACT,{
  newlead:()=>{const w=WZ.want;WZ.want=null;if(w&&Date.now()-w.at<1500){if(w.w==="opp"||w.w==="opportunity")return ACT.sxnewopp();if(w.w==="lead")return ACT.sxnewlead()}modal(`<h2>Create</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><button class="btn pri" style="padding:22px 10px;font-size:15px" data-act="sxnewopp">New Opportunity</button><button class="btn" style="padding:22px 10px;font-size:15px" data-act="sxnewlead">New Lead</button></div><p class="mut sml" style="margin:10px 0 0">Opportunity: you have the move details (3 steps). Lead: just the contact, to qualify later.</p><div style="text-align:right;margin-top:10px"><button class="btn" data-act="closemodal">Cancel</button></div>`)},
  sxnewopp:()=>{WZ.step=1;WZ.v={ptype:"Mobile"};WZ.load=null;WZ.more=false;wzRender()},
  wzgo:el=>{wzKeep();const n=Number(el.dataset.n);if(n>1){const m=wzNeed();if(m.length)return wzMark(m)}WZ.step=n;wzRender()},
  wznext:()=>{wzKeep();const m=wzNeed();if(m.length)return wzMark(m);WZ.step=Math.min(3,WZ.step+1);wzRender()},
  wzback:()=>{wzKeep();WZ.step=Math.max(1,WZ.step-1);wzRender()},
  wzphone:()=>{wzKeep();WZ.v.phones_n=(WZ.v.phones_n||1)+1;wzRender()},
  wzcustom:el=>{wzKeep();const k=el.dataset.p+"_custom";WZ.v[k]=!WZ.v[k];wzRender()},
  wzmore:()=>{WZ.more=!WZ.more;wzPaint()},
  wzsave:async el=>{wzKeep();const m=wzNeed();if(m.length){if(WZ.step!==1){WZ.step=1;wzRender()}return wzMark(m)}
    const bad=wzBad();if(bad){if(WZ.step!==1){WZ.step=1;wzRender()}return toast(bad,true)}
    const box=document.querySelector("#modal .mbox"),v=WZ.v,t=x=>String(x||"").trim()||null,o=wzAddr("o"),d=wzAddr("d");if(el)el.disabled=true;
    const X=v._id&&P&&P.opp.id===v._id?P.opp.extra||{}:null;if(v._id&&!X){if(el)el.disabled=false;return toast("Another job is open now. Open the lead again.",true)}const Y=X&&X.stops||{};
    try{const b=await api("save_opp",{...(X?{id:v._id}:{}),patch:{...(X?{}:{status:"lead",lead_status:crmLeadDefault()}),customer_name:t(v.name),phone:t(v.phone),email:t(v.email),source:v.source,sales_rep:v.rep||(MODE==="rest"?BOOT.me.name:null),service_date:v.tbd?null:v.date,move_size:v.size,move_type:v.mtype||"Local",service_type:v.service,
        origin_address:o.street||null,origin_city:o.city||null,origin_zip:o.zip||null,origin_type:v.o_type||"House",dest_address:d.street||null,dest_city:d.city||null,dest_zip:d.zip||null,dest_type:v.d_type||"House",
        extra:{...(X||{}),...wzAffX(),...(v.branch==="San Jose"||X&&X.branch&&v.branch&&!String(X.branch).includes(v.branch)?{branch:v.branch}:{}),created_as:"opportunity",date_tbd:!!v.tbd,phone_type:v.ptype||"Mobile",phones:wzMore().map(i=>({n:t(v["phone"+i]),type:v["ptype"+i]||"Home"})).filter(p=>p.n),stops:{...Y,origin:{...(Y.origin||{}),...wzStopExtra("o")},dest:{...(Y.dest||{}),...wzStopExtra("d")}}}}});
      BOOT_AT=0;if(wzGone(box,b,X?"Estimate started":"Opportunity created"))return;closeModal();showOpp(b,"estimate");toast(X?"Estimate started":"Opportunity created")}catch(e){if(el)el.disabled=false;fail(e)}},
  sxnewlead:()=>{WZ.v={};WZ.load=null;WZ.more=false;const m=modal(`<div class="nl-h"><b>Create New Lead</b><a href="#" data-act="closemodal" aria-label="Close">✕</a></div><div class="grid" style="grid-template-columns:1fr 1fr">
    <label style="grid-column:1/-1">Customer Name *<input id="n_name" autocomplete="off" data-wz="name" placeholder="Customer Name"></label>
    ${wzf("Email","email","","email")}<label>Referral Source *<select data-wz="source" data-chg="wzsrc">${opts(crmSources(),"",true)}</select></label><div id="wz_aff" style="grid-column:1/-1;display:contents"></div>
    ${wzf("Phone Number","phone","","tel")}${wzs("Phone Type","ptype",WZ_PHONE,"",true)}
    <label>Move Date<input data-wz="date" data-chg="wzdate" type="date"></label>${wzs("Move Size","size",wzSizes(),"",true)}
    <div id="wz_load" style="grid-column:1/-1">${wzLoadHtml()}</div><div id="wz_more" style="grid-column:1/-1;display:contents"></div>
    ${wzs("Sales Person","rep",repNames(),MODE==="rest"?BOOT.me.name:"",true)}${wzs("Service Type","service",(window.crmServices&&crmServices())||lines(SET.service_types),"",true)}
    <label class="w2" style="grid-column:1/-1">Branch<select disabled><option>${esc((SET.company&&SET.company.city)||"San Diego")}</option></select></label>
    <label class="w2" style="grid-column:1/-1">Origin Address<input data-wz="o_addr" placeholder="Enter a location" autocomplete="off"></label>
    <label class="w2" style="grid-column:1/-1">Destination Address<input data-wz="d_addr" placeholder="Enter a location" autocomplete="off"></label>
    <label class="w2" style="grid-column:1/-1">Notes<textarea data-wz="note" placeholder="Notes"></textarea></label></div>
    <div class="nl-foot"><button class="btn link" data-act="closemodal">Cancel</button><button class="btn pri" data-act="wzleadsave">Save</button></div>`);
    const box=m.querySelector(".mbox");if(box&&innerWidth>900)box.classList.add("nl-side")},
  wzleadsave:async el=>{const box=document.querySelector("#modal .mbox");wzKeep();const v=WZ.v,t=x=>String(x||"").trim()||null,miss=[];if(!t(v.name))miss.push("Customer Name");if(!v.source)miss.push("Referral Source");if(miss.length)return wzMark(miss);const bad=wzBad();if(bad)return toast(bad,true);
    const o=wzAddr("o"),d=wzAddr("d");if(el)el.disabled=true;
    try{const b=await api("save_opp",{patch:{status:"lead",lead_status:crmLeadDefault(),customer_name:t(v.name),phone:t(v.phone),email:t(v.email),source:v.source,sales_rep:t(v.rep),service_date:t(v.date),move_size:t(v.size),move_type:v.mtype||"Local",service_type:t(v.service),
        origin_address:o.street||null,origin_city:o.city||null,origin_zip:o.zip||null,dest_address:d.street||null,dest_city:d.city||null,dest_zip:d.zip||null,extra:{...wzAffX(),created_as:"lead",phone_type:t(v.ptype),stops:{origin:{state:o.state||null},dest:{state:d.state||null}}}}});
      /* the lead is saved now: a note that fails must not leave the window open, a second Save would make the lead twice */
      let B=b,lost=false;if(t(v.note))try{B=await api("activity_add",{opp_id:b.opp.id,kind:"note",body:t(v.note)})}catch(_){lost=true;try{localStorage.setItem("crm_draft_"+b.opp.id,JSON.stringify({note:t(v.note),at:Date.now(),q:b.opp.quote_number,n:t(v.name)||""}))}catch(_){}}
      const say=lost?"Lead created, but the note was not saved. It waits under Note, press Add Note.":"Lead created";
      BOOT_AT=0;if(wzGone(box,B,say,lost))return;closeModal();showOpp(B,"sales");toast(say,lost)}catch(e){if(el)el.disabled=false;fail(e)}}
});
document.addEventListener("click",e=>{const el=e.target.closest&&e.target.closest('[data-act="xnewgo"]');if(el)WZ.want={w:el.dataset.w,at:Date.now()}},true);
Object.assign(CHG,{wzdate:el=>{WZ.v.date=el.value;wzLoad()},wztbd:el=>{wzKeep();WZ.v.tbd=el.checked;WZ.load=null;wzRender();if(!el.checked)wzLoad()}});
/* dispatch board: the "% Booked" over the Jobs list shows the CRM day load (man-hours) and LOCKED; lead page (new layout): day load box on top of Information */
(function(){let tm=null;
  const board=async()=>{const sp=document.querySelector('.dx-jb .dx-bh span.l[title^="Booked job hours"]:not([data-sxl])'),di=document.querySelector('.dx-dbox input[type="date"]');if(!sp||!di||!di.value)return;sp.dataset.sxl=di.value;
    try{const [r,ds]=await Promise.all([sapi("day_load",{date:di.value}),sapi("days_load",{from:di.value,to:di.value}).catch(()=>null)]);if(!sp.isConnected||!r)return;const l=(ds&&ds[di.value])||{},pct=Number(r.pct)||0,ic=sp.querySelector(".dx-ii");
      sp.title=`All booked local jobs this day: ${r.jobs} job${r.jobs===1?"":"s"}, ${sxMH(r.man_hours)} of ${sxMH(r.capacity_man_hours)} man-hours (${r.crews_used} of ${r.crews} crews)${l.locked?". LOCKED for another crew: the day before or after has no job yet. It opens by itself once that day has one.":""}`;
      sp.textContent="";const b=document.createElement("b");b.textContent=pct+"% Booked ";b.style.color=l.locked||pct>=100?"#d33":pct>=75?"#c77700":"";sp.appendChild(b);
      if(l.locked){const k=document.createElement("b");k.textContent="LOCKED ";k.style.cssText="color:#fff;background:#d33;border-radius:4px;padding:1px 6px;font-size:11px;margin-right:4px";sp.appendChild(k)}if(ic)sp.appendChild(ic)}catch(e){}};
  const lead=()=>{if((location.hash||"").slice(1)!=="opp"||typeof P==="undefined"||!P||!P.opp||document.getElementById("sx_dayload"))return;const o=P.opp;
    if(!o.service_date||/inter|intra|long/i.test(o.move_type||"")||["lost","bad_lead","completed","closed"].includes(o.status))return;
    const h=[...document.querySelectorAll(".st-card>h3")].find(x=>x.textContent.trim()==="Information");if(!h)return;
    const d=document.createElement("div");d.id="sx_dayload";d.className="sml mut";d.style.cssText="border:1px solid var(--line,#444);border-radius:10px;padding:8px 12px;margin:0 0 10px";d.textContent="Checking how full the move date is…";h.after(d);sxDayLoad(o)};
  new MutationObserver(()=>{clearTimeout(tm);tm=setTimeout(()=>{board();lead();try{sxPhonesDeco()}catch(_){}},250)}).observe(document.body,{childList:true,subtree:true});setTimeout(()=>{board();lead()},600)})();
window.SX=Object.assign(window.SX||{},{surveyCard,boxCard,tasksCard,bookMenu,payOptionsHtml,isLD});
window.tabProfitBasic=tabProfit;
/* used by the files loaded after this one (schedflow.js Mark Lost and "N% booked", smdoc.js estimate choice) */
Object.assign(window,{sapi,meRep,docFits,oppType});
/* make sure an open lead re-renders with the new tabs once this file loads */
if(document.readyState==="loading"){/* files after this one are still on their way: allParts() draws the page again when all are here */}
else if(typeof P!=="undefined"&&P&&(location.hash||"").slice(1)==="opp") renderOpp();
else if((location.hash||"").slice(1)==="sales"&&typeof BOOT!=="undefined"&&BOOT) route();
console.info("Sales module loaded");
})();
