/* Moving CRM — Dispatch module (owned by the "sm" channel thread, branch claude/project-thread-fe82ga).
   Shows Smart Moving's own dispatch board, copied read-only into sm_reference (kinds smd_*),
   in Smart Moving's layout: Resource Calendar (month / week), Scheduling, Customer Confirmation,
   Crew Confirmation, Monitoring and Trips. The copy is read with RPC crm_sm_dispatch.
   While both systems run side by side, Smart Moving is the source; the CRM's own editable board
   is one click away ("CRM board"). If no copy exists yet, the built-in board shows. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const BASE=VIEWS.dispatch;
const CACHE={};
const ST_AB={Alabama:"AL",Alaska:"AK",Arizona:"AZ",Arkansas:"AR",California:"CA",Colorado:"CO",Connecticut:"CT",Delaware:"DE",Florida:"FL",Georgia:"GA",Hawaii:"HI",Idaho:"ID",Illinois:"IL",Indiana:"IN",Iowa:"IA",Kansas:"KS",Kentucky:"KY",Louisiana:"LA",Maine:"ME",Maryland:"MD",Massachusetts:"MA",Michigan:"MI",Minnesota:"MN",Mississippi:"MS",Missouri:"MO",Montana:"MT",Nebraska:"NE",Nevada:"NV","New Hampshire":"NH","New Jersey":"NJ","New Mexico":"NM","New York":"NY","North Carolina":"NC","North Dakota":"ND",Ohio:"OH",Oklahoma:"OK",Oregon:"OR",Pennsylvania:"PA","Rhode Island":"RI","South Carolina":"SC","South Dakota":"SD",Tennessee:"TN",Texas:"TX",Utah:"UT",Vermont:"VT",Virginia:"VA",Washington:"WA","West Virginia":"WV",Wisconsin:"WI",Wyoming:"WY"};
const ab=s=>ST_AB[s]||String(s||"").slice(0,2).toUpperCase();
const n0=v=>Number(v)||0;
const key8=d=>d.replace(/-/g,"");
const isoOf=d=>{const z=new Date(d.getTime()-d.getTimezoneOffset()*6e4);return z.toISOString().slice(0,10)};
const hl=h=>{const hh=Math.floor(h),m=Math.round((h-hh)*60),ap=hh>=12&&hh<24?"p":"a";return (hh%12||12)+(m?":"+String(m).padStart(2,"0"):"")+ap};
const hlong=h=>{const hh=Math.floor(h),m=Math.round((h-hh)*60);return (hh%12||12)+(m?":"+String(m).padStart(2,"0"):"")+(hh>=12&&hh<24?"pm":"am")};
const dk=k=>{const s=String(k);return s.length===8?s.slice(4,6).replace(/^0/,"")+"/"+s.slice(6).replace(/^0/,"")+"/"+s.slice(0,4):""};
const shortName=n=>{const w=String(n||"").trim().split(/\s+/).filter(Boolean);if(!w.length)return "";return w[0]+(w.length>1?" "+w.slice(1).map(x=>x[0].toUpperCase()).join(" "):"")};
const initials=n=>{const w=String(n||"").trim().split(/\s+/).filter(Boolean);return (w[0]?w[0][0]:"")+(w[1]?w[1][0]:"")};
const PAL=["#f7d6e6","#eadcc9","#ddd8f5","#fbe9a8","#d5ecdf","#d6e6f7","#f6dccd"],PALI=["#b0336f","#7a5a32","#5b4bb5","#8a6d00","#2f7a4f","#2d6cc0","#a5502a"];
const hue=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h%PAL.length};
const badge=(txt,seed)=>{const i=hue(seed);return `<span class="dx-av" style="background:${PAL[i]};color:${PALI[i]}">${esc(txt)}</span>`};
const fmtPh=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const cash=v=>{const x=n0(v);return (x<0?"-":"")+"$"+Math.abs(x).toLocaleString("en-US",{minimumFractionDigits:x%1?2:0,maximumFractionDigits:2})};const _cash0=v=>{const x=n0(v);return "$"+x.toLocaleString("en-US",{minimumFractionDigits:x%1?2:0,maximumFractionDigits:2})};
const BOOKED=["Booked","Completed","Closed"];
const onBoard=j=>BOOKED.includes(j.os);
const startH=j=>{if(j.st){const m=String(j.st).match(/T(\d\d):(\d\d)/);if(m)return +m[1]+ +m[2]/60}return j.w&&j.w[1]!=null?n0(j.w[1]):8};
const tName=t=>({LoadOnly:"Load Only",UnloadOnly:"Unload Only",MovingAndPacking:"Moving & Packing",PackingOnly:"Packing Only"}[t]||t||"");

const IC={
 truck:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M3 6h11v9H3zM14 9h4l3 3v3h-7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="7" cy="17" r="1.8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="17" cy="17" r="1.8" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
 wheel:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2" fill="currentColor"/><path d="M4.5 10.5h15M12 14v6" stroke="currentColor" stroke-width="1.6"/></svg>',
 hat:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M4 15a8 8 0 0116 0z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 15h18v2H3z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v4" stroke="currentColor" stroke-width="1.6"/></svg>',
 user:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="12" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M5 20a7 7 0 0114 0" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
 home:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M3 11l9-7 9 7v9h-6v-6H9v6H3z" fill="currentColor"/></svg>',
 pin:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M12 22s7-7.2 7-12a7 7 0 10-14 0c0 4.8 7 12 7 12z" fill="currentColor"/><circle cx="12" cy="10" r="2.4" fill="#fff"/></svg>',
 clock:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5l3 2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
 note:'<svg viewBox="0 0 24 24" class="dx-i"><rect x="4" y="5" width="16" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 10h8M8 14h5" stroke="currentColor" stroke-width="1.6"/></svg>',
 cal:'<svg viewBox="0 0 24 24" class="dx-i"><rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M4 9h16M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.6"/></svg>',
 ev:'<svg viewBox="0 0 24 24" class="dx-i"><rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M8 13h8M12 9v8" stroke="currentColor" stroke-width="1.6"/></svg>',
 crew:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="9" cy="8" r="3" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3 19a6 6 0 0112 0M16 6a3 3 0 010 6M18 19a5 5 0 00-3-4.6" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
 ring:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="12" cy="12" r="7" fill="none" stroke="#8b5cc6" stroke-width="2"/></svg>'
};

/* ---------- CSS ---------- */
const css=document.createElement("style");
css.textContent=`
.dx,.dx-top,.ph{--dxb:#2f6db5;--dxl:#e1e7ef}.dx{font-size:13px}
.dx .dx-i{width:14px;height:14px;vertical-align:-2px;flex:none}
.dx-top{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:-4px 0 6px}
.dx-top .sp{flex:1}
.dx-sync{font-size:11.5px;color:var(--muted)}
.dx-flt{color:var(--dxb);font-size:12.5px;display:inline-flex;gap:3px;align-items:center}
.dx-tog{display:inline-flex;border:1px solid var(--dxb);border-radius:3px;overflow:hidden}.dx-tog button{border:0;background:var(--panel);color:var(--text);padding:6px 12px;font:inherit;cursor:pointer}.dx-tog button.on{background:var(--dxb);color:#fff}
.dx-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));background:var(--panel);border:1px solid var(--dxl);box-shadow:var(--shadow)}
.dx-c{min-height:120px;border-right:1px solid var(--dxl);border-bottom:1px solid var(--dxl);padding:6px 8px 6px 10px;display:flex;flex-direction:column;cursor:pointer;font-size:11.5px}
.dx-c:nth-child(7n){border-right:0}.dx-c:hover{background:rgba(47,109,181,.05)}
.dx-wk .dx-c{min-height:420px}
.dx-dn{display:flex;align-items:center;gap:6px;font-size:14px;font-weight:600}.dx-dn .m{color:var(--dxb);font-weight:500;font-size:12px}.dx-dn .w{font-size:10.5px;font-weight:600}
.dx-dn .t{background:var(--dxb);color:#fff;border-radius:50%;width:22px;height:22px;display:inline-flex;align-items:center;justify-content:center;font-size:12px}
.dx-r{align-self:flex-end;display:flex;gap:4px;align-items:center;font-weight:600;line-height:1.55;color:var(--text)}.dx-r .o{color:#e2711d}.dx-r .dx-i{width:11px;height:11px;color:var(--muted)}
.dx-pb{margin-top:auto;display:flex;align-items:center;gap:8px;padding-top:6px;font-size:10.5px}.dx-pb div{flex:1;height:5px;background:#eef1f5;border-radius:3px;overflow:hidden}.dx-pb i{display:block;height:100%;background:var(--dxb)}
.dx-sch{display:grid;grid-template-columns:205px minmax(0,1fr) 215px;gap:14px;align-items:start}
.dx-box{background:var(--panel);border:1px solid var(--dxl);border-radius:4px;box-shadow:var(--shadow);min-width:0}
.dx-bh{display:flex;align-items:center;padding:12px 12px 8px;font-size:15px;font-weight:600}.dx-bh .sp{flex:1}.dx-bh a,.dx-bh span.l{font-size:12.5px;font-weight:500;color:var(--dxb)}
.dx-tabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--dxl)}.dx-tabs span{padding:8px 0;text-align:center;font-size:12.5px;color:var(--muted)}.dx-tabs span.on{color:var(--text);border-bottom:2px solid var(--dxb);font-weight:500}
.dx-rl{max-height:620px;overflow:auto;padding:8px}
.dx-rc{border:1px solid var(--dxl);border-radius:4px;padding:6px 8px;margin-bottom:6px;display:grid;grid-template-columns:auto 1fr auto;gap:2px 8px;align-items:center}
.dx-rc b{font-size:12px}.dx-rc small{grid-column:2;font-size:9.5px;font-weight:700;color:var(--muted)}.dx-rc .a{grid-column:1/-1;font-size:11px;color:var(--text);opacity:.8}
.dx-av{display:inline-flex;align-items:center;justify-content:center;min-width:20px;height:18px;padding:0 3px;border-radius:5px;font-size:9.5px;font-weight:700}
.dx-dot{width:8px;height:8px;border-radius:50%;background:var(--dxb);display:inline-block}
.dx-addt{display:block;margin:6px auto 10px;color:var(--dxb);font-size:12.5px;text-align:center}
.dx-tl{overflow-x:auto}.dx-tlin{min-width:calc(170px + var(--hrs) * 125px)}
.dx-th,.dx-row{display:grid;grid-template-columns:170px 1fr;border-bottom:1px solid var(--dxl)}
.dx-th .h{display:grid;grid-template-columns:repeat(var(--hrs),1fr);padding:16px 0 12px}.dx-th .h span{font-size:13px;color:var(--muted);padding-left:2px;transform:translateX(-12px)}.dx-th .h span:first-child{transform:none}
.dx-th .n{padding:16px 12px;font-size:12.5px;color:var(--dxb)}
.dx-sn{padding:12px 10px 10px 14px;border-right:1px solid var(--dxl);font-size:11px;color:var(--muted)}
.dx-sn b{display:inline-block;font-size:13px;color:var(--text);font-weight:500;border-bottom:1.5px dashed var(--text);margin-bottom:6px;line-height:1.2}
.dx-ln{display:flex;align-items:center;gap:5px;margin:4px 0;flex-wrap:wrap}.dx-ln i{font-style:italic;font-weight:600}.dx-ln .ch{background:#f1f3f6;border-radius:3px;padding:1px 4px;font-weight:600;color:var(--text);font-size:10.5px}
.dx-lane{position:relative;display:grid;grid-template-columns:repeat(var(--hrs),1fr);min-height:118px}.dx-lane>i{border-right:1px solid #eef1f5}
.dx-j{position:absolute;top:8px;background:#eef3fc;border-left:3px solid var(--dxb);border-radius:2px;padding:5px 8px;font-size:11.5px;overflow:hidden;color:var(--text);line-height:1.5;min-width:118px}
.dx-j .h{display:flex;gap:6px;align-items:center;font-weight:700;white-space:nowrap}.dx-j .h span.nm{overflow:hidden;text-overflow:ellipsis}.dx-j .h .z{margin-left:auto;font-weight:500}
.dx-j div{display:flex;gap:5px;align-items:center;white-space:nowrap;overflow:hidden}.dx-j .ic{gap:9px}.dx-j a{color:inherit}
.dx-j .act{display:inline-block;background:var(--dxb);color:#fff;border-radius:3px;padding:0 5px;font-size:10px;font-weight:600}
.dx-adds{display:block;padding:12px 14px;color:var(--dxb);font-size:12.5px}
.dx-sd{padding:4px 12px 12px;font-size:12px;line-height:1.7}.dx-sd .bt{display:block;width:100%;margin-top:10px;background:#8fb0db;color:#fff;border:0;border-radius:4px;padding:9px;font-weight:600}
.dx-beta{background:#e8effa;color:var(--dxb);font-size:10px;font-weight:700;border-radius:3px;padding:1px 5px;margin-left:6px}
.dx-uj{background:#f6e6f3;border-left:3px solid #9b4f96;border-radius:2px;padding:6px 8px;margin:8px;font-size:11.5px;line-height:1.75}.dx-uj div{display:flex;gap:6px;align-items:center}.dx-uj .h{gap:5px}.dx-uj .sp{flex:1}.dx-uj a{color:inherit}
.dx-notes{border-top:1px solid var(--dxl);padding:10px 12px;font-size:13px;font-weight:600}
.dx-tbl table{font-size:12.5px}.dx-tbl th{font-size:11px;letter-spacing:.03em;text-transform:uppercase;color:var(--muted)}
.dx-st{display:inline-block;border-radius:3px;padding:2px 8px;font-size:11.5px;font-weight:600;color:#fff;white-space:nowrap}.dx-st.no{background:#ef8a2c}.dx-st.ok{background:#3aa26b}
.dx-pg{display:flex;gap:6px;align-items:center;justify-content:flex-end;margin:8px 0}
.dx-sec{display:flex;align-items:center;margin:16px 0 8px}.dx-sec h2{margin:0;font-size:16px}.dx-sec .sp{flex:1}
@media(max-width:1100px){.dx-sch{grid-template-columns:1fr}}
`;
document.head.appendChild(css);

