/* ============ Smart Reputation (owned by the "Insights" chat): Overview, Reviews, Affiliates, Leads, Scoreboard.
   Data: RPC crm_reputation('get', {from,to}) reads cust_reviews (Google, Yelp, BBB, Trustpilot copies), crm_opportunities, ins_jobs and the Affiliates copy. Read-only. ============ */
(()=>{
"use strict";
if(typeof NAV==="undefined"||typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
try{IC.star="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"}catch(_){}
if(!NAV.some(n=>n[0]==="reputation")){const i=NAV.findIndex(n=>n[0]==="insights");NAV.splice(i<0?NAV.length-1:i,0,["reputation","Smart Reputation","star"]);
  const r=document.getElementById("rail");if(r&&!r.querySelector('[data-r="reputation"]')){const a=document.createElement("a");a.href="#reputation";a.dataset.r="reputation";a.innerHTML=(typeof ic==="function"?ic("star"):"")+"<span>Smart Reputation</span>";const b=r.querySelector('[data-r="insights"]');r.insertBefore(a,b||null)}}
const RP={tab:"overview",by:"m",days:"90",br:"",form:false,only:"",d:null,from:"",to:"",plat:"",stars:"",rep:"",q:""};
async function rpc(p){
  if(MODE==="mcp"){const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query:"select public.crm_reputation('get', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r"},{cache:false});
    const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r}
  return await restCall("crm_reputation",{action:"get",p},true)}
const PL={google:"Google",yelp:"Yelp",bbb:"BBB",trustpilot:"Trustpilot",facebook:"Facebook"};
const stars=n=>{const k=Math.round(Number(n)||0);return `<span style="color:#e0a02e;letter-spacing:1px" title="${esc(n)} of 5">${"★".repeat(k)}<span style="opacity:.3">${"★".repeat(Math.max(0,5-k))}</span></span>`};
const fmtD=v=>{if(!v)return"";const[y,m,d]=String(v).slice(0,10).split("-").map(Number);return m+"/"+d+"/"+y};
const card=(l,v,s)=>`<div class="card rpk" style="padding:14px;min-width:150px;flex:1"><div class="mut sml">${l}</div><div style="font-size:24px;font-weight:700;margin-top:2px">${v}</div>${s?`<div class="mut sml">${s}</div>`:""}</div>`;
function head(){return ph("Smart Reputation",{overview:"Overview",reviews:"Reviews",affiliates:"Affiliates",leads:"Lead Providers",scoreboard:"Crew Scoreboard"}[RP.tab]||"Overview","")+subtabs("rptab",RP.tab,[["overview","Overview"],["reviews","Reviews"],["affiliates","Affiliates"],["leads","Leads"],["scoreboard","Scoreboard"]]).replace(/<\/div>$/,`<span class="tb-r keep"><button class="ac-lnk" data-act="rprefresh">Refresh</button></span></div>`)}
function range(){return `<div class="filters" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:10px 0"><label class="sml mut">From <input type="date" id="rp_from" value="${esc(RP.from||RP.d.from)}"></label><label class="sml mut">To <input type="date" id="rp_to" value="${esc(RP.to||RP.d.to)}"></label><button class="btn" data-act="rprange">Apply</button>`}
/* same cards and places as Smart Moving's Overview. Its map and its ad are not ours, so our "By site" table and the reviews waiting for a reply sit there. */
const box=(cls,t,sub,body,right)=>`<section class="rpo ${cls}"><header><div><h3>${t}</h3>${sub?`<p>${sub}</p>`:""}</div>${right||""}</header>${body}</section>`;
const COL=s=>s>=4?"#65c87a":s===3?"#e0a02e":"#e94b35";
/* months come as "Dec 2026", weeks as the date of their Monday */
const mDate=v=>{const s=String(v||""),m=/^(\d{4})-(\d{2})(?:-(\d{2}))?/.exec(s);const d=m?new Date(+m[1],m[2]-1,+(m[3]||1)):new Date("1 "+s);return isNaN(d)?null:d};
const mLab=x=>{const d=mDate(x.week||x.month);return !d?"":x.week?(d.getMonth()+1)+"/"+d.getDate():d.toLocaleDateString("en-US",{month:"short"})};
function monthBars(ms){const L=[...(ms||[])].sort((a,b)=>(mDate(a.week||a.month)||0)-(mDate(b.week||b.month)||0)).slice(-12),mx=Math.max(1,...L.map(m=>m.reviews));if(!L.some(m=>m.reviews))return `<p class="rpo-e">No review data in this period</p>`;
  return `<div class="rpo-m">${L.map(m=>`<div title="${m.week?"Week of "+fmtD(m.week):esc(m.month)}: ${m.reviews} reviews, average ${m.avg??"–"}, ${m.five} with 5 stars, ${m.low} with 1 or 2"><b>${m.reviews}</b><i style="height:${Math.round(m.reviews/mx*210)}px"></i><span>${mLab(m)}</span></div>`).join("")}</div>`}
function overview(d){const all=d.platforms.reduce((a,p)=>a+p.reviews,0),sum=d.platforms.reduce((a,p)=>a+p.reviews*Number(p.avg||0),0),un=d.platforms.reduce((a,p)=>a+p.unanswered,0),l30=d.platforms.reduce((a,p)=>a+p.last30,0);
  const st=d.stars||{},mx=Math.max(1,...[1,2,3,4,5].map(s=>st[s]||0)),S=((d.boards?d.boards["30"]:d.scoreboard)||[]).filter(s=>!s.former).slice(0,6),L=d.leads||[],won=L.filter(l=>["booked","completed","closed"].includes(l.status));
  return `<div class="rpo-g">
   <div class="rpo-c">${box("k","Internal Average Rating","",`<div class="rpo-v">${all?(sum/all).toFixed(2):"--"} ${all?stars(sum/all):""}</div><p>${all} reviews, ${l30} in the last 30 days</p>`)}
    ${box("","Rating Distribution","All reviews",[5,4,3,2,1].map(s=>`<div class="rpo-b"><span>${s}</span><div><i style="width:${Math.round((st[s]||0)/mx*100)}%;background:${COL(s)}"></i></div><span>${st[s]||0}</span></div>`).join(""))}</div>
   ${box("","Total reviews over time","",monthBars(RP.by==="w"?d.weeks:d.months),`<span class="rpo-sw">${[["w","Week"],["m","Month"]].map(x=>`<button data-act="rpby" data-t="${x[0]}" class="${RP.by===x[0]?"on":""}">${x[1]}</button>`).join("")}</span>`)}
   ${box("","By Site","",`<table><thead><tr><th>Site</th><th class="r">Reviews</th><th class="r">Average</th><th class="r">Last 30 Days</th><th class="r">No Reply</th></tr></thead><tbody>${d.platforms.map(p=>`<tr class="row" data-act="rpgo" data-t="reviews" data-p="${esc(p.platform)}" title="Newest review ${fmtD(p.newest)}"><td>${esc(PL[p.platform]||p.platform)}</td><td class="r">${p.reviews}</td><td class="r">${p.avg??"–"}</td><td class="r">${p.last30}</td><td class="r">${p.unanswered}</td></tr>`).join("")}</tbody></table>`)}
  </div><div class="rpo-g2">
   ${box("","Crew Scoreboard","Last 30 Days",S.length?`<table><tbody>${S.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.crew)}</td><td class="r">${s.avg_public??"–"} ★</td><td class="r">${s.public_reviews}</td></tr>`).join("")}</tbody></table>`:`<p class="rpo-e">No crew reviews yet</p>`,`<a href="#" data-act="rptab" data-t="scoreboard">View All</a>`)}
   ${box("","Affiliates",`${fmtD(d.from)} to ${fmtD(d.to)}`,`<div class="rpo-s"><div><b>${L.length}</b><span>Affiliate leads</span></div><div><b>${money(won.reduce((a,l)=>a+Number(l.amount||0),0))}</b><span>Total revenue</span></div></div>`,`<a href="#" data-act="rptab" data-t="leads">View All</a>`)}
   ${box("","Waiting For A Reply","All sites",`<div class="rpo-v">${un}</div><p>${un?"reviews with no answer from us yet":"Every review is answered"}</p>`,un?`<a href="#" data-act="rpgo" data-t="reviews" data-f="un">View All</a>`:"")}
  </div>`}
const ppl=p=>{if(!p)return"";const a=[["Sold by",p.salesperson],["Foreman",p.foreman],["Driver",p.driver],["Crew",p.crew],["Coordinator",p.coordinator],["Spoke with",p.spoke_with],["Location",p.location],["Manager",p.manager]].filter(x=>x[1]);
  return a.length||p.claims?`<div class="mut sml" style="margin-top:6px">${a.map(x=>`<b>${x[0]}:</b> ${esc(x[1])}`).join(" · ")}${p.claims?` · <span style="color:#d9463c">${p.claims} claim${p.claims>1?"s":""}${p.claims_paid?" ("+money(p.claims_paid)+" paid)":""}</span>`:""}</div>`:""};
function reviews(d){let rows=d.reviews;if(RP.plat)rows=rows.filter(r=>r.platform===RP.plat);if(RP.stars==="low")rows=rows.filter(r=>r.rating<=2);else if(RP.stars==="5")rows=rows.filter(r=>r.rating>=5);if(RP.rep==="un")rows=rows.filter(r=>!r.replied);
  if(RP.q){const q=RP.q.toLowerCase();rows=rows.filter(r=>(r.reviewer||"").toLowerCase().includes(q)||(r.comment||"").toLowerCase().includes(q))}
  return range()+`<select data-chg="rpf" data-f="plat"><option value="">All sites</option>${Object.keys(PL).map(k=>`<option value="${k}" ${RP.plat===k?"selected":""}>${PL[k]}</option>`).join("")}</select>
   <select data-chg="rpf" data-f="stars"><option value="">Any rating</option><option value="5" ${RP.stars==="5"?"selected":""}>5 star</option><option value="low" ${RP.stars==="low"?"selected":""}>1–2 star</option></select>
   <select data-chg="rpf" data-f="rep"><option value="">Answered or not</option><option value="un" ${RP.rep==="un"?"selected":""}>Not answered</option></select>
   <input type="search" placeholder="Search name or text" value="${esc(RP.q)}" data-chg="rpf" data-f="q" style="min-width:180px"></div>
   <p class="mut sml">${rows.length} review${rows.length===1?"":"s"} in this period. Reply to reviews and link a review to its job in Customer Service, Reviews and Marketing.</p>`+
   (rows.map(r=>`<div class="card" style="padding:14px;margin-bottom:10px"><div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><b>${esc(r.reviewer||"(no name)")}</b>${stars(r.rating)}<span class="mut sml">${esc(PL[r.platform]||r.platform)}${r.location?" · "+esc(r.location):""} · ${fmtD(r.date)}</span><span class="sp" style="flex:1"></span>${r.replied?`<span class="sml" style="color:#2fa35a">Answered</span>`:`<span class="sml" style="color:#e0a02e">Not answered</span>`}${r.opp_id?`<a href="#" data-act="rpopp" data-id="${esc(r.opp_id)}">Job #${esc(r.quote)}</a>`:""}${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener">Open on site</a>`:""}</div>
     ${ppl(r.people)}${r.comment?`<div style="margin-top:8px;white-space:pre-wrap">${esc(r.comment)}</div>`:`<div class="mut sml" style="margin-top:8px">Rating only, no text.</div>`}${r.reply?`<div class="mut sml" style="margin-top:8px;border-left:3px solid var(--line);padding-left:10px;white-space:pre-wrap"><b>Our reply:</b> ${esc(r.reply)}</div>`:""}</div>`).join("")||`<p class="mut">No reviews match.</p>`)}
function affiliates(d){const a=d.affiliates||[],q=RP.q.toLowerCase(),rows=q?a.filter(x=>Object.values(x).join(" ").toLowerCase().includes(q)):a;
  return `<div style="display:flex;gap:8px;margin:10px 0"><input type="search" placeholder="Search affiliates" value="${esc(RP.q)}" data-chg="rpf" data-f="q" style="min-width:240px"></div><p class="mut sml">${rows.length} of ${a.length} affiliates, as copied from Smart Moving.</p>
  <div class="tw"><table class="tight"><thead><tr><th>Name</th><th>Company</th><th>Referral Source</th><th>Phone</th><th>Email</th><th>Branch</th></tr></thead><tbody>${rows.slice(0,400).map(x=>`<tr><td>${esc(x.Name||"")}</td><td>${esc(x.Company||"")}</td><td>${esc(x["Referral Source"]||"")}</td><td class="nw">${esc(x["Phone Number"]||"")}</td><td>${esc(x.Email||"")}</td><td>${esc(x.Branch||"")}</td></tr>`).join("")||`<tr><td colspan="6" class="mut">No affiliates.</td></tr>`}</tbody></table></div>`}
const STAT={lead:"Lead",opportunity:"Opportunity",booked:"Booked",completed:"Completed",closed:"Closed",lost:"Lost",cancelled:"Cancelled",bad_lead:"Bad lead"};
function leads(d){const L=d.leads||[],won=L.filter(l=>["booked","completed","closed"].includes(l.status));
  return range()+`</div><div style="display:flex;gap:12px;flex-wrap:wrap;margin:6px 0 12px">${card("Leads",L.length)}${card("Booked",won.length)}${card("Booked amount",money(won.reduce((a,l)=>a+Number(l.amount||0),0)))}</div>
  <p class="mut sml">Leads whose source is a review site, Google listing, referral or repeat customer.</p>
  <div class="tw"><table class="tight"><thead><tr><th>Quote #</th><th>Customer</th><th>Source</th><th>Received</th><th>Status</th><th class="r">Amount</th></tr></thead><tbody>${L.map(l=>`<tr class="row" data-act="rpopp" data-id="${esc(l.opp_id)}" style="cursor:pointer"><td><b>${esc(l.quote)}</b></td><td>${esc(l.customer||"")}</td><td>${esc(l.source||"")}</td><td>${fmtD(l.received)}</td><td>${esc(STAT[l.status]||l.status||"")}</td><td class="r">${l.amount!=null?money(l.amount):"–"}</td></tr>`).join("")||`<tr><td colspan="6" class="mut">No leads from these sources in this period.</td></tr>`}</tbody></table></div>`}
/* cards count the last 30 days; the table follows its own period (30, 90 days or all time) */
function sbRows(d){let S=(d.boards&&(d.boards[RP.days]||[]))||(d.boards?[]:d.scoreboard)||[];if(!RP.form)S=S.filter(s=>!s.former);if(RP.only==="job")S=S.filter(s=>s.rated_jobs);if(RP.only==="pub")S=S.filter(s=>s.public_reviews);
  const q=RP.q.trim().toLowerCase();return q?S.filter(s=>String(s.crew).toLowerCase().includes(q)):S}
function scoreboard(d){const C=d.boards?d.boards["30"]||[]:d.scoreboard||[],n=C.reduce((a,s)=>a+s.public_reviews,0),j=C.reduce((a,s)=>a+(s.rated_jobs||0),0),w=(k,c)=>{const t=C.reduce((a,s)=>a+(s[k]!=null?s[c]:0),0);return t?(C.reduce((a,s)=>a+Number(s[k]||0)*s[c],0)/t).toFixed(2):"--"};
  const k=(t,v,h)=>`<div class="rpo sc"><p>${t}<i class="rpo-h" title="${h}">?</i></p><b>${v}</b><p class="d">Last 30 Days</p></div>`,both=s=>{const a=s.avg_public!=null?s.public_reviews:0,b=s.avg_job_rating!=null?s.rated_jobs:0;return a+b?((Number(s.avg_public||0)*a+Number(s.avg_job_rating||0)*b)/(a+b)).toFixed(2):"--"};
  const all=C.map(both).filter(x=>x!=="--").map(Number),av=all.length?all.reduce((a,b)=>a+b,0)/all.length:0,S=sbRows(d);
  const sel=(f,o,l)=>`<select class="${f==="days"?"rpo-dt":"cj-f"}" data-chg="rpf" data-f="${f}" aria-label="${l}">${o.map(x=>`<option value="${x[0]}" ${x[0]===RP[f]?"selected":""}>${x[1]}</option>`).join("")}</select>`;
  return `<div class="rpo-k">${k("Top Crew Member",C[0]?esc(C[0].crew):"--","The person with the most reviews")}${k("Crew Ratings",n+j,"Job ratings and public reviews together")}${k("Job Avg. Ratings",w("avg_job_rating","rated_jobs"),"Ratings customers gave after the move")}${k("Public Avg. Ratings",w("avg_public","public_reviews"),"Google, Yelp and other review sites")}${k("Avg. Across Crews",all.length?av.toFixed(2)+" "+stars(av):stars(0),"The average of every person's average")}</div>
  <section class="rpo t"><header><div><h3>Crew Scoreboard</h3><p>This table includes data from job ratings and public reviews assigned to crew members</p></div>
   <div class="rpo-tl">${sel("br",[["","All Branches"],["San Diego","San Diego"]],"Branch")}<input type="search" placeholder="Search Crew Member" value="${esc(RP.q)}" data-chg="rpf" data-f="q" aria-label="Search crew member">${sel("days",[["30","Last 30 Days"],["90","Last 90 Days"],["100000","All Time"]],"Period")}</div></header>
  <div class="rpo-t2"><span class="rpo-sw">${[["","All"],["job","Jobs only"],["pub","Public"]].map(x=>`<button data-act="rponly" data-t="${x[0]}" class="${RP.only===x[0]?"on":""}">${x[1]}</button>`).join("")}</span><label><input type="checkbox" data-act="rpform" ${RP.form?"checked":""}> Include former crew</label></div>
  <div class="tw"><table class="tight"><thead><tr><th>Rank</th>${["Crew Members","Avg. Ratings","Job Avg. Ratings","Job Positive Ratings","Jobs Rated","Public Avg. Ratings","Public Positive Ratings","Public Reviews"].map(h=>`<th class="thsort">${h}</th>`).join("")}</tr></thead><tbody>${S.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.crew)}</td><td>${both(s)}</td><td>${s.avg_job_rating??"--"}</td><td>${s.job_good??"--"}</td><td>${s.rated_jobs||0}</td><td>${s.avg_public??"--"}</td><td title="${s.low||0} with 1 or 2 stars">${s.five_star}</td><td>${s.public_reviews}</td></tr>`).join("")||`<tr><td colspan="9" class="mut">No crew reviews yet</td></tr>`}</tbody></table></div></section>`}
function draw(){const d=RP.d;if(!d){$("#view").innerHTML=head()+`<p class="mut">Loading…</p>`;return}
  $("#view").innerHTML=head()+({overview,reviews,affiliates,leads,scoreboard}[RP.tab]||overview)(d)}
async function load(){setBusy(1);try{RP.d=await rpc({from:RP.from||undefined,to:RP.to||undefined})}catch(e){fail(e);RP.d=RP.d||{platforms:[],stars:{},months:[],reviews:[],leads:[],scoreboard:[],affiliates:[],from:"",to:""}}finally{setBusy(-1)}draw()}
VIEWS.reputation=async()=>{try{if(typeof reboot==="function")await reboot()}catch(_){}draw();if(!RP.d)await load()};
ACT.rptab=el=>{RP.tab=el.dataset.t;RP.q="";draw()};
ACT.rprefresh=()=>load();
ACT.rpby=el=>{RP.by=el.dataset.t;draw()};
ACT.rponly=el=>{RP.only=el.dataset.t;draw()};
ACT.rpform=()=>{RP.form=!RP.form;draw()};
ACT.rprange=()=>{RP.from=($("#rp_from")||{}).value||"";RP.to=($("#rp_to")||{}).value||"";load()};
ACT.rpgo=el=>{RP.tab=el.dataset.t;RP.plat=el.dataset.p||"";RP.rep=el.dataset.f==="un"?"un":"";RP.stars="";RP.q="";if(el.dataset.f==="un"||el.dataset.p){RP.from="2015-01-01";RP.to="";load()}else draw()};
ACT.rpopp=el=>{if(el.dataset.id&&typeof openOpp==="function")openOpp(el.dataset.id)};
if(typeof CHG!=="undefined")CHG.rpf=el=>{RP[el.dataset.f]=el.value;draw();if(el.dataset.f==="q"){const i=document.querySelector('[data-chg="rpf"][data-f="q"]');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}}};
if((location.hash||"").slice(1)==="reputation"&&typeof route==="function")route();
})();
