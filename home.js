/* Home dashboard laid out like SmartMoving's home page (owner: thread claude/project-thread-vo7f3r).
   Data: RPC crm_home_sm(p) counts every number the way SmartMoving does (see supabase/migrations/20261212230000_crm_home_sm.sql).
   If that RPC isn't in the database yet, the page falls back to the CRM's older numbers (api "home_dash") and says so.
   Every tile, activity number, open item, leader, referral source and revenue bar opens a pop-up list like SmartMoving's.
   Also adds SmartMoving's flag (overdue follow-ups) menu and bell (new leads) to the top bar built by settings.js. */
(()=>{
"use strict";
const BRANCHES=["San Diego","San Jose"];
const H={br:(()=>{try{const v=JSON.parse(localStorage.getItem("hm_br")||"null");return Array.isArray(v)&&v.length?v:[...BRANCHES]}catch(_){return[...BRANCHES]}})(),rev:localStorage.getItem("hm_rev")||"12",d:null,fb:false,dd:null};
const e=s=>esc(s==null?"":String(s));
const m2=n=>n==null||n===""?"":"$"+Number(n).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const STN={0:"New Lead",1:"Lead In Progress",3:"Opportunity",4:"Booked",10:"Completed",11:"Closed",20:"Cancelled",30:"Lost",50:"Bad Lead"};
const stName=s=>s==null?"":(STN[s]!==undefined?STN[s]:String(s).replace(/([a-z])([A-Z])/g,"$1 $2"));
const OTYPE={0:"Residential",1:"Commercial",2:"Storage"};
const pdt=s=>{if(!s)return null;const t=String(s);return /^\d{4}-\d{2}-\d{2}$/.test(t)?new Date(t+"T12:00:00"):new Date(t)};
const fd=s=>{const d=pdt(s);return d&&!isNaN(d)?d.toLocaleDateString("en-US",{month:"numeric",day:"numeric",year:"numeric"}):""};
const PT="America/Los_Angeles",fdt=s=>{const d=pdt(s);return d&&!isNaN(d)?d.toLocaleDateString("en-US",{timeZone:PT,month:"numeric",day:"numeric",year:"numeric"})+" "+d.toLocaleTimeString("en-US",{timeZone:PT,hour:"numeric",minute:"2-digit"}):""};
const age=s=>{const d=pdt(s);if(!d||isNaN(d))return"";const n=Math.max(0,Math.floor((Date.now()-d)/864e5));return n===0?"Today":n===1?"1 day":n+" days"};
const svg=(p,c)=>`<svg class="${c||"ic"}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${p}"/></svg>`;
const ICO={check:"M5 13l4 4L19 7",list:"M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",nb:"M4 5h16v14H4zM8 10h8M8 14h5",avg:"M3 17l5-5 4 4 8-8",
  ua:"M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",nl:"M12 3v3M12 18v3M3 12h3M18 12h3M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",acc:"M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4",
  stale:"M12 3l10 18H2zM12 10v5M12 18h.01",tk:"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",inv:"M4 4h16v16H4zM8 9h8M8 13h8M8 17h5",
  bld:"M4 21V5l8-3 8 3v16M9 21v-5h6v5M8 8h.01M12 8h.01M16 8h.01M8 12h.01M12 12h.01M16 12h.01",dl:"M12 4v11M7 10l5 5 5-5M5 20h14",ext:"M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  bell:"M6 16V11a6 6 0 1 1 12 0v5l2 2H4zM10 21h4",flag:"M5 21V4M5 4h12l-2 4 2 4H5",alert:"M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 8v5M12 16h.01",
  msg:"M4 5h16v11H8l-4 4zM8 10h8",crew:"M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6M21 20a6 6 0 0 0-4-5.7",usd:"M12 3v18M16 7H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H8",hold:"M7 11V7a5 5 0 0 1 10 0v4M5 11h14v10H5z",fu:"M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z"};
const TIP={
 moves:"Combination of estimated and completed revenue of all booked moves for the month based on Service Date (does not include taxes or tips).",
 jobs:"Active Jobs for today, including multi-day jobs.",
 nb:"Number of unbooked moves (and total estimated revenue) for the month based on Service Date (does not include taxes).",
 avg:"Average estimated and actual revenue of all open, booked, or completed moves for the month based on Service Date (does not include taxes or tips).",
 lead:"The number of leads created or received.",quote:"The number of initial quotes sent to customers.",booked:"The number of opportunities booked.",cancel:"The number of opportunities cancelled.",
 unassigned:"Active leads and opportunities that are not assigned to anyone.",new_leads:"Leads that have not had any activity.",
 accepted:"Opportunities that have been accepted by the customer but not yet booked.",
 stale:"Unbooked opportunities without an upcoming estimate or follow-up and with no communication in the last two days.",
 tickets:"Tickets that are not completed.",inventory:"Inventory submissions from customers that have not been reviewed.",
 rev:"Total of invoiced jobs plus revenue from forfeited deposits. Taxes and tips are not included.",
 leaders:"Top sales people for moves booked this month ordered by actual / potential revenue (does not include taxes or tips).",
 cust_unconf:"Booked moves today and tomorrow where the customer hasn't replied to the confirmation text and nobody marked the move confirmed.",
 no_crew:"Booked moves in the next 7 days with no crew on the job or on the dispatch board.",
 crew_unconf:"Crew members texted about today's or tomorrow's jobs who haven't confirmed.",
 balance:"Moves in the last 60 days where payments are less than the job total.",
 no_deposit:"Booked moves in the next 14 days with no payment recorded yet.",
 followups:"Follow-ups that were due before today and aren't done.",
 holds:"Dispatch holds that run out within a day and haven't been released or booked.",
 conf:"Customer confirmation texts for today's and tomorrow's moves. Green: replied or confirmed. Amber: delivered, no reply yet. Blue: sent. Red: failed. Gray: no text yet.",
 sources:"Top referrers for moves booked this month ordered by actual / potential revenue (does not include taxes or tips)."};
const q=t=>`<span class="hm-q" tabindex="0" data-tip="${e(TIP[t])}">?</span>`;
/* the same help marks for the Sales dashboard */
window.hmQ=(t,own)=>own?`<span class="hm-q" tabindex="0" data-tip="${e(own)}">?</span>`:TIP[t]?q(t):"";

/* ---------- styles ---------- */
const css=document.createElement("style");css.textContent=`
.hm-q{display:inline-flex;align-items:center;justify-content:center;width:13px;height:13px;border:1px solid var(--muted);border-radius:50%;font-size:9px;font-weight:700;color:var(--muted);margin-left:5px;cursor:help;position:relative;vertical-align:middle;line-height:1}
.hm-q:hover::after,.hm-q:focus::after{content:attr(data-tip);position:absolute;bottom:calc(100% + 8px);left:50%;transform:translateX(-50%);width:240px;background:#222;color:#fff;font-size:12px;font-weight:400;line-height:1.4;padding:7px 9px;border-radius:4px;z-index:60;text-align:center;white-space:normal;box-shadow:0 4px 14px rgba(0,0,0,.25)}
.hm-q:hover::before,.hm-q:focus::before{content:"";position:absolute;bottom:calc(100% + 3px);left:50%;transform:translateX(-50%);border:5px solid transparent;border-top-color:#222;z-index:61}
/* the tip opens downward inside the cards, which cut off everything above their top edge */
.hm .smcard{overflow:visible!important}.hm .smh .hm-q:is(:hover,:focus)::after{bottom:auto;top:calc(100% + 8px)}.hm .smh .hm-q:is(:hover,:focus)::before{bottom:auto;top:calc(100% - 2px);border-top-color:transparent;border-bottom-color:#222}.hm .smh .sp~.hm-q:is(:hover,:focus)::after{left:auto;right:-8px;transform:none}
#view .hm .smt .hm-q{width:16px;height:16px;font-size:11px}#view .hm .smrow2 .smh{height:50px;box-sizing:border-box;padding-top:0;padding-bottom:0;align-items:center}
@media(min-width:801px){#view .hm .smrow2{grid-template-columns:repeat(3,minmax(0,1fr))}#view .hm .smrow2>:first-child{grid-column:span 2}#view .hm .smrow2>.smcard{min-height:366px;box-sizing:border-box}#view .hm .smrow2 .smchart{height:306px}}
@media(max-width:700px){.hm .smog .smo-l{overflow-wrap:anywhere;min-width:0}.hm .smog .smo-l .hm-q{display:none}.hm .smog .smo-i{width:26px;height:26px}#view .hm .smog .smo b{font-size:20px;min-width:0;flex:none}.hm .smt:nth-child(-n+2){border-bottom:1px solid var(--line)}}
.hm .smt{cursor:pointer;position:relative}.hm .smt:hover{background:var(--panel2)}.hm .smt .hm-q{position:absolute;top:10px;right:12px}
.hm .smh{display:flex;align-items:center;gap:4px}.hm .smh .sp{flex:1}
.hm .smact td{cursor:default}.hm .smact td.hm-n{cursor:pointer;color:var(--text)}.hm .smact td.hm-n:hover{color:#2d6cc0;text-decoration:underline}
.hm .smact th:not(:first-child),.hm .smact td:not(:first-child){text-align:center}
.hm .smo{cursor:pointer}.hm .smo b{min-width:40px;text-align:right}.hm .smog{gap:2px 12px;padding:12px}.hm .smog .smo{gap:7px;min-width:0}.hm .smog .smo-i{width:22px;height:22px}.hm .smog .smo-i svg{width:13px;height:13px}.hm .smog .smo-l{font-size:11.5px;line-height:1.3;min-width:0}.hm .smog .smo-l small{font-size:9px}.hm .smog .smo b{font-size:21px;min-width:28px}
.hm .smb{cursor:pointer}.hm .smb:hover .smb-h span:first-child{text-decoration:underline}
.hm-brw{position:relative}.hm-brb{display:inline-flex;align-items:center;gap:6px;border:0;background:none;color:#2d6cc0;font-size:13px;cursor:pointer;padding:6px 4px}.hm-brb svg{width:16px;height:16px}
.hm-brm{position:absolute;right:0;top:32px;z-index:55;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);min-width:170px;padding:6px 0}
.hm-brm label{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;padding:7px 14px;font-size:13px;font-weight:400;cursor:pointer;margin:0;color:var(--text)}.hm-brm label:hover{background:var(--panel2)}.hm-brm input[type=checkbox]{width:16px!important;height:16px;margin:0!important;flex:none}
.hm-tg{display:inline-flex;margin-left:auto}.hm-tg button{border:1px solid #2d6cc0;background:var(--panel);color:#2d6cc0;font-size:11.5px;padding:3px 9px;cursor:pointer}.hm-tg button:first-child{border-radius:3px 0 0 3px}.hm-tg button:last-child{border-radius:0 3px 3px 0;border-left:0}.hm-tg button.on{background:#2d6cc0;color:#fff}
.hm .smchart{height:250px}.hm .smplot>div{cursor:pointer}.hm .smplot>div:hover i{background:#1d4f94}.hm .smplot i{width:9px}.hm .smplot.d30 i{width:60%;max-width:12px}.hm-grid{position:absolute;left:0;right:0;border-top:1px solid var(--line);pointer-events:none}
.hm-note{font-size:11.5px;color:var(--muted);margin:-6px 0 10px}
.hm-dd-bg{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:95;display:flex;align-items:center;justify-content:center}
.hm-dd{background:var(--panel);border-radius:4px;width:90vw;height:95vh;box-shadow:0 20px 60px rgba(0,0,0,.35);display:flex;flex-direction:column;max-height:95vh}@media(max-width:700px){.hm-dd{width:100vw;height:100vh;max-height:100vh;border-radius:0}}
.hm-dd-h{display:flex;align-items:center;gap:10px;padding:16px 20px 12px}.hm-dd-h h2{margin:0;font-size:24px;font-weight:600;line-height:32px;flex:1}
.hm-dd-h button{border:1px solid var(--line);background:var(--panel);color:var(--text);width:30px;height:28px;border-radius:3px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}.hm-dd-h button svg{width:15px;height:15px}.hm-dd-h .hm-x{border:0;font-size:20px;width:auto}
.hm-dd-b{overflow:auto;flex:1;padding:0 20px}
.hm-dd table{width:100%;border-collapse:collapse}.hm-dd th{font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;text-align:left;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap;cursor:pointer;user-select:none;position:sticky;top:0;background:var(--panel)}
.hm-dd th i{font-style:normal;color:var(--muted);margin-left:4px;font-size:9px}.hm-dd th.r,.hm-dd td.r{text-align:right}
.hm-dd td{font-size:13px;padding:10px;border-bottom:1px solid var(--line);white-space:nowrap}.hm-dd tr:hover td{background:var(--panel2)}
.hm-dd a.hm-lk{color:#2d6cc0;cursor:pointer;text-decoration:none}.hm-dd a.hm-lk:hover{text-decoration:underline}.hm-dd a.hm-lk svg{width:12px;height:12px;margin-left:4px;vertical-align:-1px}
.hm-dd-f{display:flex;align-items:center;justify-content:space-between;padding:12px 20px;border-top:1px solid var(--line);font-size:12.5px}
.hm-pg{display:flex;gap:2px}.hm-pg button{border:1px solid var(--line);background:var(--panel);color:#2d6cc0;min-width:30px;height:28px;font-size:12px;cursor:pointer;padding:0 8px}.hm-pg button.on{background:#2d6cc0;color:#fff;border-color:#2d6cc0}.hm-pg button:disabled{color:var(--muted);cursor:default}
.hm-empty{padding:26px 10px;text-align:center;color:var(--muted);font-size:13px}
.hm-flagm{position:absolute;top:36px;right:0;z-index:60;background:var(--panel);border:1px solid var(--line);border-radius:4px;box-shadow:var(--shadow);min-width:210px;padding:6px 0}.hm-flagm a{display:flex;gap:8px;align-items:center;padding:7px 14px;font-size:13px;color:#2d6cc0;text-decoration:none}.hm-flagm a:hover{background:var(--panel2)}.hm-flagm svg{width:15px;height:15px;color:var(--bad)}
.xib b.hm-badge{background:#e0413a}
.hm .hm-na{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px 18px}@media(max-width:900px){.hm .hm-na{grid-template-columns:repeat(2,minmax(0,1fr))}}
.hm .hm-na .smo b.z{color:var(--muted);font-weight:500}.hm .hm-na .smo b.hot{color:#e0413a}
.hm-cs{display:inline-block;padding:2px 9px;border-radius:10px;font-size:11.5px;font-weight:600;color:#fff}
.hm-cs.confirmed,.hm-cs.replied{background:#2e9e57}.hm-cs.delivered{background:#d99a1e}.hm-cs.sent{background:#2d6cc0}.hm-cs.failed{background:#e0413a}.hm-cs.not_sent{background:#8a8f98}
.hm-cbtn{border:1px solid #2e9e57;background:none;color:#2e9e57;border-radius:3px;font-size:12px;padding:3px 8px;cursor:pointer}.hm-cbtn.un{border-color:var(--line);color:var(--muted)}
.hm-leg{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--muted);padding:0 0 10px}.hm-leg span{display:inline-flex;align-items:center;gap:5px}
.hm-rep{max-width:260px;overflow:hidden;text-overflow:ellipsis;display:inline-block;vertical-align:bottom}
`;document.head.appendChild(css);

/* ---------- data ---------- */
async function load(){
  try{H.d=await restCall("crm_home_sm",{p:{action:"sum",branches:H.br.length===BRANCHES.length?[]:H.br}},true);H.fb=false;H.err="";H.at=new Date()}
  /* the older counting only when the database function is missing; any other trouble keeps the last numbers and says so */
  catch(err){const m=String(err&&err.message||err);if(/could not find the function/i.test(m)){H.fb=true;H.d=await fallback()}else{if(!H.d)throw err;H.err=m}}
  return H.d;
}
async function fallback(){
  const t=new Date((BOOT&&BOOT.today||new Date().toISOString().slice(0,10))+"T12:00:00"),y=t.getFullYear(),m=t.getMonth(),iso=d=>d.toISOString().slice(0,10);
  const d=await api("home_dash",{from:iso(new Date(y,m,1)),to:iso(new Date(y,m+1,0))}),a3=d.act3||{},o2=d.open2||{};
  return {today:BOOT.today,moves:d.moves||{n:0,amt:0},jobs_today:d.jobs_today||0,not_booked:d.not_booked||{n:0,amt:0},
    act:{lead:a3.leads||[0,0,0],quote:a3.quotes||[0,0,0],booked:a3.booked||[0,0,0],cancel:a3.cancel||[0,0,0]},
    open:{unassigned:o2.unassigned,new_leads:o2.new_leads,accepted:o2.accepted,stale:o2.stale,tickets:o2.tickets,inventory:null},
    leaders:(d.leaders||[]).filter(x=>x.booked).map(x=>({name:x.rep,n:x.booked,amt:x.amt})),
    sources:(d.sources||[]).filter(x=>x.booked).map(x=>({name:x.source,n:x.booked,amt:x.amt})),
    rev12:(d.revenue_months||[]).map(x=>({ym:x.m,amt:x.amt})),rev30:null};
}
async function list(key,extra){
  if(key==="conf")return confRows();
  if(key.startsWith("na_")){if(!H.na)H.na=await restCall("crm_needs_attention",{p:{}},true);
    if(key==="na_cust_unconf"){const ids=new Set((H.na.cust_unconf||[]).map(x=>x.id));return (await confRows()).filter(x=>ids.has(x.id))}
    return (H.na[key.slice(3)]||[]).map(x=>Object.assign({},x,{at:x.at||x.due||x.until}))}
  const p=Object.assign({action:"list",key,branches:H.br.length===BRANCHES.length?[]:H.br},extra||{});
  if(!H.fb)return (await restCall("crm_home_sm",{p},true)).rows||[];
  const view={unassigned:"unassigned",new_leads:"new",accepted:"accepted",stale:"stale",lead:"leads",quote:"sent",booked:"booked",cancel:"all",moves:"booked",not_booked:"open",avg:"active",leader:"booked",source:"booked"}[key];
  if(!view) return null;
  const r=await api("opps",{view,limit:200});
  return (r.rows||[]).map(o=>({q:o.quote_number,id:o.id,status:o.status,cust:o.customer_name,svc:o.service_type,sd:o.service_date,amt:o.est_total,src:o.source,sp:o.sales_rep,created:o.created_at,at:o.sent_at||o.booked_at||o.updated_at}));
}

/* ---------- page ---------- */
const brLabel=()=>H.br.length===BRANCHES.length||!H.br.length?"All":H.br.join(", ");
function brMenu(){return `<span class="hm-brw"><button class="hm-brb" data-act="hmbr">${svg(ICO.bld)}<span class="hm-brl">Branch:</span> ${e(brLabel())} <svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg></button><div class="hm-brm" id="hm_brm" hidden>
  <label><input type="checkbox" data-act="hmbrc" data-b="*" ${H.br.length===BRANCHES.length?"checked":""}> All</label>
  ${BRANCHES.map(b=>`<label><input type="checkbox" data-act="hmbrc" data-b="${e(b)}" ${H.br.includes(b)?"checked":""}> ${e(b)}</label>`).join("")}</div></span>`}

VIEWS.home=async()=>{
  try{await reboot()}catch(_){}
  const v=$("#view");v.innerHTML=ph("Home","Dashboard",brMenu())+'<p class="mut" style="padding:20px">Loading…</p>';
  let d;try{d=await load()}catch(err){v.innerHTML=ph("Home","Dashboard",brMenu())+`<p class="mut" style="padding:20px">The dashboard couldn't load: ${e(err.message||err)} <a href="#home" data-act="hmagain">Try again</a></p>`;return}
  if(location.hash.replace("#","").split("/")[0]!=="home"&&location.hash) return;
  H.na=null;render(d);
};
async function loadNA(){
  const box=document.getElementById("hm_na");if(!box)return;
  try{H.na=await restCall("crm_needs_attention",{p:{}},true)}catch(err){box.innerHTML=`<p class="mut">Couldn't load: ${e(err.message||err)}</p>`;return}
  drawNA();
}
function drawNA(){
  const box=document.getElementById("hm_na");if(!box||!H.na)return;const n=k=>(H.na[k]||[]).length;
  const it=(icon,l,k,cnt)=>`<div class="smo" data-act="hmdd" data-k="na_${k}"><span class="smo-i">${svg(icon)}</span><span class="smo-l">${l}${q(k)}</span><b class="${cnt?"hot":"z"}">${cnt}</b></div>`;
  const conf=H.na.conf_count;
  box.innerHTML=it(ICO.msg,"Customers Not Confirmed <small>(today, tomorrow)</small>","cust_unconf",n("cust_unconf"))+
   it(ICO.crew,"No Crew Assigned <small>(7 days)</small>","no_crew",n("no_crew"))+
   it(ICO.crew,"Crew Not Confirmed","crew_unconf",n("crew_unconf"))+
   it(ICO.hold,"Holds Running Out","holds",n("holds"))+
   it(ICO.usd,"Balance Due <small>(60 days)</small>","balance",n("balance"))+
   it(ICO.usd,"Booked, No Deposit <small>(14 days)</small>","no_deposit",n("no_deposit"))+
   it(ICO.fu,"Overdue Follow-ups","followups",n("followups"))+
   `<div class="smo" data-act="hmdd" data-k="conf"><span class="smo-i">${svg(ICO.check)}</span><span class="smo-l">Confirmation Texts${q("conf")}</span><b class="z">View</b></div>`;
}
async function confRows(){
  const t=(H.na&&H.na.today)||BOOT.today,d=new Date(t+"T12:00:00");d.setDate(d.getDate()+1);
  const r=await restCall("crm_confirm_status",{p:{from:t,to:d.toISOString().slice(0,10)}},true);
  return (r||[]).map(x=>({id:x.id,q:x.quote_number,cust:x.customer_name,sd:x.service_date,sp:x.sales_rep,state:x.status,
    at:x.reply_at||x.delivered_at||x.sent_at,reply:x.reply||"",manual:x.manual}));
}
function render(d){
  const o=d.open||{},a=d.act||{},mv=d.moves||{n:0,amt:0},nb=d.not_booked||{n:0,amt:0};
  const avg=(mv.n+nb.n)?(Number(mv.amt)+Number(nb.amt))/(mv.n+nb.n):0;
  const tile=(c,icon,l,sub,val,k,tip)=>`<div class="smt smt-${c}" data-act="hmdd" data-k="${k}">${q(tip)}<span class="smt-i">${svg(icon)}</span><div><div class="smt-l">${l} <small>${sub}</small></div><div class="smt-v">${val}</div></div></div>`;
  const arow=(l,k)=>{const x=a[k]||[0,0,0];return `<tr><td>${l}${q(k)}</td>${["day","week","month"].map((p,i)=>`<td class="hm-n" data-act="hmdd" data-k="${k}" data-per="${p}">${x[i]??0}</td>`).join("")}</tr>`};
  const oi=(icon,l,k)=>`<div class="smo" data-act="hmdd" data-k="${k}"><span class="smo-i">${svg(icon)}</span><span class="smo-l">${l}${q(k)}</span><b>${o[k]==null?"–":o[k]}</b></div>`;
  const byAmt=L=>(L||[]).slice().sort((x,y)=>Number(y.amt||0)-Number(x.amt||0));
  const ld=byAmt(d.leaders),tot=ld.reduce((s,x)=>s+Number(x.amt||0),0)||1,src=byAmt(d.sources),stot=src.reduce((s,x)=>s+Number(x.amt||0),0)||1;
  const bar=(name,n,amt,w,k)=>`<div class="smb" data-act="hmdd" data-k="${k}" data-name="${e(name)}"><div class="smb-h"><span>${e(name)}</span><span>${n} move${n==1?"":"s"} / ${money0(amt)}</span></div><div class="smb-t"><i style="width:${Math.max(1,Math.round(w*100))}%"></i></div></div>`;
  $("#view").innerHTML=`<div class="hm">`+ph("Home","Dashboard",brMenu())+
  (H.fb?`<p class="hm-note">These numbers use the CRM's older counting. Smart Moving's exact counting turns on once the new dashboard database function is added.</p>`:"")+(H.err?`<p class="hm-note">The numbers could not be refreshed. These are from ${fdt(H.at)}. <a href="#home" data-act="hmagain">Try again</a></p>`:"")+(window.crmLeadAlert?window.crmLeadAlert():"")+
  `<div class="smtiles">
    ${tile("g",ICO.check,"Moves","This month",mv.n+" / "+money0(mv.amt),"moves","moves")}
    ${tile("t",ICO.list,"Jobs","Today",d.jobs_today??0,"jobs_today","jobs")}
    ${tile("p",ICO.nb,"Moves Not Booked","This month",nb.n+" / "+money0(nb.amt),"not_booked","nb")}
    ${tile("b",ICO.avg,"Avg. Move Value","This month",money0(avg),"avg","avg")}
  </div>
  <div class="smrow">
   <div class="smcard"><div class="smh">Activity</div><table class="smact"><thead><tr><th></th><th>Today</th><th>Week</th><th>Month</th></tr></thead><tbody>${arow("Leads","lead")}${arow("Quotes Sent","quote")}${arow("Booked","booked")}${arow("Cancellations","cancel")}</tbody></table></div>
   <div class="smcard"><div class="smh">Open Items</div><div class="smog">
     ${oi(ICO.ua,"Unassigned Leads","unassigned")}${oi(ICO.nl,"New Leads","new_leads")}
     ${oi(ICO.acc,"Accepted <small>(not booked)</small>","accepted")}${oi(ICO.stale,"Stale Opportunities","stale")}
     ${oi(ICO.tk,"Customer Service Tickets","tickets")}${oi(ICO.inv,"Inventory Submissions","inventory")}
   </div></div>
   <div class="smcard"><div class="smh">Sales Leaders <small>This month</small><span class="sp"></span>${q("leaders")}</div><div class="smbars">${ld.map(x=>bar(x.name,x.n,x.amt,Number(x.amt||0)/tot,"leader")).join("")||'<p class="mut">No moves booked this month.</p>'}</div></div>
  </div>
  <div class="smrow smrow2">
   <div class="smcard"><div class="smh">Job Revenue${q("rev")}<span class="hm-tg"><button class="${H.rev==="12"?"on":""}" data-act="hmrev" data-r="12">12 Months</button><button class="${H.rev==="30"?"on":""}" data-act="hmrev" data-r="30">30 Days</button></span></div>${chart(d)}</div>
   <div class="smcard"><div class="smh">Top Referral Sources <small>This month</small><span class="sp"></span>${q("sources")}</div><div class="smbars">${src.map(x=>bar(x.name,x.n,x.amt,Number(x.amt||0)/stot,"source")).join("")||'<p class="mut">No moves booked this month.</p>'}</div></div>
  </div>
  <div class="smcard" style="margin-top:16px"><div class="smh">Needs Attention</div><div class="hm-na smog" id="hm_na"><p class="mut">Loading…</p></div></div>
  </div>`;
  if(H.na)drawNA();else loadNA();
}
function chart(d){
  const d30=H.rev==="30"&&d.rev30,rows=d30?d.rev30.map(x=>({k:x.d,amt:Number(x.amt||0),l:fd(x.d).replace(/\/\d{4}$/,"")})):(d.rev12||[]).map(x=>({k:x.ym,amt:Number(x.amt||0),l:new Date(x.ym+"-15T12:00:00").toLocaleDateString("en-US",{month:"long"})}));
  const mx=Math.max(1,...rows.map(x=>x.amt)),step=mx<=5000?1000:mx<=10000?2000:mx<=50000?10000:20000,ymax=Math.max(step,Math.ceil(mx/step)*step),n=Math.round(ymax/step);
  const ticks=[...Array(n+1)].map((_,i)=>ymax-i*step);
  return `<div class="smchart"><div class="smy">${ticks.map(v=>`<span>$${v.toLocaleString()}</span>`).join("")}</div><div class="smplot ${d30?"d30":""}">
  ${rows.map((x,i)=>`<div title="${e(x.l)}: ${money0(x.amt)}" data-act="hmdd" data-k="${d30?"rev_day":"rev_month"}" data-v="${e(x.k)}"><i style="height:${x.amt?Math.max(1,x.amt/ymax*100):0}%"></i><span>${d30?(i%3===0?e(x.l):""):e(x.l)}</span></div>`).join("")}</div></div>`;
}

/* ---------- drill-down pop-ups ---------- */
const C={quote:["Quote #","q","quote"],cust:["Customer Name","cust","cust"],status:["Status","status","status"],sd:["Service Date","sd","date"],svc:["Service Type","svc","text"],
  cr:["Committed Revenue","amt","money"],crl:["Committed Revenue (Less Taxes and Tips)","amt","money"],er:["Estimated Revenue","amt","money"],erl:["Estimated Revenue (Less Taxes)","amt","money"],
  jobs:["# of Jobs","jobs","int"],br:["Branch Name","br","text"],br2:["Branch","br","text"],ot:["Opportunity Type","otype","otype"],src:["Referral Source","src","text"],agec:["Age","created","age"],sp:["Sales Person","sp","text"]};
const CSN={confirmed:"Confirmed",replied:"Replied",delivered:"Delivered, No Reply",sent:"Sent",failed:"Failed",not_sent:"Not Sent"};
const per={day:"Today",week:"This Week",month:"This Month"};
function spec(k,el){
  const P=el.dataset.per||"month",nm=el.dataset.name||"",v=el.dataset.v||"";
  switch(k){
    case"moves":return{t:"Moves This Month",c:[C.quote,C.status,C.cust,C.sd,C.jobs,C.br,C.cr,C.crl]};
    case"jobs_today":return{t:"Jobs Today",c:[["Job #","jn","job"],C.cust,C.status,C.svc,["Job Date","d","date"],["End Date","d2","date"]]};
    case"not_booked":return{t:"Moves Not Booked This Month",c:[C.quote,C.cust,C.status,C.sd,C.jobs,C.er,C.erl]};
    case"avg":return{t:"Average Move Value This Month",c:[C.quote,C.cust,C.status,C.sd,C.cr,C.crl]};
    case"lead":return{t:"Leads "+per[P],x:{per:P},c:[C.quote,C.cust,C.status,C.svc,C.sd,C.cr,C.crl]};
    case"quote":return{t:"Quotes Sent "+per[P],x:{per:P},c:[C.quote,C.cust,C.status,C.svc,C.sd,["Sent at","at","dt"]]};
    case"booked":return{t:"Booked "+per[P],x:{per:P},c:[C.quote,C.cust,C.status,C.svc,C.sd,["Booked at","at","dt"]]};
    case"cancel":return{t:"Cancellations "+per[P],x:{per:P},c:[C.quote,C.cust,C.status,C.svc,C.sd,["Cancelled At","at","dt"]]};
    case"unassigned":return{t:"Unassigned Leads",c:[C.quote,C.cust,C.status,C.sd,C.br2,C.ot,C.src,C.agec]};
    case"new_leads":return{t:"New Leads",c:[C.quote,C.cust,C.sp,C.sd,C.br2,C.ot,C.src,C.agec]};
    case"accepted":return{t:"Accepted (Not Booked)",c:[C.quote,C.cust,C.status,C.svc,C.sd,["Accepted at","at","dt"]]};
    case"stale":return{t:"Stale Opportunities",c:[C.quote,C.cust,C.status,C.svc,C.sd,["Last Communication","at","dt"]]};
    case"tickets":return{t:"Open Customer Service Tickets",c:[["Job #","jn","job"],C.status,["Ticket Name","name","ticket"],["Customer","cust","cust"],["Type","type","text"],["Created","created","dt"],["Priority","priority","text"],["Assigned","assigned","text"],["Last Activity","last","dt"],["Follow-Up","fu","dt"],["Time","created","age"]]};
    case"inventory":return{t:"Inventory Submissions",c:[C.quote,C.cust,C.status,C.svc,C.sd,["Inventory Submission Date","at","dt"]]};
    case"leader":return{t:"Opportunities - "+nm.trim(),x:{name:nm},c:[C.quote,C.cust,C.status,C.svc,C.sd,C.cr,C.crl]};
    case"source":return{t:"Opportunities - "+nm,x:{name:nm},c:[C.quote,C.cust,C.status,C.svc,C.sd,C.cr,C.crl,["Booked at","at","dt"]]};
    case"conf":return{t:"Customer Confirmation Texts - Today and Tomorrow",leg:1,c:[C.quote,C.cust,C.sd,C.sp,["Status","state","cstate"],["Last Text","at","dt"],["Reply","reply","reply"],["","id","cact"]]};
    case"na_cust_unconf":return{t:"Customers Not Confirmed",leg:1,c:[C.quote,C.cust,C.sd,C.sp,["Status","state","cstate"],["Last Text","at","dt"],["","id","cact"]]};
    case"na_no_crew":return{t:"Booked Moves With No Crew (Next 7 Days)",c:[C.quote,C.cust,C.sd,C.svc,C.sp]};
    case"na_crew_unconf":return{t:"Crew Not Confirmed",c:[["Crew Member","name","text"],["Job Day","day","date"],["Texted","at","dt"]]};
    case"na_balance":return{t:"Balance Due (Last 60 Days)",c:[C.quote,C.cust,C.sd,C.sp,["Balance","amt","money"]]};
    case"na_no_deposit":return{t:"Booked With No Deposit (Next 14 Days)",c:[C.quote,C.cust,C.sd,C.sp,["Estimate","amt","money"]]};
    case"na_followups":return{t:"Overdue Follow-ups",c:[C.quote,C.cust,C.sp,["Follow-up","title","text"],["Due","due","dt"]]};
    case"na_holds":return{t:"Dispatch Holds Running Out",c:[C.quote,C.cust,["Day","sd","date"],["Hold Until","until","dt"],["Held By","by","text"]]};
    case"rev_month":return{t:"Jobs - "+new Date(v+"-15T12:00:00").toLocaleDateString("en-US",{month:"long",year:"numeric"}),x:{ym:v},c:[["Job #","jn","job"],C.cust,C.status,C.svc,["Job Date","d","date"],["Cancellation Date","cd","date"],["Amount","amt","money"]]};
    case"rev_day":return{t:"Jobs - "+fd(v),x:{d:v},c:[["Job #","jn","job"],C.cust,C.status,C.svc,["Job Date","d","date"],["Cancellation Date","cd","date"],["Amount","amt","money"]]};
  }
  return null;
}
function cell(c,r){
  const v=r[c[1]];
  switch(c[2]){
    case"quote":return r.q?`<a class="hm-lk" data-act="hmopen" data-id="${e(r.id||"")}" data-q="${e(r.q)}">${e(r.q)}${svg(ICO.ext)}</a>`:"";
    case"job":return v||r.q?`<a class="hm-lk" data-act="hmopen" data-id="${e(r.id||"")}" data-q="${e(r.q||"")}">${e(v||r.q)}${svg(ICO.ext)}</a>`:"";
    case"cust":return v?`<a class="hm-lk" data-act="hmopen" data-id="${e(r.id||"")}" data-q="${e(r.q||"")}">${e(v)}${svg(ICO.ext)}</a>`:"";
    case"ticket":return `<a class="hm-lk" href="#service">${e(v||"")}</a>`;
    case"status":return e(stName(v));
    case"cstate":return `<span class="hm-cs ${e(v)}">${e(CSN[v]||v)}</span>`;
    case"reply":return v?`<span class="hm-rep" title="${e(v)}">${e(v)}</span>`:"";
    case"cact":return r.state==="confirmed"?`<button class="hm-cbtn un" data-act="hmconf" data-id="${e(v)}" data-on="0">Undo</button>`:`<button class="hm-cbtn" data-act="hmconf" data-id="${e(v)}" data-on="1">Mark Confirmed</button>`;
    case"date":return e(fd(v));case"dt":return e(fdt(v));case"age":return e(age(v));
    case"money":return e(m2(v));case"int":return e(v??"");case"otype":return e(OTYPE[v]??(v??""));
    default:return e(v??"");
  }
}
const sval=(c,r)=>{const v=r[c[1]];if(c[2]==="money"||c[2]==="int")return Number(v||0);if(c[2]==="quote")return Number(r.q||0);if(c[2]==="status")return stName(v);if(c[2]==="cstate")return ["confirmed","replied","delivered","sent","failed","not_sent"].indexOf(v);if(c[2]==="cact")return "";if(["date","dt","age"].includes(c[2]))return v?String(v):"";return String(v??"").toLowerCase()};
function drawDD(){
  const D=H.dd;if(!D)return;let rows=D.rows.slice();
  if(D.sort!=null){const c=D.c[D.sort];rows.sort((x,y)=>{const a=sval(c,x),b=sval(c,y);return (a<b?-1:a>b?1:0)*D.dir})}
  const tot=rows.length,pages=Math.max(1,Math.ceil(tot/50));D.page=Math.min(D.page,pages);const pg=rows.slice((D.page-1)*50,D.page*50);
  const num=["money","int"];
  const pbtn=[];if(pages>1){const add=(p)=>pbtn.push(`<button class="${p===D.page?"on":""}" data-act="hmpg" data-p="${p}">${p}</button>`);for(let p=1;p<=pages;p++){if(p===1||p===pages||Math.abs(p-D.page)<=2)add(p);else if(pbtn[pbtn.length-1]!=="…"&&!pbtn[pbtn.length-1].startsWith("<span"))pbtn.push('<span style="padding:0 6px">…</span>')}}
  const body=D.loading?'<div class="hm-empty">Loading…</div>':D.err?`<div class="hm-empty">${e(D.err)}</div>`:!tot?'<div class="hm-empty">No results match your current filters. Please adjust and try again.</div>':
   `<table><thead><tr>${D.c.map((c,i)=>`<th class="${num.includes(c[2])?"r":""}" data-act="hmsort" data-i="${i}">${e(c[0])}<i>${D.sort===i?(D.dir>0?"▲":"▼"):"⇅"}</i></th>`).join("")}</tr></thead><tbody>${pg.map(r=>`<tr>${D.c.map(c=>`<td class="${num.includes(c[2])?"r":""}">${cell(c,r)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  const from=tot?(D.page-1)*50+1:0,to=Math.min(tot,D.page*50);
  let w=document.getElementById("hm_dd");if(!w){w=document.createElement("div");w.id="hm_dd";w.className="hm-dd-bg";document.body.appendChild(w)}
  w.innerHTML=`<div class="hm-dd" role="dialog" aria-modal="true"><div class="hm-dd-h"><h2>${e(D.t)}</h2><button title="Download" data-act="hmcsv">${svg(ICO.dl)}</button><button class="hm-x" title="Close" data-act="hmclose">✕</button></div>
   <div class="hm-dd-b">${D.leg?`<div class="hm-leg">${Object.keys(CSN).map(k=>`<span><span class="hm-cs ${k}">${CSN[k]}</span></span>`).join("")}</div>`:""}${body}</div>
   <div class="hm-dd-f"><div class="hm-pg">${pages>1?`<button data-act="hmpg" data-p="${D.page-1}" ${D.page<=1?"disabled":""}>« Previous</button>${pbtn.join("")}<button data-act="hmpg" data-p="${D.page+1}" ${D.page>=pages?"disabled":""}>Next »</button>`:""}</div><div>${pages>1?`${from}–${to} of `:""}${tot} Total Results</div></div></div>`;
}
async function openDD(el){
  const k=el.dataset.k,s=spec(k,el);if(!s)return;
  H.dd={t:s.t,c:s.c,leg:s.leg,rows:[],page:1,sort:null,dir:1,loading:true,k,el};drawDD();
  try{const r=await list(k,s.x);if(!H.dd||H.dd.k!==k)return;if(r==null){H.dd.err="This list will show once the new dashboard database function is added.";H.dd.rows=[]}else H.dd.rows=r}
  catch(err){if(H.dd)H.dd.err=err.message||String(err)}
  if(H.dd){H.dd.loading=false;drawDD()}
}
function closeDD(){H.dd=null;const w=document.getElementById("hm_dd");if(w)w.remove()}
function csv(){
  const D=H.dd;if(!D||!D.rows.length)return;const q=s=>`"${String(s??"").replace(/"/g,'""')}"`;
  const txt=s=>{const t=document.createElement("div");t.innerHTML=s;return t.textContent};
  const lines=[D.c.map(c=>q(c[0])).join(",")].concat(D.rows.map(r=>D.c.map(c=>q(txt(cell(c,r)))).join(",")));
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/csv"}));a.download=D.t.replace(/[^\w -]+/g,"").trim()+".csv";document.body.appendChild(a);a.click();a.remove();
}
async function openJob(el){
  let id=el.dataset.id;const qn=el.dataset.q;
  if(!id&&qn){try{const r=await api("opps",{view:"all",q:qn,limit:20});const o=(r.rows||[]).find(x=>String(x.quote_number)===String(qn));id=o&&o.id}catch(_){}}
  if(!id)return toast("Job "+qn+" isn't in the CRM yet. It comes over with the next hourly copy.",true);
  closeDD();openOpp(id);
}

/* ---------- actions ---------- */
Object.assign(ACT,{
  hmdd:el=>openDD(el),hmclose:()=>closeDD(),hmcsv:()=>csv(),hmopen:el=>openJob(el),
  hmsort:el=>{const i=+el.dataset.i;if(H.dd.sort===i)H.dd.dir=-H.dd.dir;else{H.dd.sort=i;H.dd.dir=1}drawDD()},
  hmpg:el=>{H.dd.page=Math.max(1,+el.dataset.p);drawDD()},
  hmrev:el=>{H.rev=el.dataset.r;localStorage.setItem("hm_rev",H.rev);if(H.d)render(H.d)},
  hmbr:()=>{const m=$("#hm_brm");if(m)m.hidden=!m.hidden},
  hmbrc:el=>{const b=el.dataset.b;let s=new Set(H.br);if(b==="*")s=el.checked?new Set(BRANCHES):new Set();else{el.checked?s.add(b):s.delete(b)}
    H.br=BRANCHES.filter(x=>s.has(x));if(!H.br.length)H.br=[...BRANCHES];localStorage.setItem("hm_br",JSON.stringify(H.br));VIEWS.home()},
  hmconf:async el=>{const on=el.dataset.on==="1";
    if(on&&!confirm("Mark this move as confirmed with the customer? This only records it in the CRM. No text is sent."))return;
    el.disabled=true;try{await restCall("crm_confirm_status",{p:{action:"set",id:el.dataset.id,confirmed:on,how:"marked by "+((BOOT.me&&BOOT.me.name)||"staff")}},true);
      toast(on?"Marked confirmed":"Confirmation taken off");H.na=null;const D=H.dd;if(D){D.loading=true;drawDD();D.rows=await list(D.k,null);D.loading=false;drawDD()}loadNA()}
    catch(err){el.disabled=false;toast(err.message||String(err),true)}},
  hmagain:()=>VIEWS.home(),
  hmflag:()=>{const m=$("#hm_flagm");if(m)m.hidden=!m.hidden}
});
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"&&H.dd)closeDD()});
document.addEventListener("click",ev=>{
  const w=document.getElementById("hm_dd");if(w&&ev.target===w)closeDD();
  const m=document.getElementById("hm_brm");if(m&&!m.hidden&&!ev.target.closest(".hm-brw"))m.hidden=true;
  const f=document.getElementById("hm_flagm");if(f&&!f.hidden&&!ev.target.closest("#hm_flagw"))f.hidden=true;
},true);

/* ---------- top bar: SM's flag (overdue follow-ups) menu and bell (new leads) ---------- */
function topPatch(){
  const tb=document.getElementById("x_topbar");if(!tb||tb.dataset.hm)return;
  const flag=tb.querySelector('a[href="#sales"]');if(!flag)return;tb.dataset.hm="1";
  const od=((BOOT&&BOOT.tasks)||[]).filter(t=>t.due_at&&String(t.due_at).slice(0,10)<BOOT.today).length;
  const nl=(BOOT&&BOOT.counts&&BOOT.counts.lead)||0;
  const fw=document.createElement("span");fw.id="hm_flagw";fw.style.cssText="position:relative;display:inline-flex";
  fw.innerHTML=`<button class="xib" data-act="hmflag" title="${od} notification${od===1?"":"s"}">${svg(ICO.flag)}${od?`<b class="hm-badge">${od}</b>`:""}</button><div class="hm-flagm" id="hm_flagm" hidden><a href="#tasks">${svg(ICO.alert)}${od} Overdue Follow-up${od===1?"":"s"}</a></div>`;
  const bell=document.createElement("a");bell.className="xib";bell.href="#sales";bell.dataset.act="hmbell";bell.title=nl?nl+" new leads":"New leads";bell.innerHTML=svg(ICO.bell);
  flag.replaceWith(fw);fw.insertAdjacentElement("afterend",bell);
}
setInterval(topPatch,1600);

/* ---------- main navigation like Smart Moving ----------
   Left menu: Smart Moving's order (Home, Calendars, Tasks, Sales, Customers, Dispatch, Customer Service,
   Smart Reputation, Storage, Accounting, Insights, Settings) with Smart Moving's icons; CRM-only sections
   (Fleet & GPS, Crew App, Marketing) sit just above Settings. Top bar: Live / Dark / name / Password /
   Sign out move into the avatar menu, as in Smart Moving. Other modules build these; this only reorders,
   swaps icons and moves links. */
const SMNAV=["home","calendars","tasks","sales","customers","dispatch","service","reputation","storage","accounting","insights","fleet","crewapp","marketing","settings"];
const SMIC={home:"M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",calendars:"M4 6h16v14H4zM4 10h16M8 3v4M16 3v4",
  tasks:"M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",sales:"M4 20h16M7 17v-6M12 17V7M17 17v-9",
  customers:"M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20a6 6 0 0 1 12 0M17 11a3 3 0 1 0 0-6M21 20a6 6 0 0 0-4-5.7",
  dispatch:"M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  service:"M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2",
  reputation:"M4 10v4h3l7 5V5L7 10H4zM17.5 9.5l2.5-1.5M17.5 14.5l2.5 1.5M18 12h3",
  storage:"M3 21V9l9-5 9 5v12M7 21v-7h10v7M7 17.5h10",accounting:"M4 4h16v16H4zM4 9h16M4 14h16M10 4v16",
  insights:"M3 17l5-5 4 3 8-8M15 7h5v5M3 21h18"};
const railKey=el=>el.dataset.r||el.dataset.fold||"";
function navPatch(){
  const rail=document.getElementById("rail");
  if(rail){
    const kids=[...rail.children],keys=kids.map(railKey);
    const want=keys.slice().sort((a,b)=>{const i=SMNAV.indexOf(a),j=SMNAV.indexOf(b);return (i<0?SMNAV.length-1:i)-(j<0?SMNAV.length-1:j)});
    if(want.join()!==keys.join()){const byK={};kids.forEach(k=>byK[railKey(k)]=k);want.forEach(k=>rail.appendChild(byK[k]))}
    kids.forEach(k=>{const key=railKey(k),a=k.tagName==="A"?k:k.firstElementChild;if(!a)return;
      const lab=(a.textContent||"").trim();if(lab&&!a.title)a.title=lab;
      if(SMIC[key]&&a.dataset.smic!=="1"){const old=a.querySelector("svg");const n=document.createElement("span");n.innerHTML=svg(SMIC[key]);const nv=n.firstElementChild;
        if(old){nv.setAttribute("width",old.getAttribute("width")||"21");nv.setAttribute("height",old.getAttribute("height")||"21");old.replaceWith(nv)}else a.prepend(nv);a.dataset.smic="1"}});
  }
  const top=document.getElementById("top"),m=document.getElementById("x_acctmenu");
  if(top&&m&&!m.dataset.hm){m.dataset.hm="1";top.classList.add("hm-top");
    const so=m.querySelector('[data-act="signout"]');if(so)so.textContent="Log Out";
    const set=m.querySelector('a[href="#settings"]');
    const mk=(html)=>{const t=document.createElement("div");t.innerHTML=html;return t.firstElementChild};
    const acct=(typeof MODE!=="undefined"&&MODE==="rest")?mk('<a class="btn link" style="display:block;text-align:left" href="#myaccount">My Account</a>'):null;
    const dark=document.documentElement.getAttribute("data-ui")==="dark";
    const th=mk(`<button class="btn link" style="display:block;width:100%;text-align:left" data-act="theme" role="switch" aria-checked="${dark}">Dark Mode</button>`);
    const live=mk(`<div class="hm-live">${e((document.getElementById("mode")||{}).textContent||"Live")}</div>`);
    const first=set||so;if(acct)m.insertBefore(acct,first);m.insertBefore(th,so||null);m.appendChild(live);
  }
}
const navCss=document.createElement("style");navCss.textContent=`
@media(min-width:901px){#top.hm-top>#mode,#top.hm-top>#themebtn,#top.hm-top>.mut.sml{display:none!important}}
#x_acctmenu .hm-live{padding:6px 10px 2px;font-size:11px;color:var(--muted);border-top:1px solid var(--line);margin-top:4px}`;
document.head.appendChild(navCss);
setInterval(navPatch,1500);window.crmTopPatch=()=>{topPatch();navPatch()};setTimeout(navPatch,300);
document.addEventListener("click",ev=>{const t=ev.target.closest&&ev.target.closest('#x_acctmenu [data-act="theme"]');if(t)setTimeout(()=>{const d=document.documentElement.getAttribute("data-ui")==="dark";t.setAttribute("aria-checked",d)},50)});

/* re-render if the home page is already showing when this file loads */
if((location.hash||"#home").replace("#","").split("/")[0]==="home"&&document.getElementById("view")&&typeof BOOT!=="undefined"&&BOOT)setTimeout(()=>{try{VIEWS.home()}catch(_){}},50);
})();
