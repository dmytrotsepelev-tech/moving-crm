/* Sales brain (Dec 26, 2026). Five pages under Sales, the strongest ideas of other CRMs, fed by our own history:
   - #callnext   Who to call next: every open lead with its chance to book, learned every night from finished leads (crm_next)
   - #coach      Call Coach, admins only: which steps of the script are heard on sales calls and how often those leads booked (crm_coach)
   - #demand     Busy and slow days: how many people ask for each day, how full we are, and the price change an admin chose for such days (crm_demand)
   - #winback    Win back: past customers and lost leads worth a call (crm_winback)
   - #territory  Territory map: leads, bookings and money by pickup ZIP (crm_territory, zips-ca.json)
   Plus a "Chance to book" card on a lead (added in front of the Missing Details card).
   Nothing here texts, emails or changes a price. Calls are placed by a person, from the RingCentral app. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),Q=(f,p)=>restCall(f,{p:p||{}},true);
const admin=()=>((BOOT||{}).me||{}).role==="admin",office=()=>/^(admin|dispatcher|dispatch|office)$/.test(((BOOT||{}).me||{}).role||"");
const here=h=>(location.hash||"").slice(1)===h,pct=v=>v==null?"—":(v*100<10?(v*100).toFixed(1).replace(/\.0$/,""):Math.round(v*100))+"%";
const in100=v=>{const n=v*100;return n>0&&n<1?"fewer than 1":String(Math.round(n))};
const tel=n=>{const d=String(n||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(n||"")};
const ago=t=>{if(!t)return "";const m=Math.max(0,(Date.now()-new Date(t))/6e4);return m<60?Math.round(m)+" min ago":m<1440?Math.round(m/60)+" h ago":Math.round(m/1440)===1?"1 day ago":Math.round(m/1440)+" days ago"};
const days=(a,b)=>Math.round((new Date(b+"T12:00:00Z")-new Date(a+"T12:00:00Z"))/864e5);
const opt=(L,v)=>L.map(x=>`<option value="${E(x[0])}" ${String(x[0])===String(v)?"selected":""}>${E(x[1])}</option>`).join("");
const laToday=()=>new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}),laHour=()=>+new Date().toLocaleString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",hourCycle:"h23"});
const hr=h=>(h%12||12)+(h<12?" AM":" PM");

/* tabs: added to the Sales tabs (subtabs in index.html reads crmSalesMore) */
const MORE=[["callnext","Who to call next"],["cold","Going cold"],["winback","Win back"],["demand","Busy and slow days"],["filltruck","Fill the truck"],["territory","Territory map"],["coach","Call coach"],["meet","Customer picks a time"]];
window.crmSalesMore=()=>MORE.filter(t=>/^(coach|meet)$/.test(t[0])?admin():t[0]==="territory"?office():true);
const BASE=[["dashboard","Dashboard"],["new","New Leads"],["my","My Leads"],["followups","Follow-ups"],["goals","Sales Goals"]];
const head=(k,right)=>ph("Sales",E(MORE.find(t=>t[0]===k)[1]),right)+subtabs("stab",k,BASE);
window.crmSalesHead=head;
{const prev=ACT.stab;ACT.stab=(el,e)=>{const t=el.dataset.t;if(MORE.some(x=>x[0]===t))return go(t);if(!here("sales")){ST.sales.tab=t;ST.leads.off=0;return go("sales")}return prev(el,e)}}
const st=document.createElement("style");
st.textContent=`.sb-f{display:flex;gap:10px;align-items:end;flex-wrap:wrap;margin:0 0 12px}.sb-f label{font-size:12px;color:var(--muted)}.sb-f select,.sb-f input{display:block;margin-top:3px}
.sb-n{font-size:12.5px;color:var(--muted);margin:0 0 12px;max-width:900px;line-height:1.5}.sb-l{display:grid;gap:10px}
.sb-c{display:grid;grid-template-columns:74px minmax(0,1fr) auto;gap:14px;align-items:start;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:12px 14px;box-shadow:var(--shadow)}
.sb-p{text-align:center;font-size:21px;font-weight:700;line-height:1.1}.sb-p small{display:block;font-size:11px;font-weight:400;color:var(--muted);margin-top:3px}
.sb-bar{height:5px;border-radius:3px;background:var(--line);margin-top:6px;overflow:hidden}.sb-bar i{display:block;height:100%;background:var(--accent)}
.sb-h{font-weight:600}.sb-h a{color:var(--link)}.sb-s{font-size:12.5px;color:var(--muted);margin-top:3px;line-height:1.5}
.sb-w{display:flex;gap:6px;flex-wrap:wrap;margin-top:7px}.sb-w span{font-size:12px;border:1px solid var(--line);border-radius:12px;padding:1px 9px;color:var(--text)}.sb-w .up{background:var(--accent-soft);border-color:transparent}.sb-w .hot{border-color:var(--orange,#d97706);font-weight:600}
.sb-a{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;max-width:230px}
.sb-k{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:0 0 14px}.sb-k .card b{display:block;font-size:22px}.sb-k .card span{font-size:12px;color:var(--muted)}
.sb-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px}.sb-cal .dw{font-size:12px;color:var(--muted);text-align:center}.sb-d{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--line);border-radius:6px;padding:7px 8px;min-height:92px;font-size:12px;text-align:left;color:var(--text);font-family:inherit;cursor:pointer;line-height:1.45}
.sb-d b{font-size:14px}.sb-d.past{opacity:.5}.sb-d.t{outline:2px solid var(--accent)}.sb-d.full{border-left-color:var(--bad)}.sb-d.busy{border-left-color:var(--orange,#d97706)}.sb-d.quiet{border-left-color:#3b82f6}.sb-d.empty{border-left-color:#8b5cf6}
.sb-t td,.sb-t th{vertical-align:top}.sb-t .n{text-align:right;font-variant-numeric:tabular-nums}.sb-y{color:var(--link);font-weight:700}.sb-x{color:var(--muted)}
.sb-bd{display:grid;grid-template-columns:repeat(5,minmax(215px,1fr));gap:10px;overflow-x:auto;align-items:start;padding-bottom:8px}.sb-col{background:var(--panel2,var(--accent-soft));border:1px solid var(--line);border-radius:8px;padding:8px;min-height:120px}.sb-ch{padding:2px 4px 8px}.sb-ch>span{color:var(--muted)}.sb-bc{background:var(--panel);border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:6px;padding:8px 10px;margin-bottom:8px;cursor:pointer;font-size:13px}.sb-bc.cold{border-left-color:var(--bad)}.sb-cold{color:var(--bad);font-weight:600}
#sb_map{height:520px;border:1px solid var(--line);border-radius:8px;z-index:0}.sb-tx{white-space:pre-wrap;max-height:60vh;overflow:auto;font-size:13px;line-height:1.55}
@media(max-width:700px){.sb-c{grid-template-columns:58px minmax(0,1fr)}.sb-a{grid-column:1/-1;justify-content:flex-start;max-width:none}.sb-cal{gap:3px}.sb-d{min-height:74px;padding:4px;font-size:10.5px}.sb-d .hide{display:none}#sb_map{height:380px}.sb-f select{max-width:44vw}}`;
document.head.appendChild(st);