/* ---------- data ---------- */
async function load(from,to){
  const k=from+"|"+to; if(CACHE[k])return CACHE[k];
  const d=await restCall("crm_sm_dispatch",{p:{from,to}},true);
  CACHE[k]=d; return d;
}
async function crmJobs(from,to){try{return await api("calendar",{from,to})}catch(_){return []}}
const byQuote=list=>{const m={};(list||[]).forEach(j=>{if(j.quote_number!=null)m[String(j.quote_number)]=j});return m};
const syncLine=d=>d&&d.synced_at?`<span class="dx-sync">Copied from Smart Moving · ${esc(new Date(d.synced_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}</span>`:"";
const quoteOf=n=>String(n||"").split("-")[0];

function header(title,right,tab,d){
  const tabs=subtabs("dtab",tab,[["rcal","Resource Calendar"],["sched","Scheduling"],["confirm","Customer Confirmation"],["crewc","Crew Confirmation"],["monitor","Monitoring"],["trips","Trips"]]);
  return ph("Dispatch",title,right)+tabs+`<div class="dx-top">${syncLine(d)}<span class="sp"></span><a href="#" class="dx-flt" data-act="dxsrc" data-v="crm" title="The CRM's own editable board">CRM board</a></div>`;
}
const dayNav=day=>`<span class="mut sml">Branch: San Diego</span><button class="btn sm" data-act="daynav" data-d="-1" aria-label="Previous day">‹</button><input type="date" data-chg="dday" value="${day}" style="width:auto" aria-label="Day"><button class="btn sm" data-act="daynav" data-d="1" aria-label="Next day">›</button>`;

