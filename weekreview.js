/* Weekly Review (#weekly, Dec 27, 2026), like the weekly summaries of HubSpot and Pipedrive: one Monday to Sunday week on one page.
   New leads, booked jobs and moves done, each next to the week before, the four weeks before and the same week last year,
   then where the leads came from, who booked, what stands out and what is booked ahead. Office logins only.
   Reads RPC crm_reports_own (totals and groups, no names or phones). A week that is still running is compared with the same days of the other weeks. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),office=()=>/^(admin|dispatcher|dispatch|office)$/.test(((BOOT||{}).me||{}).role||"");
const here=()=>(location.hash||"").slice(1)==="weekly";
const Z=d=>Date.parse(d+"T00:00:00Z")/864e5,add=(d,n)=>new Date((Z(d)+n)*864e5).toISOString().slice(0,10);
const today=()=>BOOT.today||new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"});
const mon=d=>add(d,-((new Date(Z(d)*864e5).getUTCDay()+6)%7));
const nice=(d,y)=>new Date(Z(d)*864e5).toLocaleDateString("en-US",{timeZone:"UTC",month:"long",day:"numeric",...(y?{year:"numeric"}:{})});
const S={w:null,run:0,C:{},R:null};
const one=(basis,from,to,x)=>restCall("crm_reports_own",{p:{action:"run",spec:{basis,from,to,...x}}},true);
/* t: the totals, by: the groups */
async function week(w){
  const T=today(),cur=mon(T)===w,n=cur?Z(T)-Z(w):6,k=w+"|"+n;if(S.C[k])return S.C[k];
  const span=[["now",w,add(w,n)],["prev",add(w,-7),add(w,-7+n)],["four",add(w,-28),add(w,-1)],["year",add(w,-364),add(w,-364+n)]],out={w,n,cur,to:add(w,n)};
  for(const [name,d1] of [["received","source"],["booked","rep"],["moved","type"]]){
    const r=await Promise.all(span.map(s=>one(name,s[1],s[2],{d1,...(name==="moved"?{status:"won"}:{})})));
    out[name]={};span.forEach((s,i)=>out[name][s[0]]={t:(r[i]&&r[i].total)||{},by:(r[i]&&r[i].rows)||[]})}
  const [a,b]=await Promise.all([one("received",add(w,-77),add(w,6),{d1:"rweek"}),cur||add(w,7)===mon(T)?one("moved",T,add(T,30),{d1:"mmonth",status:"won"}):null]);
  out.trend=Array.from({length:12},(_,i)=>{const d=add(w,-77+i*7),x=(a.rows||[]).find(z=>z.a===d);return {d,n:x?+x.n:0}});out.ahead=b&&b.total;
  return S.C[k]=out}
const N=x=>Number(x||0),num0=x=>Math.round(N(x)).toLocaleString("en-US");
const dec=x=>N(x)<20?String(Math.round(N(x)*10)/10):num0(x);
/* the numbers of one card: [this week, week before, average of four weeks (full weeks only), last year] */
const M={leads:["New leads","received","n",num0],jobs:["Jobs booked","booked","won",num0],money:["Booked money","booked","money",money0],moves:["Moves done","moved","won",num0],moved:["Money from those moves","moved","money",money0]};
const vals=(d,k)=>{const [,b,f]=M[k],g=x=>N(d[b][x].t[f]);return {now:g("now"),prev:g("prev"),avg:d.cur?null:g("four")/4,year:g("year")}};
const cmp=(v,b,fm)=>{const p=b>=3?Math.round((v/b-1)*100):null;return `<b>${fm(b)}</b>${p==null||!p?"":` <span class="${p<0?"dn":"up"}">${p<0?"▼":"▲"} ${Math.abs(p)}%</span>`}`};
function card(d,k){const [name,,,fm]=M[k],v=vals(d,k);
  return `<div class="card wk-c"><small>${name}</small><b class="wk-n">${fm(v.now)}</b><table>
   <tr><td>${d.cur?"Same days last week":"Week before"}</td><td>${cmp(v.now,v.prev,fm)}</td></tr>${v.avg==null?"":`<tr><td>Usual week</td><td>${cmp(v.now,v.avg,fm===num0?dec:fm)}</td></tr>`}
   <tr><td>${d.cur?"Same days":"Same week"} last year</td><td>${cmp(v.now,v.year,fm)}</td></tr></table></div>`}