/* ---------- why a lead has its chance ---------- */
const LEFT={none:"no move date yet",a:"moves in under 3 days",b:"moves within a week",c:"moves in 1 to 2 weeks",d:"moves in 2 to 4 weeks",e:"moves in 1 to 2 months",f:"moves in over 2 months"};
const why=w=>{const v=w.v,t=w.f==="src"?"came from "+(v==="?"?"an unknown source":v):w.f==="mt"?({Local:"local move",Intrastate:"long distance in California",Interstate:"out of state move"}[v]||v+" move"):w.f==="left"?LEFT[v]:w.f==="sent"?(v==="true"?"estimate sent":"no estimate sent yet"):w.f==="talk"?({in:"customer called us and talked",out:"we reached the customer by phone",no:"no real phone talk yet"})[v]
   :w.f==="sms"?(v==="true"?"customer texted back":"no text back yet"):w.f==="rep"?(v==="true"?"moved with us before":"first time customer"):v;return t||v};
const whyHtml=(L,n)=>(L||[]).slice(0,n).map(w=>`<span class="${w.lo>0?"up":""}" title="Of ${w.n} finished leads like this, ${in100(w.win)} in 100 booked">${w.lo>0?"▲":"▼"} ${E(why(w))}</span>`).join("");

/* ---------- 1. who to call next ---------- */
const N={d:null,rep:"",sort:"p",show:"now",at:0,view:(()=>{try{return localStorage.getItem("crm_nextview")||"list"}catch(_){return "list"}})()};
/* the board: the stage is worked out from what really happened (calls, texts, estimate sent, estimate opened), so nobody has to move cards */
const STG=[["new","Not contacted yet"],["try","Tried, not reached"],["talk","Talking, no estimate yet"],["sent","Estimate sent"],["seen","Opened the estimate"]];
const stage=r=>r.viewed&&r.sent?"seen":r.sent?"sent":r.talked||r.in?"talk":r.out?"try":"new";
/* cold: nobody from us was in touch for 2 days when the move is within 2 weeks, for 5 days otherwise */
const cold=r=>{if(r.skip)return 0;const t=r.out||r.created,n=(Date.now()-new Date(t))/864e5,lim=r.sd&&days(N.d.today,r.sd)<=14?2:5;return n>=lim?Math.floor(n):0};
function board(L){return `<div class="sb-bd">${STG.map(s=>{const C=L.filter(r=>stage(r)===s[0]),m=C.reduce((a,r)=>a+(+r.est||0),0),c=C.filter(cold).length;return `<div class="sb-col"><div class="sb-ch"><b>${E(s[1])}</b> <span>${C.length}</span><div class="sb-s">${m?money0(m)+" quoted":"&nbsp;"}${c?` · <span class="sb-cold">${c} going cold</span>`:""}</div></div>${C.map(r=>`<div class="sb-bc${cold(r)?" cold":""}" data-act="open" data-id="${E(r.id)}"><div class="sb-h">${E(r.name||"(no name)")} <span style="float:right">${pct(r.p)}</span></div><div class="sb-s">${r.sd?"Moves "+sdate(r.sd):"No move date"}${+r.est?" · "+money0(r.est):""}</div><div class="sb-s">${waits(r)?`<b>Customer wrote or called last, ${ago(r.in)}</b>`:cold(r)?`<span class="sb-cold">No contact for ${cold(r)} days</span>`:r.out?"Last contact "+ago(r.out):"New, came in "+ago(r.created)}</div>${r.phone?`<button class="btn sm" style="margin-top:6px" data-act="sbcall" data-p="${E(r.phone)}">${ic("phone")}Call</button>`:""}</div>`).join("")||'<p class="mut sml" style="padding:0 4px">Nobody here</p>'}</div>`}).join("")}</div>`}
const worth=r=>r.p*(+r.est||(N.d.avg||{})[r.mt||"Local"]||0);
const waits=r=>r.in&&(!r.out||new Date(r.in)>new Date(r.out));
const calledToday=r=>r.out&&new Date(r.out).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"})===laToday();
function nextList(){let L=(N.d.rows||[]).filter(r=>!N.rep||(N.rep==="-"?!r.rep:r.rep===N.rep));
  if(N.show==="now")L=L.filter(r=>!r.skip&&(waits(r)||!calledToday(r)));if(N.show==="skip")L=L.filter(r=>r.skip);
  const by={p:(a,b)=>b.p-a.p,w:(a,b)=>worth(b)-worth(a),d:(a,b)=>String(a.sd||"9").localeCompare(String(b.sd||"9")),o:(a,b)=>String(a.out||"").localeCompare(String(b.out||""))}[N.sort];
  return L.sort((a,b)=>N.sort==="p"||N.sort==="w"?(waits(b)?1:0)-(waits(a)?1:0)||by(a,b):by(a,b))}
