/* Office screen (Dec 26, 2026), like the wallboards of HubSpot, Close and ServiceTitan: #tv shows today's sales on a TV or a second monitor.
   New leads nobody has answered yet with a running clock, today's leads, estimates and bookings, the month so far, and who booked what. Refreshes by itself. Reads only (crm_home_sm, crm_next, crm_sales goals).
   Customers are shown by first name only and with no phone number, because visitors can see the screen. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const E=s=>esc(s==null?"":String(s)),here=()=>(location.hash||"").slice(1)==="tv";
let D={},tick=0,every=0,lock=null,at=0;
const first=n=>String(n||"New lead").trim().split(/\s+/)[0]||"New lead";
const span=ms=>{const m=Math.max(0,Math.floor(ms/6e4));return m<60?m+" min":m<1440?Math.floor(m/60)+" h "+String(m%60).padStart(2,"0")+" min":Math.floor(m/1440)+" day"+(m>=2880?"s":"")};
const wait=()=>((D.next||{}).rows||[]).filter(r=>!r.skip&&!r.out).sort((a,b)=>new Date(b.created)-new Date(a.created));
const back=()=>((D.next||{}).rows||[]).filter(r=>!r.skip&&r.out&&r.in&&new Date(r.in)>new Date(r.out)).sort((a,b)=>new Date(b.in)-new Date(a.in));
async function load(){const m=new Date().toLocaleDateString("en-CA",{timeZone:"America/Los_Angeles"}).slice(0,7);
  const R=await Promise.allSettled([restCall("crm_home_sm",{p:{action:"sum",branches:[]}},true),restCall("crm_next",{p:{}},true),restCall("crm_sales",{action:"goals",p:{month:m}},true)]);
  ["home","next","goal"].forEach((k,i)=>{if(R[i].status==="fulfilled"&&R[i].value)D[k]=R[i].value});if(R.some(r=>r.status==="fulfilled"))at=Date.now();else throw R[0].reason}
function draw(){const v=$("#tv");if(!v)return;const h=D.home||{},a=h.act||{},g=D.goal||{},t=g.totals||{},goal=+((g.goals||{}).revenue)||0,W=wait(),B=back(),n=k=>(a[k]||[0,0,0]),amt=+t.booked_amt||0;
  const now=new Date(),L=(h.leaders||[]).slice(0,4),mx=Math.max(1,...L.map(x=>+x.amt||0));
  const li=(r,ts,hot)=>`<li class="${Date.now()-new Date(ts)<36e5?"fresh":""}"><b>${E(first(r.name))}</b><span>${E([r.from&&r.to?r.from+" to "+r.to:r.from||r.to||"",r.src].filter(Boolean).join(" · "))}</span><time data-ts="${E(ts)}" class="${hot?"hot":""}">${span(Date.now()-new Date(ts))}</time></li>`;
  v.innerHTML=`<header><img src="logo.png" alt="" onerror="this.remove()"><div class="tv-d">${now.toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",weekday:"long",month:"long",day:"numeric"})}</div><div class="tv-c">${now.toLocaleTimeString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"2-digit"})}</div><button data-act="tvfull">Full screen</button><button data-act="tvexit">Close</button></header>
  <section class="tv-k">${[["Leads today",n("lead")[0],n("lead")[2]],["Estimates today",n("quote")[0],n("quote")[2]],["Booked today",n("booked")[0],n("booked")[2]],["Jobs today",h.jobs_today==null?"—":h.jobs_today,null]].map(x=>`<div><b>${E(x[1])}</b><span>${x[0]}</span>${x[2]==null?"":`<small>${E(x[2])} this month</small>`}</div>`).join("")}</section>
  <section class="tv-m"><div class="tv-p"><h2>Waiting for a first answer <i>${W.length}</i></h2>${W.length?`<ul>${W.slice(0,7).map(r=>li(r,r.created,1)).join("")}</ul>${W.length>7?`<p>and ${W.length-7} more</p>`:""}`:'<p class="ok">Every open lead has been answered.</p>'}</div>
  <div class="tv-p"><h2>Customer wrote or called last <i>${B.length}</i></h2>${B.length?`<ul>${B.slice(0,7).map(r=>li(r,r.in,0)).join("")}</ul>${B.length>7?`<p>and ${B.length-7} more</p>`:""}`:'<p class="ok">Nobody is waiting for a reply.</p>'}</div>
  <div class="tv-p"><h2>${now.toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"long"})}</h2>${D.goal?`<div class="tv-g"><b>${money0(amt)}</b> booked${t.booked!=null?`, ${E(t.booked)} job${+t.booked===1?"":"s"}`:""}</div>${goal?`<div class="tv-b"><i style="width:${Math.min(100,amt/goal*100)}%"></i></div><p>${Math.round(amt/goal*100)}% of the ${money0(goal)} goal</p>`:""}`:""}
   ${L.length?`<h3>Booked this month</h3>${L.map(x=>`<div class="tv-l"><span>${E(x.name)}</span><span>${money0(x.amt)}</span><div class="tv-b"><i style="width:${(+x.amt||0)/mx*100}%"></i></div></div>`).join("")}`:""}</div></section>
  <footer>${Date.now()-at>6e5?`<b>No new numbers since ${new Date(at).toLocaleTimeString("en-US",{timeZone:"America/Los_Angeles",hour:"numeric",minute:"2-digit"})}. Check the internet.</b>`:"Refreshes by itself every 2 minutes. The numbers at the top can be up to 35 minutes old."}</footer>`}
const stay=async()=>{try{if(here()&&document.visibilityState==="visible"&&navigator.wakeLock&&!lock){lock=await navigator.wakeLock.request("screen");lock.addEventListener("release",()=>{lock=null})}}catch(_){}};
function leave(){clearInterval(tick);clearInterval(every);tick=every=0;const v=$("#tv");if(v)v.remove();if(lock)lock.release().catch(()=>{});if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}
VIEWS.tv=async()=>{await reboot();if(!here())return;$("#view").innerHTML=ph("Sales","Office screen")+'<p class="mut">Open.</p>';
  if(!$("#tv")){const v=document.createElement("div");v.id="tv";v.innerHTML='<p style="margin:auto">Loading…</p>';document.body.appendChild(v)}
  try{await load()}catch(e){if(!here())return leave();fail(e)}if(!here())return leave();draw();stay();
  if(!tick){tick=setInterval(()=>{if(!here())return leave();draw()},3e4);every=setInterval(()=>load().then(draw).catch(()=>draw()),12e4)}};
ACT.tvexit=()=>{leave();go("callnext")};ACT.tvfull=()=>{const v=$("#tv");if(v&&v.requestFullscreen)v.requestFullscreen().catch(()=>{})};
window.addEventListener("hashchange",()=>{if(!here())leave()});document.addEventListener("visibilitychange",stay);
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("#tv")&&!document.fullscreenElement)ACT.tvexit()});
const st=document.createElement("style");
st.textContent=`#tv{position:fixed;inset:0;z-index:300;background:#0e1620;color:#eef3f8;display:flex;flex-direction:column;gap:1.6vh;padding:2vh 2vw;font-size:clamp(14px,1.25vw,30px);line-height:1.35;overflow:auto}
#tv header{display:flex;align-items:center;gap:1.2vw}#tv header img{height:4.6vh;min-height:30px}#tv .tv-d{flex:1;color:#a9b8c8}#tv .tv-c{font-size:1.9em;font-weight:600;font-variant-numeric:tabular-nums}#tv button{font:inherit;font-size:.8em;background:transparent;color:#a9b8c8;border:1px solid #34465a;border-radius:8px;padding:.45em .9em;cursor:pointer}#tv button:hover,#tv button:focus-visible{color:#fff;border-color:#7fb2f0}
#tv .tv-k{display:grid;grid-template-columns:repeat(4,1fr);gap:1vw}#tv .tv-k>div,#tv .tv-p{background:#172330;border-radius:12px;padding:1.6vh 1.3vw;min-width:0}#tv .tv-k b{display:block;font-size:3.4em;line-height:1.05;font-weight:600;font-variant-numeric:tabular-nums}#tv .tv-k small{display:block;color:#a9b8c8;font-size:.85em}
#tv .tv-m{flex:1;display:grid;grid-template-columns:1.15fr 1.15fr .9fr;gap:1vw;align-items:stretch}#tv h2{font-size:1.15em;margin:0 0 1vh;font-weight:600;color:#fff}#tv h2 i{font-style:normal;color:#a9b8c8;margin-left:.4em}#tv h3{font-size:.95em;margin:2.2vh 0 .8vh;color:#a9b8c8;font-weight:600}
#tv ul{list-style:none;margin:0;padding:0}#tv li{display:grid;grid-template-columns:1fr auto;gap:0 1em;padding:.9vh 0;border-top:1px solid #26374a}#tv li b{font-size:1.15em;font-weight:600;overflow:hidden;text-overflow:ellipsis}#tv li span{grid-column:1;color:#a9b8c8;font-size:.86em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#tv time{grid-column:2;grid-row:1/3;align-self:center;font-size:1.2em;font-weight:600;font-variant-numeric:tabular-nums}#tv time.hot{color:#ffb35c}#tv li.fresh time.hot{color:#ff7d6e}
#tv p{color:#a9b8c8;margin:.8vh 0 0}#tv p.ok{color:#7fd6a0;font-size:1.1em}#tv .tv-g b{font-size:2.2em;font-weight:600}#tv .tv-b{height:.6em;background:#26374a;border-radius:4px;overflow:hidden;margin-top:.5em}#tv .tv-b i{display:block;height:100%;background:#4e9af1;border-radius:4px}#tv .tv-l{display:grid;grid-template-columns:1fr auto;margin-top:1.2vh}#tv .tv-l .tv-b{grid-column:1/-1}#tv footer{color:#8596a8;font-size:.8em}#tv footer b{color:#ffb35c}
@media(max-width:900px){#tv .tv-k{grid-template-columns:1fr 1fr}#tv .tv-m{grid-template-columns:1fr;flex:none}#tv header{flex-wrap:wrap}}`;
document.head.appendChild(st);
})();