const src=d=>{const m={};const put=(r,k,q)=>r.forEach(x=>{(m[x.a]=m[x.a]||{now:0,avg:0})[k]=N(x.n)/q});put(d.received.now.by,"now",1);put(d.received.four.by,"avg",4);return Object.entries(m).map(([s,x])=>({s,...x})).sort((a,b)=>b.now-a.now||b.avg-a.avg)};
/* sentences that follow from the numbers alone; small weeks say nothing */
function notes(d){if(d.cur)return[];const L=[],l=vals(d,"leads"),m=vals(d,"money"),j=vals(d,"jobs");
  if(l.avg>=10&&l.now<l.avg*.6)L.push(`Only ${num0(l.now)} new lead${l.now===1?"":"s"} came in. The four weeks before had about ${num0(l.avg)} a week.`);
  if(l.avg>=10&&l.now>l.avg*1.4)L.push(`${num0(l.now)} new leads came in, more than the usual ${num0(l.avg)} a week.`);
  const quiet=src(d).filter(x=>!x.now&&x.avg>=3&&!/^not known$/i.test(x.s)).sort((a,b)=>b.avg-a.avg);
  quiet.slice(0,4).forEach(x=>L.push(`No leads from ${x.s}. The four weeks before brought about ${num0(x.avg)} a week.`));
  if(j.now===0)L.push("No job was booked.");
  else if(m.avg>=1000&&(m.now<m.avg*.6||m.now>m.avg*1.4))L.push(`${money0(m.now)} was booked. The four weeks before had about ${money0(m.avg)} a week.`);
  if(d.ahead)L.push(`${num0(d.ahead.won)} move${N(d.ahead.won)===1?" is":"s are"} booked for the next 30 days, ${money0(d.ahead.money)} in total.`);
  return L}
const title=d=>`${nice(d.w)} to ${nice(add(d.w,6),1)}`;
function text(d){const L=["Weekly Review, "+title(d)+(d.cur?" (so far)":""),""];Object.keys(M).forEach(k=>{const v=vals(d,k),f=M[k][3];L.push(`${M[k][0]}: ${f(v.now)} (${d.cur?"same days last week":"week before"} ${f(v.prev)}${v.avg==null?"":`, usual ${f===num0?dec(v.avg):f(v.avg)}`}, last year ${f(v.year)})`)});
  const n=notes(d);if(n.length)L.push("",...n);return L.join("\n")}
function draw(d){S.R=d;const T=today(),mx=Math.max(1,...d.trend.map(x=>x.n)),A=src(d),B=d.booked.now.by.slice().sort((a,b)=>N(b.money)-N(a.money)),nt=notes(d);
  $("#wk_h").innerHTML=`<b>${title(d)}</b>${d.cur?`<span class="mut">Still running. Compared with the same ${d.n+1} day${d.n?"s":""} of the other weeks.</span>`:""}`;
  $("#wk_next").disabled=d.w>=mon(T);
  $("#wk_b").innerHTML=`<div class="wk-g">${Object.keys(M).map(k=>card(d,k)).join("")}</div>
   ${nt.length?`<div class="card wk-s"><h3>What stands out</h3><ul>${nt.map(x=>`<li>${E(x)}</li>`).join("")}</ul></div>`:""}
   <div class="card"><h3>New leads by week</h3><div class="wk-ch" role="img" aria-label="${E(d.trend.map(x=>nice(x.d)+": "+x.n).join(", "))}">${d.trend.map(x=>`<div title="Week of ${nice(x.d)}: ${x.n} leads"><span>${x.n}</span><i style="height:${Math.max(x.n?2:0,x.n/mx*120)}px"${x.d===d.w?' class="on"':""}></i><small>${new Date(Z(x.d)*864e5).toLocaleDateString("en-US",{timeZone:"UTC",month:"numeric",day:"numeric"})}</small></div>`).join("")}</div></div>
   <div class="wk-2"><div class="card"><h3>Where the leads came from</h3>${A.length?`<table class="tight"><thead><tr><th>Source</th><th class="r">This week</th>${d.cur?"":'<th class="r">Usual week</th>'}</tr></thead><tbody>${A.filter(x=>x.now||(!d.cur&&x.avg>=1)).map(x=>`<tr><td>${E(x.s)}</td><td class="r">${x.now}</td>${d.cur?"":`<td class="r">${dec(x.avg)}</td>`}</tr>`).join("")||'<tr><td class="mut" colspan="3">No leads.</td></tr>'}</tbody></table>`:'<p class="mut">No leads.</p>'}</div>
   <div class="card"><h3>Who booked</h3>${B.length?`<table class="tight"><thead><tr><th>Salesperson</th><th class="r">Jobs</th><th class="r">Booked money</th></tr></thead><tbody>${B.map(x=>`<tr><td>${E(x.a)}</td><td class="r">${N(x.won)}</td><td class="r">${money0(N(x.money))}</td></tr>`).join("")}</tbody></table>`:'<p class="mut">No job was booked.</p>'}</div></div>
   <p class="mut sml">Leads count by the day they came in, bookings by the day they booked, moves by the move date. Bad leads are left out. "Usual" is the average of the four weeks before. A job that is cancelled later drops out of its week.</p>`}