window.crmNextList=()=>N.d?nextList():[];window.crmNextStale=()=>{N.d=null};
function nextRows(){const b=$("#sb_b");if(!b||!here("callnext"))return;const L=nextList(),mx=Math.max(.05,...L.map(r=>r.p));
  if(typeof window.crmSeenLoad==="function")window.crmSeenLoad(nextRows);
  const all=N.d.rows||[],exp=all.reduce((s,r)=>s+r.p,0);
  $("#sb_k").innerHTML=`<div class="card"><b>${all.length}</b><span>open leads and quotes still ahead</span></div><div class="card"><b>${exp<1?exp.toFixed(1):Math.round(exp)}</b><span>bookings to expect from them</span></div><div class="card"><b>${all.filter(waits).length}</b><span>where the customer wrote or called last</span></div><div class="card"><b>${all.filter(r=>!r.out).length}</b><span>we have not contacted yet</span></div>`;
  if(N.view==="board"&&L.length){b.innerHTML=board(L);return}
  b.innerHTML=L.length?`<div class="sb-l">${L.map(r=>`<div class="sb-c"><div class="sb-p">${pct(r.p)}<small>chance</small><div class="sb-bar"><i style="width:${Math.max(4,Math.round(r.p/mx*100))}%"></i></div></div>
   <div><div class="sb-h"><a href="#opp" data-act="open" data-id="${E(r.id)}">${E(r.name||"(no name)")}</a> <span class="mut" style="font-weight:400">#${E(r.q)}</span></div>
    <div class="sb-s">${r.sd?`Moves ${sdate(r.sd)}${days(N.d.today,r.sd)>=0?` (${days(N.d.today,r.sd)===0?"today":days(N.d.today,r.sd)===1?"tomorrow":"in "+days(N.d.today,r.sd)+" days"})`:""}`:"No move date"}${r.from||r.to?` · ${E(r.from||"?")} to ${E(r.to||"?")}`:""}${r.size?" · "+E(r.size):""}${+r.est?" · quoted "+money0(r.est):""}${r.rep?" · "+E(r.rep):""}</div>
    <div class="sb-s">${r.out?"Last contact from us "+ago(r.out):"No contact from us yet"}${r.calls?` · ${r.calls} call${r.calls===1?"":"s"}`:""}${r.viewed?" · opened the estimate "+ago(r.viewed):""}${r.fu?` · task ${sdate(r.fu.d)}: ${E(r.fu.t||"follow up")}`:""}</div>
    <div class="sb-w">${typeof window.crmSeenTag==="function"?window.crmSeenTag(r.id):""}${waits(r)?`<span class="hot">Customer wrote or called last, ${ago(r.in)}</span>`:""}${r.skip?`<span>Set aside until ${sdate(r.skip)}</span>`:""}${whyHtml(r.why,4)}</div></div>
   <div class="sb-a">${r.phone?`<button class="btn pri sm" data-act="sbcall" data-p="${E(r.phone)}">${ic("phone")}Call ${E(tel(r.phone))}</button>`:'<span class="mut sml">No phone</span>'}${r.skip?`<button class="btn sm" data-act="sbskip" data-id="${E(r.id)}" data-d="0">Bring back</button>`:`<button class="btn sm" data-act="sbskip" data-id="${E(r.id)}" data-d="1">Tomorrow</button><button class="btn sm" data-act="sbskip" data-id="${E(r.id)}" data-d="7">In a week</button>`}</div></div>`).join("")}</div>`
   :`<div class="card mut">${N.show==="now"?"Nobody left to call right now. Everyone was contacted today or set aside.":"Nothing here."}</div>`}
