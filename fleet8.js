/* ============ Fleet & GPS, part 8 (loads after the other fleet files): one page about one driver.
   Click a driver's name on any fleet page: miles, score, safety events, trucks, trips and papers for the last 28 days.
   Reads what the other pages already read. No database change. ============ */
(function(){
if(!window.FLX||!FLX.filesBox)return;const X=window.FLX,{FL,M2,num,n2,hmS,mdy,dOnly,today,dshift,behName,vCell,isAdmin,fail}=X;
document.head.insertAdjacentHTML("beforeend",`<style id="f8css">.f8-k{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}.f8-k div{border:1px solid #e6e8eb;border-radius:8px;padding:10px 12px}.f8-k b{display:block;font-size:20px;font-weight:600}.f8-k small{color:#6b7280;font-size:12.5px}
.f8 h3{font-size:15px;margin:18px 0 6px}.f8 .mo-t td,.f8 .mo-t th{padding-left:0}.f8-t{overflow-x:auto}.f8-t table{min-width:620px}.f8-c{display:flex;gap:8px;flex-wrap:wrap}@media(max-width:700px){.f8-k{grid-template-columns:1fr 1fr}}</style>`);
const same=(a,b)=>String(a||"").trim().toLowerCase()===String(b||"").trim().toLowerCase(),team=(action,p)=>restCall("crm_fleet_team",{p:{...(p||{}),action}},true);
let turn=0;
ACT.f8drv=async el=>{const n=el.dataset.n,me=++turn,c=today(),a=dshift(c,-27);if(!n)return;
  modal(`<div class="f8"><h2>${esc(n)}</h2><p class="mut">Loading…</p></div>`,true);const box=document.querySelector("#modal .f8");
  let w,tr,q,tc;try{[w,tr,q,tc]=await Promise.all([team("week",{from:a,to:c}),M2("trips",{from:a,to:c}),isAdmin()?team("quals"):null,team("timecards",{from:a,to:c}).catch(()=>[])])}catch(e){if(me===turn&&box.isConnected){closeModal();fail(e)}return}
  if(me!==turn||!box.isConnected)return;/* closed, or another name was pressed */
  const r=w.rows.find(x=>same(x.name,n)),old=w.before.find(x=>same(x.name,n)),mine=tr.filter(t=>same(t.driver,n)),tk={};
  mine.forEach(t=>{const o=tk[t.vehicle_id]=tk[t.vehicle_id]||{id:t.vehicle_id,no:t.number,mi:0,k:0};o.mi+=Number(t.miles||0);o.k++});
  const docs=q?q.docs.filter(d=>same(d.person,n)):[],soon=dshift(c,30),need=q&&q.rule&&(q.rule.drivers||[]).some(x=>same(x,n))?(q.rule.types||[]).filter(t=>!docs.some(d=>same(d.type,t))):q&&!q.rule&&!docs.length?["Driver license"]:[],
    /* a renewed paper hides the old one */cur=docs.filter(d=>!docs.some(z=>z!==d&&same(z.type,d.type)&&z.expires_on&&(!d.expires_on||z.expires_on>d.expires_on))),wh=(tc||[]).filter(x=>same(x.name,n)),hw=wh.reduce((s,x)=>s+Number(x.hours||0),0),log=X.coachList?X.coachList(n):"";
  const chip=(t,k,id)=>`<button class="mo-chip ${k}" style="border:0;cursor:pointer" data-act="fxdoc" data-o="driver" data-w="${esc(n)}" data-t="${esc(t)}" ${id?`data-id="${esc(id)}"`:""}>`;
  const kinds=Object.entries((r&&r.kinds)||{}).sort((x,y)=>y[1]-x[1]);
  box.innerHTML=`<h2>${esc(n)}</h2><p class="mut">${dOnly(a)} to ${dOnly(c)}</p>
   ${r?`<div class="f8-k"><div><b>${r.score==null?"—":r.score}</b><small>Score${old&&old.score!=null?`, ${old.score} the 28 days before`:""}</small></div><div><b>${num(r.miles)}</b><small>Miles</small></div><div><b>${hmS(r.secs)}</b><small>Driving, ${r.days} day${r.days===1?"":"s"}</small></div><div><b>${r.events}</b><small>Safety event${r.events===1?"":"s"}${r.high?`, ${r.high} high`:""}</small></div></div>
    <p><b>What happened:</b> ${kinds.map(([k,v])=>esc(behName({type:k}))+(v>1?" ×"+v:"")).join(", ")||"No safety events."}</p>`:mine.length?"":`<p>No trips are marked as driven by ${esc(n)} in these days. <a class="mo-ln" data-act="f8go" data-s="fleet" data-t="whod">Mark who drove</a></p>`}
   ${mine.length?`<h3>Trucks</h3><div class="f8-c">${Object.values(tk).sort((x,y)=>y.mi-x.mi).map(t=>`<span class="mo-chip k">Truck ${esc(t.no||t.id)}: ${num(t.mi)} mi, ${t.k} trip${t.k===1?"":"s"}</span>`).join("")}</div>
    <h3>Latest trips</h3><div class="f8-t"><table class="mo-t"><thead><tr><th>When</th><th>From</th><th>To</th><th>Truck</th><th class="r">Miles</th></tr></thead><tbody>${mine.slice().sort((x,y)=>String(y.start).localeCompare(String(x.start))).slice(0,8).map(t=>`<tr class="ck" data-act="movp" data-id="${esc(t.vehicle_id)}" data-t="history" data-d="${new Date(t.start).toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"})}"><td>${mdy(t.start)}</td><td>${esc(t.origin||"")}</td><td>${esc(t.destination||"")}</td><td>${esc(t.number||"")}</td><td class="r">${n2(t.miles)}</td></tr>`).join("")}</tbody></table></div>`:""}
   ${hw?`<p><b>Hours worked:</b> ${hmS(hw*3600)} over ${new Set(wh.map(x=>x.day)).size} day${new Set(wh.map(x=>x.day)).size===1?"":"s"}, from the clock-ins on the phone page.</p>`:""}
   ${q?`<h3>Papers</h3><div class="f8-c">${cur.map(d=>`${chip(d.type,!d.expires_on||d.expires_on>soon?"g":d.expires_on<c?"r":"y",d.id)}${esc(d.type)}${d.expires_on?(d.expires_on<c?", expired ":", good until ")+dOnly(d.expires_on):""}</button>`).join("")}${need.map(t=>chip(t,"r")+esc(t)+" missing</button>").join("")}${docs.length||need.length?"":'<span class="mut">No papers on file.</span>'}</div>`:""}${log?`<h3>Coaching</h3>${log}`:""}
   <div class="fx-act"><button class="btn" data-act="f8go" data-s="fuel" data-t="fdrivers">Fuel</button><button class="btn" data-act="sogo" data-k="speeding" data-a="${a}" data-b="${c}" data-drv="${esc(n)}">Speeding</button><button class="btn" data-act="sogo" data-k="sevents" data-a="${a}" data-b="${c}" data-drv="${esc(n)}">Safety events</button><button class="btn" data-act="f8go" data-s="messages" data-t="msgs" data-n="${esc(n)}">Messages</button><button class="btn pri" data-act="closemodal">Close</button></div>`};
ACT.f8go=async el=>{const{s,t,n}=el.dataset;if(n){el.disabled=true;let ps;try{ps=await restCall("crm_fleet3",{p:{action:"people"}},true)}catch(e){el.disabled=false;return fail(e)}el.disabled=false;const to=ps.filter(x=>same(x.name,n)),p=to.find(x=>x.via==="crew")||to[0];
  if(!p)return toast(n+" has no phone page yet and is not in Motive. Make a link in Crew App first.",true);FL.ysel=p.via+"|"+p.name;FL.ychat=1}closeModal();X.open(s,t)};
if((location.hash||"").slice(1)==="fleet"&&document.querySelector(".mo-nav"))VIEWS.fleet().catch(fail);
})();