async function show(w){S.w=w;const n=++S.run,b=$("#wk_b");if(b&&!S.R)b.innerHTML='<p class="mut" style="padding:20px">Loading…</p>';if(b)b.style.opacity=S.R?.5:1;
  try{const d=await week(w);if(n===S.run&&here()){draw(d);$("#wk_b").style.opacity=1}}catch(e){if(n===S.run&&here()){if(b){b.style.opacity=1;if(!S.R)b.innerHTML='<div class="card">The numbers could not be loaded. <button class="btn sm" data-act="wkgo" data-n="0">Try again</button></div>'}fail(e)}}}
VIEWS.weekly=async()=>{$$("#rail a").forEach(a=>a.classList.toggle("on",a.dataset.r==="home"));const v=$("#view");if(!office()){v.innerHTML=ph("Home","Weekly Review","")+'<div class="card mut">This page is for office logins.</div>';return}
  S.R=null;v.innerHTML=ph("Home","Weekly Review",'<button class="btn noprint" data-act="wkcopy">Copy as text</button> <button class="btn noprint" data-act="wkprint">Print</button>')+`<div class="wk"><div class="wk-t"><button class="btn sm noprint" data-act="wkgo" data-n="-7" aria-label="Week before">‹</button><button class="btn sm noprint" id="wk_next" data-act="wkgo" data-n="7" aria-label="Next week">›</button><span id="wk_h"></span></div><div id="wk_b"></div></div>`;
  await show(S.w||add(mon(today()),-7))};
Object.assign(ACT,{wkgo:el=>{const w=add(S.w||mon(today()),+el.dataset.n);if(w<=mon(today()))return show(w)},wkprint:()=>window.print(),
  wkcopy:async()=>{if(!S.R)return;try{await navigator.clipboard.writeText(text(S.R));toast("Copied")}catch(e){toast("The browser did not allow copying",true)}}});
const bl=window.crmBriefLinks;if(bl)window.crmBriefLinks=()=>{const h=bl();return h?h+'<button class="btn" data-act="bfgo" data-h="weekly">Weekly Review</button> ':h};
const st=document.createElement("style");
st.textContent=`.wk-t{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:0 0 14px}.wk-t #wk_h{display:flex;gap:4px 12px;flex-wrap:wrap;align-items:baseline;margin-left:6px}.wk-t #wk_h b{font-size:18px}
.wk-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin-bottom:14px}#view .wk .card{margin-bottom:14px}#view .wk-g .card{margin:0}.wk-c .wk-n{display:block;font-size:28px;font-weight:600;margin:2px 0 8px}.wk-c table{width:100%;font-size:13px;border-collapse:collapse}.wk-c td{padding:3px 0;border:0;color:var(--muted);background:none}.wk-c td+td{text-align:right;white-space:nowrap}.wk-c td b{color:var(--text);font-weight:500}.wk-c .up{color:var(--good,#1e8e3e)}.wk-c .dn{color:var(--bad)}
.wk h3{margin:0 0 10px}.wk-s ul{margin:0;padding-left:18px}.wk-s li{margin:5px 0;line-height:1.45}.wk-2{display:grid;grid-template-columns:1fr 1fr;gap:14px;align-items:start}.wk .r{text-align:right}
.wk-ch{display:flex;gap:2px;align-items:flex-end}.wk-ch>div{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;min-width:0;height:165px}.wk-ch i{display:block;width:min(70%,44px);background:#2a78d6;opacity:.45;border-radius:4px 4px 0 0}.wk-ch i.on{opacity:1}.wk-ch>div:hover i{opacity:.8}.wk-ch span{font-size:12px;margin-bottom:3px}.wk-ch small{color:var(--muted);font-size:11px;margin-top:6px}
@media(max-width:700px){.wk-2{grid-template-columns:1fr}.wk-ch small{font-size:9px}}`;
document.head.appendChild(st);
})();