function nextDraw(){const H=(N.d.hours||[]).filter(h=>h.n>=100&&h.h>=8&&h.h<=20),best=H.slice().sort((a,b)=>b.win-a.win).slice(0,3).sort((a,b)=>a.h-b.h),nowH=H.find(h=>h.h===laHour());
  $("#view").innerHTML=head("callnext",(VIEWS.tv?'<a class="btn" href="#tv">Office screen</a> ':"")+(ACT.cqstart?'<button class="btn pri" data-act="cqstart">Start calling</button> ':"")+'<button class="btn" data-act="sbre" data-k="next">Refresh</button>')
  +`<p class="sb-n">The chance is an estimate, learned every night from ${N.d.learned&&N.d.learned.n?Number(N.d.learned.n).toLocaleString():"our"} finished leads since October 2025: where the lead came from, how soon the move is, and whether we have talked, texted and sent an estimate. It helps choose the order. It does not know what was said.${best.length?` Customers pick up most often around ${best.map(h=>hr(h.h)).join(", ")}${nowH?`. Right now about ${in100(nowH.win)} in 100 calls turn into a talk`:""}.`:""}</p><div class="sb-k" id="sb_k"></div>
  <div class="sb-f"><label>View<select data-chg="sbnv">${opt([["list","List"],["board","Board by stage"]],N.view)}</select></label><label>Show<select data-chg="sbn" data-k="show">${opt([["now","To call now"],["all","All open leads"],["skip","Set aside"]],N.show)}</select></label><label>Order<select data-chg="sbn" data-k="sort">${opt([["p","Best chance first"],["w","Most money first (chance times price)"],["d","Soonest move first"],["o","Longest without contact"]],N.sort)}</select></label>
  <label>Salesperson<select data-chg="sbn" data-k="rep">${opt([["","Everyone"],["-","Nobody assigned"],...repNames().map(n=>[n,n])],N.rep)}</select></label></div><div id="sb_b"></div>`;nextRows()}
VIEWS.callnext=async()=>{await reboot();if(!N.d||Date.now()-N.at>6e4){const d=await Q("crm_next");N.d=d;N.at=Date.now()}if(here("callnext"))nextDraw()};
CHG.sbnv=el=>{N.view=el.value;try{localStorage.setItem("crm_nextview",N.view)}catch(_){}nextRows()};
CHG.sbn=el=>{N[el.dataset.k]=el.value;nextRows()};
ACT.sbcall=el=>{const d=String(el.dataset.p||"").replace(/\D/g,"").slice(-10);if(d.length!==10)return toast("This phone number doesn't look right",true);
  const a=document.createElement("a");a.href="rcapp://r/call?number=%2B1"+d;a.style.display="none";document.body.appendChild(a);a.click();setTimeout(()=>a.remove(),500);toast("Calling "+tel(d)+" from your RingCentral app")};
ACT.sbskip=async el=>{el.disabled=true;try{await Q("crm_next",{action:"skip",id:el.dataset.id,days:+el.dataset.d});const r=N.d.rows.find(x=>x.id===el.dataset.id);if(r)r.skip=+el.dataset.d?addDays(N.d.today,+el.dataset.d):null;nextRows();toast(+el.dataset.d?"Set aside":"Back on the list")}catch(e){el.disabled=false;fail(e)}};
ACT.sbre=el=>{({next:N,win:W,ter:T,co:C})[el.dataset.k].d=null;route()};

/* the card on a lead */
const ONE={};
function chance(o){if(!/^(lead|opportunity)$/.test(o.status||""))return "";const c=ONE[o.id];
  if(!c||Date.now()-c.at>12e4){ONE[o.id]={at:Date.now(),r:c&&c.r};Q("crm_next",{action:"one",id:o.id}).then(r=>{ONE[o.id].r=r;const b=$("#sb_one");if(b&&b.dataset.id===o.id)b.innerHTML=oneHtml(r)}).catch(()=>{})}
  return `<div class="st-card" id="sb_one" data-id="${E(o.id)}">${oneHtml(c&&c.r)}</div>`}
const oneHtml=r=>`<h3>Chance to Book ${r?`<span style="float:right">${pct(r.p)}</span>`:""}</h3>${r?`<div class="sb-bar"><i style="width:${Math.min(100,Math.max(3,Math.round(r.p*200)))}%"></i></div><div class="sb-w">${whyHtml(r.why,5)}</div><p class="mut sml" style="margin:8px 0 0">An estimate from finished leads. <a href="#callnext">Who to call next</a></p>${ACT.cgopen?'<button class="btn sm" style="margin-top:8px" data-act="cgopen">Open the call guide</button>':""}`:'<p class="mut sml" style="margin:0">Working it out…</p>'}`;
{const prev=window.crmMissingCard;window.crmMissingCard=o=>chance(o)+(typeof prev==="function"?prev(o):"")}