/* ---------- Resource Calendar ---------- */
async function rcal(){
  const wk=ST.dxwk==="week", today=BOOT.today;
  let start,end,label;
  if(wk){const t=pd(ST.dxw||today);start=new Date(t);start.setDate(t.getDate()-t.getDay());end=new Date(start);end.setDate(start.getDate()+6);
    label=start.toLocaleDateString("en-US",{month:"short",day:"numeric"})+" – "+end.toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric"})}
  else{const b=new Date((ST.mon||today.slice(0,7))+"-01T12:00:00"),y=b.getFullYear(),m=b.getMonth();start=new Date(y,m,1);start.setDate(1-start.getDay());
    const last=new Date(y,m+1,0);end=new Date(last);end.setDate(last.getDate()+(6-last.getDay()));label=b.toLocaleDateString("en-US",{month:"long",year:"numeric"})}
  const from=isoOf(start),to=isoOf(end),d=await load(from,to);
  if(!d||!(d.summary||[]).length)return false;
  const sum={},cap={};(d.summary||[]).forEach(s=>sum[s.date]=s);(d.capacity||[]).forEach(c=>cap[c.date]=c);
  const tk=key8(today),days=[];for(let x=new Date(start);x<=end;x.setDate(x.getDate()+1))days.push(new Date(x));
  const cells=days.map((x,i)=>{const k=key8(isoOf(x)),s=sum[k]||{},c=cap[k],fut=k>=tk,dn=x.getDate();
    const mon=dn===1?`<span class="m">${x.toLocaleDateString("en-US",{month:"short"}).toUpperCase()}</span>`:"";
    const wd=i<7?`<span class="w">${x.toLocaleDateString("en-US",{weekday:"short"}).toUpperCase()}</span>`:"";
    const num=k===tk?`<span class="t">${dn}</span>`:dn;
    const un=n0(s.totalUnscheduledJobs),bk=n0(s.totalBookedJobs),pct=Math.round(n0(s.percentBooked)*100);
    let rows=`<div class="dx-r" title="Unscheduled / booked jobs"><span class="${un?"o":""}">${un} / ${bk}</span>${IC.cal}</div><div class="dx-r" title="Crew events">${n0(s.totalBookedCrewEvents)}${IC.ev}</div>`;
    if(fut&&c)rows+=`<div class="dx-r" title="Trucks free / total">${n0(c.truckCountToDisplay)} / ${n0(c.totalTruckCount)}${IC.truck}</div><div class="dx-r" title="Drivers free / total">${n0(c.crewDriverCountToDisplay)} / ${n0(c.totalCrewDriverCount)}${IC.wheel}</div><div class="dx-r" title="Crew foremen free / total">${n0(c.foremanCountToDisplay)} / ${n0(c.totalCrewForemanCount)}${IC.hat}</div><div class="dx-r" title="Crew members free / total">${n0(c.crewMemberCountToDisplay)} / ${n0(c.totalCrewMemberCount)}${IC.user}</div>`;
    return `<div class="dx-c" data-act="gotoday" data-d="${isoOf(x)}" tabindex="0"><div class="dx-dn">${mon}${num}${wd}</div>${rows}<div class="dx-pb"><div><i style="width:${Math.min(100,pct)}%"></i></div>${pct}%</div></div>`}).join("");
  const right=`<a class="dx-flt">San Diego ▾</a><a class="dx-flt">All Service Types ▾</a><a class="dx-flt">All Distances ▾</a><span class="dx-tog"><button class="${wk?"":"on"}" data-act="dxwk" data-v="month">Month</button><button class="${wk?"on":""}" data-act="dxwk" data-v="week">Week</button></span>`;
  const nav=`<button class="btn sm" data-act="dxnav" data-d="-1" aria-label="Previous">‹</button><button class="btn sm" data-act="dxnav" data-d="1" aria-label="Next">›</button> `;
  $("#view").innerHTML=header(nav+label,right,"rcal",d)+`<div class="dx"><div class="dx-grid ${wk?"dx-wk":""}">${cells}</div></div>`;
  return true;
}

/* ---------- one day ---------- */
async function dayData(day){
  const [d,crm]=await Promise.all([load(day,day),crmJobs(day,day)]);
  const r=d&&d.days&&d.days[key8(day)];
  return {d,r,stat:(d&&d.static)||{},crm:byQuote(crm)};
}
const person=(S,id)=>(S.people||{})[id]||{n:"",ty:""};
const truckOf=(S,id)=>(S.trucks||{})[id]||{n:"",att:[]};
function jobCard(j,ctx,mon){
  const H0=ctx.H0,HN=ctx.HN,st=Math.max(H0,startH(j)),w=Math.max(1,n0(j.h)),o=ctx.crm[quoteOf(j.n)];
  const org=(j.stops||[]).find(s=>s[3]===1)||(j.stops||[])[0]||[],dst=(j.stops||[]).filter(s=>s[3]===2).pop()||(j.stops||[])[(j.stops||[]).length-1]||[];
  const nm=esc(j.c||""),link=o?`<a href="#" data-act="open" data-id="${o.id}" data-tab="estimate">${esc(j.n)} - ${nm}</a>`:`${esc(j.n)} - ${nm}`;
  return `<div class="dx-j" style="left:${(st-H0)/HN*100}%;width:calc(${Math.min(H0+HN-st,w)/HN*100}% - 4px)" title="${esc(j.n)} · ${nm} · ${n0(j.v)} cft">
    <div class="h">${IC.ring}<span class="nm">${link}</span><span class="z">${esc(dst[2]||"")}</span></div>
    ${mon&&j.act?`<div><span class="act">${esc(j.act)}</span></div>`:""}
    <div>${IC.home} ${esc(j.ms||tName(j.t))}</div>
    <div>${IC.pin} ${esc(org[0]||"")}, ${ab(org[1])} → ${esc(dst[0]||"")}, ${ab(dst[1])}</div>
    <div class="ic"><span>${IC.truck} ${n0(j.nt)}</span><span>${IC.crew} ${n0(j.nc)}</span><span>${IC.clock} ${j.ca!=null?hl(n0(j.ca)):""}</span>${j.dn?`<span title="Dispatch notes">${IC.note}</span>`:""}</div></div>`;
}
function slotRow(sl,jobs,ctx,mon){
  const S=ctx.S,ppl=(sl.cm||[]).map(id=>person(S,id)),by=t=>ppl.filter(p=>p.ty===t).map(p=>`<span class="ch">${esc(shortName(p.n))}</span>`).join("");
  const tr=(sl.tr||[]).map(id=>`<span class="ch">${esc(truckOf(S,id).n.trim())}</span>`).join("");
  const ln=(ic,v,e)=>`<div class="dx-ln">${ic}${v||`<i>${e}</i>`}</div>`;
  const L=ctx.common||{};
  return `<div class="dx-row"><div class="dx-sn"><b>${esc(sl.n)}</b>${ln(IC.truck,tr,"No Trucks")}${ln(IC.wheel,by("Driver"),"No "+(L.driverLabel||"Driver"))}${ln(IC.hat,by("Foreman"),"No "+(L.foremanLabel||"Crew Foreman"))}${ln(IC.user,by("Member"),"No "+(L.memberLabel||"Crew Member"))}</div>
   <div class="dx-lane">${"<i></i>".repeat(ctx.HN)}${jobs.map(j=>jobCard(j,ctx,mon)).join("")}</div></div>`;
}
function timeline(r,ctx,mon){
  const jobs=(r.jobs||[]).filter(onBoard),slots=(r.slots||[]).slice().sort((a,b)=>n0(a.no)-n0(b.no));
  let maxEnd=16;jobs.forEach(j=>{if(j.slot)maxEnd=Math.max(maxEnd,Math.ceil(Math.max(8,startH(j))+Math.max(1,n0(j.h))))});
  ctx.H0=8;ctx.HN=Math.min(16,maxEnd-8+1);
  const hrs=[...Array(ctx.HN)].map((_,i)=>`<span>${hlong(8+i)}</span>`).join("");
  return `<div class="dx-box dx-tl"><div class="dx-tlin" style="--hrs:${ctx.HN}"><div class="dx-th"><div class="n">${mon?"":"Templates"}</div><div class="h">${hrs}</div></div>${slots.map(sl=>slotRow(sl,jobs.filter(j=>j.slot===sl.id),ctx,mon)).join("")}${mon?"":`<span class="dx-adds">+ Add Slot</span>`}</div></div>`;
}
async function sched(mon){
  const day=ST.day||BOOT.today;ST.day=day;
  const {d,r,stat,crm}=await dayData(day);
  if(!r)return false;
  const ctx={S:stat,crm,common:(stat.common&&(stat.common.labels||stat.common))||{}};
  const title=mon?"Monitor":"Schedule";
  if(mon){$("#view").innerHTML=header(title,dayNav(day),"monitor",d)+`<div class="dx">${timeline(r,ctx,true)}</div>`;return true}
  const slotT=new Set(),slotC=new Set();(r.slots||[]).forEach(s=>{(s.tr||[]).forEach(x=>slotT.add(x));(s.cm||[]).forEach(x=>slotC.add(x))});
  const trucks=(r.trucks||[]).filter(t=>t[1]&&!t[3]),crew=(r.crew||[]).filter(c=>c[1]);
  const trCount=trucks.filter(t=>!slotT.has(t[0])).length,crCount=crew.filter(c=>!slotC.has(c[0])).length;
  const slotsOf=(id,f)=>(r.slots||[]).filter(s=>(s[f]||[]).includes(id)).length;
  const res=ST.dres==="crew"?"crew":"trucks";
  const tcard=t=>{const T=truckOf(stat,t[0]),k=slotsOf(t[0],"tr"),w=T.n.trim().split(/\s+/);return `<div class="dx-rc">${badge(w[0][0]+(w[1]?w[1][0]:""),T.n)}<b>${esc(T.n.trim())}${k?` (${k})`:""}</b>${k?'<span class="dx-dot"></span>':"<span></span>"}<small>${+(n0(t[2])/60).toFixed(2)} HRS</small><span class="a">${esc((T.att||[]).join(", "))}</span></div>`};
  const LBL={Driver:"Driver",Foreman:"Crew Foreman",Member:"Crew Member"};
  const ccard=c=>{const p=person(stat,c[0]),k=slotsOf(c[0],"cm");return `<div class="dx-rc">${badge(initials(p.n).toUpperCase(),p.n)}<b>${esc(p.n)}${k?` (${k})`:""}</b>${k?'<span class="dx-dot"></span>':"<span></span>"}<small>${+(n0(c[2])/60).toFixed(2)} HRS</small><span class="a">${esc(LBL[p.ty]||p.ty||"")}</span></div>`};
  const sortT=(a,b)=>truckOf(stat,a[0]).n.localeCompare(truckOf(stat,b[0]).n),sortC=(a,b)=>person(stat,a[0]).n.localeCompare(person(stat,b[0]).n);
  const left=`<div class="dx-box"><div class="dx-bh">Resources<span class="sp"></span><span class="l">Filters</span></div><div class="dx-tabs"><span class="${res==="trucks"?"on":""}" data-act="dres" data-v="trucks" style="cursor:pointer">Trucks (${trCount})</span><span class="${res==="crew"?"on":""}" data-act="dres" data-v="crew" style="cursor:pointer">Crew (${crCount})</span></div>
    <div class="dx-rl">${res==="trucks"?trucks.slice().sort(sortT).map(tcard).join("")+'<span class="dx-addt">+ Add Rental Truck</span>':crew.slice().sort(sortC).map(ccard).join("")}</div></div>`;
  const board=(r.jobs||[]).filter(onBoard),uns=board.filter(j=>!j.slot),placed=board.filter(j=>j.slot),canc=(r.jobs||[]).filter(j=>j.os==="Cancelled");
  const s=r.sum||{},pct=Math.round(n0(s.percentBooked)*100);
  const ujob=j=>{const o=crm[quoteOf(j.n)],org=(j.stops||[]).find(x=>x[3]===1)||[],dst=(j.stops||[]).filter(x=>x[3]===2).pop()||[],win=j.w&&j.w[1]!=null?hlong(n0(j.w[1]))+" - "+hlong(n0(j.w[2])):"";
    return `<div class="dx-uj"><div class="h">${IC.ring}<b>${o?`<a href="#" data-act="open" data-id="${o.id}" data-tab="estimate">${esc(j.n)}</a>`:esc(j.n)}</b>${j.dn?IC.note:""}<span class="sp"></span><b>${esc(win)}</b></div><div>${IC.user} ${esc(j.c||"")}</div><div>${IC.home} ${esc(j.ms||tName(j.t))}</div><div>${IC.cal} ${Math.round(n0(j.v))} cft / ${Math.round(n0(j.wt))}lb</div><div>${IC.pin} ${esc(org[0]||"")}, ${ab(org[1])} → ${esc(dst[0]||"")}, ${ab(dst[1])}</div><div>${IC.note} ${esc(org[2]||"")}</div><div>${IC.truck} ${n0(j.nt)} &nbsp;${IC.user} ${n0(j.nc)} &nbsp;${IC.clock} ${+n0(j.h).toFixed(2)}hrs</div></div>`};
  const strat=((stat.strategies||[])[0]||{}).name||"Balanced";
  const right=`<div><div class="dx-box"><div class="dx-bh">Smart Dispatch<span class="dx-beta">BETA</span></div><div class="dx-sd"><div>${uns.length?uns.length+" job"+(uns.length===1?"":"s")+" waiting."+((r.slots||[]).some(x=>(x.cm||[]).length)?"":" No slot on this board has crew."):"No unscheduled jobs to place"}</div>${placed.length?`<div>📌 ${placed.length} job${placed.length===1?"":"s"} already placed. Smart Dispatch plans around ${placed.length===1?"it":"them"}.</div>`:""}<div style="margin-top:6px">Strategy: <span style="color:var(--dxb)">${esc(strat)} ▾</span></div><div>🔒 Crew member 40 hour weekly limit is on</div><div>🔒 Longest jobs first is off</div><button class="bt" disabled title="Run Smart Dispatch in Smart Moving">Run Smart Dispatch</button></div></div>
   <div class="dx-box" style="margin-top:14px"><div class="dx-bh">Jobs<span class="sp"></span><span class="l" style="margin-right:12px">${pct}% Booked</span><span class="l">Filters</span></div><div class="dx-tabs"><span class="on">Unscheduled (${uns.length})</span><span>Cancelled (${canc.length})</span></div>${uns.map(ujob).join("")||'<div style="min-height:120px"></div>'}<div class="dx-notes">Today's Notes${n0(r.notes)?` (${n0(r.notes)})`:""}</div></div></div>`;
  const pub=`<button class="btn pri sm" disabled title="Publish in Smart Moving while both run">Publish</button>`;
  $("#view").innerHTML=header(title,pub+dayNav(day),"sched",d)+`<div class="dx"><div class="dx-sch">${left}${timeline(r,ctx,false)}${right}</div></div>`;
  return true;
}

/* ---------- confirmations ---------- */
async function confirm(){
  const day=ST.day||BOOT.today;ST.day=day;
  const {d,r,crm}=await dayData(day);if(!r)return false;
  const rows=(r.jc||[]).map(j=>{const q=String(j.n||"").split("-")[0],o=crm[q]||crm[quoteOf((r.jobs||[]).find(x=>x.id===j.id)?.n)]||null,jb=(r.jobs||[]).find(x=>x.id===j.id)||{},st=j.stops||[],a=st[0]||[],b=st[st.length-1]||[];
    const lnk=t=>o?`<a href="#" data-act="open" data-id="${o.id}" data-tab="estimate">${t}</a>`:t,phn=fmtPh(o&&o.phone);
    return `<tr><td>${lnk(esc(jb.n||j.n||""))}</td><td>${esc(tName(j.t))}</td><td><span class="dx-st ${j.conf?"ok":"no"}">${j.conf?"Confirmed":"Not Confirmed"}</span></td><td>${lnk(esc(j.c||""))}</td><td class="nw">${phn?`<a href="tel:${esc(phn.replace(/\D/g,""))}">${esc(phn)}</a>`:""}</td><td>${esc(a[0]||"")} ${esc(a[1]||"")} → ${esc(b[0]||"")} ${esc(b[1]||"")}</td><td class="nw">${n0(j.h)} hours / ${cash(j.cost)}</td><td class="nw">${n0(j.nt)||n0(j.nc)?`${IC.truck} ${n0(j.nt)} &nbsp;${IC.user} ${n0(j.nc)}`:""}</td><td class="nw">${Math.round(n0(j.v))}cft / ${Math.round(n0(j.wt))}lb</td><td>${esc(j.src||"")}</td><td>${esc(j.sn||"")}</td></tr>`}).join("");
  $("#view").innerHTML=header("Schedule",`<button class="btn sm" disabled title="Send reminders from Smart Moving">Send Reminders</button>`+dayNav(day),"confirm",d)+
   `<div class="dx dx-tbl"><div class="tw"><table><thead><tr><th>Job #</th><th>Job Type</th><th>Confirmation</th><th>Customer Name</th><th>Customer Phone</th><th>Location</th><th>Duration/Cost</th><th>Crew</th><th>Weight/Cubic Feet</th><th>Source</th><th>Assigned To</th></tr></thead><tbody>${rows||'<tr><td colspan="11" class="mut">No jobs to confirm on this day.</td></tr>'}</tbody></table></div></div>`;
  return true;
}
async function crewc(){
  const day=ST.day||BOOT.today;ST.day=day;
  const {d,r,stat}=await dayData(day);if(!r)return false;
  const rows=(r.cc||[]).slice().sort((a,b)=>String(person(stat,a.id).n||a.n).localeCompare(String(person(stat,b.id).n||b.n))).map(c=>{const p=person(stat,c.id),f=c.first||{};return `<tr><td><span class="dx-st ${c.ok?"ok":"no"}">${c.ok?"Confirmed":"Not Confirmed"}</span></td><td>${esc(p.n||c.n||"")}</td><td class="nw">${esc(fmtPh(c.ph||p.ph||""))}</td><td>${n0(c.cnt)}</td><td class="nw">${f.startTime!=null?hlong(n0(f.startTime))+" - "+hlong(n0(f.endTime)):""}</td><td>${esc(c.as||"")}</td></tr>`}).join("");
  $("#view").innerHTML=header("Crew Confirmations",`<button class="btn sm" disabled title="Resend from Smart Moving">Resend Confirmations</button>`+dayNav(day),"crewc",d)+
   `<div class="dx dx-tbl"><div class="tw"><table><thead><tr><th>Status</th><th>Name</th><th>Mobile</th><th>Number of Jobs/Crew Events</th><th>First Arrival Time</th><th>Assigned To</th></tr></thead><tbody>${rows||'<tr><td colspan="6" class="mut">No crew scheduled on this day.</td></tr>'}</tbody></table></div></div>`;
  return true;
}

/* ---------- trips ---------- */
async function trips(){
  const t=BOOT.today,d=await load(t,t),T=d&&d.trips;if(!T)return false;
  const list=T.trips||[],opps=((T.opps||{}).pageResults||[]).filter(o=>!o.assignedTripId),pg=Math.max(0,ST.dxtp||0),per=10,pages=Math.max(1,Math.ceil(opps.length/per)),p=Math.min(pg,pages-1);
  const used=tr=>(tr.opportunities||[]).reduce((a,o)=>a+n0(o.volume),0);
  const trow=tr=>`<tr><td>› ${esc(tr.name||"")}</td><td>${esc(tr.branchName||"")}</td><td>${esc(tr.route||"–")}</td><td class="nw">${Math.round(used(tr))} / ${n0(tr.capacity)} cuft</td><td>${dk(tr.departureDate)}</td><td>${dk(tr.returnDate)}</td><td>${esc(tr.notes||"")}</td></tr>`;
  const ti=o=>o.tripInfo||{},dt=v=>v?esc(String(v).slice(0,10)):"Not Set",dash=v=>v?esc(v):"–";
  const orow=o=>`<tr><td>${esc(o.quoteNumber)}</td><td>${n0(o.opportunityBalance)?cash(o.opportunityBalance):"–"}</td><td class="nw">${n0(o.volume)} cuft</td><td class="nw">${n0(o.weight)} lbs</td><td>${esc(o.customerName||"")}</td><td>${esc(o.originCity||"")} ${esc(o.originState||"")} → ${esc(o.destinationCity||"")} ${esc(o.destinationState||"")}</td><td>${dash(ti(o).pickupWindowRangeShort||ti(o).pickupDateRangeShort)}</td><td style="color:var(--dxb)">${dt(ti(o).confirmedPickupDate)}</td><td>${dash(ti(o).deliveryWindowRangeShort||ti(o).deliveryDateRangeShort)}</td><td style="color:var(--dxb)">${dt(ti(o).confirmedDeliveryDate)}</td></tr>`;
  const pgs=[...Array(pages)].map((_,i)=>`<button class="btn sm ${i===p?"pri":""}" data-act="dxtp" data-d="${i-p}">${i+1}</button>`).join("");
  $("#view").innerHTML=header("Trips",`<a class="dx-flt" style="color:#2f6db5">Active Trips</a><span class="mut sml">Branch: San Diego</span><button class="btn sm" disabled title="Create trips in Smart Moving">+ Create Trip</button>`,"trips",d)+
   `<div class="dx dx-tbl"><div class="dx-sec"><h2>Trips</h2></div><div class="tw"><table><thead><tr><th>Name</th><th>Branch</th><th>Route</th><th>Capacity</th><th>Departure</th><th>Return</th><th>Notes</th></tr></thead><tbody>${list.map(trow).join("")||'<tr><td colspan="7" class="mut">No active trips.</td></tr>'}</tbody></table></div>
   <div class="dx-sec" style="margin-top:28px"><h2>Unassigned Long Distance Jobs</h2></div><div class="tw"><table><thead><tr><th>Quote #</th><th>Opportunity Balance</th><th>Volume</th><th>Weight</th><th>Customer Name</th><th>Route</th><th>Pick-up Window</th><th>Confirmed Pick-up Date</th><th>Delivery Window</th><th>Confirmed Delivery Date</th></tr></thead><tbody>${opps.slice(p*per,p*per+per).map(orow).join("")||'<tr><td colspan="10" class="mut">None.</td></tr>'}</tbody></table></div>
   <div class="dx-pg" style="justify-content:flex-start"><button class="btn sm" data-act="dxtp" data-d="-1" ${p?"":"disabled"}>« Previous</button>${pgs}<button class="btn sm" data-act="dxtp" data-d="1" ${p<pages-1?"":"disabled"}>Next »</button></div></div>`;
  return true;
}

/* ---------- route ---------- */
VIEWS.dispatch=async()=>{
  if(ST.dxsrc==="crm"){await BASE();const h=document.querySelector("#view .subtabs");if(h){const a=document.createElement("div");a.className="dx-top";a.innerHTML='<span class="dx-sync">The CRM\'s own board</span><span style="flex:1"></span><a href="#" class="dx-flt" data-act="dxsrc" data-v="sm">Smart Moving board</a>';h.after(a)}return}
  await reboot();
  const tab=ST.disp==="board"?"sched":ST.disp||"sched";ST.disp=tab;
  let ok=false;
  try{
    ok=tab==="rcal"?await rcal():tab==="confirm"?await confirm():tab==="crewc"?await crewc():tab==="trips"?await trips():await sched(tab==="monitor");
  }catch(e){console.error(e);ok=false}
  if(!ok)return BASE();
};
Object.assign(ACT,{
  dxsrc:el=>{ST.dxsrc=el.dataset.v==="crm"?"crm":"";route()},
  dxwk:el=>{ST.dxwk=el.dataset.v;if(el.dataset.v==="week")ST.dxw=ST.dxw||BOOT.today;route()},
  dxnav:el=>{const d=+el.dataset.d;if(ST.dxwk==="week"){ST.dxw=addDays(ST.dxw||BOOT.today,7*d)}else{const b=new Date((ST.mon||BOOT.today.slice(0,7))+"-15T12:00:00");b.setMonth(b.getMonth()+d);ST.mon=b.toISOString().slice(0,7)}route()},
  dxtp:el=>{ST.dxtp=Math.max(0,(ST.dxtp||0)+ +el.dataset.d);route()},
  gotoday:el=>{ST.day=el.dataset.d;ST.disp="sched";route()}
});
})();