/* ---------- 2. call coach ---------- */
const C={d:null,days:30,rep:"",f:""};
const STEP=[["source","Asked how they found us"],["items","Went through the items"],["stairs","Asked about stairs or elevator"],["price","Gave a price"],["send","Promised to send the estimate"],["deposit","Explained the deposit"],["ask","Asked to book"],["next","Agreed on the next step"]];
const OBJ=[["o_price","Price too high"],["o_shop","Comparing other movers"],["o_think","Wants to think or ask someone"]];
const share=(a,b)=>b?Math.round(a/b*100)+"%":"—";
VIEWS.coach=async()=>{await reboot();if(!admin()){$("#view").innerHTML=ph("Sales","Call coach")+"<p>Only an admin can open this page.</p>";return}
  if(!C.d){const t=laToday(),d=await Q("crm_coach",{from:addDays(t,-C.days),to:t,rep:C.rep});C.d=d}if(!here("coach"))return;
  const d=C.d,k=(d.steps||{}).k||{},R=d.reps||[],L=(d.calls||[]).filter(c=>!C.f||(C.f[0]==="-"?!c.k[C.f.slice(1)]:c.k[C.f]));
  $("#view").innerHTML=head("coach",'<button class="btn" data-act="sbre" data-k="co">Refresh</button>')
  +`<p class="sb-n">Every written-out sales call is checked for the steps of the script by looking for the words, so a step said in unusual words can be missed. Voicemails and very short calls are left out.${d.last?` Newest call here: ${new Date(d.last).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles"})}.`:""}</p>
  <h2 style="margin:0 0 6px">What booked calls have in common</h2><p class="sb-n">${Number((d.steps||{}).n||0).toLocaleString()} finished leads, the longest call of each. ${pct((d.steps||{}).win)} of them booked. A difference shows what goes together with booking. It does not prove the step caused it.</p>
  <div class="tw" style="margin-bottom:18px"><table class="sb-t"><thead><tr><th>Heard on the call</th><th class="n">Calls with it</th><th class="n">Booked when heard</th><th class="n">Booked when not heard</th><th class="n">Difference</th></tr></thead><tbody>${STEP.concat(OBJ).map(s=>{const x=k[s[0]];if(!x)return "";const df=x.wy==null||x.wn==null?null:Math.round((x.wy-x.wn)*100);return `<tr><td>${E(s[1])}</td><td class="n">${share(x.yes,x.yes+x.no)}</td><td class="n">${pct(x.wy)}</td><td class="n">${pct(x.wn)}</td><td class="n ${df>0?"sb-y":"sb-x"}">${df==null?"—":x.yes<30||x.no<30?"too few calls":(df>0?"+":"")+df+" points"}</td></tr>`}).join("")}</tbody></table></div>
  <div class="sb-f"><label>Calls from<select data-chg="sbc" data-k="days">${opt([[7,"Last 7 days"],[30,"Last 30 days"],[90,"Last 90 days"],[365,"Last 12 months"]],C.days)}</select></label><label>Salesperson<select data-chg="sbc" data-k="rep">${opt([["","Everyone"],...[...new Set([...R.map(r=>r.rep),C.rep].filter(Boolean))].map(n=>[n,n])],C.rep)}</select></label>
  <label>List calls<select data-chg="sbcf">${opt([["","All"],...STEP.map(s=>["-"+s[0],"Not heard: "+s[1]]),...OBJ.map(s=>[s[0],"Heard: "+s[1]])],C.f)}</select></label></div>
  <h2 style="margin:0 0 6px">By salesperson</h2>${R.length?`<div class="tw" style="margin-bottom:18px"><table class="sb-t"><thead><tr><th>Step</th>${R.map(r=>`<th class="n">${E(r.rep)}<br><span class="mut" style="font-weight:400">${r.n} call${r.n===1?"":"s"}</span></th>`).join("")}</tr></thead><tbody>${STEP.map(s=>`<tr><td>${E(s[1])}</td>${R.map(r=>`<td class="n">${share((r.k||{})[s[0]]||0,r.n)}</td>`).join("")}</tr>`).join("")}<tr><td><b>Leads that booked so far</b></td>${R.map(r=>`<td class="n"><b>${r.booked} of ${r.leads}</b></td>`).join("")}</tr></tbody></table></div><p class="sb-n">The sales login is shared, so the name comes from what was said at the start of the call. "Not known" means no name was heard.</p>`:'<div class="card mut" style="margin-bottom:18px">No written-out sales calls in this period.</div>'}
  <h2 style="margin:0 0 6px">Calls <span class="mut" style="font-weight:400;font-size:13px">${L.length}${(d.calls||[]).length===200?" of the newest 200":""}</span></h2>${L.length?`<div class="tw"><table class="sb-t"><thead><tr><th>When</th><th>Customer</th><th>Salesperson</th><th>Steps heard</th><th>Not heard</th><th></th></tr></thead><tbody>${L.slice(0,100).map(c=>`<tr><td class="nw">${new Date(c.at).toLocaleString("en-US",{timeZone:"America/Los_Angeles",month:"numeric",day:"numeric",hour:"numeric",minute:"2-digit"})}</td><td><a href="#opp" data-act="open" data-id="${E(c.opp)}">${E(c.name||"#"+c.q)}</a><br>${bdg(c.st)}</td><td>${E(c.rep)}</td><td><b>${STEP.filter(s=>c.k[s[0]]).length} of ${STEP.length}</b>${OBJ.filter(s=>c.k[s[0]]).map(s=>`<br><span class="mut sml">${E(s[1])}</span>`).join("")}</td><td class="sml mut">${STEP.filter(s=>!c.k[s[0]]).map(s=>E(s[1])).join(", ")||"Everything was heard"}</td><td><button class="btn sm" data-act="sbtx" data-id="${E(c.id)}">Read</button></td></tr>`).join("")}</tbody></table></div>`:'<div class="card mut">No calls match.</div>'}`};
CHG.sbc=el=>{C[el.dataset.k]=el.value;C.d=null;route()};CHG.sbcf=el=>{C.f=el.value;route()};
ACT.sbtx=async el=>{el.disabled=true;try{const t=await Q("crm_coach",{call:el.dataset.id})||{};modal(`<h2>Call</h2>${t.summary?`<p>${E(t.summary)}</p>`:""}<div class="sb-tx">${E(t.text||"No text for this call.")}</div><div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`,true)}catch(e){fail(e)}el.disabled=false};

/* ---------- 3. busy and slow days ---------- */
const D={m:"",d:null};const KIND={full:"Full",busy:"Busy",quiet:"Quiet",empty:"Slow"};
/* a day's own numbers first (is it full?), then how many people usually ask for such a day */
const loadFull=l=>!!l&&+l.pct>=100;
const kind=x=>{const v=(+x.idx||1)*(+x.mon||1);return loadFull(x.load)?"full":v>=1.25?"busy":v<=.55&&!x.jobs?"empty":v<=.8?"quiet":""};
const rule=k=>{const v=((D.d||{}).rules||{})[k];return v==null||v===""?null:+v};
VIEWS.demand=async()=>{await reboot();if(!D.m)D.m=laToday().slice(0,8)+"01";const d=await Q("crm_demand",{month:D.m});D.d=d;if(!here("demand"))return;
  const L=d.days||[],off=new Date(D.m+"T12:00:00Z").getUTCDay(),any=Object.keys(KIND).some(k=>rule(k)!=null);
  $("#view").innerHTML=head("demand",`<button class="btn" data-act="sbmon" data-d="-1">« Previous</button> <button class="btn" data-act="sbmon" data-d="1">Next »</button>`)
  +`<p class="sb-n">How many people ask to move on each kind of day, from the last two years: the weekday, the start, middle or end of the month, and the season. 100% is an average day. Together with the jobs already booked it shows which days sell themselves and which need help.${any?"":" No price changes are set, so none are shown."} The CRM never changes a price by itself.</p>
  <div class="sb-w" style="margin-bottom:12px">${Object.entries({full:"var(--bad)",busy:"var(--orange,#d97706)",quiet:"#3b82f6",empty:"#8b5cf6"}).map(([k,c])=>`<span><i style="display:inline-block;width:9px;height:9px;border-radius:2px;background:${c};margin-right:5px"></i>${KIND[k]}${rule(k)!=null?` ${rule(k)>0?"+":""}${rule(k)}%`:""}</span>`).join("")}${d.can_edit?'<button class="btn sm" data-act="sbrules">Set price changes</button>':""}</div>
  <h2 style="margin:0 0 8px">${new Date(D.m+"T12:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"})}</h2>
  <div class="sb-cal">${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(x=>`<div class="dw">${x}</div>`).join("")}${"<div></div>".repeat(off)}${L.map(x=>{const k=kind(x),v=Math.round((+x.idx||0)*(+x.mon||0)*100),past=x.d<d.today;return `<button class="sb-d ${past?"past":k} ${x.d===d.today?"t":""}" data-act="sbday" data-d="${x.d}"><b>${+x.d.slice(8)}</b> <span class="mut">${v}%</span><br>${x.jobs?`${x.jobs} job${x.jobs===1?"":"s"} <span class="hide">${money0(x.amt)}</span>`:'<span class="mut">no jobs</span>'}${x.open?`<br>${x.open} open<span class="hide"> lead${x.open===1?"":"s"}</span>`:""}${!past&&k?`<br><b style="font-size:12px">${KIND[k]}${rule(k)!=null?` ${rule(k)>0?"+":""}${rule(k)}%`:""}</b>`:""}</button>`}).join("")}</div>`};
ACT.sbmon=el=>{const x=new Date(D.m+"T12:00:00Z");x.setUTCMonth(x.getUTCMonth()+ +el.dataset.d);D.m=x.toISOString().slice(0,10);route()};
ACT.sbday=el=>{const x=(D.d.days||[]).find(y=>y.d===el.dataset.d);if(!x)return;const k=kind(x),v=Math.round((+x.idx||0)*(+x.mon||0)*100);
  modal(`<h2>${new Date(x.d+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",timeZone:"UTC"})}</h2><p>People ask for a day like this ${v}% as often as for an average day.</p><p>${x.jobs} booked job${x.jobs===1?"":"s"}, ${money0(x.amt)}. ${x.open} open lead${x.open===1?"":"s"}, ${x.quoted} with a price.</p>${k&&rule(k)!=null&&x.d>=D.d.today?`<p><b>${KIND[k]} day: your rule says ${rule(k)>0?"+":""}${rule(k)}%.</b> The salesperson enters it on the estimate.</p>`:""}<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button><button class="btn pri" data-act="sbopenday" data-d="${x.d}">Open the calendar</button></div>`)};
ACT.sbopenday=el=>{closeModal();ST.day=el.dataset.d;go("calendars")};
ACT.sbrules=()=>modal(`<h2>Price changes by kind of day</h2><p class="mut">In percent, for example 10 or -5. Leave a box empty for no change. They are shown to the salesperson as advice and never change an estimate.</p><div class="grid">${Object.entries(KIND).map(([k,t])=>`<label>${t} day<input id="sb_r_${k}" type="number" min="-30" max="50" step="1" value="${rule(k)==null?"":rule(k)}"></label>`).join("")}</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sbrulesave">Save</button></div>`);
ACT.sbrulesave=async el=>{const p={};for(const k in KIND){const v=$("#sb_r_"+k).value.trim();if(v!==""&&(+v<-30||+v>50))return toast("Use a number from -30 to 50",true);p[k]=v}el.disabled=true;try{await Q("crm_demand_rules",p);closeModal();toast("Saved");route()}catch(e){el.disabled=false;fail(e)}};

/* ---------- 4. win back ---------- */
const W={d:null,g:"year",q:"",n:60};
const WG=[["year","Moved about a year ago","Leases often run a year, so some of these customers may be moving again."],["lost","Lost, move still ahead","They asked for a price, did not book, and the move date has not come yet."],["cancelled","Cancelled lately","They booked and cancelled."],["past","Other past customers","Moved with us 2 to 18 months ago. Good for asking about friends who are moving."]];
const WR={called:"Talked",no_answer:"No answer",interested:"Interested",no:"Do not call again"};
VIEWS.winback=async()=>{await reboot();if(!W.d)W.d=await Q("crm_winback");if(here("winback"))winDraw()};
function winDraw(){const all=W.d.rows||[],g=WG.find(x=>x[0]===W.g),q=W.q.toLowerCase(),L=all.filter(r=>r.g===W.g&&(!q||`${r.name} ${r.q} ${r.phone}`.toLowerCase().includes(q))).sort((a,b)=>(a.log?1:0)-(b.log?1:0)||(W.g==="lost"?String(a.sd).localeCompare(b.sd):(+b.total||0)-(+a.total||0)));
  $("#view").innerHTML=head("winback",'<button class="btn" data-act="sbre" data-k="win">Refresh</button>')
  +`<p class="sb-n">People worth a call, one row per customer. Left out: anyone with an open or booked job, a claim, a complaint or a review of 3 stars or less, and anyone who texted STOP or asked not to be called. Past customers stay for 18 months and people who only asked for a price for about 3 months, because phone sales rules allow calls for that long. Nothing is sent from here.</p>
  <div class="sb-w" style="margin-bottom:10px">${WG.map(x=>`<button class="btn sm ${x[0]===W.g?"pri":""}" data-act="sbwg" data-g="${x[0]}">${E(x[1])} (${all.filter(r=>r.g===x[0]).length})</button>`).join("")}</div><p class="sb-n">${E(g[2])}</p>
  ${L.length?`<div class="sb-l">${L.slice(0,W.n).map(r=>`<div class="sb-c" style="grid-template-columns:minmax(0,1fr) auto"><div><div class="sb-h"><a href="#opp" data-act="open" data-id="${E(r.id)}">${E(r.name||"(no name)")}</a> <span class="mut" style="font-weight:400">#${E(r.q)}</span></div>
    <div class="sb-s">${r.g==="lost"||r.g==="cancelled"?"Move date":"Moved"} ${sdate(r.sd)}${r.from||r.to?` · ${E(r.from||"?")} to ${E(r.to||"?")}`:""}${r.size?" · "+E(r.size):""}${+r.total?" · "+money0(r.total):""}${r.src?" · "+E(r.src):""}</div>
    <div class="sb-w">${r.moves>1?`<span class="up">${r.moves} moves with us</span>`:""}${r.stars>=4?`<span class="up">${r.stars} star review</span>`:""}${r.rs?`<span>Reason: ${E(r.rs)}</span>`:""}${r.log?`<span>${E(WR[r.log.r]||r.log.r)} ${ago(r.log.at)}${r.log.by?", "+E(r.log.by):""}${r.log.n?": "+E(r.log.n):""}</span>`:""}</div></div>
   <div class="sb-a"><button class="btn pri sm" data-act="sbcall" data-p="${E(r.phone)}">${ic("phone")}Call ${E(tel(r.phone))}</button><button class="btn sm" data-act="sbwlog" data-id="${E(r.id)}">Write down the result</button></div></div>`).join("")}</div>${L.length>W.n?`<p><button class="btn" data-act="sbwmore">Show more (${L.length-W.n} left)</button></p>`:""}`:'<div class="card mut">Nobody in this group right now.</div>'}`}
ACT.sbwg=el=>{W.g=el.dataset.g;W.n=60;winDraw()};ACT.sbwmore=()=>{W.n+=60;winDraw()};
ACT.sbwlog=el=>{const r=(W.d.rows||[]).find(x=>x.id===el.dataset.id);modal(`<h2>${E(r.name||"Customer")}</h2><div class="grid"><label>Result<select id="sb_wr">${opt(Object.entries(WR),"called")}</select></label><label class="w2">Note<input id="sb_wn" maxlength="500" placeholder="Optional"></label></div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="sbwsave" data-id="${E(r.id)}">Save</button></div>`)};
ACT.sbwsave=async el=>{const v=$("#sb_wr").value,n=$("#sb_wn").value.trim();el.disabled=true;try{await Q("crm_winback",{action:"log",id:el.dataset.id,result:v,note:n});const r=W.d.rows.find(x=>x.id===el.dataset.id);if(v==="no")W.d.rows=W.d.rows.filter(x=>x!==r);else r.log={r:v,n,by:BOOT.me.name,at:new Date().toISOString()};closeModal();winDraw();toast(v==="no"?"Taken off the list":"Saved")}catch(e){el.disabled=false;fail(e)}};

/* ---------- 5. territory ---------- */
const T={d:null,days:365,source:"",mt:"",by:"n",z:null,map:null,lay:null};
const TB={n:["Leads",r=>r.n],won:["Booked jobs",r=>r.won],amt:["Booked money",r=>+r.amt],rate:["Share that booked",r=>r.n>=5?r.won/r.n:0]};
VIEWS.territory=async()=>{await reboot();if(!office()){$("#view").innerHTML=ph("Sales","Territory map")+"<p>Your role does not have access to this page.</p>";return}
  if(!T.d){const t=laToday();T.d=await Q("crm_territory",{from:addDays(t,-T.days),to:t,source:T.source,mt:T.mt})}
  if(!T.z){const r=await fetch("zips-ca.json?v=1");if(!r.ok)throw new Error("The ZIP code list could not load");T.z=await r.json()}
  if(!here("territory"))return;const d=T.d,R=(d.rows||[]).slice().sort((a,b)=>TB[T.by][1](b)-TB[T.by][1](a)||b.n-a.n),off=R.filter(r=>!T.z[r.z]).reduce((s,r)=>s+r.n,0);
  $("#view").innerHTML=head("territory",'<button class="btn" data-act="sbre" data-k="ter">Refresh</button>')+`<div class="sb-f"><label>Leads from<select data-chg="sbt" data-k="days">${opt([[90,"Last 3 months"],[180,"Last 6 months"],[365,"Last 12 months"],[730,"Last 2 years"]],T.days)}</select></label><label>Source<select data-chg="sbt" data-k="source">${opt([["","All sources"],...(d.sources||[]).map(s=>[s,s])],T.source)}</select></label><label>Move type<select data-chg="sbt" data-k="mt">${opt([["","All moves"],["Local","Local"],["Intrastate","Long distance in California"],["Interstate","Out of state"]],T.mt)}</select></label><label>Show<select data-chg="sbtb">${opt(Object.entries(TB).map(([k,v])=>[k,v[0]]),T.by)}</select></label></div>
  <p class="sb-n">By pickup ZIP code. ${Number(d.total).toLocaleString()} leads, ${Number(d.won).toLocaleString()} booked. ${d.nozip?`${Number(d.nozip).toLocaleString()} leads have no ZIP code, so they are not on this page. `:""}${off?`${off.toLocaleString()} leads start outside California and are only in the table. `:""}A bigger circle means more ${T.by==="rate"?"of them booked (ZIP codes with 5 or more leads)":E(TB[T.by][0].toLowerCase())}.</p>
  <div id="sb_map"></div><div class="tw" style="margin-top:14px"><table class="sb-t"><thead><tr><th>ZIP</th><th>City</th><th class="n">Leads</th><th class="n">With a price</th><th class="n">Booked</th><th class="n">Share booked</th><th class="n">Booked money</th><th class="n">Open now</th></tr></thead><tbody>${R.slice(0,100).map(r=>`<tr><td>${E(r.z)}</td><td>${E((T.z[r.z]||[])[2]||r.city||"")}</td><td class="n">${r.n}</td><td class="n">${r.quoted}</td><td class="n">${r.won}</td><td class="n">${r.n>=5?pct(r.won/r.n):'<span class="mut">too few</span>'}</td><td class="n">${money0(r.amt)}</td><td class="n">${r.open||""}</td></tr>`).join("")}</tbody></table></div>${R.length>100?`<p class="mut sml">The first 100 of ${R.length} ZIP codes.</p>`:""}`;
  const F=window.FLX;if(!F||!F.leaflet){$("#sb_map").style.display="none";return}
  try{await F.leaflet()}catch(e){if($("#sb_map"))$("#sb_map").innerHTML=`<p class="mut" style="padding:20px">${E(e.message)}</p>`;return}
  const box=$("#sb_map");if(!box||!here("territory")||box._leaflet_id)return;const f=TB[T.by][1],mx=Math.max(1e-9,...R.map(f));
  const m=L.map(box,{preferCanvas:true}).setView([32.85,-117.05],10);F.tiles(m);
  R.forEach(r=>{const z=T.z[r.z],v=f(r);if(!z||!(v>0))return;L.circleMarker([z[0],z[1]],{radius:4+22*Math.sqrt(v/mx),weight:1,color:"#14532d",fillColor:r.won?"#16a34a":"#94a3b8",fillOpacity:.5}).addTo(m).bindPopup(`<b>${E(r.z)} ${E(z[2])}</b><br>${r.n} leads, ${r.won} booked<br>${money0(r.amt)} booked`)})};
CHG.sbt=el=>{T[el.dataset.k]=el.value;T.d=null;route()};CHG.sbtb=el=>{T.by=el.value;route()};
})();
