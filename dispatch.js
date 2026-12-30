/* Moving CRM — Dispatch module (owned by the "sm" channel Dispatch/calendar thread, branch claude/project-thread-d3ff41).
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
const PAL=["#c7ddce","#d69ca5","#ddc3b0","#bdd99b","#d2ccf8","#9ad29a","#eba5d1","#a8d3f2","#f3d38f","#b9c7e8"],PALI=PAL.map(()=>"rgba(0,0,0,.87)"); /* Smart Moving profile-circle colours */
const hue=s=>{let h=0;for(const c of String(s))h=(h*31+c.charCodeAt(0))>>>0;return h%PAL.length};
const badge=(txt,seed)=>{const i=hue(seed);return `<span class="dx-av" style="background:${PAL[i]};color:${PALI[i]}">${esc(txt)}</span>`};
const fmtPh=p=>{const d=String(p||"").replace(/\D/g,"").replace(/^1(?=\d{10}$)/,"");return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:String(p||"")};
const cash=v=>{const x=n0(v);return (x<0?"-":"")+"$"+Math.abs(x).toLocaleString("en-US",{minimumFractionDigits:x%1?2:0,maximumFractionDigits:2})};const _cash0=v=>{const x=n0(v);return "$"+x.toLocaleString("en-US",{minimumFractionDigits:x%1?2:0,maximumFractionDigits:2})};
const BOOKED=["Booked","Completed","Closed"];
const onBoard=j=>BOOKED.includes(j.os);
const startH=j=>{if(j.st){const m=String(j.st).match(/T(\d\d):(\d\d)/);if(m)return +m[1]+ +m[2]/60}return j.w&&j.w[1]!=null?n0(j.w[1]):8};
/* job colours by job type, with Smart Moving's own shades; intrastate red and interstate purple stay as they were asked for. A person can pick another colour for one job (jobs[key].col). */
const JCOL={storage:["Storage","#fbd75b"],intra:["Intrastate","#d93636"],inter:["Interstate","#7b4fc4"],pack:["Packing","#ffb878"],comm:["Commercial","#51b749"],local:["Moving","#5484ed"]};
/* Settings, Service Types */
const svcL=()=>(window.crmServices&&crmServices())||lines(SET.service_types||"");
const JPICK=["#5484ed","#a4bdfc","#46d6db","#7ae7bf","#51b749","#fbd75b","#ffb878","#ff887c","#dc2127","#dbadff","#e1e1e1"];
function jKind(svc,mt,stopTypes){svc=String(svc||"");mt=String(mt||"");
  if(/storage/i.test(svc)||(stopTypes||[]).some(x=>/warehouse|storage facility/i.test(String(x||""))))return "storage";
  if(/inter/i.test(mt))return "inter";if(/intra|long/i.test(mt))return "intra";
  if(/^pack/i.test(svc))return "pack";if(/^commercial/i.test(svc))return "comm";return "local"}
const jHex=k=>(window.crmServiceColor&&crmServiceColor({storage:"StorageInBound",pack:"Packing",comm:"Commercial",local:"Moving"}[k]))||(JCOL[k]||JCOL.local)[1];
const jStyle=(k,col,p)=>{const c=JPICK.includes(col)?col:jHex(k);return `background:color-mix(in srgb,${c} ${p||8.2}%,var(--panel));border-left-color:${c};`};
const jCol=J=>(B.row&&B.row.jobs&&B.row.jobs[J.key]||{}).col;
const jLegend=()=>`<span class="dx-leg">${Object.entries(JCOL).map(([k,c])=>`<span><i style="background:${jHex(k)}"></i>${c[0]}</span>`).join("")}</span>`;
const tName=t=>({LoadOnly:"Load Only",UnloadOnly:"Unload Only",MovingAndPacking:"Moving & Packing",PackingOnly:"Packing Only"}[t]||t||"");

const IC={
 box:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M12 2l9 5v10l-9 5-9-5V7zm0 2.3L5.4 8 12 11.7 18.6 8zM5 9.7v6.1l6 3.4v-6.1zm14 0l-6 3.4v6.1l6-3.4z" fill="currentColor"/></svg>',
 map:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6 0v12l6 2V7z" fill="currentColor"/></svg>',
 glass:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M6 2h12v5l-4 5 4 5v5H6v-5l4-5-4-5zm2 2v2.3l4 5 4-5V4zm4 9.7l-4 5V20h8v-1.3z" fill="currentColor"/></svg>',
 print:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M7 3h10v4H7zM5 8h14a2 2 0 012 2v6h-4v4H7v-4H3v-6a2 2 0 012-2zm4 7v3h6v-3z" fill="currentColor"/></svg>',
 grid:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M4 4h16v16H4zm2 2v4h5V6zm7 0v4h5V6zm-7 6v6h5v-6zm7 0v6h5v-6z" fill="currentColor"/></svg>',
 spark:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M12 3a9 9 0 019 9h-2a7 7 0 10-7 7v2a9 9 0 010-18zm0 5a4 4 0 014 4h-2a2 2 0 10-2 2v2a4 4 0 010-8z" fill="currentColor"/></svg>',
 copy:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M8 7V3h12v14h-4v4H4V7zm2 0h6v8h2V5h-8zm-4 2v10h8V9z" fill="currentColor"/></svg>',
 eye:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M12 5c5 0 9 4 10 7-1 3-5 7-10 7S3 15 2 12c1-3 5-7 10-7zm0 3a4 4 0 100 8 4 4 0 000-8z" fill="currentColor"/></svg>',
 sync:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M12 4a8 8 0 017.7 6H22l-3.5 4L15 10h2.6A6 6 0 006.3 9L4.6 8A8 8 0 0112 4zm-7.5 6L8 14H5.4a6 6 0 0011.3 1l1.7 1A8 8 0 014.3 14H2z" fill="currentColor"/></svg>',
 pin:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M15 3l6 6-2 1-3 3 1 5-2 2-4-4-5 5-1-1 5-5-4-4 2-2 5 1 3-3z" fill="currentColor"/></svg>',
 lock:'<svg viewBox="0 0 24 24" class="dx-i"><rect x="5" y="10" width="14" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 10V7a4 4 0 018 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
 tag:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M3 12V4h8l10 10-8 8z" fill="currentColor"/><circle cx="7.5" cy="8" r="1.6" fill="#fff"/></svg>',
 info:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 11v6M12 7.5v.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
 pen:'<svg viewBox="0 0 24 24" class="dx-i"><path d="M4 20h4L19 9l-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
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
 ring:'<svg viewBox="0 0 24 24" class="dx-i"><circle cx="12" cy="12" r="7" fill="none" stroke="#9b59b6" stroke-width="2"/></svg>'
};

/* ---------- CSS ---------- */
const css=document.createElement("style");
css.textContent=`
.dx,.dx-top,.ph,#modal,#dxdw,.dx-menu{--dxb:#2f6db5;--dxl:#e1e7ef}.dx{font-size:13px}
.dx-i{width:14px;height:14px;vertical-align:-2px;flex:none}.dx .dx-i{width:14px;height:14px;vertical-align:-2px;flex:none}.dx-stops .dx-i{color:#1f2a37}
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
.dx-sch{display:grid;grid-template-columns:clamp(205px,13.5vw,270px) minmax(0,1fr) clamp(240px,14vw,290px);gap:14px;align-items:start}
.dx-box{background:var(--panel);border:1px solid var(--dxl);border-radius:4px;box-shadow:var(--shadow);min-width:0}
.dx-bh{display:flex;align-items:center;padding:12px 12px 8px;font-size:15px;font-weight:600}.dx-bh .sp{flex:1}.dx-bh a,.dx-bh span.l{font-size:12.5px;font-weight:500;color:var(--dxb)}
.dx-tabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid var(--dxl)}.dx-tabs span{padding:8px 0;text-align:center;font-size:12.5px;color:var(--muted)}.dx-tabs span.on{color:var(--text);border-bottom:2px solid var(--dxb);font-weight:500}
.dx-rl{max-height:620px;overflow:auto;padding:8px}
.dx-rc{border:1px solid var(--dxl);border-radius:4px;padding:6px 8px;margin-bottom:6px;display:grid;grid-template-columns:auto 1fr auto;gap:2px 8px;align-items:center}
.dx-rc b{font-size:12px}.dx-rc small{grid-column:2;font-size:9.5px;font-weight:700;color:var(--muted)}.dx-rc .a{grid-column:1/-1;font-size:11px;color:var(--text);opacity:.8}
.dx-av{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;padding:0 2px;border-radius:12px;border:1.5px solid #fff;font-size:10px;font-weight:500;box-sizing:border-box;letter-spacing:-.2px}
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
.dx-leg{display:inline-flex;flex-wrap:wrap;gap:4px 12px;font-size:11.5px;color:var(--muted);margin-left:12px}.dx-leg span{display:inline-flex;align-items:center;gap:4px}.dx-leg i{width:10px;height:10px;border-radius:2px;display:inline-block}
.dx-j div{display:flex;gap:5px;align-items:center;white-space:nowrap;overflow:hidden}.dx-j .ic{gap:9px}.dx-j a{color:inherit}
.dx-j .act{display:inline-block;background:var(--dxb);color:#fff;border-radius:3px;padding:0 5px;font-size:10px;font-weight:600}
.dx-adds{display:block;padding:12px 14px;color:var(--dxb);font-size:12.5px}
.dx-sd{padding:4px 12px 12px;font-size:12px;line-height:1.7}.dx-sd .bt{display:block;width:100%;margin-top:10px;background:#8fb0db;color:#fff;border:0;border-radius:4px;padding:9px;font-weight:600;cursor:pointer}.dx-sd .bt:not([disabled]){background:#2e6fc4}.dx-sd .bt[disabled]{cursor:default}
.dx-beta{background:#e8effa;color:var(--dxb);font-size:10px;font-weight:700;border-radius:3px;padding:1px 5px;margin-left:6px}
.dx-uj{background:#f6e6f3;border-left:3px solid #9b4f96;border-radius:2px;padding:6px 8px;margin:8px;font-size:11.5px;line-height:1.75}.dx-uj div{display:flex;gap:6px;align-items:center}.dx-uj .h{gap:5px}.dx-uj .sp{flex:1}.dx-uj a{color:inherit}.dx-uj .dx-uji{display:inline-flex;color:var(--dxb,#2f6db5);opacity:.85}.dx-uj .dx-uji .dx-i{width:12px;height:12px}.dx-uj .dx-ujb{display:inline-flex;color:var(--dxb,#2f6db5)}
.dx-notes{border-top:1px solid var(--dxl);padding:10px 12px;font-size:13px;font-weight:600}
.dx-tbl table{font-size:12.5px}.dx-tbl th{font-size:11px;letter-spacing:.03em;text-transform:uppercase;color:var(--muted)}
.dx-st{display:inline-block;border-radius:3px;padding:2px 8px;font-size:11.5px;font-weight:600;color:#fff;white-space:nowrap}.dx-st.no{background:#ef8a2c}.dx-st.ok{background:#3aa26b}
.dx-pg{display:flex;gap:6px;align-items:center;justify-content:flex-end;margin:8px 0}
.dx-sec{display:flex;align-items:center;margin:16px 0 8px}.dx-sec h2{margin:0;font-size:16px}.dx-sec .sp{flex:1}
.dx-split{display:inline-flex}.dx-split .btn:first-child{border-radius:6px 0 0 6px}.dx-split .btn:last-child{border-radius:0 6px 6px 0;border-left:1px solid rgba(255,255,255,.4);padding:7px 8px}
.dx-board .dx-sch{height:calc(100vh - 186px);min-height:500px;align-items:stretch}
.dx-board .dx-sch>.dx-box,.dx-rt{display:flex;flex-direction:column;min-height:0}
.dx-board .dx-rl{flex:1;max-height:none;min-height:0}
.dx-board .dx-tl{overflow:auto}
.dx-rt{gap:14px}.dx-jb{flex:1;display:flex;flex-direction:column;min-height:0}.dx-jl{flex:1;overflow:auto;min-height:60px}
.dx-foot{border-top:1px solid var(--dxl);padding:10px;display:flex;justify-content:center}
.dx-fb{display:inline-flex;align-items:center;gap:6px;border:1px solid #6f7b88;background:var(--panel);color:var(--text);border-radius:3px;padding:7px 22px;font:inherit;font-size:12.5px;cursor:pointer}.dx-fb:hover{background:var(--panel2)}
.dx-ii{display:inline-flex;color:var(--muted);margin-left:3px;vertical-align:middle}.dx-ii .dx-i{width:12px;height:12px}
.dx-ic{color:var(--muted);text-decoration:none;font-size:14px;padding:0 3px}.dx-ic .dx-i{width:13px;height:13px}
.dx-tag{margin-right:10px;display:inline-flex}.dx-tag .dx-i{width:13px;height:13px;color:#3a4a5c}
.dx-ln .ch{padding:1px 5px!important;font-weight:500!important;font-size:10.5px!important;background:#eceef1!important}
.dx-ln .ch.tk{background:#d1e4fb!important;color:#1a3a5c!important;max-width:calc(100% - 22px)}.dx-ln .ch.tk button{color:inherit}.dx-ln .ch .p{display:inline-flex!important}.dx-ln .ch .p .dx-i{width:12px;height:12px}.dx-ln .ch button{display:none}.dx-ln .ch:hover button,.dx-ln .ch:focus-within button{display:inline}
.dx-sn .dx-ln{margin:3px 0}.dx-sn{padding:10px 8px 8px 12px}
.dx-j{padding:3px 8px 4px;font-size:12px;line-height:20.5px}.dx-j .h{font-size:14px}.dx-j .h .z{font-weight:400}
.dx-rt .dx-bh{white-space:nowrap}.dx-sdl{display:flex;gap:6px;align-items:flex-start;color:var(--text)!important;text-decoration:none!important;margin:3px 0;font-size:12px}.dx-sdl .dx-i{color:#5f6b7a;flex:none;margin-top:1px}a.dx-sdl:hover span{text-decoration:underline}
.dx-pubd .btn{opacity:.55}.dx-green{background:#5cb85c!important;border-color:#5cb85c!important;color:#fff!important}.dx-green:disabled{opacity:.7}.dx-more{padding:7px 10px}
.dx-board .dx-lane>i{border-right:0}
.dx-lev{position:absolute;left:6px;bottom:4px;background:var(--panel);border:1px solid var(--line);color:var(--dxb);border-radius:4px;font-size:12px;padding:3px 8px;cursor:pointer;opacity:0;z-index:2}.dx-lane:hover>.dx-lev,.dx-lev:focus-visible{opacity:1}@media(hover:none){.dx-lev{display:none}}@media print{.dx-lev{display:none}}
.dx-tlin{position:relative}.dx-now{position:absolute;top:32px;bottom:0;width:1.5px;margin-left:-.75px;background:#e94b35;z-index:3;pointer-events:none}.dx-now:before{content:"";position:absolute;top:-12px;left:-12px;width:25px;height:25px;box-sizing:border-box;border-radius:50%;background:#e94b35;border:4.5px solid #fff}
.dx-mon .dx-tl{min-height:calc(100vh - 186px)}.dx-rowm .dx-sn{padding:8px 8px 6px 12px}.dx-mres{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:4px;font-size:11px;color:var(--muted)}.dx-mres span{display:inline-flex;gap:3px;align-items:center}
.dx-ct{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}.dx-jmo{padding:3px 7px!important;font-size:11px}.dx-jmo>div{margin:0!important;line-height:1.28}.dx-ck{margin-left:auto;color:#5f6b7a}
.dx-br{font-size:12px;color:var(--muted);margin-right:4px}.dx-br a{color:var(--dxb);text-decoration:none}
.dx-dbox{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:4px;background:var(--panel);padding:0 4px 0 8px;height:32px}
.dx-dbox input{border:0!important;background:none!important;padding:0!important;width:118px;font:inherit;font-size:13px;box-shadow:none!important}
.dx-dbox button{border:0;background:none;color:var(--muted);cursor:pointer;font-size:15px;padding:0 5px;line-height:1}
.dx-rc{border:0!important;background:#f6f8fa;border-radius:0;padding:8px 4px 8px 8px;margin-bottom:8px}.dx-rc b{font-size:13px}.dx-rc small{font-size:10px;font-weight:500;color:rgba(0,0,0,.87)}.dx-rc .a{font-size:12px;font-weight:500;color:rgba(0,0,0,.64);opacity:1}.dx-avw{position:relative;display:inline-flex}.dx-ok{position:absolute;top:-2px;right:-3px;width:6px;height:6px;border-radius:50%;background:#3cc27a;border:1px solid #fff}
.dx-grp{display:flex;align-items:center;justify-content:space-between;margin:8px 0 6px}.dx-colb{width:18px;height:18px;border:0;background:#e9ebee;border-radius:2px;cursor:pointer;font-size:13px;line-height:1;color:var(--text)}
.dx-menu button small.dx-md{display:block;font-size:11.5px;color:var(--muted);white-space:normal;margin-top:2px;max-width:260px}.dx-menu button{position:relative}.dx-mck{position:absolute;right:12px;top:8px;color:var(--dxb)}
.dx-drop.over{outline:2px dashed var(--dxb);outline-offset:-2px;background:rgba(47,109,181,.06)}
.dx-rc[draggable=true]{cursor:grab}.dx-rc.off{opacity:.55}.dx-rr{display:flex;gap:4px;align-items:center}
.dx-kb{border:0;background:none;color:var(--muted);cursor:pointer;font-size:15px;line-height:1;padding:0 2px}
.dx-grp{margin:8px 2px 6px;font-size:12.5px;font-weight:600}.dx-grp a{color:var(--text)}
.dx-ln .ch{display:inline-flex;align-items:center;gap:3px;cursor:grab}.dx-ln .ch button{border:0;background:none;color:var(--muted);cursor:pointer;padding:0 1px;font-size:12px;line-height:1}
.dx-ln{min-height:20px;border-radius:3px}
.dx-j.mv,.dx-uj[draggable=true]{cursor:grab}.dx-j{cursor:pointer}.dx-uj{cursor:pointer}
.dx-ren{display:flex;gap:4px;align-items:center;margin-bottom:6px}.dx-ren input{padding:3px 6px;font-size:13px}.dx-ren button{border:1px solid var(--line);background:var(--panel);border-radius:4px;cursor:pointer;padding:3px 6px}
.dx-adds,.dx-addt,.dx-notes{cursor:pointer;text-decoration:none}.dx-notes{display:block;color:var(--text)}
.dx-menu .dx-mi{display:inline-flex;width:16px;margin-right:8px;vertical-align:-3px;color:var(--muted)}.dx-menu .dx-mi .dx-i{width:15px;height:15px}.dx-menu button.dx-mb{color:var(--dxb,#2f6db5)}.dx-menu{position:absolute;z-index:90;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.18);padding:4px 0;min-width:190px}
.dx-menu button{display:block;width:100%;text-align:left;border:0;background:none;padding:8px 14px;font:inherit;font-size:13px;color:var(--text);cursor:pointer}.dx-menu button:hover,.dx-menu button:focus{background:var(--panel2)}
#dxdw .dx-dwb{position:fixed;inset:0;background:rgba(10,16,13,.35);z-index:85}
#dxdw .dx-dw{position:fixed;top:0;right:0;bottom:0;width:min(400px,100%);background:var(--panel);z-index:86;box-shadow:-8px 0 30px rgba(0,0,0,.2);display:flex;flex-direction:column}
.dx-dwh{display:flex;align-items:center;padding:16px 18px;border-bottom:1px solid var(--line)}.dx-dwh h2{margin:0;font-size:17px;flex:1}
.dx-dwc{padding:16px 18px;overflow:auto;flex:1;display:flex;flex-direction:column}.dx-dwf{display:flex;gap:8px;justify-content:flex-end;margin-top:auto;padding-top:16px}
.dx-x{border:0;background:none;font-size:22px;line-height:1;cursor:pointer;color:var(--muted)}
.dx-cks label{display:flex;gap:8px;align-items:center;margin:6px 0}.dx-cks input{width:auto}
.dx-note{border-bottom:1px solid var(--line);padding:8px 0;font-size:13px}.dx-note small{color:var(--muted)}
#modal .mbox:has(>.dx-jm){width:600px;max-width:calc(100vw - 24px);padding:0;max-height:calc(100vh - 40px);overflow:auto}.dx-jmh{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;color:#fff;box-sizing:border-box;min-height:104px;padding:26px 32px;font-size:16px;line-height:26px}.dx-jmh b{display:block;font-weight:700}.dx-jmh a{color:inherit;text-decoration:none}.dx-jt{display:flex;align-items:center;gap:10px;font-weight:600;text-align:right}.dx-jr{flex:none;width:26px;height:26px;border-radius:50%;background:#fff;display:inline-flex;align-items:center;justify-content:center}.dx-jr .dx-i{width:16px;height:16px}.dx-jmh .dx-x{display:none;color:inherit}
.dx-jm [hidden]{display:none!important}.dx-jmb{padding:20px 32px 24px}.dx-jn{font-size:16px;line-height:24px;margin-bottom:8px}.dx-jn a{color:#306eba;text-decoration:none}.dx-jn svg{vertical-align:-3px}.dx-kv{display:flex;gap:10px;align-items:center;min-height:32px;font-size:16px}.dx-kv>span{width:220px;flex:none;color:#5c5c5c;font-size:14px}.dx-kv>b{font-weight:500;color:rgba(0,0,0,.87)}.dx-kv .dx-ii svg{vertical-align:-3px}
#modal select.dx-ca{width:auto;height:30px;min-height:0;border:0!important;background-color:transparent;color:#306eba;font-size:16px;font-weight:500;padding:0 4px 0 0!important;margin-left:-4px;cursor:pointer}.dx-cd summary{list-style:none;color:#306eba;cursor:pointer;font-size:14px;line-height:32px}.dx-cd summary::-webkit-details-marker{display:none}.dx-jmb .btn.sm{margin-top:6px}.dx-jmb hr{border:0;border-top:1.5px solid rgba(17,17,17,.1);margin:14px 0}
.dx-ad{margin-bottom:12px}.dx-ad a{display:block;font-size:20px;font-weight:400;line-height:26px;color:var(--text);text-decoration:none}.dx-ad small{display:block;font-size:12.8px}.dx-ad span{font-size:16px;font-weight:300;color:#5c5c5c}.dx-own{display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:space-between;margin-top:14px;font-size:13px}#modal .dx-own .dx-pk button{width:14px;height:14px}
:root[data-ui="dark"] :is(.dx-kv>span,.dx-ad span){color:var(--muted)}:root[data-ui="dark"] .dx-kv>b{color:var(--text)}:root[data-ui="dark"] :is(.dx-jn a,.dx-cd summary,#modal select.dx-ca){color:#6ba8ef}:root[data-ui="dark"] .dx-jmb hr{border-color:var(--line)}
#modal .mbox:has(>.dx-fm){width:500px;max-width:calc(100vw - 24px);padding:0;overflow:hidden}.dx-fm{display:flex;flex-direction:column;max-height:min(617px,calc(100vh - 40px))}.dx-fm h2{margin:0;padding:24px 32px 12px}.dx-fb0{overflow:auto;padding:4px 32px 12px}.dx-ff{padding:16px 32px 24px;display:flex;justify-content:flex-end}.dx-fg{margin-top:18px}.dx-fg b{display:block;font-size:14px;font-weight:600;margin-bottom:8px}.dx-fg>div{display:flex;flex-wrap:wrap;gap:8px}.dx-chip{border:1px solid #b0b0b0;border-radius:16px;background:none;color:var(--text);font:inherit;font-size:14px;line-height:20px;padding:5px 12px;cursor:pointer}.dx-chip.on{background:#306eba;border-color:#306eba;color:#fff}
.dx-menu button:disabled{opacity:.5;cursor:default}#view .ph .btn.pri.sm.dx-more{background:#306eba;border-color:#306eba;color:#fff}
:root:not([data-ui="dark"]) #view :is(.dx-c .dx-dn .t,.dx-wkh b.t){background:#306eba;color:#fff}:root:not([data-ui="dark"]) #view .dx-c .dx-pb i{background:#306eba}
.dx-board .dx-lane:not(:has(.dx-j)):hover{background:rgba(0,0,0,.05)}
.dx-ntabs{display:flex;gap:16px;border-bottom:1px solid var(--line);margin:12px 0 10px}.dx-ntabs a{padding:6px 0;color:var(--muted);text-decoration:none}.dx-ntabs a.on{color:var(--text);border-bottom:2px solid #2f6db5;font-weight:600}.dx-ntabs i{display:inline-block;width:6px;height:6px;border-radius:50%;background:#306eba;margin-left:5px;vertical-align:middle}
.dx-ntx{font-size:13px;white-space:pre-wrap;min-height:40px}
.dx-tr{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line)}.dx-tr .sp{flex:1}
.dx-st{font-size:14px;font-weight:400;line-height:14px;border-radius:4px;padding:5px 8px;display:inline-block}.dx-st.no{background:#e37f46!important;color:#fff}
#view .dx-nw td,#view .dx-nw th{white-space:nowrap}#view .dx-nw table{width:max-content;min-width:100%}.dx-cb{background:#f6f8fa;color:#212529;border-radius:4px;padding:3px 6px;font-size:12px;font-weight:500}
.dx-wkb{overflow:auto;border:1px solid var(--dxl);background:var(--panel)}.dx-wkg{display:grid;grid-template-columns:56px repeat(7,minmax(150px,1fr));min-width:1106px}
.dx-wkh{border-left:1px solid var(--dxl);border-bottom:1px solid var(--dxl);cursor:pointer;font-size:14px;text-align:center;padding-top:10px}.dx-wkh b{font-weight:500}.dx-wkh b.t{background:#5096eb;color:#fff;border-radius:50%;display:inline-flex;width:26px;height:26px;align-items:center;justify-content:center}
.dx-wkh>div:first-child{height:26px;line-height:26px}
.dx-wka{display:flex;justify-content:center;gap:12px;font-size:12px;margin:8px 0}.dx-wka span{display:inline-flex;gap:3px;align-items:center}
.dx-wks{position:relative;display:flex;align-items:center;justify-content:center;gap:4px;font-size:11px;font-weight:500;height:24px;background:var(--panel2)}.dx-wks i{position:absolute;left:0;top:0;bottom:0;background:#65c87a;opacity:.55}.dx-wks span,.dx-wks svg{position:relative}
.dx-wkt{position:relative}.dx-wkt span{position:absolute;right:6px;font-size:12px;color:var(--muted)}.dx-wkt span:not(:first-child){transform:translateY(-50%)}
.dx-wkc{position:relative;border-left:1px solid var(--dxl);background:repeating-linear-gradient(to bottom,transparent 0 45px,var(--dxl) 45px 46px)}
.dx-wkj{position:absolute;overflow:hidden;border-radius:4px;border-left:3px solid;padding:4px 6px;font-size:12px;line-height:17px;cursor:pointer;box-sizing:border-box}.dx-wkj div{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.dx-wkj .o{color:#e2711d}.dx-wkp{display:flex;gap:3px;flex-wrap:wrap;margin-top:3px}.dx-wkp .dx-av{width:22px;height:22px;font-size:10px}.dx-wkp .ch{font-size:11px;background:#d1e4fb;color:#1a3a5c;border-radius:4px;padding:2px 5px}
.dx-dow{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin-top:10px}
#view .dx-ln .ch{font-size:12px!important;line-height:12px;padding:4px 6px!important;border-radius:4px;background:var(--panel2)!important}#view .dx-ln .ch.tk{background:#d1e4fb!important}:root[data-ui="dark"] #view .dx-ln .ch.tk{background:#1a3a5c!important;color:#d1e4fb!important}
.dx-tgs{grid-column:1/-1;display:flex;gap:4px;flex-wrap:wrap}.dx-tag[aria-pressed=true]{opacity:1}.dx-tag[aria-pressed=false]{opacity:.55}.dx-rc.off b{text-decoration:line-through}
.dx-rg{display:inline-flex;color:#9b59b6;flex:none}.dx-rg.y{color:#3aa26b;font-size:14px;line-height:14px;width:14px;justify-content:center}
.dx-hold{border-left:3px solid #e37f46;background:color-mix(in srgb,#e37f46 14%,var(--panel))}.dx-hb{background:#e37f46;color:#fff;border-radius:4px;padding:2px 6px;font-size:11px;font-weight:600;line-height:14px}.dx-hn{margin:8px;padding:8px 10px;border-radius:4px;font-size:12.5px;background:color-mix(in srgb,#e37f46 14%,var(--panel))}.dx-cn{opacity:.75}
.dx-pk{display:flex;gap:6px;flex-wrap:wrap;width:auto!important;align-items:center}.dx-pk button{width:22px;height:22px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}.dx-pk button.on{box-shadow:0 0 0 2px var(--panel),0 0 0 4px var(--text)}
#view .dx-tlin{--dxn:170px}@media(min-width:1280px){#view .dx-tlin{--dxn:208px}}
#view .dx-mon .dx-tlin{--dxn:max(272px,20%);min-width:calc(272px + var(--hrs)*115px)}#view .dx-mon .dx-th,#view .dx-mon .dx-row{grid-template-columns:var(--dxn) 1fr;min-height:57px}.dx-mon .dx-jmo{height:71px;box-sizing:border-box;padding:6px 8px!important;font-size:13px}.dx-mon .dx-jmo .h{font-size:14px}.dx-mon .dx-jmo .z{font-size:14px;font-weight:400}
@media(max-width:700px){#view .dx-mon .dx-tlin{--dxn:150px;min-width:calc(150px + var(--hrs)*115px)}#view .dx-mon .dx-th,#view .dx-mon .dx-row{grid-template-columns:150px 1fr}.dx-jmh{padding:16px 20px}.dx-jmb{padding:16px 20px}.dx-kv>span{width:150px}}@media(max-width:900px){.dx-jmh .dx-x{display:block}}
#dxdw .dx-dwb{background:rgba(0,0,0,.67)}#dxdw .dx-dw{width:min(525px,100%)}#dxdw .dx-dwh{height:62px;box-sizing:border-box;background:#306eba;color:#fff;padding:0 25px;border:0}#dxdw .dx-dwh h2{font-size:20px;font-weight:400;color:#fff}#dxdw .dx-x{color:#fff}#dxdw .dx-dwc{padding:25px 25px 0}
:root[data-ui="dark"] #dxdw .dx-dwh{background:#5096eb}#dxdw .dx-dwc input:not([type=checkbox]):not([type=radio]),#dxdw .dx-dwc select{height:47px;font-size:16px;font-weight:400}#dxdw .dx-dwc textarea{font-weight:400}#dxdw .dx-dwc textarea{font-size:16px}#dxdw .dx-dwc label{font-size:14px;font-weight:600}#dxdw .dx-dwf{position:sticky;bottom:0;margin:auto -25px 0;padding:16px 25px;background:var(--panel2);border-top:1px solid var(--line)}
@media print{@page{size:landscape;margin:8mm}body:has(.dx-board) *{visibility:hidden}body:has(.dx-board) .dx-tl,body:has(.dx-board) .dx-tl *{visibility:visible}body:has(.dx-board) .dx-tl{position:fixed;inset:0;overflow:visible!important;border:0}body:has(.dx-board) .dx-tlin{min-width:0!important}}
@media(max-width:1100px){.dx-sch{grid-template-columns:1fr}.dx-board .dx-sch{height:auto}.dx-board .dx-rl,.dx-jl{max-height:420px}}
`;
document.head.appendChild(css);

/* ---------- data ---------- */
async function load(from,to){
  const k=from+"|"+to; if(CACHE[k])return CACHE[k];
  const d=await restCall("crm_sm_dispatch",{p:{from,to}},true);
  CACHE[k]=d; return d;
}
/* the second, third ... job of an estimate (EST.jobs) comes from crm_extra_jobs as its own row: xn = 2, 3 ... and xj = its id.
   Asked again only after a reload when the database does not have that function. */
let XJOFF=false;
const extraJobs=(from,to)=>XJOFF?Promise.resolve([]):restCall("crm_extra_jobs",{p:{from,to}},true).then(r=>{const L=((r&&r.jobs)||[]).filter(j=>j&&n0(j.xn)>1);L.ends=(r&&r.ends)||{};return L},()=>{XJOFF=true;return []});
const calJobs=window.crmCalJobs=async(from,to)=>{const [a,x]=await Promise.all([api("calendar",{from,to}),extraJobs(from,to)]);return x.length||Object.keys(x.ends||{}).length?(a||[]).map(j=>x.ends&&x.ends[j.id]?{...j,end_date:x.ends[j.id]}:j).concat(x).sort((p,q)=>String(p.service_date).localeCompare(String(q.service_date))||n0(p.quote_number)-n0(q.quote_number)||n0(p.xn)-n0(q.xn)):a||[]};
async function crmJobs(from,to){try{return await calJobs(from,to)}catch(_){return []}}
const byQuote=list=>{const m={};(list||[]).forEach(j=>{if(j.quote_number!=null&&!j.xn)m[String(j.quote_number)]=j});return m};
const syncLine=d=>d&&d.synced_at?`<span class="dx-sync">Copied from Smart Moving · ${esc(new Date(d.synced_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}</span>`:"";
const quoteOf=n=>String(n||"").split("-")[0];

function header(title,right,tab,d){
  const tabs=subtabs("dtab",tab,[["rcal","Resource Calendar"],["sched","Scheduling"],["confirm","Customer Confirmation"],["crewc","Crew Confirmation"],["monitor","Monitoring"],["trips","Trips"]]);
  if(ST.dxsrc!=="sm"||(tab!=="sched"&&tab!=="monitor"))return ph("Dispatch",title,right)+tabs;
  return ph("Dispatch",title,right)+tabs+`<div class="dx-top">${syncLine(d)}${jLegend()}<span class="sp"></span><b class="dx-sync" style="color:#e2711d">Smart Moving copy, read-only</b><a href="#" class="dx-flt" data-act="dxsrc" data-v="">Back to the CRM board</a></div>`;
}
const brNav=()=>`<span class="dx-br">Branch: <a href="#" data-act="dxmenu" data-m="branch">${esc(ST.dxfb||"All")}</a></span>`;
const dayNav=day=>brNav()+dateBox(day);
const dateBox=day=>`<span class="dx-dbox"><button data-act="daynav" data-d="-1" aria-label="Previous day">‹</button><input type="date" data-chg="dday" value="${day}" aria-label="Day"><button data-act="daynav" data-d="1" aria-label="Next day">›</button></span>`;

/* ---------- Resource Calendar ----------
   Numbers come from the CRM's own board and jobs. Smart Moving's copy only fills a day that nobody has saved in the CRM yet.
   Percent as in Smart Moving (checked on its own days Nov 28, Dec 5, 11 and 12): estimated hours of the booked jobs / (hours of a day x slots). */
/* trucks past their end of service in Smart Moving, so a day without a copy does not list them as free */
const RET=new Set();
const learnRet=sm=>Object.values((sm&&sm.days)||{}).forEach(d=>(d.trucks||[]).forEach(t=>t[3]?RET.add(t[0]):RET.delete(t[0])));
/* the board of any day, without touching the day that is open on the screen */
function withDay(day,f,fn){const keep={...B};try{applyDay(day,f);return fn()}finally{Object.keys(B).forEach(k=>delete B[k]);Object.assign(B,keep)}}
/* 0 hours stays 0 here, a job without hours takes no room of the day */
const distOk=window.crmDistOk=(mt,f)=>!f||(f==="All Long Distance"?(mt||"Local")!=="Local":(mt||"Local")===f);
const estH=J=>n0((J.opp||{}).est_hours)||n0((J.sm||{}).h);
const dayHrs=()=>window.crmDisp?crmDisp.hours():10;
function dayModel(day,f,ev,plain){return withDay(day,f,()=>{
  const all=Object.values(B.jobs),ok=J=>plain||(!ST.dxfs||jf(J).type===ST.dxfs)&&distOk(jf(J).mt,ST.dxfd),js=all.filter(ok),un=unsched().filter(ok).filter(J=>B.saved||B.smDay||!/completed|closed/.test((J.opp||{}).status)); /* a finished job of a day without any board is not waiting for one */
  const cap=B.row.slots.length*dayHrs(),evH=(ev||[]).filter(e=>e.reduce_capacity).reduce((a,e)=>a+n0(e.duration_min)/60,0);
  const hrs=js.reduce((a,J)=>a+estH(J),0)+(!plain&&(ST.dxfs||ST.dxfd)?0:evH);
  const cnt=t=>{const L=B.res.filter(r=>!B.row.off[r.id]&&!(r.attrs||{}).test&&(t==="truck"?r.kind==="truck":r.kind==="crew"&&r.crew_type===t));return [L.filter(r=>!slotsWith(r.id).length).length,L.length]};
  return {bk:js.length,un:un.length,cap,hrs,pct:cap?Math.round(hrs/cap*100):0,evn:(ev||[]).length+n0(((B.smDay||{}).sum||{}).totalBookedCrewEvents),
    truck:cnt("truck"),dr:cnt("Driver"),fm:cnt("Foreman"),mb:cnt("Member"),
    jobs:js.map(J=>{const r=B.row.jobs[J.key]||{},f=jf(J),sl=B.row.slots.find(s=>s.id===r.slot);return {key:J.key,id:J.opp&&J.opp.id,nt:f.nt,nc:f.nc,sj:J.opp&&(J.opp.xj||""),tr:sl?sl.tr||[]:[],name:f.name,from:f.from[0],to:f.to[0],v:f.v,wt:f.wt,kind:f.kind,st:n0(r.st??jWin(J)[0]),h:f.h,slot:sl?sl.n:"",crew:sl?["dr","fm","mb"].flatMap(k=>sl[k]||[]).map(rName):[],trucks:sl?(sl.tr||[]).map(rName):[]}})}})}
/* booked percent of each day for the Job Calendar and Rate Overrides, the same number as on the Resource Calendar */
window.crmDayPct=async(from,to)=>{const [g,sm,crm,evs]=await Promise.all([restCall("crm_dispatch_get",{p:{from,to}},true),load(from,to).catch(()=>null),calJobs(from,to),restCall("crm_crew_event",{p:{action:"list",from,to}},true).catch(()=>[])]),o={};
  for(let d=from;d<=to;d=addDays(d,1)){const m=dayModel(d,{g,sm,crm:(crm||[]).filter(j=>j.service_date===d)},(Array.isArray(evs)?evs:[]).filter(e=>e.day===d),true);o[d]={pct:m.pct,hrs:m.hrs,cap:m.cap,truck:m.truck,dr:m.dr,fm:m.fm,mb:m.mb,bk:m.bk,un:m.un}}return o};
/* one day for the Availability View of the Job Calendar: the trucks in service and the jobs with their times */
window.crmDayBoard=async day=>{const f=await fetchDay(day);learnRet(f.sm);return {...dayModel(day,f,[],true),trucks:withDay(day,f,()=>B.res.filter(r=>r.kind==="truck"&&!(RET.has(r.id)&&B.row.off[r.id])).map(r=>({id:r.id,name:r.name,off:!!B.row.off[r.id]})).sort((a,b)=>a.name.localeCompare(b.name)))}};
window.crmJobColor=k=>jHex(k);
const rcSel=(k,first,L)=>`<select class="cj-f" data-chg="cjf" data-k="${k}" aria-label="${first}"><option value="">${first}</option>${L.map(x=>`<option ${ST[k]===x?"selected":""}>${esc(x)}</option>`).join("")}</select>`;
async function rcal(){
  const wk=ST.dxwk==="week", today=BOOT.today;
  let start,end,label;
  if(wk){const t=pd(ST.dxw||today);start=new Date(t);start.setDate(t.getDate()-t.getDay());end=new Date(start);end.setDate(start.getDate()+6);
    label=pd(isoOf(start)).toLocaleDateString("en-US",{month:"long",year:"numeric"})}
  else{const b=new Date((ST.mon||today.slice(0,7))+"-01T12:00:00"),y=b.getFullYear(),m=b.getMonth();start=new Date(y,m,1);start.setDate(1-start.getDay());
    const last=new Date(y,m+1,0);end=new Date(last);end.setDate(last.getDate()+(6-last.getDay()));label=b.toLocaleDateString("en-US",{month:"long",year:"numeric"})}
  const from=isoOf(start),to=isoOf(end);
  const [g,sm,crm,evs]=await Promise.all([restCall("crm_dispatch_get",{p:{from,to}},true),load(from,to).catch(()=>null),calJobs(from,to),restCall("crm_crew_event",{p:{action:"list",from,to}},true).catch(()=>[])]);
  learnRet(sm);if(!RET.size)learnRet(await load(today,today).catch(()=>null));
  const by={},evBy={};(crm||[]).forEach(j=>(by[j.service_date]=by[j.service_date]||[]).push(j));(Array.isArray(evs)?evs:[]).forEach(e=>(evBy[e.day]=evBy[e.day]||[]).push(e));
  const days=[];for(let x=new Date(start);x<=end;x.setDate(x.getDate()+1))days.push(new Date(x));
  const M=days.map(x=>{const k=isoOf(x);return {x,k,ev:evBy[k]||[],...dayModel(k,{g,sm,crm:by[k]||[]},evBy[k])}});
  const right=rcSel("dxfb","All Branches",["San Diego"])+rcSel("dxfs","All Service Types",svcL())+rcSel("dxfd","All Distances",["Local","Intrastate","Interstate","All Long Distance"])+`<span class="dx-tog"><button class="${wk?"":"on"}" data-act="dxwk" data-v="month">Month</button><button class="${wk?"on":""}" data-act="dxwk" data-v="week">Week</button></span>`;
  const nav=(wk?`<button class="btn dx-tdy" data-act="dxnav" data-d="0">Today</button>`:"")+`<button class="btn sm" data-act="dxnav" data-d="-1" aria-label="Previous">‹</button><button class="btn sm" data-act="dxnav" data-d="1" aria-label="Next">›</button> `;
  $("#view").innerHTML=header(nav+label,right,"rcal")+`<div class="dx">${wk?rcWeek(M):rcMonth(M)}</div>`;
  if(wk){const w=document.querySelector(".dx-wkb");if(w)w.scrollTop=0}
  return true;
}
const rcAv=m=>[["Trucks Avail","Trucks free / total",m.truck,IC.truck],["Driver Avail","Drivers free / total",m.dr,IC.wheel],["Crew Foreman Avail","Crew foremen free / total",m.fm,IC.hat]];
function rcMonth(M){const today=BOOT.today;
  return `<div class="dx-grid">${M.map((m,i)=>{const x=m.x,dn=x.getDate();
    const mon=dn===1?`<span class="m">${x.toLocaleDateString("en-US",{month:"short"}).toUpperCase()}</span>`:"",wd=i<7?`<span class="w">${x.toLocaleDateString("en-US",{weekday:"short"}).toUpperCase()}</span>`:"";
    let rows=`<div class="dx-r" title="Unscheduled / booked jobs"><em class="hv">Unscheduled Jobs</em><span class="${m.un?"o":""}">${m.un} / ${m.bk}</span>${IC.cal}</div><div class="dx-r" title="Crew events"><em class="hv">Scheduled Crew Events</em>${m.evn}${IC.ev}</div>`;
    if(m.k>=today)rows+=rcAv(m).map(a=>`<div class="dx-r" title="${a[1]}"><em>${a[0]}</em>${a[2][0]} / ${a[2][1]}${a[3]}</div>`).join("");
    const lv=window.crmDaysOff?Object.values(crmDaysOff(m.k)):[];if(lv.length)rows+=`<div class="dx-r" title="${esc("Off: "+lv.map(l=>l.name).join(", "))}"><em>Days Off</em>${lv.length}${IC.user}</div>`;
    return `<div class="dx-c" data-act="gotoday" data-d="${m.k}" tabindex="0"><div class="dx-dn">${m.k===today?`<span class="t">${dn}</span>`:dn}${mon}${wd}</div>${rows}<div class="dx-pb" title="${+m.hrs.toFixed(2)} of ${m.cap} hours booked"><div><i style="width:${Math.min(100,m.pct)}%"></i></div>${m.pct}%</div></div>`}).join("")}</div>`}
/* the week as Smart Moving draws it: hours down the side, each job at its own time */
function rcWeek(M){const today=BOOT.today,H=46;
  let a=8,z=18;M.forEach(m=>{m.jobs.forEach(j=>{a=Math.min(a,Math.floor(j.st));z=Math.max(z,Math.ceil(j.st+j.h))});m.ev.forEach(e=>{a=Math.min(a,Math.floor(e.start_min/60));z=Math.max(z,Math.ceil((e.start_min+e.duration_min)/60))})});a=Math.max(0,a);z=Math.min(24,z);
  const hd=M.map(m=>{const left=Math.max(0,m.cap-m.hrs);return `<div class="dx-wkh" data-act="gotoday" data-d="${m.k}" tabindex="0"><div>${m.x.toLocaleDateString("en-US",{weekday:"long"})} <b class="${m.k===today?"t":""}">${m.x.getDate()}</b></div>
    <div class="dx-wka"><span title="Trucks free">${IC.truck}${m.truck[0]}</span><span title="Drivers and foremen free">${IC.wheel}${m.dr[0]+m.fm[0]}</span><span title="Crew members free">${IC.user}${m.mb[0]}</span></div>
    <div class="dx-wks" title="${+m.hrs.toFixed(2)} of ${m.cap} hours booked"><i style="width:${Math.min(100,m.pct)}%"></i><span>${+left.toFixed(2)} DISPATCH SLOT HRS</span>${IC.info}</div></div>`}).join("");
  const col=m=>{const L=[...m.jobs.map(j=>({s:j.st,e:Math.min(z,j.st+Math.max(1,j.h)),j})),...m.ev.map(e=>({s:e.start_min/60,e:Math.min(z,(e.start_min+Math.max(60,e.duration_min))/60),v:e}))].sort((p,q)=>p.s-q.s||q.e-p.e),ends=[];
    /* jobs that overlap stand next to each other */
    L.forEach(b=>{let n=ends.findIndex(x=>x<=b.s+.01);if(n<0){n=ends.length;ends.push(0)}ends[n]=b.e;b.n=n});const w=100/Math.max(1,ends.length);
    return `<div class="dx-wkc" style="height:${(z-a)*H}px">${L.map(b=>{const pos=`top:${(b.s-a)*H}px;height:${Math.max(24,(b.e-b.s)*H-2)}px;left:${b.n*w}%;width:calc(${w}% - 3px);`;
      if(b.v)return `<div class="dx-wkj" style="${pos}background:${/^#[0-9a-f]{6}$/i.test(b.v.color||"")?b.v.color:"#fbd75b"};color:#222" title="${esc(b.v.title)}"><b>${esc(b.v.title)}</b></div>`;
      const j=b.j;return `<div class="dx-wkj" style="${pos}${jStyle(j.kind)}" data-act="gotoday" data-d="${m.k}" tabindex="0" title="${esc(j.name+" · "+j.key)}"><b>${esc(j.name)}</b><div>${j.id?`<a href="#" data-act="open" data-id="${esc(j.id)}" data-tab="estimate">${esc(j.key)}</a>`:esc(j.key)}${j.slot?"":' <span class="o">Unscheduled</span>'}</div><div>${esc(j.from)} &gt; ${esc(j.to)}</div><div>${Math.round(j.v)} cu ft / ${Math.round(j.wt)} lbs</div><div class="dx-wkp">${j.crew.map(n=>`<span title="${esc(n)}">${badge(initials(n).toUpperCase(),n)}</span>`).join("")}${j.trucks.map(t=>`<span class="ch">${esc(t)}</span>`).join("")}</div></div>`}).join("")}</div>`};
  return `<div class="dx-wkb"><div class="dx-wkg"><span></span>${hd}<div class="dx-wkt" style="height:${(z-a)*H}px">${[...Array(z-a)].map((_,i)=>`<span style="top:${i*H}px">${hlong(a+i)}</span>`).join("")}</div>${M.map(col).join("")}</div></div>`}

/* ---------- one day ---------- */
async function dayData(day){
  const [d,crm]=await Promise.all([load(day,day),crmJobs(day,day)]);
  const r=d&&d.days&&d.days[key8(day)];
  return {d,r,stat:(d&&d.static)||{},crm:byQuote(crm)};
}
const person=(S,id)=>(S.people||{})[id]||{n:"",ty:""};
const truckOf=(S,id)=>(S.trucks||{})[id]||{n:"",att:[]};
/* names of the crew roles, and roles switched off, from Settings, Dispatch, Common (setlists.js) */
const dLab=()=>window.crmDisp?crmDisp.labels():{},dTypes=()=>{const l=dLab();return {Driver:l.driverLabel||"Driver",Foreman:l.foremanLabel||"Crew Foreman",Member:l.crewLabel||"Crew Member"}};
const dOff=(role,sl)=>!!(window.crmDisp&&crmDisp.off(role))&&!(sl[role]||[]).length;
function jobCard(j,ctx,mon){
  const H0=ctx.H0,HN=ctx.HN,st=Math.max(H0,startH(j)),w=Math.max(1,n0(j.h)),o=ctx.crm[quoteOf(j.n)];
  const org=(j.stops||[]).find(s=>s[3]===1)||(j.stops||[])[0]||[],dst=(j.stops||[]).filter(s=>s[3]===2).pop()||(j.stops||[])[(j.stops||[]).length-1]||[];
  const nm=esc(j.c||""),link=o?`<a href="#" data-act="open" data-id="${o.id}" data-tab="estimate">${esc(j.n)} - ${nm}</a>`:`${esc(j.n)} - ${nm}`;
  const jk=jKind(j.t||(o&&o.service_type),j.ot||(o&&o.move_type),[org[4],dst[4]]);
  return `<div class="dx-j" style="${jStyle(jk)}left:${(st-H0)/HN*100}%;width:calc(${Math.min(H0+HN-st,w)/HN*100}% - 4px)" title="${esc(j.n)} · ${nm} · ${n0(j.v)} cft">
    <div class="h">${ring(J)}<span class="nm">${link}</span><span class="z">${esc(dst[2]||"")}</span></div>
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
  return `<div class="dx-row"><div class="dx-sn"><b>${esc(sl.n)}</b>${ln(IC.truck,tr,"No Trucks")}${ln(IC.wheel,by("Driver"),"No "+(L.driverLabel||"Driver"))}${ln(IC.hat,by("Foreman"),"No "+(L.foremanLabel||"Crew Foreman"))}${ln(IC.user,by("Member"),"No "+(L.crewLabel||L.memberLabel||"Crew Member"))}</div>
   <div class="dx-lane">${"<i></i>".repeat(ctx.HN)}${jobs.map(j=>jobCard(j,ctx,mon)).join("")}</div></div>`;
}
function timeline(r,ctx,mon){
  const jobs=(r.jobs||[]).filter(onBoard),slots=(r.slots||[]).slice().sort((a,b)=>n0(a.no)-n0(b.no));
  let maxEnd=16;jobs.forEach(j=>{if(j.slot)maxEnd=Math.max(maxEnd,Math.ceil(Math.max(8,startH(j))+Math.max(1,n0(j.h))))});
  ctx.H0=8;ctx.HN=Math.min(16,maxEnd-8+1);
  const hrs=[...Array(ctx.HN)].map((_,i)=>`<span>${hlong(8+i)}</span>`).join("");
  return `<div class="dx-box dx-tl"><div class="dx-tlin" style="--hrs:${ctx.HN}"><div class="dx-th"><div class="n">${mon?"":"Templates"}</div><div class="h">${hrs}</div></div>${slots.map(sl=>slotRow(sl,jobs.filter(j=>j.slot===sl.id),ctx,mon)).join("")}${mon?"":`<span class="dx-adds">+ Add Slot</span>`}</div></div>`;
}
async function smSched(mon){
  const day=ST.day||BOOT.today;ST.day=day;
  const {d,r,stat,crm}=await dayData(day);
  if(!r)return false;
  const ctx={S:stat,crm,common:{...((stat.common&&(stat.common.labels||stat.common))||{}),...dLab()}};
  const title=mon?"Monitor":"Schedule";
  if(mon){$("#view").innerHTML=header(title,dayNav(day),"monitor",d)+`<div class="dx">${timeline(r,ctx,true)}</div>`;return true}
  const slotT=new Set(),slotC=new Set();(r.slots||[]).forEach(s=>{(s.tr||[]).forEach(x=>slotT.add(x));(s.cm||[]).forEach(x=>slotC.add(x))});
  const trucks=(r.trucks||[]).filter(t=>t[1]&&!t[3]),crew=(r.crew||[]).filter(c=>c[1]);
  const trCount=trucks.filter(t=>!slotT.has(t[0])).length,crCount=crew.filter(c=>!slotC.has(c[0])).length;
  const slotsOf=(id,f)=>(r.slots||[]).filter(s=>(s[f]||[]).includes(id)).length;
  const res=ST.dres==="crew"?"crew":"trucks";
  const tcard=t=>{const T=truckOf(stat,t[0]),k=slotsOf(t[0],"tr"),w=T.n.trim().split(/\s+/);return `<div class="dx-rc">${badge(w[0][0]+(w[1]?w[1][0]:""),T.n)}<b>${esc(T.n.trim())}${k?` (${k})`:""}</b>${k?'<span class="dx-dot"></span>':"<span></span>"}<small>${+(n0(t[2])/60).toFixed(2)} HRS</small><span class="a">${esc((T.att||[]).join(", "))}</span></div>`};
  const LBL=dTypes();
  const ccard=c=>{const p=person(stat,c[0]),k=slotsOf(c[0],"cm");return `<div class="dx-rc">${badge(initials(p.n).toUpperCase(),p.n)}<b>${esc(p.n)}${k?` (${k})`:""}</b>${k?'<span class="dx-dot"></span>':"<span></span>"}<small>${+(n0(c[2])/60).toFixed(2)} HRS</small><span class="a">${esc(LBL[p.ty]||p.ty||"")}</span></div>`};
  const sortT=(a,b)=>truckOf(stat,a[0]).n.localeCompare(truckOf(stat,b[0]).n),sortC=(a,b)=>person(stat,a[0]).n.localeCompare(person(stat,b[0]).n);
  const left=`<div class="dx-box"><div class="dx-bh">Resources<span class="sp"></span><span class="l">Filters</span></div><div class="dx-tabs"><span class="${res==="trucks"?"on":""}" data-act="dres" data-v="trucks" style="cursor:pointer">Trucks (${trCount})</span><span class="${res==="crew"?"on":""}" data-act="dres" data-v="crew" style="cursor:pointer">Crew (${crCount})</span></div>
    <div class="dx-rl">${res==="trucks"?trucks.slice().sort(sortT).map(tcard).join("")+'<span class="dx-addt">+ Add Rental Truck</span>':crew.slice().sort(sortC).map(ccard).join("")}</div></div>`;
  const board=(r.jobs||[]).filter(onBoard),uns=board.filter(j=>!j.slot),placed=board.filter(j=>j.slot),canc=(r.jobs||[]).filter(j=>j.os==="Cancelled");
  const s=r.sum||{},pct=Math.round(n0(s.percentBooked)*100);
  const ujob=j=>{const o=crm[quoteOf(j.n)],org=(j.stops||[]).find(x=>x[3]===1)||[],dst=(j.stops||[]).filter(x=>x[3]===2).pop()||[],win=j.w&&j.w[1]!=null?hlong(n0(j.w[1]))+" - "+hlong(n0(j.w[2])):"";
    return `<div class="dx-uj" style="${jStyle(jKind(j.t||(o&&o.service_type),j.ot||(o&&o.move_type),[org[4],dst[4]]))}"><div class="h">${IC.ring}<b>${o?`<a href="#" data-act="open" data-id="${o.id}" data-tab="estimate">${esc(j.n)}</a>`:esc(j.n)}</b>${j.dn?IC.note:""}<span class="sp"></span><b>${esc(win)}</b></div><div>${IC.user} ${esc(j.c||"")}</div><div>${IC.home} ${esc(j.ms||tName(j.t))}</div><div>${IC.cal} ${Math.round(n0(j.v))} cft / ${Math.round(n0(j.wt))}lb</div><div>${IC.pin} ${esc(org[0]||"")}, ${ab(org[1])} → ${esc(dst[0]||"")}, ${ab(dst[1])}</div><div>${IC.note} ${esc(org[2]||"")}</div><div>${IC.truck} ${n0(j.nt)} &nbsp;${IC.user} ${n0(j.nc)} &nbsp;${IC.clock} ${+n0(j.h).toFixed(2)}hrs</div></div>`};
  const strat=((stat.strategies||[])[0]||{}).name||"Balanced";
  const right=`<div><div class="dx-box"><div class="dx-bh">Smart Dispatch<span class="dx-beta">BETA</span></div><div class="dx-sd"><div>${uns.length?uns.length+" job"+(uns.length===1?"":"s")+" waiting."+((r.slots||[]).some(x=>(x.cm||[]).length)?"":" No slot on this board has crew."):"No unscheduled jobs to place"}</div>${placed.length?`<div>📌 ${placed.length} job${placed.length===1?"":"s"} already placed. Smart Dispatch plans around ${placed.length===1?"it":"them"}.</div>`:""}<div style="margin-top:6px">Strategy: <span style="color:var(--dxb)">${esc(strat)} ▾</span></div><div>🔒 Crew member 40 hour weekly limit is on</div><div>🔒 Longest jobs first is off</div><button class="bt" disabled title="Run Smart Dispatch in Smart Moving">Run Smart Dispatch</button></div></div>
   <div class="dx-box" style="margin-top:14px"><div class="dx-bh">Jobs<span class="sp"></span><span class="l" style="margin-right:12px">${pct}% Booked</span><span class="l">Filters</span></div><div class="dx-tabs"><span class="on">Unscheduled (${uns.length})</span><span>Cancelled (${canc.length})</span></div>${uns.map(ujob).join("")||'<div style="min-height:120px"></div>'}<div class="dx-notes">Today's Notes${n0(r.notes)?` (${n0(r.notes)})`:""}</div></div></div>`;
  const pub=`<button class="btn pri sm" disabled title="Publish in Smart Moving while both run">Publish</button>`;
  $("#view").innerHTML=header(title,pub+dayNav(day),"sched",d)+`<div class="dx"><div class="dx-sch">${left}${timeline(r,ctx,false)}${right}</div></div>`;
  return true;
}

/* ---------- confirmations ----------
   Customers: every booked job of the day in the CRM. Crew: everyone on a slot that has a job, from the saved board, and the people on crew events. */
async function dayBoard(day){const f=await fetchDay(day);learnRet(f.sm);return f}
const NORES=n=>`<tr><td colspan="${n}" class="mut">No results.</td></tr>`;
async function confirm(){
  const day=ST.day||BOOT.today;ST.day=day;
  const [f,cs]=await Promise.all([dayBoard(day),restCall("crm_confirm_status",{p:{from:day,to:day}},true).catch(()=>[])]);
  const st={};(Array.isArray(cs)?cs:[]).forEach(r=>st[r.id]=r);
  const L=withDay(day,f,()=>Object.values(B.jobs).map(J=>{const q=((B.smDay||{}).jc||[]).find(x=>quoteOf(x.n)===J.q)||{};return {J,f:jf(J),h:estH(J),jc:q,cs:J.opp?st[J.opp.id]:null}})).sort((a,b)=>String(a.J.key).localeCompare(String(b.J.key)));
  /* the source and the salesperson of a job Smart Moving never had are only on the job itself */
  await Promise.all(L.filter(x=>!x.J.sm&&x.J.opp).map(async x=>{try{const b=await api("opp",{id:x.J.opp.id});x.full=b.opp||b}catch(_){}}));
  if(ST.disp!=="confirm"||ST.day!==day)return true;
  const ed=canEdit(),rows=L.map(({J,f,h,jc,cs,full})=>{const o=J.opp,lnk=t=>o?`<a href="#" data-act="open" data-id="${esc(o.id)}" data-tab="estimate">${t}</a>`:t,phn=fmtPh(f.phone),xo=!!(o&&o.xn),ok=xo?!!o.confirmed&&o.confirmed!=="false":(cs&&cs.status==="confirmed")||(!cs&&jc.conf),sent=!xo&&cs&&["sent","delivered","replied"].includes(cs.status);
    return `<tr><td>${lnk(esc(J.key))}</td><td>${esc(f.type)}</td><td><span class="dx-st ${ok?"ok":"no"}">${ok?"Confirmed":"Not Confirmed"}</span>${!ok&&sent?`<div class="mut sml" title="${esc(cs.reply?"Last answer: "+cs.reply:"")}">${cs.status==="replied"?"Customer wrote back":"Reminder sent"}</div>`:""}</td><td>${lnk(esc(f.name))}</td><td>${phn?`<a href="tel:${esc(phn.replace(/\D/g,""))}">${esc(phn)}</a>`:""}</td><td>${esc([f.from[0],f.ozip].filter(Boolean).join(" "))} → ${esc([f.to[0],f.dzip].filter(Boolean).join(" "))}</td><td>${+h.toFixed(2)} hours${(v=>v==null?"":" / "+cash(v).replace(/\.00$/,""))((o&&o.est_total)??jc.cost)}</td><td>${f.nt||f.nc?`<span class="dx-cb">${IC.truck} ${f.nt}</span> <span class="dx-cb">${IC.user} ${f.nc}</span>`:""}</td><td>${Math.round(f.v)}cft / ${Math.round(f.wt)}lb</td><td>${esc((full&&full.source)||f.src||"")}</td><td>${esc((cs&&cs.sales_rep)||(full&&full.sales_rep)||jc.sn||"")}</td><td>${o&&ed?`<button class="dx-kb" data-act="dxmenu" data-m="cust" data-id="${esc(o.id)}" data-x="${xo?1:""}" data-on="${ok?1:""}" aria-label="Options for ${esc(J.key)}">⋮</button>`:""}</td></tr>`}).join("");
  $("#view").innerHTML=header("Schedule",brNav()+`<button class="btn pri" disabled title="Customer reminders are switched off in the CRM. Smart Moving sends them while it is still in use.">Send Reminders</button>`+dateBox(day),"confirm")+
   `<div class="dx dx-tbl dx-nw"><div class="tw"><table><thead><tr><th>Job #</th><th>Job Type</th><th>Confirmation</th><th>Customer Name</th><th>Customer Phone</th><th>Location</th><th>Duration/Cost</th><th>Crew</th><th>Weight/Cubic Feet</th><th>Source</th><th>Assigned To</th><th aria-label="Options"></th></tr></thead><tbody>${rows||NORES(12)}</tbody></table></div></div>`;
  return true;
}
async function crewc(){
  const day=ST.day||BOOT.today;ST.day=day;
  const [f,evs]=await Promise.all([dayBoard(day),restCall("crm_crew_event",{p:{action:"list",from:day,to:day}},true).catch(()=>[])]);
  const L=withDay(day,f,()=>{const by={},get=id=>by[id]=by[id]||{id,n:rName(id),ph:((B.R[id]||{}).attrs||{}).phone||((B.S.people||{})[id]||{}).ph||"",jobs:new Set(),ev:0,at:[],sl:[]};
    B.row.slots.forEach(s=>{const js=slotJobs(s.id);if(js.length)["dr","fm","mb"].forEach(k=>(s[k]||[]).forEach(id=>{const p=get(id);p.sl.push(s.n);js.forEach(J=>{p.jobs.add(J.key);p.at.push([n0(B.row.jobs[J.key].st),...jWin(J)])})}))});
    (Array.isArray(evs)?evs:[]).forEach(e=>(e.crew||[]).forEach(c=>{const p=get(c.id);if(p.n==="(removed)")p.n=c.name;p.ev++;p.at.push([e.start_min/60,e.start_min/60,(e.start_min+e.duration_min)/60])}));
    const last={};(B.outbox||[]).filter(o=>o.template==="crew_job_notification").forEach(o=>last[o.person_id]=o.status);
    const sm={};((B.smDay||{}).cc||[]).forEach(c=>{sm[c.id]=c;const p=by[c.id];if(p&&!p.ph)p.ph=c.ph||""});
    return Object.values(by).map(p=>({...p,ok:last[p.id]?last[p.id]==="confirmed":!!(sm[p.id]&&sm[p.id].ok),at:p.at.sort((a,b)=>a[0]-b[0])[0]}))}).sort((a,b)=>a.n.localeCompare(b.n));
  const rows=L.map(p=>`<tr><td><span class="dx-st ${p.ok?"ok":"no"}">${p.ok?"Confirmed":"Not Confirmed"}</span></td><td>${esc(p.n)}</td><td>${esc(fmtPh(p.ph))}</td><td>${p.jobs.size+p.ev}</td><td>${p.at?hlong(p.at[1])+" - "+hlong(p.at[2]):""}</td><td>${esc([...new Set(p.sl)].join(", ")||(p.ev?"Crew event":""))}</td></tr>`).join("");
  const held=await heldTexts(day);if(ST.disp!=="crewc"||ST.day!==day)return true;
  $("#view").innerHTML=header("Crew Confirmations",brNav()+`<button class="btn pri" disabled title="Publish the day on Scheduling to text the crew"><svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" style="vertical-align:-2px;margin-right:5px"><path d="M2 21l21-9L2 3v7l15 2-15 2z"/></svg>Resend Confirmations</button>`+dateBox(day),"crewc")+
   `<div class="dx dx-tbl"><div class="tw dx-nw"><table><thead><tr><th>Status</th><th>Name</th><th>Mobile</th><th>Number of Jobs/Crew Events</th><th>First Arrival Time</th><th>Assigned To</th></tr></thead><tbody>${rows||NORES(6)}</tbody></table></div>${held}</div>`;
  return true;
}
async function heldTexts(day){
  let g;try{g=await restCall("crm_dispatch_get",{p:{day}},true)}catch(_){return ""}
  const ob=(g.outbox||[]).slice().reverse(),seen=new Set(),last=ob.filter(o=>{const k=o.person_id+"|"+o.template;if(seen.has(k))return false;seen.add(k);return true});
  const T={crew_job_notification:"Crew Job Notification",crew_cancellation_notice:"Crew Cancellation Notice"};
  const row=o=>`<tr><td><span class="dx-st" style="background:${({confirmed:"#2f9e5b",sent:"#2f6db5",failed:"#c8453a"})[o.status]||"#8a94a3"}" title="${esc(o.reason||"")}">${({confirmed:"Confirmed",sent:"Sent, waiting for reply",failed:"Failed",held:"Held"})[o.status]||"Held"}</span><div class="mut sml" style="margin-top:4px;max-width:190px">${esc(o.status==="confirmed"&&o.confirmed_at?"Replied "+new Date(o.confirmed_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):o.reason||"")}</div></td><td>${esc(o.person_name||"")}</td><td>${esc(T[o.template]||o.template)}</td><td class="nw">${esc(new Date(o.created_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}</td><td style="white-space:pre-wrap;font-size:12px">${esc(o.body)}</td></tr>`;
  return `<div class="dx-sec" style="margin-top:24px"><h2>CRM board: crew texts</h2><span class="sp"></span><span class="mut sml">Crew with a phone saved in the CRM are texted when you publish. When they reply C the status turns Confirmed (replies are read every 15 minutes). Held means no phone is saved here, so Smart Moving texts that person.</span></div><div class="tw"><table><thead><tr><th>Status</th><th>Name</th><th>Template</th><th>Made</th><th>Text</th></tr></thead><tbody>${last.map(row).join("")||'<tr><td colspan="5" class="mut">The CRM board for this day has not been published yet.</td></tr>'}</tbody></table></div>`;
}

/* ---------- trips (trips.js) ---------- */
const trips=()=>window.crmTripsView?window.crmTripsView({header,brNav,drawer,closeDrawer,openMenu,canEdit}):false;

/* ========== CRM's own editable board, in Smart Moving's layout ==========
   Saved in crm_dispatch_days (RPC crm_dispatch_save). A day with no saved board starts as a copy of
   Smart Moving's board for that day (or a slot template). Publish stores each crew member's
   "Crew Job Notification" text as held in crm_dispatch_outbox: nothing is sent while Smart Moving runs. */
const B={};
const ROLES=[["dr","Driver",IC.wheel],["fm","Crew Foreman",IC.hat],["mb","Crew Member",IC.user]];
const TYPE2ROLE={Driver:"dr",Foreman:"fm",Member:"mb"};
const canEdit=()=>{const r=String(((BOOT||{}).me||{}).role||"").toLowerCase();return r==="admin"||r==="dispatch"||(typeof window.can==="function"&&window.can("Dispatch"))};
const uid=()=>"s"+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const tm=h=>{if(h==null||isNaN(h))return "";const hh=Math.floor(h),m=Math.round((h-hh)*60);return (hh%12||12)+":"+String(m).padStart(2,"0")+" "+(hh>=12&&hh<24?"PM":"AM")};
const DEF_TPL="Please arrive at the office located at @BranchDispatchLocation by @CalculatedArrivalTime on @ServiceDate.\nYou have @JobCountForDay job(s) scheduled.\nThe first job is a @JobType job for @FullName, located at @OriginAddress.\n@DispatchNotes\nCall the office at @CompanyPhone if you have any other questions.\n\n<Reply C to Confirm.>";
const DEF_CANCEL="Job Cancellation Notice: The scheduled job @EstimateNumber (@JobType) on @ServiceDate has been cancelled. Call the office at @CompanyPhone if you have questions.";
const tplBody=(re,def)=>{const t=(Array.isArray(SET.templates)?SET.templates:[]).find(x=>re.test(x.name||""));return (t&&t.body)||def};

/* Speed: the last copy of each day is kept in the browser's cache, so the board draws at once and then refreshes quietly */
const DXC="crm-dispatch-v1",ckey=k=>"/__dx/"+encodeURIComponent(k);
async function cget(k){try{if(!window.caches)return null;const r=await (await caches.open(DXC)).match(ckey(k));return r?await r.json():null}catch(_){return null}}
function cput(k,v){try{if(window.caches)caches.open(DXC).then(c=>c.put(ckey(k),new Response(JSON.stringify(v),{headers:{"content-type":"application/json"}}))).catch(()=>{})}catch(_){}}
const holdsOf=day=>restCall("crm_dispatch_hold",{p:{action:"list",from:day,to:day}},true).then(r=>((r&&r.holds)||[]).filter(h=>!h.expired)).catch(()=>[]);
const tripsOf=()=>window.crmTripsOn?window.crmTripsOn().catch(()=>[]):Promise.resolve([]);
async function fetchDay(day){const [g,sm,crm,holds,tl]=await Promise.all([restCall("crm_dispatch_get",{p:{day}},true),load(day,day).catch(()=>null),crmJobs(day,day),holdsOf(day),tripsOf()]);const f={g,sm,crm,holds,trips:tl.filter(t=>t.active&&t.departure_date<=day&&t.return_date>=day)};cput("day:"+day,f);return f}
const LIVE={};
async function bload(day,fast){
  if(fast){const c=LIVE[day]||await cget("day:"+day);
    if(c){applyDay(day,c);const v=B.ver=(B.ver||0)+1;
      fetchDay(day).then(f=>{LIVE[day]=f;if(B.day!==day||B.ver!==v||DXD)return;applyDay(day,f);B.ver=v;const tab=ST.disp;if(location.hash.startsWith("#dispatch")&&(tab==="sched"||tab==="monitor")&&ST.dxsrc!=="sm"&&!document.getElementById("dxren_in"))drawSched(tab==="monitor")}).catch(()=>{});
      return}}
  const f=await fetchDay(day);LIVE[day]=f;applyDay(day,f);B.ver=(B.ver||0)+1;
}
function applyDay(day,{g,sm,crm,holds,trips}){
  const S=(sm&&sm.static)||{},smDay=sm&&sm.days&&sm.days[key8(day)];
  B.day=day;B.S=S;B.sm=sm;B.smDay=smDay;B.meta=g.meta||{};if(B.meta.smsync&&B.meta.smsync.on&&isAdmin())smBridge();B.outbox=g.outbox||[];
  B.res=(g.resources||[]).filter(r=>r.active!==false&&(!r.end_date||r.end_date>=day));B.R={};(g.resources||[]).forEach(r=>B.R[r.id]=r);
  const byQ=byQuote((crm||[]).filter(o=>["booked","completed","closed"].includes(o.status)));
  const byX={};(crm||[]).forEach(o=>{if(o.xn&&["booked","completed","closed"].includes(o.status))byX[o.quote_number+"-"+o.xn]=o});
  const jobs={},smJobs=(smDay&&smDay.jobs)||[];
  smJobs.filter(onBoard).forEach(j=>{const q=quoteOf(j.n);if(byX[j.n]){jobs[j.n]={key:j.n,q,sm:j,opp:byX[j.n]};delete byX[j.n];return}jobs[j.n]={key:j.n,q,sm:j,opp:byQ[q]||null};delete byQ[q]});
  Object.keys(byX).forEach(k=>{jobs[k]={key:k,q:String(byX[k].quote_number),sm:null,opp:byX[k]}});
  Object.values(byQ).forEach(o=>{const k=o.quote_number+"-1";jobs[k]={key:k,q:String(o.quote_number),sm:null,opp:o}});
  B.jobs=jobs;B.holds=holds||[];B.trips=trips||[];
  const cq=byQuote((crm||[]).filter(o=>o.status==="cancelled")),canc={};
  smJobs.filter(j=>j.os==="Cancelled").forEach(j=>{const q=quoteOf(j.n);if(!jobs[j.n])canc[j.n]={key:j.n,q,sm:j,opp:cq[q]||null};delete cq[q]});
  Object.values(cq).forEach(o=>{const k=o.quote_number+"-1";if(!jobs[k])canc[k]={key:k,q:String(o.quote_number),sm:null,opp:o}});
  B.canc=canc;B.cancelled=Object.values(canc);
  B.leave=window.crmDaysOff?window.crmDaysOff(day):{};
  const saved=g.days&&g.days[day];
  if(saved){B.row={slots:saved.slots||[],jobs:saved.jobs||{},off:saved.off||{},notes:saved.notes||[],seeded_from:saved.seeded_from};B.pub={at:saved.published_at,by:saved.published_by,upd:saved.updated_at};B.saved=true}
  else{B.row=seed(day);B.pub={};B.saved=false}
  /* days off for a range of dates (daysoff.js): "leave" follows that list, false = called in for this day only */
  Object.keys(B.row.off).forEach(id=>{if((B.row.off[id]==="leave"||B.row.off[id]===false)&&!B.leave[id])delete B.row.off[id]});
  Object.keys(B.leave).forEach(id=>{if(B.row.off[id]===undefined)B.row.off[id]="leave";
    if(!B.saved&&B.row.off[id])B.row.slots.forEach(s=>["tr","dr","fm","mb"].forEach(k=>s[k]=(s[k]||[]).filter(x=>x!==id)))});
  Object.values(jobs).forEach(J=>{const r=B.row.jobs[J.key];if(!r)B.row.jobs[J.key]={slot:null,st:jWin(J)[0],...oppRef(J)};else if(J.opp&&!r.opp)Object.assign(r,oppRef(J))});
  winAll();
}
/* only the first job writes its team, trucks and crew on the opportunity itself, another job of the same estimate keeps them on the board */
function oppRef(J){return !J.opp?{opp:null}:J.opp.xn?{xopp:J.opp.id,xj:J.opp.xj}:{opp:J.opp.id}}
function roleOf(id){const r=B.R[id];if(r&&r.crew_type)return TYPE2ROLE[r.crew_type]||"mb";const p=(B.S.people||{})[id];return TYPE2ROLE[(p&&p.ty)||"Member"]||"mb"}
const retOff=()=>Object.fromEntries([...RET].map(id=>[id,true]));
const inUse=l=>(l||[]).filter(id=>!(B.R[id]&&(B.R[id].active===false||(B.R[id].end_date&&B.R[id].end_date<B.day)))&&!(B.leave||{})[id]&&!RET.has(id));
const tplSlots=t=>t.slots.map((s,i)=>({id:uid()+i,n:s.n,no:i+1,tr:inUse(s.tr),dr:inUse(s.dr),fm:inUse(s.fm),mb:inUse(s.mb),...(s.td?{td:{...s.td}}:{})}));
function seed(day){
  const sd=B.smDay,tp=tplFor(day),used=sd&&((sd.slots||[]).some(s=>(s.tr||[]).length||(s.cm||[]).length)||(sd.jobs||[]).some(j=>onBoard(j)&&j.slot));
  if(sd&&(sd.slots||[]).length&&(used||!tp)){
    const slots=(sd.slots||[]).slice().sort((a,b)=>n0(a.no)-n0(b.no)).map(s=>{const o={id:s.id,n:s.n,no:s.no,tr:[...(s.tr||[])],dr:[],fm:[],mb:[]};(s.cm||[]).forEach(id=>o[roleOf(id)].push(id));return o});
    const jobs={};Object.values(B.jobs).forEach(J=>{if(J.sm)jobs[J.key]={slot:J.sm.slot||null,st:startH(J.sm),...oppRef(J)}});
    const off={};(sd.trucks||[]).forEach(t=>{if(!t[1]||t[3])off[t[0]]=true});
    return {slots,jobs,off,notes:[],seeded_from:"Smart Moving"};
  }
  if(tp)return {slots:tplSlots(tp),jobs:{},off:retOff(),notes:[],seeded_from:"Template: "+tp.name};
  const names=lines(SET.x_teams||"A Team\nB Team\nC Team");
  return {slots:names.map((n,i)=>({id:uid()+i,n,no:i+1,tr:[],dr:[],fm:[],mb:[]})),jobs:{},off:retOff(),notes:[],seeded_from:"Default slots"};
}
function tplFor(day){
  const T=(B.meta.templates||{}).list||[],dow=pd(day).getDay(),sc=B.meta.schedule||{},wd=B.meta.weekdays||{};
  const name=sc.start&&day>=sc.start?(sc.days||{})[dow]:wd[dow]; /* from the start day on, "No Template" in the upcoming schedule means no template */
  return name?T.find(t=>t.name===name):null;
}
/* job facts, from the Smart Moving copy first, then the CRM job */
function jWin(J){const s=J.sm;if(!(J.opp&&J.opp.window)&&s&&s.w&&s.w[1]!=null)return [n0(s.w[1]),n0(s.w[2])];const m=String((J.opp&&J.opp.window)||"").match(/(\d{1,2})(?::(\d\d))?\s*(am|pm)?(?:\s*(?:-|–|to)\s*(\d{1,2})(?::(\d\d))?\s*(am|pm)?)?/i);
  if(m){const h1=+m[1]%12,h2=+m[4]%12,pm=x=>/pm/i.test(x||"");let a=m[3]?pm(m[3]):m[6]?pm(m[6])&&h1<=h2:h1>0&&h1<7||+m[1]===12;const s0=h1+(a?12:0)+(+m[2]||0)/60; /* "1-5 PM" starts at 1 PM */
    let e0=m[4]?h2+((m[6]?pm(m[6]):a||h2<=h1)?12:0)+(+m[5]||0)/60:0;return [s0,e0>s0?e0:s0+2]}return [8,10]}
/* a job stands at the start of its arrival window; inside an all-day window (over 4 hours, shared and dedicated trucks) it can stand later in the day. The database keeps the same rule (migration 20261230020000). */
const winSt=(J,st)=>{const w=jWin(J);return w[1]-w[0]>4&&n0(st)>w[0]&&n0(st)<=w[1]?n0(st):w[0]};
const winAll=()=>{if(B.day>=BOOT.today)Object.values(B.jobs).forEach(J=>{const r=B.row.jobs[J.key];if(r&&(!J.opp||J.opp.status==="booked"))r.st=winSt(J,r.st)})};
function jf(J){
  const s=J.sm||{},o=J.opp||{},st=s.stops||[];
  const org=st.find(x=>x[3]===1)||st[0],dst=st.filter(x=>x[3]===2).pop()||(st.length>1?st[st.length-1]:null);
  const addr=x=>x?[x[5],[x[0],ab(x[1])].filter(Boolean).join(", ")+(x[2]?" "+x[2]:"")].filter(Boolean).join(", "):"";
  const CS=J.full&&typeof window.crmStopList==="function"?window.crmStopList(J.full).map(x=>({a:window.crmStopAddress(x),k:x.k,t:x.ptype||"",u:[x.name,x.unit].filter(Boolean).join(", "),w:window.crmWalkLabel?window.crmWalkLabel(x.walk):""})).filter(x=>x.a):null;
  return {stops:CS,kind:jKind(s.t||o.service_type,s.ot||o.move_type,[org&&org[4],dst&&dst[4]]),mt:s.ot||o.move_type||"",name:o.customer_name||s.c||"",ms:s.ms||o.move_size||"",type:o.service_type||tName(s.t)||"Moving",
    from:org?[org[0],ab(org[1])]:[o.origin_city||"",""],to:dst?[dst[0],ab(dst[1])]:[o.dest_city||"",""],ozip:(org&&org[2])||o.origin_zip||"",zip:(dst&&dst[2])||o.origin_zip||"",dzip:(dst&&dst[2])||(String(o.dest_address||"").match(/\b(\d{5})(?:-\d{4})?\s*(?:,?\s*USA)?$/)||[])[1]||"",
    oaddr:CS&&CS.length?CS[0].a:org?addr(org):(o.origin_address||o.origin_city||""),daddr:CS&&CS.length>1?CS[CS.length-1].a:dst?addr(dst):(o.dest_address||o.dest_city||""),
    otype:org?org[4]:"",dtype:dst?dst[4]:"",
    v:n0(s.v||o.volume),wt:n0(s.wt||o.weight),h:estH(J)||3,nc:n0(s.nc||o.crew),nt:n0(s.nt||o.trucks),
    win:o.window||(s.w&&s.w[0])||"",dn:o.dispatch_notes||s.dn||"",src:s.src||(J.full||{}).source||"",phone:o.phone||"",status:s.os||(o.status?o.status[0].toUpperCase()+o.status.slice(1):"")};
}
const MEET=7.75,MEET_PM=12.75; /* crew meeting time at the office: 7:45 AM, or 12:45 PM for a job that starts at noon or later; "Default Time to Arrive" in Settings, Dispatch moves it */
const early=()=>(window.crmDisp?crmDisp.before():.25)-.25;
const calcArr=J=>{const r=B.row.jobs[J.key]||{};if(r.arr!=null)return n0(r.arr);if(J.sm&&J.sm.ca!=null&&J.sm.slot===r.slot&&startH(J.sm)===n0(r.st))return n0(J.sm.ca);const st=n0(r.st??jWin(J)[0]);return st>=12?MEET_PM-early():Math.min(MEET,st-0.25)-early()};
const slotJobs=sid=>Object.values(B.jobs).filter(J=>(B.row.jobs[J.key]||{}).slot===sid).sort((a,b)=>n0(B.row.jobs[a.key].st)-n0(B.row.jobs[b.key].st));
const unsched=()=>Object.values(B.jobs).filter(J=>!(B.row.jobs[J.key]||{}).slot||!B.row.slots.some(s=>s.id===B.row.jobs[J.key].slot));
const slotsWith=id=>B.row.slots.filter(s=>["tr","dr","fm","mb"].some(k=>(s[k]||[]).includes(id)));
const dayHours=id=>slotsWith(id).reduce((a,s)=>a+slotJobs(s.id).reduce((b,J)=>b+jf(J).h,0),0);
/* Smart Moving shows each person's and truck's hours for the week; keep its number and swap in this day's CRM board */
const resHours=id=>{const sd=B.smDay,r=B.R[id]||{},sid=r.sm_id||id;if(!sd)return dayHours(id);
  const row=[...(sd.crew||[]),...(sd.trucks||[])].find(x=>x[0]===sid),wk=row?n0(row[2])/60:0;
  const smSl=(sd.slots||[]).filter(x=>(x.cm||[]).includes(sid)||(x.tr||[]).includes(sid)).map(x=>x.id);
  const smDay=(sd.jobs||[]).filter(j=>onBoard(j)&&smSl.includes(j.slot)).reduce((a,j)=>a+n0(j.h),0);
  /* same jobs as on Smart Moving's board for this person or truck: show Smart Moving's own number */
  const crmJ=slotsWith(id).flatMap(s=>slotJobs(s.id).map(J=>J.key)).sort().join(),smJ=(sd.jobs||[]).filter(j=>onBoard(j)&&smSl.includes(j.slot)).map(j=>j.n).sort().join();
  if(crmJ===smJ)return wk;
  return Math.max(0,wk-smDay)+dayHours(id)};
const rName=id=>{const r=B.R[id];if(r)return r.name;const p=(B.S.people||{})[id]||(B.S.trucks||{})[id];return p?String(p.n).trim():"(removed)"};

const rowJobs=()=>{const o={};Object.keys(B.jobs).forEach(k=>{if(B.row.jobs[k])o[k]=B.row.jobs[k]});return o};
/* saves go out one at a time in the order made; the board redraws at once so drags feel instant */
let SAVEQ=Promise.resolve();
function bsave(msg){
  if(!canEdit()){toast("Your role cannot change the Dispatch board",true);bdraw();return Promise.resolve()}
  winAll();
  const body={p:JSON.parse(JSON.stringify({day:B.day,slots:B.row.slots,jobs:rowJobs(),off:B.row.off,notes:B.row.notes,seeded_from:B.row.seeded_from||null}))};
  B.saved=true;B.pub.upd=new Date().toISOString();B.ver=(B.ver||0)+1;delete LIVE[B.day];bdraw();
  {const dd=B.day,pb=body.p;cget("day:"+dd).then(c=>{if(!c||!c.g)return;c.g.days=c.g.days||{};c.g.days[dd]=Object.assign({},c.g.days[dd]||{},{slots:pb.slots,jobs:pb.jobs,off:pb.off,notes:pb.notes,seeded_from:pb.seeded_from,updated_at:new Date().toISOString()});cput("day:"+dd,c)})}
  SAVEQ=SAVEQ.then(()=>restCall("crm_dispatch_save",body,true)).then(()=>{if(msg)toast(msg)},async e=>{fail(e);try{await bload(B.day);bdraw()}catch(_){}});
  return SAVEQ;
}

/* ---------- drawing ---------- */
/* jobs that differ from the last publish. doPublish keeps on every job what was published (pb); -1 = changed, but published before that was kept */
const pubSig=J=>{const r=B.row.jobs[J.key]||{},s=B.row.slots.find(x=>x.id===r.slot);return s?[s.id,n0(r.st),r.arr??"",r.cn||"",["tr","dr","fm","mb"].map(k=>(s[k]||[]).slice().sort().join()).join("/")].join("|"):""};
function pubN(){const L=Object.values(B.jobs),at=B.pub&&B.pub.at;if(!at)return L.filter(pubSig).length;
  if(!Object.values(B.row.jobs).some(r=>r.pb!=null))return B.pub.upd>at?-1:0;
  return L.filter(J=>pubSig(J)!==((B.row.jobs[J.key]||{}).pb||"")).length}
function bheader(tab="sched",title="Schedule"){
  const pubd=B.pub&&B.pub.at,pn=pubN(),changed=pubd&&pn!==0;
  /* Smart Moving shows Branch, Publish, a blue ⋮ and the date box in one row, with no status line under the tabs; the publish status is the button's tooltip */
  const st=pubd?`Published by ${B.pub.by||""} · ${new Date(B.pub.at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}${changed?" · changed since then, publish again":""}`:(B.saved?"Not published yet":"Copied from "+(B.row.seeded_from||"Smart Moving")+" · your first change saves it to the CRM");
  const anyJob=Object.values(B.jobs).some(J=>(B.row.jobs[J.key]||{}).slot);
  const right=tab==="monitor"?brNav():brNav()+`<span class="dx-split ${pn===0?"dx-pubd":""}"><button class="btn pri sm" data-act="dxpub" title="${esc(anyJob?st:"No jobs are on the board yet")}" ${canEdit()&&anyJob?"":"disabled"}>${pn>0?`Publish ${pn} change${pn===1?"":"s"}`:pn<0?"Publish changes":"Publish"}</button><button class="btn pri sm" data-act="dxmenu" data-m="pub" aria-label="More publish options">▾</button></span><button class="btn pri sm dx-more" data-act="dxmenu" data-m="more" aria-label="More">⋮</button>`+dateBox(B.day);
  const tabs=subtabs("dtab",tab,[["rcal","Resource Calendar"],["sched","Scheduling"],["confirm","Customer Confirmation"],["crewc","Crew Confirmation"],["monitor","Monitoring"],["trips","Trips"]]);
  const still=Object.keys(B.leave||{}).filter(id=>B.row.off[id]&&slotsWith(id).length);
  return ph("Dispatch",title,right)+tabs+(still.length?`<div class="banner warn" style="margin:8px 0">${esc(still.map(rName).join(", "))} ${still.length===1?"has":"have"} this day off but ${still.length===1?"is":"are"} still on a crew below.</div>`:"");
}
const rTags=r=>{const a=r.attrs||{};return [...(a.att||[]),...(a.tags||[]),...(a.trip?["Available for Trip Planning"]:[]),...(a.cdl?["Requires CDL"]:[])]};
const fOf=k=>{ST.dxf=ST.dxf||{};return ST.dxf[k]=ST.dxf[k]||{}},fOn=f=>!!(f.q||f.av&&f.av!=="all"||["ty","cap","tags"].some(k=>(f[k]||[]).length));
function fpass(r){const f=fOf(r.kind==="truck"?"truck":"crew"),av=f.av||"all",off=!!B.row.off[r.id];if(f.q&&!r.name.toLowerCase().includes(f.q.toLowerCase()))return false;
  if(off&&(av==="avail"||av==="all"&&RET.has(r.id)))return false;if(av==="unavail"&&!off)return false; /* a truck past its end of service shows only under Unavailable */
  if((f.ty||[]).length&&!f.ty.includes(r.crew_type))return false;
  if((f.cap||[]).length&&!f.cap.includes(String(n0((r.attrs||{}).cap))))return false;
  return !(f.tags||[]).length||f.tags.some(x=>rTags(r).includes(x))}
function rcard(r){
  const k=slotsWith(r.id).length,off=!!B.row.off[r.id],ed=canEdit();
  const w=r.name.split(/\s+/),bd=r.kind==="truck"?(w[0][0]+(w[1]?w[1][0]:"")):r.name.trim().split(/\s+/).slice(0,3).map(x=>x[0]).join("").toUpperCase(); /* Smart Moving: first letter of up to 3 words */
  const tg=r.kind==="truck"?((r.attrs||{}).att||[]):ST.dxtags?((r.attrs||{}).tags||[]):[];
  return `<div class="dx-rc ${off?"off":""}" ${ed&&!off?`draggable="true" data-dxdrag="${r.kind}" data-id="${esc(r.id)}"`:""}><span class="dx-avw">${badge(bd,r.name)}${r.kind==="crew"&&!off?'<i class="dx-ok" title="Available"></i>':""}</span><b>${esc(r.name)}${k?` (${k})`:""}</b><span class="dx-rr">${k?'<span class="dx-dot"></span>':""}${ed?`<button class="dx-kb" data-act="dxmenu" data-m="res" data-id="${esc(r.id)}" aria-label="Options for ${esc(r.name)}">⋮</button>`:""}</span><small>${off?(r.kind==="truck"?"OUT OF SERVICE":"UNAVAILABLE")+(B.row.off[r.id]==="leave"&&(B.leave||{})[r.id]&&B.leave[r.id].to>B.day?" UNTIL "+esc(sdate(B.leave[r.id].to)):""):+(resHours(r.id)+(window.crewEvHours?crewEvHours(B.day,r.id):0)).toFixed(2)+" HRS"}${r.temp?" · TEMP":""}${(tp=>tp?` · <span title="${esc(tp.name)}">ON TRIP</span>`:"")((B.trips||[]).find(t=>(t.trucks||[]).includes(r.id)||(t.drivers||[]).some(d=>d.id===r.id)))}</small>${tg.length?`<span class="dx-tgs">${tg.map(t=>`<span class="a">${esc(t)}</span>`).join("")}</span>`:""}</div>`;
}
function bleft(){
  const tab=ST.dres==="crew"?"crew":"trucks",trucks=B.res.filter(r=>r.kind==="truck"),crew=B.res.filter(r=>r.kind==="crew");
  const free=l=>l.filter(r=>!B.row.off[r.id]&&!slotsWith(r.id).length).length,srt=(a,b)=>(!!B.row.off[a.id]-!!B.row.off[b.id])||a.name.localeCompare(b.name);
  let body;
  if(tab==="trucks")body=trucks.filter(fpass).sort(srt).map(rcard).join("")+"";
  else{const T_=dTypes(),G=[["Foreman",T_.Foreman],["Member",T_.Member],["Driver",T_.Driver]],cl=ST.dxcol||{};
    body=G.map(([t,l])=>{const L=crew.filter(r=>r.crew_type===t&&fpass(r)).sort(srt);if(!L.length)return "";
      return `<div class="dx-grp"><span>${l}</span><button class="dx-colb" data-act="dxcol" data-g="${t}" aria-label="${cl[t]?"Show":"Hide"} ${l}">${cl[t]?"+":"−"}</button></div>${cl[t]?"":L.map(rcard).join("")}`}).join("")}
  const nf=fOn(fOf(tab==="trucks"?"truck":"crew"));
  return `<div class="dx-box dx-drop" data-dxdrop="pool"><div class="dx-bh">Resources<span class="sp"></span><a href="#" class="l dx-tag" data-act="dxtags" title="${ST.dxtags?"Hide":"Show"} crew tags" aria-label="${ST.dxtags?"Hide":"Show"} crew tags" aria-pressed="${!!ST.dxtags}">${IC.tag}</a><a href="#" class="l" data-act="dxfilt">Filters${nf?" •":""}</a></div><div class="dx-tabs"><span class="${tab==="trucks"?"on":""}" data-act="dres" data-v="trucks" tabindex="0">Trucks (${free(trucks)})</span><span class="${tab==="crew"?"on":""}" data-act="dres" data-v="crew" tabindex="0">Crew (${free(crew)})</span></div><div class="dx-rl">${body||'<div class="mut sml" style="padding:10px">Nothing matches the filters.</div>'}</div>${canEdit()?`<div class="dx-foot"><button class="dx-fb" data-act="dxaddres" data-k="${tab==="trucks"?"truck":"crew"}">+ ${tab==="trucks"?"Add Rental Truck":"Add Temp Crew"}</button></div>`:""}</div>`;
}
/* Card fields (Dec 26, 2026), like Smart Moving's own choice of what a job card shows. Saved for the whole company in crm_dispatch_meta "cards":
   {uns:[...],sch:[...]}. The job number and name are always on. Without a saved choice the cards look as they always did. */
const CFLD=[["window","Arrival window"],["type","Service type"],["size","Move size"],["volume","Volume and weight"],["places","From and to cities"],["oaddr","Pickup address"],["daddr","Delivery address"],["zip","Zip code"],["crew","Trucks, crew and hours"],["phone","Customer phone"],["price","Price"],["conf","Confirmed or not"],["notes","Dispatch notes text"]];
const CDEF={uns:["window","size","volume","places","zip","crew"],sch:["size","places","zip","crew"]};
/* a choice made on the board wins, then the one for this kind of job in Settings, Dispatch, Common */
const cset=(w,J)=>{const c=(B.meta.cards||{})[w];return Array.isArray(c)?c:(w==="sch"&&J&&window.crmDisp&&crmDisp.cards((J.sm&&J.sm.ot)||(J.opp||{}).move_type))||CDEF[w]};
const ring=J=>{const c=(J.opp||{}).confirmed,y=c&&c!=="false";return `<span class="dx-rg ${y?"y":""}" title="${y?"Confirmed":"Not confirmed"}">${y?"●":IC.ring}</span>`};
function cextra(J,f,on){const o=J.opp||{},L=[],add=(k,ic,t)=>{if(on.includes(k)&&t)L.push(`<div title="${esc(t)}">${ic} <span class="dx-ct">${esc(t)}</span></div>`)};
  add("type",IC.tag,f.type);add("oaddr",IC.pin,f.oaddr);add("daddr",IC.map,f.daddr);add("phone",IC.user,fmtPh(f.phone));
  if(o.est_total!=null)add("price",IC.info,cash(o.est_total));
  if(J.opp)add("conf",IC.eye,o.confirmed&&o.confirmed!=="false"?"Confirmed":"Not confirmed");
  add("notes",IC.note,String(f.dn||"").replace(/\s+/g," ").trim());return L}
/* height of a job on the board, one step for every line on it, so jobs that overlap in time never cover each other */
const schLines=()=>1+Math.max(...[null,...Object.values(B.jobs||{})].map(J=>cset("sch",J).filter(k=>k!=="zip").length));
const laneH=()=>Math.ceil(10+schLines()*20.5);
/* the crew's last step today, from the Crew App first, then Smart Moving's copy */
const STEP={clock_in:"Clocked In",on_the_way:"On The Way",arrive:"Arrived",start:"Started",load_start:"Loading",load_finish:"Finished Loading",drive_start:"Driving",unload_start:"Unloading",unload_finish:"Finished Unloading",finish:"Finished",signoff:"Signed Off",complete:"Completed",clock_out:"Clocked Out",break_start:"On Break",break_end:"Back From Break"};
const stepOf=J=>STEP[(B.steps||{})[(J.opp||{}).xn?"":(J.opp||{}).id]]||(J.sm&&J.sm.act)||"";
function bjob(J,ctx,ro){
  const r=B.row.jobs[J.key],f=jf(J),st=Math.max(ctx.H0,n0(r.st)),lane=ctx.lanes[J.key]||0;
  if(ctx.mon)return `<div class="dx-j dx-jmo" data-act="dxjob" data-key="${esc(J.key)}" style="${jStyle(f.kind,jCol(J),15)}left:${(st-ctx.H0)/ctx.HN*100}%;width:calc(${Math.max(.75,Math.min(ctx.H0+ctx.HN-st,f.h))/ctx.HN*100}% - 4px);top:${8+lane*79}px" title="${esc(J.key)} · ${esc(f.name)}">
    <div class="h">${ring(J)}<span class="nm">${esc(J.key)} - ${esc(f.name)}</span><span class="z">${esc(f.win.replace(/\s*arrival$/i,""))}</span>${(J.sm&&J.sm.pub)||(B.pub&&B.pub.at)?'<span class="dx-ck" title="Published">✓</span>':""}</div>
    ${stepOf(J)?`<div><span class="act">${esc(stepOf(J))}</span></div>`:`<div>${IC.home} ${esc(f.ms||f.type)}</div>`}
    <div class="ic"><span>${IC.truck} ${f.nt}</span><span>${IC.crew} ${f.nc}</span></div></div>`;
  const on=cset("sch",J),w=jWin(J);
  return `<div class="dx-j ${ro?"":"mv"}" ${ro?"":`draggable="true" data-dxdrag="job" data-key="${esc(J.key)}"`} data-act="dxjob" data-key="${esc(J.key)}" style="${jStyle(f.kind,jCol(J))}left:${(st-ctx.H0)/ctx.HN*100}%;width:calc(${Math.max(.75,Math.min(ctx.H0+ctx.HN-st,f.h))/ctx.HN*100}% - 4px);top:${6+lane*laneH()}px" title="${esc(J.key)} · ${esc(f.name)}">
    <div class="h">${ring(J)}<span class="nm">${esc(J.key)} - ${esc(f.name)}</span>${on.includes("zip")?`<span class="z">${esc(f.zip)}</span>`:""}</div>
    ${ro&&J.sm&&J.sm.act?`<div><span class="act">${esc(J.sm.act)}</span></div>`:""}
    ${on.includes("window")?`<div>${IC.cal} ${hlong(w[0])} - ${hlong(w[1])}</div>`:""}
    ${on.includes("size")?`<div>${IC.home} ${esc(f.ms||f.type)}</div>`:""}
    ${on.includes("volume")?`<div>${IC.box} ${Math.round(f.v)} cft / ${Math.round(f.wt)}lb</div>`:""}
    ${on.includes("places")?`<div>${IC.pin} ${esc(f.from[0])}${f.from[1]?", "+esc(f.from[1]):""} → ${esc(f.to[0])}${f.to[1]?", "+esc(f.to[1]):""}</div>`:""}
    ${cextra(J,f,on).join("")}${on.includes("crew")?`<div class="ic"><span>${IC.truck} ${f.nt}</span><span>${IC.crew} ${f.nc}</span><span>${IC.clock} ${hl(calcArr(J))}</span>${f.dn||r.cn?`<span title="Notes">${IC.note}</span>`:""}</div>`:""}</div>`;
}
/* a hold can sit on a slot: slot.hd = {hold id: start hour}. A hold that ended is no longer in B.holds, so it disappears by itself */
const holdSlot=id=>(B.row.slots||[]).find(s=>s.hd&&s.hd[id]!=null);
const slotHolds=sl=>sl.hd?(B.holds||[]).filter(h=>sl.hd[h.id]!=null):[];
function bhold(h,sl,ctx,ro){
  const st=Math.max(ctx.H0,n0(sl.hd[h.id])),len=Math.max(.75,Math.min(ctx.H0+ctx.HN-st,n0(h.hours)||1)),lane=ctx.lanes["h:"+h.id]||0,t=h.quote_number?h.quote_number+(h.customer_name?" - "+h.customer_name:""):h.label||"Hold";
  return `<div class="dx-j dx-hold ${ro?"":"mv"}" ${ro?"":`draggable="true" data-dxdrag="hold" data-id="${esc(h.id)}"`} ${ACT.hdopen?'data-act="dxholds" tabindex="0"':""} style="color:var(--text);left:${(st-ctx.H0)/ctx.HN*100}%;width:calc(${len/ctx.HN*100}% - 4px);top:${ctx.mon?8+lane*79:6+lane*laneH()}px" title="Hold: ${esc(t)}"><div class="h"><span class="dx-hb">HOLD</span><span class="nm">${esc(t)}</span></div><div class="ic"><span>${IC.truck} ${n0(h.trucks)}</span><span>${IC.crew} ${n0(h.men)}</span></div></div>`;
}
function brow(sl,ctx,ro){
  const js=slotJobs(sl.id),ends=[];ctx.lanes={};
  const hs=slotHolds(sl);
  js.map(J=>[J.key,n0(B.row.jobs[J.key].st),jf(J).h]).concat(hs.map(h=>["h:"+h.id,n0(sl.hd[h.id]),n0(h.hours)||1])).sort((a,b)=>a[1]-b[1]).forEach(([k,s,h])=>{const e=s+h;let i=ends.findIndex(x=>x<=s+.01);if(i<0){i=ends.length;ends.push(e)}else ends[i]=e;ctx.lanes[k]=i});
  const rc=k=>window.crmDisp?crmDisp.color(k):"",chip=(id,role)=>`<span class="ch ${role==="tr"?"tk":""}" ${rc(role)?`style="box-shadow:inset 3px 0 0 ${rc(role)};padding-left:8px"`:""} ${ro?"":`draggable="true" data-dxdrag="${role==="tr"?"truck":"crew"}" data-id="${esc(id)}" data-from="${esc(sl.id)}" data-role="${role}"`}>${esc(role==="tr"?rName(id)+(tdOf(sl,id)?` (${shortName(rName(tdOf(sl,id)))})`:""):shortName(rName(id)))}${!ro&&role==="tr"?`<button class="p" data-act="dxtd" data-s="${esc(sl.id)}" title="Assign Drivers" aria-label="Assign drivers">${IC.pen}</button>`:""}${ro?"":`<button data-act="dxrm" data-s="${esc(sl.id)}" data-r="${role}" data-id="${esc(id)}" aria-label="Remove ${esc(rName(id))}">×</button>`}</span>`;
  const ln=(role,ic,label)=>`<div class="dx-ln dx-drop" data-dxdrop="line" data-slot="${esc(sl.id)}" data-role="${role}">${ic}${(sl[role]||[]).map(id=>chip(id,role)).join("")||`<i>No ${label}${role==="tr"?"s":""}</i>`}</div>`;
  const L=ctx.L,name=ST.dxren===sl.id&&!ro?`<span class="dx-ren"><input value="${esc(sl.n)}" data-enter="dxrenok" data-s="${esc(sl.id)}" aria-label="Slot name" id="dxren_in"><button data-act="dxrenok" data-s="${esc(sl.id)}" aria-label="Save name">✓</button><button data-act="dxdelslot" data-s="${esc(sl.id)}" aria-label="Delete slot" title="Delete slot">🗑</button></span>`:`<b ${ro?"":`data-act="dxren" data-s="${esc(sl.id)}" tabindex="0" style="cursor:pointer"`}>${esc(sl.n)}</b>`;
  if(ctx.mon){const ids=[...(sl.tr||[]).map(id=>[IC.truck,rName(id)]),...["dr","fm","mb"].flatMap(k=>(sl[k]||[]).map(id=>[k==="dr"?IC.wheel:k==="fm"?IC.hat:IC.user,shortName(rName(id))]))];
    return `<div class="dx-row dx-rowm"><div class="dx-sn"><b>${esc(sl.n)}</b>${ids.length?`<div class="dx-mres">${ids.map(([ic,n])=>`<span>${ic}${esc(n)}</span>`).join("")}</div>`:""}</div>
     <div class="dx-lane" style="min-height:${Math.max(56,8+ends.length*79)}px">${js.map(J=>bjob(J,ctx,true)).join("")}${hs.map(h=>bhold(h,sl,ctx,true)).join("")}</div></div>`}
  return `<div class="dx-row"><div class="dx-sn dx-drop" data-dxdrop="box" data-slot="${esc(sl.id)}">${name}${ln("tr",IC.truck,"Truck")}${dOff("dr",sl)?"":ln("dr",IC.wheel,L.driverLabel||"Driver")}${dOff("fm",sl)?"":ln("fm",IC.hat,L.foremanLabel||"Crew Foreman")}${ln("mb",IC.user,L.crewLabel||"Crew Member")}</div>
   <div class="dx-lane dx-drop" data-dxdrop="lane" data-slot="${esc(sl.id)}" style="min-height:${Math.max(92,12+ends.length*laneH())}px">${"<i></i>".repeat(ctx.HN)}${js.map(J=>bjob(J,ctx,ro)).join("")}${hs.map(h=>bhold(h,sl,ctx,ro)).join("")}${!ro&&ACT.cevnew?`<button class="dx-lev" data-act="cevnew" data-d="${esc(B.day)}" data-crew="${esc([...(sl.dr||[]),...(sl.fm||[]),...(sl.mb||[])].join(","))}" aria-label="Add a crew event for ${esc(sl.n)}">+ Add Event</button>`:""}</div></div>`;
}
/* Smart Moving's Monitoring shows a red line at the current time */
function nowLine(ctx){if(B.day!==BOOT.today)return "";const d=new Date(),h=d.getHours()+d.getMinutes()/60;if(h<ctx.H0||h>ctx.H0+ctx.HN)return "";return `<div class="dx-now" style="left:calc(var(--dxn,170px) + (100% - var(--dxn,170px)) * ${((h-ctx.H0)/ctx.HN).toFixed(4)})" title="Now"></div>`}
function btimeline(ro,mon){
  let maxEnd=16;Object.values(B.jobs).forEach(J=>{const r=B.row.jobs[J.key];if(r&&r.slot)maxEnd=Math.max(maxEnd,Math.ceil(n0(r.st)+jf(J).h))});
  const ctx={H0:8,HN:mon?Math.max(9,maxEnd-7):16,L:{...(((B.S.common||{}).labels)||B.S.common||{}),...dLab()},mon:!!mon};
  const hrs=[...Array(ctx.HN)].map((_,i)=>`<span>${hlong(8+i)}</span>`).join("");
  const slots=B.row.slots.slice().sort((a,b)=>n0(a.no)-n0(b.no));
  B.ctx=ctx;
  return `<div class="dx-box dx-tl"><div class="dx-tlin" style="--hrs:${ctx.HN}">${mon?nowLine(ctx):""}<div class="dx-th"><div class="n">${ro?"":`<a href="#" data-act="dxtpl">Templates</a>`}</div><div class="h">${hrs}</div></div>${slots.map(s=>brow(s,ctx,ro)).join("")||'<div class="mut" style="padding:16px">No slots on this day.</div>'}${window.crewEvRow?crewEvRow(B.day,ctx,canEdit()&&!ro,B.res.filter(x=>x.kind==="crew").map(x=>({id:x.id,name:x.name,off:!!B.row.off[x.id],on:slotsWith(x.id).map(s=>s.n).join(", ")}))):""}${ro||!canEdit()?"":`<a href="#" class="dx-adds" data-act="dxaddslot">+ Add Slot</a>`}</div></div>`;
}
function bright(){
  const uns=unsched(),placed=Object.values(B.jobs).length-uns.length,ed=canEdit();
  const crewSlots=B.row.slots.filter(s=>s.dr.length+s.fm.length+s.mb.length);
  const strat=(B.meta.strategy&&B.meta.strategy.name)||((B.S.strategies||[])[0]||{}).name||"Balanced";
  const opt=B.meta.strategy||{};
  const capH=B.row.slots.length*(window.crmDisp?crmDisp.hours():10),bookedH=Object.values(B.jobs).filter(J=>!uns.includes(J)).reduce((a,J)=>a+estH(J),0),pct=capH?Math.round(bookedH/capH*100):(placed?100:0);
  const jt=ST.dxjt==="canc"?"canc":"uns",jfl=jfOn();
  const list=(jt==="uns"?uns.filter(jpass):[]);
  const on=cset("uns"),ujob=(J,cn)=>{const f=jf(J),w=jWin(J);return `<div class="dx-uj ${cn===true?"dx-cn":""}" style="${jStyle(f.kind,jCol(J))}" ${ed&&cn!==true?`draggable="true" data-dxdrag="job" data-key="${esc(J.key)}"`:""} data-act="dxjob" data-key="${esc(J.key)}" tabindex="0"><div class="h">${ring(J)}<b>${esc(J.key)}</b>${J.opp&&J.opp.id?`<a href="#" class="dx-uji" data-act="open" data-id="${esc(J.opp.id)}" data-tab="estimate" title="Open job" aria-label="Open job ${esc(J.key)}">${IC.pen}</a>`:`<span class="dx-uji">${IC.pen}</span>`}<span class="dx-uji" title="${f.dn?"Has dispatch notes":"No notes"}">${IC.note}</span><span class="sp"></span>${on.includes("window")?`<b>${hlong(w[0])} - ${hlong(w[1])}</b>`:""}</div><div>${IC.user} ${esc(f.name)}</div>${on.includes("size")?`<div>${IC.home} ${esc(f.ms||f.type)}</div>`:""}${on.includes("volume")?`<div><span class="dx-ujb">${IC.box}</span> ${Math.round(f.v)} cft / ${Math.round(f.wt)}lb</div>`:""}${on.includes("places")?`<div>${IC.pin} ${esc(f.from[0])}${f.from[1]?", "+esc(f.from[1]):""} → ${esc(f.to[0])}${f.to[1]?", "+esc(f.to[1]):""}</div>`:""}${on.includes("zip")&&f.zip?`<div>${IC.map} ${esc(f.zip)}</div>`:""}${cextra(J,f,on).join("")}${on.includes("crew")?`<div>${IC.truck} ${f.nt} &nbsp;${IC.user} ${f.nc} &nbsp;${IC.glass} ${+f.h.toFixed(2)}hrs</div>`:""}</div>`};
  const HL=(B.holds||[]).filter(h=>!holdSlot(h.id)),hj=h=>`<div class="dx-uj dx-hold" ${ed?`draggable="true" data-dxdrag="hold" data-id="${esc(h.id)}"`:""} ${ACT.hdopen?'data-act="dxholds" tabindex="0"':""}><div class="h"><span class="dx-hb">HOLD</span><b>${esc(h.quote_number?String(h.quote_number):h.label||"Hold")}</b><span class="sp"></span>${h.win?`<b>${esc(h.win)}</b>`:""}</div>${h.customer_name?`<div>${IC.user} ${esc(h.customer_name)}</div>`:""}<div>${IC.truck} ${n0(h.trucks)} &nbsp;${IC.user} ${n0(h.men)} &nbsp;${IC.glass} ${n0(h.hours)}hrs${n0(h.crews)>1?` &nbsp;${n0(h.crews)} crews`:""}</div>${h.note?`<div>${IC.note} <span class="dx-ct">${esc(h.note)}</span></div>`:""}</div>`;
  const nn=(B.row.notes||[]).length;
  const sdc=!!ST.dxsdc;
  return `<div class="dx-rt"><div class="dx-box" ${ST.dxsdx?"hidden":""}><div class="dx-bh">Smart Dispatch <span class="dx-ii" title="Smart Dispatch places waiting jobs on slots that have crew, using the strategy below">${IC.info}</span><span class="dx-beta">BETA</span><span class="sp"></span><a href="#" class="dx-ic" data-act="dxsdc" aria-label="${sdc?"Show":"Hide"} Smart Dispatch" title="${sdc?"Expand":"Collapse"}">${sdc?"⌄":"⌃"}</a><a href="#" class="dx-ic" data-act="dxsdx" aria-label="Close Smart Dispatch" title="Close">×</a></div><div class="dx-sd" ${sdc?"hidden":""}><div>${uns.length?(crewSlots.length?`${uns.length} job${uns.length===1?"":"s"} ready to place across ${crewSlots.length} slot${crewSlots.length===1?"":"s"}`:uns.length+" job"+(uns.length===1?"":"s")+" waiting. No slot on this board has crew yet."):"No unscheduled jobs to place"}</div>${placed?`<div class="dx-sdl">${IC.pin}<span>${placed} job${placed===1?"":"s"} already placed. Smart Dispatch plans around ${placed===1?"it":"them"}.</span></div>`:""}
   <div style="margin-top:6px">Strategy: <a href="#" data-act="dxmenu" data-m="strat">${esc(strat)} ▾</a><a href="#" class="dx-ic" style="float:right" data-act="dxmenu" data-m="strat" aria-label="Change strategy">${IC.pen}</a></div><a href="#" class="dx-sdl" data-act="dxsdopt" data-o="nolimit" title="Click to turn ${opt.nolimit?"on":"off"}">${IC.lock}<span>Crew member 40 hour weekly limit is ${opt.nolimit?"off":"on"}</span></a><a href="#" class="dx-sdl" data-act="dxsdopt" data-o="longest" title="Click to turn ${opt.longest?"off":"on"}">${IC.lock}<span>Longest jobs first is ${opt.longest?"on":"off"}</span></a>
   <button class="bt" data-act="dxsd" ${ed&&uns.length&&crewSlots.length?"":"disabled"}>Run Smart Dispatch</button>${ed&&placed?`<a href="#" class="dx-sdl" style="justify-content:center;margin-top:8px" data-act="dxclear"><span>Clear jobs</span></a>`:""}</div></div>
   <div class="dx-box dx-drop dx-jb" data-dxdrop="unsched"><div class="dx-bh">Jobs<span class="sp"></span><span class="l" style="margin-right:12px" title="Booked job hours out of ${window.crmDisp?crmDisp.hours():10} hours for each slot">${pct}% Booked <span class="dx-ii">${IC.info}</span></span><a href="#" class="l" data-act="dxjfilt">Filters${jfl?" •":""}</a></div><div class="dx-tabs"><span class="${jt==="uns"?"on":""}" data-act="dxjt" data-v="uns" tabindex="0">Unscheduled (${uns.length+HL.length})</span><span class="${jt==="canc"?"on":""}" data-act="dxjt" data-v="canc" tabindex="0">Cancelled (${B.cancelled.length})</span></div>
   <div class="dx-jl">${jt==="uns"?(HL.length?`<div class="dx-hn">${HL.length} hold${HL.length===1?" is":"s are"} using capacity today</div>`:"")+list.map(J=>ujob(J)).join("")+HL.map(hj).join(""):B.cancelled.map(J=>ujob(J,true)).join("")}</div><div class="dx-foot"><button class="dx-fb" data-act="dxnotes">${IC.note} Today's Notes${nn?` (${nn})`:""}</button></div></div></div>`;
}
function bdraw(){
  closeMenu();
  $("#view").innerHTML=bheader()+`<div class="dx dx-board"><div class="dx-sch">${bleft()}${btimeline(!canEdit())}${bright()}</div></div>`;
  bwire();
  const ri=$("#dxren_in");if(ri){ri.focus();ri.select()}
}

/* ---------- drag and drop ---------- */
let DXD=null;
function bwire(){
  $$("#view [data-dxdrag]").forEach(e=>e.addEventListener("dragstart",ev=>{ev.stopPropagation();DXD={...e.dataset};ev.dataTransfer.effectAllowed="move";try{ev.dataTransfer.setData("text/plain",e.dataset.key||e.dataset.id||"")}catch(_){}}));
  $$("#view [data-dxdrop]").forEach(z=>{
    z.addEventListener("dragover",ev=>{if(!DXD)return;const t=z.dataset.dxdrop,k=DXD.dxdrag==="hold"?"job":DXD.dxdrag;const ok=(t==="lane"&&true)||((t==="line"||t==="box")&&k!=="job")||(t==="unsched"&&k==="job")||(t==="pool"&&k!=="job"&&DXD.from);if(ok){ev.preventDefault();ev.stopPropagation();z.classList.add("over")}});
    z.addEventListener("dragleave",()=>z.classList.remove("over"));
    z.addEventListener("drop",ev=>{ev.preventDefault();ev.stopPropagation();z.classList.remove("over");const d=DXD;DXD=null;if(d)bdrop(d,z,ev)})});
  document.addEventListener("dragend",()=>{DXD=null;$$(".dx-drop.over").forEach(x=>x.classList.remove("over"))},{once:true});
}
function rmFrom(sid,role,id){const s=B.row.slots.find(x=>x.id===sid);if(s)s[role]=(s[role]||[]).filter(x=>x!==id)}
function addTo(sid,role,id){const s=B.row.slots.find(x=>x.id===sid);if(!s)return false;["dr","fm","mb"].forEach(r=>{if(r!==role&&role!=="tr")s[r]=s[r].filter(x=>x!==id)});if(!(s[role]||[]).includes(id))(s[role]=s[role]||[]).push(id);return s}
function bdrop(d,z,ev){
  const t=z.dataset.dxdrop,sid=z.dataset.slot;
  if(d.dxdrag==="hold"){
    if(t!=="lane"&&t!=="unsched")return;
    const h=(B.holds||[]).find(x=>String(x.id)===d.id);if(!h)return;const nm=h.quote_number?"Hold for "+h.quote_number:h.label||"Hold";
    if(t==="unsched"&&!holdSlot(d.id))return;
    B.row.slots.forEach(s=>{if(s.hd){delete s.hd[d.id];if(!Object.keys(s.hd).length)delete s.hd}});
    if(t==="unsched")return bsave(nm+" moved back to Unscheduled");
    const s=B.row.slots.find(x=>x.id===sid),rc=z.getBoundingClientRect(),c=B.ctx,at=Math.max(5,Math.min(20,Math.round((c.H0+(ev.clientX-rc.left)/rc.width*c.HN)*4)/4));if(!s)return;
    (s.hd=s.hd||{})[d.id]=at;return bsave(nm+" on "+s.n+" at "+tm(at));
  }
  if(d.dxdrag==="job"){
    const r=B.row.jobs[d.key];if(!r)return;
    if(t==="unsched"){r.slot=null;return bsave(d.key+" moved back to Unscheduled")}
    if(t==="lane"){const rc=z.getBoundingClientRect(),c=B.ctx,h=c.H0+(ev.clientX-rc.left)/rc.width*c.HN;const J=B.jobs[d.key],was=r.slot,at=Math.max(5,Math.min(20,Math.round(h*4)/4));r.st=J&&B.day>=BOOT.today?(was?winSt(J,at):jWin(J)[0]):at;r.slot=sid;if(was!==sid)delete r.arr;
      return bsave(d.key+" on "+(B.row.slots.find(s=>s.id===sid)||{}).n+" at "+tm(r.st)+(J&&r.st!==at?", its arrival window":""))}
    return;
  }
  /* like Smart Moving: drop a truck or a person anywhere on the slot and it lands on its own line; a person dropped on Driver / Crew Foreman / Crew Member takes that role */
  const id=d.id,rl=d.dxdrag==="truck"?"tr":(t==="line"&&z.dataset.role!=="tr"?z.dataset.role:roleOf(id)),role=rl!=="tr"&&window.crmDisp&&crmDisp.off(rl)?"mb":rl;
  if(t==="pool"){if(d.from){rmFrom(d.from,d.role,id);return bsave(rName(id)+" taken off the slot")}return}
  if(d.from&&d.from===sid&&d.role===role)return;
  const el_=window.crmDisp&&crmDisp.once()?slotsWith(id).find(s=>s.id!==sid&&s.id!==d.from):null;if(el_)return toast(rName(id)+" is already on "+el_.n+". Settings, Dispatch allows one slot a day.",true);
  if(d.from)rmFrom(d.from,d.role,id);
  const s=addTo(sid,role,id);if(!s)return;
  const T_=dTypes(),lbl={tr:"truck",dr:T_.Driver,fm:T_.Foreman,mb:T_.Member}[role];
  bsave(rName(id)+" added to "+s.n+(role==="tr"?"":" as "+lbl));
}

/* ---------- small menus and side drawers ---------- */
function closeMenu(){const m=document.getElementById("dxmenu");if(m)m.remove()}
document.addEventListener("click",e=>{const m=document.getElementById("dxmenu");if(m&&!m.contains(e.target)&&!e.target.closest('[data-act="dxmenu"]'))m.remove()},true);
function openMenu(el,items){const was=document.getElementById("dxmenu");closeMenu();if(was&&was._el===el)return;const r=el.getBoundingClientRect(),m=document.createElement("div");m.id="dxmenu";m._el=el;m.className="dx-menu";m.setAttribute("role","menu");
  m.innerHTML=items.map(i=>`<button role="menuitem" class="${i[6]?"dx-mb":""}" ${i[7]?"disabled":`data-act="${i[1]}"`} ${Object.entries(i[2]||{}).map(([k,v])=>`data-${k}="${esc(v)}"`).join(" ")}>${i[5]?`<span class="dx-mi">${i[5]}</span>`:""}${esc(i[0])}${i[3]?`<small class="dx-md">${esc(i[3])}</small>`:""}${i[4]?'<span class="dx-mck">✓</span>':""}</button>`).join("");
  document.body.appendChild(m);const w=m.offsetWidth;m.style.top=(r.bottom+window.scrollY+4)+"px";m.style.left=Math.max(8,Math.min(window.innerWidth-w-8,r.right-w+window.scrollX))+"px";const f=m.querySelector("button");if(f)f.focus()}
function drawer(title,html){closeDrawer();const w=document.createElement("div");w.id="dxdw";w.innerHTML=`<div class="dx-dwb" data-act="dxclosedw"></div><div class="dx-dw" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="dx-dwh"><h2>${esc(title)}</h2><button class="dx-x" data-act="dxclosedw" aria-label="Close">×</button></div><div class="dx-dwc">${html}</div></div>`;document.body.appendChild(w);const f=w.querySelector(".dx-dwc input,.dx-dwc textarea,.dx-dwc select");if(f)f.focus()}
function closeDrawer(){const w=document.getElementById("dxdw");if(w)w.remove()}
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeMenu();closeDrawer()}});
const gv=id=>{const e=document.getElementById(id);return e?(e.type==="checkbox"?e.checked:e.value.trim()):""};

function notesDrawer(){
  const ed=canEdit(),L=(B.row.notes||[]).map((n,i)=>ed&&ST.dxne===i?`<div class="dx-note"><textarea id="dxnote_e" rows="4" maxlength="4000" aria-label="Edit note">${esc(n.t)}</textarea><div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm pri" data-act="dxnotesv" data-i="${i}">Save</button><button class="btn sm" data-act="dxnotex">Cancel</button></div></div>`:`<div class="dx-note"><div style="white-space:pre-wrap">${esc(n.t)}</div><small>${esc(n.by||"")} · ${esc(new Date(n.at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))}${n.ed?" · edited":""}${ed?` · <a href="#" data-act="dxnoteed" data-i="${i}">Edit</a> · <a href="#" data-act="dxnoteask" data-i="${i}">Delete</a>`:""}</small></div>`).reverse().join("");
  drawer("Today's Notes",`${ed?`<textarea id="dxnote" rows="4" maxlength="4000" placeholder="Add notes" aria-label="Add notes"></textarea><a href="#" data-act="dxnoteadd" style="display:inline-block;margin:8px 0 12px;color:var(--dxb)">Add Note</a>`:""}${L||'<p class="mut">No notes for this day.</p>'}<div class="dx-dwf"><button class="btn" data-act="dxclosedw">Close</button></div>`);
}
function addResDrawer(kind){
  if(kind==="truck")drawer("Add Rental Truck",`<div class="grid" style="grid-template-columns:1fr;gap:10px">${fld("Truck Name *","dxr_n","")}${fld("Capacity (cuft)","dxr_cap","","number")}${fld("Length (feet)","dxr_len","","number")}${fld("End of Service Date","dxr_end","","date")}
   <div class="dx-cks">${[["att_Attic","Attic"],["trip","Available for Trip Planning"],["att_Lift gate","Lift gate"],["att_Ramp","Ramp"],["cdl","Requires CDL"]].map(([k,l])=>`<label><input type="checkbox" id="dxr_${k.replace(/ /g,"_")}"> ${l}</label>`).join("")}</div></div>
   <div class="dx-dwf"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="dxressave" data-k="truck">Add Truck</button></div>`);
  else drawer("Add Temp Crew Member",`<div class="grid" style="grid-template-columns:1fr;gap:10px">${fld("Crew Name *","dxr_n","")}${sel("Role *","dxr_role","Crew Member",["Crew Foreman","Crew Member","Driver"])}${fld("Mobile Phone","dxr_ph","","tel")}${fld("Termination Date","dxr_end","","date")}
   <div><div class="sml mut">Compensation</div><label style="display:inline-flex;gap:6px;margin-right:14px"><input type="radio" name="dxr_pay" value="pct" style="width:auto"> Percentage</label><label style="display:inline-flex;gap:6px"><input type="radio" name="dxr_pay" value="hr" checked style="width:auto"> Hourly</label></div>${fld("Rate *","dxr_rate","","number")}</div>
   <div class="dx-dwf"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="dxressave" data-k="crew">Add Crew Member</button></div>`);
}
/* the filter windows work as Smart Moving's: a click on a chip filters at once, Close only closes */
const chips=(t,k,L,cur)=>L.length?`<div class="dx-fg"><b>${t}</b><div>${L.map(x=>{const [v,l]=Array.isArray(x)?x:[x,x];return `<button type="button" class="dx-chip ${cur.includes(v)?"on":""}" data-act="dxchip" data-k="${k}" data-v="${esc(v)}" aria-pressed="${cur.includes(v)}">${esc(l)}</button>`}).join("")}</div></div>`:"";
const fModal=(title,w,body)=>{modal(`<div class="dx-fm" data-w="${w}"><h2>${title}</h2><div class="dx-fb0">${body}</div><div class="dx-ff"><button class="btn pri" data-act="closemodal">Close</button></div></div>`)};
function filtModal(){
  const tk=ST.dres!=="crew",w=tk?"truck":"crew",f=fOf(w),L=B.res.filter(r=>(r.kind==="truck")===tk),T_=dTypes(),std=tk?["Attic","Available for Trip Planning","Lift gate","Ramp","Requires CDL"]:[];
  fModal(tk?"Truck Filters":"Crew Filters",w,`<input type="search" id="dxf_q" placeholder="Search" aria-label="Search" value="${esc(f.q||"")}">`+chips("Availability","av",[["all","All"],["avail","Available"],["unavail","Unavailable"]],[f.av||"all"])
   +(tk?chips("Capacity","cap",[...new Set(L.map(r=>n0((r.attrs||{}).cap)).filter(Boolean))].map(c=>[String(c),c+"cft"]),f.cap||[]):chips("Crew Type","ty",["Foreman","Member","Driver"].map(t=>[t,T_[t]]),f.ty||[]))
   +chips("Tags","tags",[...new Set(std.concat(L.flatMap(rTags)))].sort(),f.tags||[]))}
const fullOf=J=>J.full||!J.opp?Promise.resolve():api("opp",{id:J.opp.id}).then(b=>{J.full=b&&(b.opp||b)}).catch(()=>{});
const jTags=J=>{const e=(J.full||{}).estimate||{};return Array.isArray(e.tags)?e.tags.map(t=>typeof t==="string"?t:(t&&t.name)||""):[]};
const jBr=J=>((J.full||{}).extra||{}).branch||"San Diego";
const jfOn=()=>["tags","src","br","ty","win"].some(k=>((ST.dxjf||{})[k]||[]).length);
const jpass=J=>{const F=ST.dxjf||{},has=(k,v)=>!(F[k]||[]).length||F[k].includes(v);return has("ty",jf(J).type)&&has("src",jf(J).src)&&has("br",jBr(J))&&has("win",jf(J).win)&&(!(F.tags||[]).length||jTags(J).some(t=>F.tags.includes(t)))};
async function jfiltModal(){
  const U=unsched();await Promise.all(U.map(fullOf)); /* source and tags are only on the job itself */
  const F=ST.dxjf||{},src=[...new Set([...(BOOT.sources||[]),...Object.keys(SET.sources||{})])].filter(x=>x&&typeof x==="string").sort(),wn=lines(SET.windows||""),uq=(a,k)=>[...new Set(a.concat(U.map(J=>jf(J)[k]),F[k==="type"?"ty":k]||[]).filter(Boolean))];
  fModal("Unscheduled Job Filters","job",chips("Tags","tags",[...new Set((window.crmList?crmList("job-attributes"):["Piano Move","Repeat Customer","VIP"]).concat(U.flatMap(jTags)))].filter(Boolean),F.tags||[])+chips("Sources","src",uq(src,"src"),F.src||[])+chips("Branches","br",["San Diego"],F.br||[])+chips("Job Types","ty",uq(svcL(),"type"),F.ty||[])+chips("Arrival Window","win",uq(wn,"win"),F.win||[]))}
document.addEventListener("input",e=>{const t=e.target;if(t.id==="dxf_q"){fOf(ST.dres==="crew"?"crew":"truck").q=t.value.trim();bdraw()}
  if(t.id==="dxdn"||t.id==="dxcn"){const b=document.querySelector(`[data-for="${t.id}"]`);if(b)b.hidden=false}});

const WI={open:"M5 21q-.8 0-1.4-.6T3 19V5q0-.8.6-1.4T5 3h7v2H5v14h14v-7h2v7q0 .8-.6 1.4T19 21zm4.7-5.3-1.4-1.4L17.6 5H14V3h7v7h-2V6.4z",info:"M11 17h2v-6h-2zm1-8q.4 0 .7-.3T13 8t-.3-.7T12 7t-.7.3T11 8t.3.7.7.3m0 13a10 10 0 1 1 0-20 10 10 0 0 1 0 20m0-2a8 8 0 1 0 0-16 8 8 0 0 0 0 16"};
const wi=(n,z)=>`<svg viewBox="0 0 24 24" width="${z||18}" height="${z||18}" fill="currentColor" aria-hidden="true"><path d="${WI[n]}"/></svg>`;
function jobModal(key){
  const J=B.jobs[key]||(B.canc||{})[key];if(!J)return;
  if(J.opp&&!J.full&&!J.fullTry){J.fullTry=1;fullOf(J).then(()=>{if(J.full&&document.querySelector(".dx-jm")&&!document.querySelector("#modal textarea:focus,#modal input:focus,#modal select:focus"))jobModal(key)})}
  const r=B.row.jobs[key]||{},f=jf(J),ed=canEdit()&&!!B.jobs[key],w=jWin(J),o=J.opp,c=JPICK.includes(r.col)?r.col:jHex(f.kind);
  const SS=f.stops&&f.stops.length?f.stops:[f.oaddr&&{a:f.oaddr,t:f.otype},f.daddr&&{a:f.daddr,t:f.dtype}].filter(Boolean);
  const times=['<option value="">Not Set</option>'];for(let h=5;h<=14;h+=.25)times.push(`<option value="${h}" ${r.arr!=null&&n0(r.arr)===h?"selected":""}>${tm(h)}</option>`);
  const est=(J.full||{}).estimate||{},own=o&&o.xj?((est.jobs||[]).find(x=>x.id===o.xj)||{}).notes||{}:{},en={...(est.notes||{}),...own};
  const nt=ST.dxnt||"disp",N={disp:f.dn||en.dispatcher||"",int:en.internal||"",cust:en.customer||"",crew:en.crew||""},tabs=[["disp","Dispatcher"],["int","Internal"],["cust","Customer"],["crew","Crew"]];
  const kv=(l,v)=>`<div class="dx-kv"><span>${l}</span>${v}</div>`,keep=(document.querySelector("#modal .mbox:has(>.dx-jm)")||{}).scrollTop||0;
  const m=modal(`<div class="dx-jm"><div class="dx-jmh" style="background:${c};${/^#(5484ed|dc2127|51b749|d93636|7b4fc4)$/i.test(c)?"":"color:rgba(0,0,0,.87)"}"><div><b>${esc(f.name)}</b><span>${f.phone?`<a href="tel:${esc(String(f.phone).replace(/\D/g,""))}">${esc(fmtPh(f.phone))}</a>`:""}</span></div><div class="dx-jt"><span class="dx-jr" style="color:${c}">${IC.truck}</span>${esc(f.type.toUpperCase())}</div><button class="dx-x" data-act="closemodal" aria-label="Close">×</button></div>
   <div class="dx-jmb"><div class="dx-jn">JOB: ${o?`<a href="#" data-act="open" data-id="${esc(o.id)}" data-tab="estimate">${esc(key)} ${wi("open")}</a>`:esc(key)}</div>
   ${kv("Arrival Window",`<b>${esc(f.win||hlong(w[0])+"-"+hlong(w[1])+" arrival")}</b>`)}
   ${kv(`Calculated Arrival Time <i class="dx-ii" title="When the crew has to be at the office: 7:45 AM, 12:45 PM for an afternoon job, or 15 minutes before an earlier start. Settings, Dispatch, Default Time to Arrive changes it">${wi("info",16)}</i>`,`<b>${tm(calcArr({...J,key}))}</b>`)}
   ${kv("Custom Office Arrival Time",ed?`<select class="dx-ca" data-chg="dxarr" data-key="${esc(key)}" aria-label="Custom office arrival time">${times.join("")}</select>`:`<b>${r.arr!=null?tm(r.arr):"Not Set"}</b>`)}
   ${ed?`<details class="dx-cd" ${r.cn?"open":""}><summary>Add notes to crew confirmation message</summary><textarea id="dxcn" rows="3" aria-label="Notes for the crew text">${esc(r.cn||"")}</textarea><button class="btn sm" data-for="dxcn" hidden data-act="dxcnsave" data-key="${esc(key)}">Save note</button></details>`:""}
   ${kv("Move Size",`<b>${esc(f.ms||"--")}</b>`)}${kv("Estimated Hours",`<b>${+f.h.toFixed(2)} hours</b>`)}${kv("Referral Source",`<b>${esc(f.src||"--")}</b>`)}${kv("CuFt",`<b>${Math.round(f.v*10)/10} cuft / ${Math.round(f.wt*10)/10} lb</b>`)}
   <hr>${SS.map(s=>`<div class="dx-ad">${s.u?`<small>${esc(s.u)}</small>`:""}<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.a)}" target="_blank" rel="noopener" title="Open in Google Maps">${esc(s.a)}</a><span>${esc([s.w,s.t].filter(Boolean).join(", "))}</span></div>`).join("")||'<p class="mut">No addresses yet.</p>'}
   <div class="dx-ntabs">${tabs.map(t=>`<a href="#" class="${t[0]===nt?"on":""}" data-act="dxnt" data-v="${t[0]}" data-key="${esc(key)}">${t[1]}${String(N[t[0]]).trim()?'<i title="Has a note"></i>':""}</a>`).join("")}</div>
   ${nt==="disp"&&ed&&o&&!o.xn?`<textarea id="dxdn" rows="3" aria-label="Dispatcher notes" placeholder="Please click to edit">${esc(N.disp)}</textarea><button class="btn sm" data-for="dxdn" hidden data-act="dxdnsave" data-key="${esc(key)}">Save dispatcher notes</button>`:`<div class="dx-ntx">${N[nt]?esc(N[nt]):`<span class="mut">None</span>`}</div>`}
   ${ed?`<div class="dx-own"><span class="dx-pk">${JPICK.map(x=>`<button data-act="dxcolor" data-key="${esc(key)}" data-v="${x}" class="${(r.col||jHex(f.kind))===x?"on":""}" style="background:${x}" aria-label="Color ${x}"></button>`).join("")}${r.col?`<a href="#" data-act="dxcolor" data-key="${esc(key)}" data-v="">Reset</a>`:""}</span>${r.slot?`<a href="#" data-act="dxunsch" data-key="${esc(key)}">Move to Unscheduled</a>`:""}</div>`:""}</div></div>`);
  const bx=m.querySelector(".mbox");if(keep)bx.scrollTop=keep;if(document.activeElement&&bx.contains(document.activeElement))document.activeElement.blur();
}

/* one question before a step that takes something away */
function ask(title,text,yes,act,data){modal(`<h2>${title}</h2><p>${text}</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="${act}" ${Object.entries(data||{}).map(([k,v])=>`data-${k}="${esc(v)}"`).join(" ")}>${yes}</button></div>`)}
/* which driver takes which truck of a slot (slot.td = {truck: person}) */
const tdOf=(sl,id)=>{const d=(sl.td||{})[id];return d&&["dr","fm","mb"].some(k=>(sl[k]||[]).includes(d))?d:""};
function tdDrawer(sid){const sl=B.row.slots.find(x=>x.id===sid);if(!sl)return;const on=[...sl.dr,...sl.fm,...sl.mb],more=B.res.filter(r=>r.kind==="crew"&&r.crew_type==="Driver"&&!B.row.off[r.id]&&!on.includes(r.id)).map(r=>r.id);
  drawer("Assign Drivers",`${(sl.tr||[]).map(t=>`<label style="margin-bottom:14px">${esc(rName(t))}<select class="dxtd_s" data-id="${esc(t)}"><option value="">No Driver</option>${[...on,...more].map(p=>`<option value="${esc(p)}" ${tdOf(sl,t)===p?"selected":""}>${esc(rName(p))}${on.includes(p)?"":" (not on this slot yet)"}</option>`).join("")}</select></label>`).join("")||'<p class="mut">No trucks on this slot.</p>'}<div class="dx-dwf"><button class="btn" data-act="dxclosedw">Cancel</button><button class="btn pri" data-act="dxtdok" data-s="${esc(sid)}">Save</button></div>`)}

/* ---------- templates (slot layouts) ---------- */
const DOW=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
function tplModal(){
  const T=(B.meta.templates||{}).list||[],tab=ST.dxtt||"all",wd=B.meta.weekdays||{},sc=B.meta.schedule||{};
  const opt=v=>`<option value="">No Template</option>`+T.map(t=>`<option ${t.name===v?"selected":""}>${esc(t.name)}</option>`).join("");
  const tabs=`<div class="dx-ntabs">${[["all","All Templates"],["dow","Days of the Week"],["up","Upcoming Schedule"]].map(t=>`<a href="#" class="${t[0]===tab?"on":""}" data-act="dxtt" data-v="${t[0]}">${t[1]}</a>`).join("")}</div>`;
  let body;
  if(tab==="all")body=`${T.map((t,i)=>`<div class="dx-tr"><b>${esc(t.name)}</b><span class="mut sml">${t.slots.length} slot${t.slots.length===1?"":"s"}</span><span class="sp"></span>${canEdit()?`<button class="btn sm" data-act="dxtplask" data-i="${i}">Use today</button><button class="btn sm" data-act="dxtpldelask" data-i="${i}">Delete</button>`:""}</div>`).join("")||'<p class="mut">No templates yet.</p>'}
    ${canEdit()?`<div style="display:flex;gap:8px;margin-top:12px"><input id="dxtpl_n" placeholder="Save today as a new template" aria-label="New template name"><button class="btn" data-act="dxtpladd">Add</button></div>`:""}<div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`;
  else if(tab==="dow")body=`<label>Override Today<select id="dxtpl_today" data-chg="dxtplch" data-o="">${opt("")}</select></label><div class="dx-dow">${DOW.map((d,i)=>`<label>${d}<select class="dxtpl_wd" data-i="${i}" data-chg="dxtplch" data-o="${esc(wd[i]||"")}">${opt(wd[i]||"")}</select></label>`).join("")}</div><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dxtplwd" id="dxtpl_ap" disabled>Apply Changes</button></div>`;
  else body=`<label>Template Effective Start Date *<input id="dxtpl_start" type="date" min="${addDays(BOOT.today,1)}" value="${esc(sc.start||"")}" data-chg="dxtplch" data-o="${esc(sc.start||"")}"></label><div class="dx-dow">${DOW.map((d,i)=>`<label>${d}<select class="dxtpl_sc" data-i="${i}" data-chg="dxtplch" data-o="${esc((sc.days||{})[i]||"")}">${opt((sc.days||{})[i]||"")}</select></label>`).join("")}</div><p class="mut sml">This will override any already existing scheduled template. Days that already have a saved board keep it.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dxtplsc" id="dxtpl_ap" disabled>Apply Changes</button></div>`;
  modal(`<h2>Templates</h2>${tabs}${body}`,true);
}
/* ---------- Hourly Smart Moving copy (off by default; Smart Moving may be dropped soon) ----------
   When on, every CRM admin tab listens for the copy sent by tools/sm-dispatch-sync.js running in a Smart Moving
   tab that was opened from the CRM. The script only reads Smart Moving; nothing is sent to customers or crews. */
const isAdmin=()=>((BOOT&&BOOT.me&&BOOT.me.role)||"")==="admin";
let BRIDGE=false;
function smBridge(){if(BRIDGE)return;BRIDGE=true;
  window.addEventListener("message",async e=>{if(e.origin!=="https://app.smartmoving.com"||!e.data||e.data.t!=="smd")return;const {kind,key,data}=e.data;
    try{if(!/^smd_/.test(kind||""))throw new Error("bad kind");await restCall("crm_sm_dispatch_save",{kind,key,data},true);Object.keys(CACHE).forEach(k=>delete CACHE[k]);e.source&&e.source.postMessage({t:"smd_ack",key,ok:true},e.origin)}
    catch(x){e.source&&e.source.postMessage({t:"smd_ack",key,ok:false,err:String(x&&x.message||x)},e.origin)}})}
function syncModal(){const c=B.meta.smsync||{},on=!!c.on,at=B.sm&&B.sm.synced_at;
  modal(`<h2>Hourly Smart Moving copy</h2><p>Copies Smart Moving's dispatch board (jobs, slots, trucks, crew) into the CRM every hour, so the "Copy Smart Moving's board" link and the Resource Calendar stay current. It only reads Smart Moving.</p>
   <div class="dx-kv"><span>Status</span><b style="color:${on?"#2e8b57":"#e2711d"}">${on?"On":"Off"}</b></div>
   <div class="dx-kv"><span>Last copy</span>${at?esc(new Date(at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})):"Never"}</div>
   <p class="mut sml">To run, a Smart Moving tab opened from this CRM tab has to stay open with the copy script started in it (tools/sm-dispatch-sync.js, hourly mode). Leave this off once Smart Moving is no longer used.</p>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button><button class="btn" data-act="dxsyncopen">Open Smart Moving tab</button><button class="btn pri" data-act="dxsyncon" data-v="${on?"0":"1"}">${on?"Turn off":"Turn on"}</button></div>`)}
async function metaSave(key,data,msg){try{await restCall("crm_dispatch_meta_save",{p:{key,data}},true);B.meta[key]=data;if(msg)toast(msg)}catch(e){fail(e)}}
function applyTpl(t){
  const old=B.row.slots,byName={};old.forEach(s=>byName[s.n]=s.id);
  const ns=tplSlots(t);
  const map={};old.forEach(s=>{const m=ns.find(x=>x.n===s.n);map[s.id]=m?m.id:null});
  Object.values(B.row.jobs).forEach(r=>{if(r.slot)r.slot=map[r.slot]||null});
  B.row.slots=ns;B.row.seeded_from="Template: "+t.name;
}

/* ---------- publish ---------- */
function crewMsgs(){
  const C=SET.company||{},by={};
  B.row.slots.forEach(s=>{const js=slotJobs(s.id);if(!js.length)return;["dr","fm","mb"].forEach(k=>(s[k]||[]).forEach(id=>{(by[id]=by[id]||[]).push(...js)}))});
  const tpl=tplBody(/crew job notification/i,DEF_TPL),date=pd(B.day).toLocaleDateString("en-US",{month:"2-digit",day:"2-digit",year:"numeric"});
  return Object.entries(by).map(([id,js])=>{
    js=[...new Set(js)].sort((a,b)=>calcArr(a)-calcArr(b));const J=js[0],f=jf(J),r=B.row.jobs[J.key]||{};
    const v={BranchDispatchLocation:C.address||"",CalculatedArrivalTime:tm(calcArr(J)),ServiceDate:date,JobCountForDay:String(js.length),JobType:f.type,FullName:f.name,OriginAddress:f.oaddr,DispatchNotes:r.cn||"",CompanyPhone:C.phone||""};
    const body=tpl.replace(/@(\w+)/g,(m,k)=>k in v?v[k]:m).replace(/\n{3,}/g,"\n\n").trim();
    return {person_id:id,person_name:rName(id),template:"crew_job_notification",body,jobs:js.length};
  });
}
function pubModal(){
  if(!canEdit())return;const M=crewMsgs();
  modal(`<h2>Publish ${esc(fdate(B.day))}</h2><p>${M.length?`${M.length} crew member${M.length===1?"":"s"} get the <b>Crew Job Notification</b> text with their arrival time.`:"Nobody on this board has a job yet, so no crew texts are made."}</p>
   <p class="mut sml">A crew member whose phone number is saved in the CRM gets this text now, with a link to their jobs. Crew copied from Smart Moving have no phone saved here, so their text is held and Smart Moving keeps texting them.</p>
   ${M.length?`<div class="tw" style="margin-top:8px"><table><thead><tr><th>Crew</th><th>Jobs</th><th>Text</th></tr></thead><tbody>${M.map(m=>`<tr><td class="nw">${esc(m.person_name)}<br><span class="mut sml">${String(((B.R[m.person_id]||{}).attrs||{}).phone||"").replace(/\D/g,"").length>=10?"will be texted":"held, no phone"}</span></td><td>${m.jobs}</td><td style="white-space:pre-wrap;font-size:12px">${esc(m.body)}</td></tr>`).join("")}</tbody></table></div>`:""}
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dxpubok">Publish</button></div>`,true);
}
/* the days of a multi-day publish: what each one would do, before anything is sent */
async function pmList(){
  const a=gv("dxpm_a"),b=gv("dxpm_b"),z=$("#dxpm_l"),go=$("#dxpm_go"),v=B.pmv=(B.pmv||0)+1;B.pm=null;if(!z)return;go.disabled=true;
  const say=t=>{z.innerHTML=`<p class="mut">${t}</p>`};
  if(!a||!b||b<a)return say("Pick a start and an end day.");if(a<BOOT.today)return say("Past days cannot be published.");if(addDays(a,30)<b)return say("Pick 31 days or fewer.");
  say("Checking the days…");
  try{const [g,sm,crm]=await Promise.all([restCall("crm_dispatch_get",{p:{from:a,to:b}},true),load(a,b).catch(()=>null),calJobs(a,b)]);if(v!==B.pmv||!$("#dxpm_l"))return;
    const by={},L=[];(crm||[]).forEach(j=>(by[j.service_date]=by[j.service_date]||[]).push(j));
    for(let d=a;d<=b;d=addDays(d,1))L.push(withDay(d,{g,sm,crm:by[d]||[]},()=>{const on=Object.values(B.jobs).length-unsched().length,M=crewMsgs(),ph=M.filter(m=>String(((B.R[m.person_id]||{}).attrs||{}).phone||"").replace(/\D/g,"").length>=10).length,done=B.pub.at&&pubN()===0;
      return {d,go:!!on&&!done,ph,t:!on?"No scheduled jobs":done?"Already published":`${on} job${on===1?"":"s"}, ${ph} crew text${ph===1?"":"s"}${M.length>ph?`, ${M.length-ph} held (no phone)`:""}`}}));
    B.pm={go:L.filter(x=>x.go).map(x=>x.d)};const n=B.pm.go.length,tx=L.filter(x=>x.go).reduce((s,x)=>s+x.ph,0);
    z.innerHTML=`<div class="tw" style="max-height:300px;overflow:auto"><table><tbody>${L.map(x=>`<tr class="${x.go?"":"mut"}"><td>${esc(fdate(x.d))}</td><td>${esc(x.t)}</td></tr>`).join("")}</tbody></table></div>`;
    go.disabled=!n;go.textContent=n?`Publish ${n} day${n===1?"":"s"}${tx?` and text ${tx}`:""}`:"Nothing to publish"}
  catch(e){say("The days could not be checked.");fail(e)}}
async function doPublish(){
  const M=crewMsgs().map(({jobs,...m})=>m);
  await SAVEQ;
  const save=()=>restCall("crm_dispatch_save",{p:{day:B.day,slots:B.row.slots,jobs:rowJobs(),off:B.row.off,notes:B.row.notes,seeded_from:B.row.seeded_from||null}},true);
  const old={};Object.values(B.jobs).forEach(J=>{const r=B.row.jobs[J.key];if(r){old[J.key]=r.pb;r.pb=pubSig(J)}});
  await save();
  try{const r=await restCall("crm_dispatch_publish",{p:{day:B.day,msgs:M}},true);B.saved=true;return r}
  catch(e){Object.keys(old).forEach(k=>{const r=B.row.jobs[k];if(old[k]==null)delete r.pb;else r.pb=old[k]});await save().catch(()=>{});throw e}
}
function reportModal(){
  const rows=Object.values(B.jobs).filter(J=>(B.row.jobs[J.key]||{}).slot).sort((a,b)=>n0(B.row.jobs[a.key].st)-n0(B.row.jobs[b.key].st)).map(J=>{const f=jf(J),st=n0(B.row.jobs[J.key].st);
    return `<tr><td>${esc(J.key)}</td><td>${esc(pd(B.day).toLocaleDateString("en-US"))}</td><td>${hlong(st)}</td><td>${hlong(st+f.h)}</td><td>${esc(f.type)}</td><td>${esc(f.name)}</td><td>${esc((J.sm&&((J.sm.stops||[]).find(x=>x[3]===1)||[])[2])||(J.opp&&J.opp.origin_zip)||"")}</td><td>${esc(f.dzip)}</td><td>${esc(f.status)}</td></tr>`}).join("");
  modal(`<div style="display:flex;align-items:center;gap:8px"><h2 style="margin:0">Report</h2><span class="sp" style="flex:1"></span><span class="mut sml">Branch: San Diego · ${esc(fdate(B.day))}</span><button class="btn sm" data-act="dxprintrep">Print</button></div>
   <div class="tw dx-tbl" id="dxrep" style="margin-top:10px"><table><thead><tr><th>Job #</th><th>Date</th><th>Start</th><th>End</th><th>Job Type</th><th>Customer</th><th>From</th><th>To</th><th>Status</th></tr></thead><tbody>${rows||'<tr><td colspan="9" class="mut">No jobs on the board this day.</td></tr>'}</tbody></table></div>
   <div style="display:flex;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`,true);
}

/* ---------- Smart Dispatch: place waiting jobs on slots that have crew ---------- */
/* name, what it does, weights of: time window, proximity, enough people and trucks, crew, even workload */
const STRATS=[["Balanced","The default mix. No single factor dominates.",[28,22,22,17,11]],["Minimize drive time","Keeps crews on tight, nearby routes. Leans on geographic proximity.",[20,55,15,5,5]],["Right crew for the job","Puts your strongest crews on the jobs. Leans on a foreman and crew size.",[15,10,15,50,10]],["Even out the day","Spreads work across crews instead of loading a few. Leans on workload balance.",[20,10,15,5,50]],["Fill the morning","Packs early slots first so the day starts dense. Leans on time-window fit.",[55,15,15,5,10]],["Cover the hard jobs first","Prioritizes the staffing-heavy jobs that otherwise fall through. Leans on resource feasibility.",[20,10,50,10,10]]];
const crewOf=s=>[...s.dr,...s.fm,...s.mb];
function smartDispatch(){
  const opt=B.meta.strategy||{},slots=B.row.slots.filter(s=>crewOf(s).length),placed=[],left=[],sn=opt.name||"Balanced",W=(STRATS.find(x=>x[0]===sn)||STRATS[0])[2];
  const busy=s=>slotJobs(s.id).map(J=>[n0(B.row.jobs[J.key].st),n0(B.row.jobs[J.key].st)+jf(J).h]),zp=J=>+String(jf(J).zip||"").slice(0,5)||0,cap=x=>Math.max(0,Math.min(1,x));
  const list=unsched().sort((a,b)=>opt.longest?jf(b).h-jf(a).h:sn==="Cover the hard jobs first"?(n0(jf(b).nc)-n0(jf(a).nc))||jWin(a)[0]-jWin(b)[0]:jWin(a)[0]-jWin(b)[0]);
  for(const J of list){const f=jf(J),h=f.h,w=jWin(J);let best=null,over=0,full=0;
    for(const s of slots){const ppl=crewOf(s);
      if(!opt.nolimit&&ppl.some(id=>resHours(id)+h>40)){over++;continue}
      const b=busy(s);let st=w[0];for(let k=0;k<40;k++){const c=b.find(x=>st<x[1]-.01&&st+h>x[0]+.01);if(!c)break;st=c[1]}
      if(b.length&&winSt(J,st)!==st){full++;continue}
      const load=b.reduce((a,x)=>a+x[1]-x[0],0),near=slotJobs(s.id).reduce((m,K)=>Math.min(m,zp(K)&&zp(J)?Math.abs(zp(K)-zp(J)):50),1e6);
      const F=[cap(1-(st-w[0])/4)*(sn==="Fill the morning"?cap(1-(st-8)/8):1),b.length?cap(1-near/100):.5,(cap(ppl.length/Math.max(1,f.nc))+cap((s.tr||[]).length/Math.max(1,f.nt)))/2,(s.fm.length?.5:0)+cap(ppl.length/4)/2,cap(1-load/dayHrs())];
      const score=F.reduce((a,x,i)=>a+x*W[i],0);if(!best||score>best.score+.001)best={s,st,score}}
    if(best){Object.assign(B.row.jobs[J.key],{slot:best.s.id,st:best.st});placed.push([J,best.s.n,best.st])}
    else left.push([J,over&&!full?"Every crew with time would pass 40 hours this week":over?"No open time, or the crew would pass 40 hours":"No open time in the arrival window"])}
  return {placed,left};
}
function sdReport(R){const row=(J,t)=>`<tr><td class="nw">${esc(J.key)}</td><td>${esc(jf(J).name)}</td><td>${esc(t)}</td></tr>`;
  modal(`<h2>Smart Dispatch results</h2><p>${R.placed.length} job${R.placed.length===1?"":"s"} placed${R.left.length?`, ${R.left.length} left in Unscheduled`:""}. Nobody is told until you publish.</p>
   <div class="tw" style="max-height:360px;overflow:auto"><table><thead><tr><th>Job #</th><th>Customer</th><th>Result</th></tr></thead><tbody>${R.placed.map(([J,n,st])=>row(J,`${n} at ${tm(st)}`)).join("")}${R.left.map(([J,t])=>row(J,t)).join("")}</tbody></table></div>
   <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn pri" data-act="closemodal">Close</button></div>`)}

async function sched(mon){
  const day=mon?BOOT.today:(ST.day||BOOT.today);if(!mon)ST.day=day;
  if(ST.dxsrc==="sm")return smSched(mon);
  await bload(day,true);
  if(mon)try{B.steps=(await restCall("crm_dispatch_steps",{p:{day}},true)).steps||{}}catch(_){B.steps={}}
  setTimeout(()=>[-1,1].forEach(d=>{const x=addDays(day,d);if(!LIVE[x])fetchDay(x).then(f=>LIVE[x]=f).catch(()=>{})}),400);
  drawSched(mon);return true;
}
function drawSched(mon){if(mon){$("#view").innerHTML=bheader("monitor","Monitor")+`<div class="dx dx-mon">${btimeline(true,true)}</div>`;clearTimeout(B.nowT);B.nowT=setTimeout(()=>{if(ST.disp==="monitor"&&location.hash.startsWith("#dispatch"))sched(true).catch(()=>drawSched(true))},60000);return}bdraw()}

Object.assign(ACT,{
  dxjob:(el,e)=>{if(e&&e.target.closest("a[data-act=open]"))return;jobModal(el.dataset.key)},
  dxrm:(el,e)=>{e&&e.stopPropagation();rmFrom(el.dataset.s,el.dataset.r,el.dataset.id);bsave(rName(el.dataset.id)+" taken off the slot")},
  dxren:el=>{ST.dxren=el.dataset.s;bdraw()},
  dxrenok:el=>{const s=B.row.slots.find(x=>x.id===el.dataset.s),v=(($("#dxren_in")||{}).value||"").trim();ST.dxren=null;if(s&&v&&v!==s.n){s.n=v;return bsave("Slot renamed to "+v)}bdraw()},
  dxdelslot:el=>{const s=B.row.slots.find(x=>x.id===el.dataset.s);if(!s)return;const js=slotJobs(s.id);
    modal(`<h2>Delete slot ${esc(s.n)}?</h2><p>${js.length?`${js.length} job${js.length===1?"":"s"} on it go back to Unscheduled. `:""}Its trucks and crew go back to Resources.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dxdelslotok" data-s="${esc(s.id)}">Delete slot</button></div>`)},
  dxdelslotok:el=>{closeModal();ST.dxren=null;B.row.slots=B.row.slots.filter(x=>x.id!==el.dataset.s);Object.values(B.row.jobs).forEach(r=>{if(r.slot===el.dataset.s)r.slot=null});bsave("Slot deleted")},
  dxaddslot:()=>{const no=B.row.slots.reduce((a,s)=>Math.max(a,n0(s.no)),0)+1,id=uid();B.row.slots.push({id,n:"Crew Name "+no,no,tr:[],dr:[],fm:[],mb:[]});ST.dxren=id;bsave("Slot added")},
  dxsync:()=>{closeMenu();syncModal()},
  dxsyncon:async el=>{const on=el.dataset.v==="1";await metaSave("smsync",{...(B.meta.smsync||{}),on,by:BOOT.me.name,at:new Date().toISOString()},"Hourly Smart Moving copy turned "+(on?"on":"off"));if(on)smBridge();syncModal()},
  dxsyncopen:()=>{smBridge();const w=window.open("https://app.smartmoving.com/dispatch","smdcopy");if(!w)return toast("Allow pop-ups to open Smart Moving",true);toast("Smart Moving tab opened. Start the copy script in it.")},
  dxsdc:()=>{ST.dxsdc=!ST.dxsdc;bdraw()},
  dxsdx:()=>{closeMenu();ST.dxsdx=!ST.dxsdx;try{localStorage.setItem("dx_sdx",ST.dxsdx?"1":"0")}catch(_){}bdraw()},
  dxcards:()=>{closeMenu();const box=(w,k)=>`<td style="text-align:center"><input type="checkbox" class="dxcf" data-w="${w}" value="${k}" ${cset(w).includes(k)?"checked":""} aria-label="${w==="uns"?"Waiting jobs":"Jobs on the board"}"></td>`;
    modal(`<h2>Card fields</h2><p class="mut">Choose what a job card shows. It changes the board for everyone. The job number and customer name always show.</p><table class="tight"><thead><tr><th>Field</th><th>Waiting</th><th>On board</th></tr></thead><tbody>${CFLD.map(([k,l])=>`<tr><td>${l}</td>${box("uns",k)}${box("sch",k)}</tr>`).join("")}</tbody></table>
     <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="dxcardsok" data-reset="1">Back to standard</button><span style="flex:1"></span><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dxcardsok">Save</button></div>`)},
  dxcardsok:async el=>{const v=w=>$$(".dxcf").filter(x=>x.dataset.w===w&&x.checked).map(x=>x.value),d=el.dataset.reset?{}:{uns:v("uns"),sch:v("sch")};el.disabled=true;await metaSave("cards",d,"Card fields saved");closeModal();bdraw()},
  dxcol:el=>{ST.dxcol=ST.dxcol||{};ST.dxcol[el.dataset.g]=!ST.dxcol[el.dataset.g];bdraw()},
  dxjt:el=>{ST.dxjt=el.dataset.v;bdraw()},
  dxfilt:()=>filtModal(),
  dxchip:el=>{const w=el.closest(".dx-fm").dataset.w,f=w==="job"?ST.dxjf=ST.dxjf||{}:fOf(w),{k,v}=el.dataset;
    if(k==="av")f.av=v;else{const L=f[k]||[];f[k]=L.includes(v)?L.filter(x=>x!==v):L.concat(v)}
    el.parentElement.querySelectorAll(".dx-chip").forEach(b=>{const on=k==="av"?b.dataset.v===v:f[k].includes(b.dataset.v);b.classList.toggle("on",on);b.setAttribute("aria-pressed",on)});bdraw()},
  dxjfilt:()=>jfiltModal(),
  dxnotes:()=>{ST.dxne=null;notesDrawer()},
  dxnoteadd:()=>{const t=gv("dxnote");if(!t)return toast("Type a note first",true);B.row.notes=[...(B.row.notes||[]),{t,by:BOOT.me.name,at:new Date().toISOString()}];closeDrawer();bsave("Note added").then(notesDrawer)},
  dxnoterm:el=>{closeModal();B.row.notes=(B.row.notes||[]).filter((_,i)=>i!==+el.dataset.i);closeDrawer();bsave("Note deleted").then(notesDrawer)},
  dxclosedw:()=>closeDrawer(),
  dxaddres:el=>addResDrawer(el.dataset.k),
  dxressave:async el=>{const k=el.dataset.k,n=gv("dxr_n");if(!n)return toast(k==="truck"?"Truck Name is required":"Crew Name is required",true);
    let p;if(k==="truck"){const att=["Attic","Lift gate","Ramp"].filter(a=>gv("dxr_att_"+a.replace(/ /g,"_")));p={kind:"truck",name:n,temp:true,end_date:gv("dxr_end"),attrs:{cap:+gv("dxr_cap")||null,len:+gv("dxr_len")||null,att,trip:gv("dxr_trip"),cdl:gv("dxr_cdl"),rental:true}}}
    else{const rate=gv("dxr_rate");if(!rate)return toast("Rate is required",true);p={kind:"crew",name:n,temp:true,end_date:gv("dxr_end"),crew_type:{"Crew Foreman":"Foreman","Crew Member":"Member",Driver:"Driver"}[gv("dxr_role")]||"Member",attrs:{phone:gv("dxr_ph"),pay:(document.querySelector('input[name=dxr_pay]:checked')||{}).value||"hr",rate:+rate}}}
    try{await restCall("crm_dispatch_resource_save",{p},true);closeDrawer();toast(n+" added");await bload(B.day);ST.dres=k==="truck"?"trucks":"crew";bdraw()}catch(e){fail(e)}},
  dxmenu:(el,e)=>{e&&e.stopPropagation();const m=el.dataset.m;
    if(m==="pub")openMenu(el,[["Publish Multi-day Schedule","dxpubmulti"]].concat(B.pub&&B.pub.at?[["Mark not published","dxunpub"]]:[])); /* Smart Moving lists only Publish Multi-day Schedule here; the main button publishes the day */
    else if(m==="more")openMenu(el,[["Print","dxprint",{},"","",IC.print],["Report","dxreport",{},"","",IC.grid],[ST.dxsdx?"Show Smart Dispatch":"Hide Smart Dispatch","dxsdx",{},"","",IC.spark]].concat(canEdit()?[["Choose Card Fields","dxcards",{},"","",IC.pen]]:[],B.smDay&&canEdit()?[["Copy Smart Moving's board for this day","dxrecopy",{},"","",IC.copy]]:[],ACT.hdopen?[["Holds","dxholds",{},"","",IC.lock]]:[],window.crmDaysOff?[["Days Off","dfopen",{},"","",IC.cal]]:[],[["Smart Moving copy (read-only)","dxsrc",{v:"sm"},"","",IC.eye]]).concat(isAdmin()?[["Hourly Smart Moving copy","dxsync",{},(B.meta.smsync&&B.meta.smsync.on)?"On":"Off","",IC.sync]]:[]));
    else if(m==="branch")openMenu(el,[["All","dxbr",{v:""},"",!ST.dxfb],["San Diego","dxbr",{v:"San Diego"},"",ST.dxfb==="San Diego"]]);
    else if(m==="cust"){const on=!!el.dataset.on,id=el.dataset.id;openMenu(el,(el.dataset.x?[]:[on?["Mark not confirmed","dxcust",{id,on:""}]:["Mark confirmed","dxcust",{id,on:1}],["Send confirmation","","","Switched off in the CRM. Smart Moving sends it.","","","",1]]).concat([["Reschedule","open",{id,tab:"estimate"}]]))}
    else if(m==="strat"){const cur=(B.meta.strategy&&B.meta.strategy.name)||"Balanced";openMenu(el,STRATS.map(s=>[s[0],"dxstrat",{v:s[0]},s[1],s[0]===cur]))}
    else if(m==="res"){const r=B.R[el.dataset.id];if(!r)return;const off=!!B.row.off[r.id],tk=r.kind==="truck";
      openMenu(el,[[off?(tk?"Mark truck in service":"Mark crew member available"):(tk?"Mark truck out of service":"Mark crew member unavailable"),"dxoff",{id:r.id},"","","",1]].concat(r.temp?[[tk?"Remove rental truck":"Remove temp crew member","dxresoff",{id:r.id},"","","",1]]:[],window.crmDaysOff&&isAdmin()?[["Days off, several days…","dfopen",{id:r.id},"","","",1]]:[]))}},
  dxoff:el=>{closeMenu();const id=el.dataset.id,on=!B.row.off[id];if(on){B.row.off[id]=true;B.row.slots.forEach(s=>["tr","dr","fm","mb"].forEach(k=>s[k]=(s[k]||[]).filter(x=>x!==id)))}else if((B.leave||{})[id])B.row.off[id]=false;else delete B.row.off[id];bsave(rName(id)+(on?" marked unavailable for "+fdate(B.day):" available again"))},
  dxresoff:async el=>{closeMenu();const r=B.R[el.dataset.id];try{await restCall("crm_dispatch_resource_save",{p:{id:r.id,kind:r.kind,name:r.name,active:false,end_date:r.end_date}},true);B.row.slots.forEach(s=>["tr","dr","fm","mb"].forEach(k=>s[k]=(s[k]||[]).filter(x=>x!==r.id)));toast(r.name+" removed from Resources");await bsave();await bload(B.day);bdraw()}catch(e){fail(e)}},
  dxstrat:el=>{closeMenu();metaSave("strategy",{...(B.meta.strategy||{}),name:el.dataset.v},"Strategy: "+el.dataset.v).then(bdraw)},
  dxsdopt:el=>{if(!canEdit())return;const o=el.dataset.o;metaSave("strategy",{...(B.meta.strategy||{}),[o]:!(B.meta.strategy||{})[o]}).then(bdraw)},
  dxsd:()=>{const R=smartDispatch();if(R.placed.length)bsave();sdReport(R)},
  dxbr:el=>{closeMenu();ST.dxfb=el.dataset.v;route()},
  dxcust:async el=>{closeMenu();const on=!!el.dataset.on;try{await restCall("crm_confirm_status",{p:{action:"set",id:el.dataset.id,confirmed:on,how:"marked by "+(BOOT.me.name||"staff")}},true);toast(on?"Marked confirmed. The customer is not told.":"Marked not confirmed");route()}catch(e){fail(e)}},
  dxpub:()=>{closeMenu();pubModal()},
  dxpubok:async()=>{try{const r=await doPublish();closeModal();toast("Published. "+(r.sent||0)+" crew text"+(r.sent===1?"":"s")+" sent"+(r.held?", "+r.held+" held (no phone saved in the CRM)":"")+(r.failed?", "+r.failed+" failed":""),!!r.failed);await bload(B.day);bdraw()}catch(e){fail(e)}},
  dxunpub:async()=>{closeMenu();try{await restCall("crm_dispatch_publish",{p:{day:B.day,unpublish:true,msgs:[]}},true);toast("Marked not published");await bload(B.day);bdraw()}catch(e){fail(e)}},
  dxpubmulti:()=>{closeMenu();const a=B.day<BOOT.today?BOOT.today:B.day;B.pm=null;modal(`<h2>Publish Multi-day Schedule</h2><div class="grid" style="grid-template-columns:1fr 1fr;gap:10px">${[["From","dxpm_a",a],["To","dxpm_b",addDays(a,6)]].map(x=>`<label>${x[0]}<input id="${x[1]}" type="date" min="${BOOT.today}" value="${x[2]}" data-chg="dxpm"></label>`).join("")}</div><div id="dxpm_l" style="margin-top:12px"></div><p class="mut sml" style="margin-top:8px">Each day is published as it stands on the board. Crew with a phone saved in the CRM are texted now, one text for each day.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" id="dxpm_go" data-act="dxpubmultiok" disabled>Publish</button></div>`,true);pmList()},
  dxpubmultiok:async el=>{const P=B.pm;if(!P||!P.go.length)return;el.disabled=true;el.textContent="Publishing…";const back=B.day,T={sent:0,held:0,failed:0};let days=0,bad=null;
    for(const d of P.go){try{await bload(d);const r=await doPublish();delete LIVE[d];days++;["sent","held","failed"].forEach(k=>T[k]+=n0(r[k]))}catch(e){bad=[d,e];break}}
    closeModal();try{await bload(back);bdraw()}catch(_){}
    toast(`Published ${days} day${days===1?"":"s"}. ${T.sent} crew text${T.sent===1?"":"s"} sent${T.held?", "+T.held+" held":""}${T.failed?", "+T.failed+" failed":""}`+(bad?`. Stopped at ${fdate(bad[0])}: ${bad[1]&&bad[1].message||bad[1]}`:""),!!(T.failed||bad))},
  dxholds:()=>{closeMenu();ACT.hdopen()},
  dxprint:()=>{closeMenu();window.print()},
  dxreport:()=>{closeMenu();reportModal()},
  dxprintrep:()=>{const w=window.open("","_blank");if(!w)return toast("Allow pop-ups to print",true);w.document.write(`<title>Dispatch report ${esc(B.day)}</title><style>body{font:13px system-ui;margin:20px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #ddd;padding:6px;text-align:left}</style><h2>Report · ${esc(fdate(B.day))}</h2>`+$("#dxrep").innerHTML);w.document.close();w.focus();w.print()},
  dxrecopy:()=>{if(!B.smDay)return;modal(`<h2>Copy Smart Moving's board?</h2><p>The CRM board for ${esc(fdate(B.day))} is replaced with Smart Moving's slots, trucks, crew and job times for that day (copied ${B.sm&&B.sm.synced_at?esc(new Date(B.sm.synced_at).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})):""}). Notes stay.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="dxrecopyok">Copy board</button></div>`)},
  dxrecopyok:()=>{closeModal();const notes=B.row.notes;B.row=seed(B.day);B.row.notes=notes;Object.values(B.jobs).forEach(J=>{if(!B.row.jobs[J.key])B.row.jobs[J.key]={slot:null,st:jWin(J)[0],...oppRef(J)}});bsave("Copied Smart Moving's board")},
  dxunsch:el=>{closeModal();B.row.jobs[el.dataset.key].slot=null;bsave(el.dataset.key+" moved back to Unscheduled")},
  dxcnsave:el=>{B.row.jobs[el.dataset.key].cn=gv("dxcn");bsave("Crew note saved").then(()=>jobModal(el.dataset.key))},
  dxnt:el=>{ST.dxnt=el.dataset.v;jobModal(el.dataset.key)},
  dxdnsave:async el=>{const J=B.jobs[el.dataset.key];if(!J||!J.opp)return;try{const b=await api("opp",{id:J.opp.id});await api("save_opp",{id:J.opp.id,patch:{extra:{...(b.opp.extra||{}),dispatch_notes:gv("dxdn")}}});J.opp.dispatch_notes=gv("dxdn");toast("Dispatcher notes saved");jobModal(el.dataset.key)}catch(e){fail(e)}},
  dxtpl:()=>tplModal(),
  dxtt:el=>{ST.dxtt=el.dataset.v;tplModal()},
  dxtpladd:()=>{const n=gv("dxtpl_n");if(!n)return toast("Name the template first",true);const T=((B.meta.templates||{}).list||[]).filter(t=>t.name!==n);
    T.push({name:n,slots:B.row.slots.slice().sort((a,b)=>n0(a.no)-n0(b.no)).map(s=>({n:s.n,tr:s.tr,dr:s.dr,fm:s.fm,mb:s.mb,...(s.td?{td:s.td}:{})}))});metaSave("templates",{list:T},"Template "+n+" saved").then(tplModal)},
  dxtpldel:el=>{const T=((B.meta.templates||{}).list||[]).slice();const t=T.splice(+el.dataset.i,1)[0];metaSave("templates",{list:T},"Template "+(t?t.name:"")+" deleted").then(tplModal)},
  dxtplask:el=>{const t=((B.meta.templates||{}).list||[])[+el.dataset.i];if(!t)return;if(!B.row.slots.some(s=>s.tr.length+s.dr.length+s.fm.length+s.mb.length)&&!Object.values(B.row.jobs).some(r=>r.slot))return ACT.dxtplapply(el);
    ask("Are you sure you want to reassign slots?",`The trucks and crew on ${esc(fdate(B.day))} are replaced with the ones in ${esc(t.name)}. Jobs on a slot that is not in the template go back to Unscheduled.`,"Yes, Reassign","dxtplapply",{i:el.dataset.i})},
  dxtpldelask:el=>{const t=((B.meta.templates||{}).list||[])[+el.dataset.i];if(!t)return;const wd=Object.values(B.meta.weekdays||{}),sc=Object.values((B.meta.schedule||{}).days||{});
    if(wd.includes(t.name)||sc.includes(t.name))return toast(t.name+" is in use under "+(wd.includes(t.name)?"Days of the Week":"Upcoming Schedule")+". Change that first.",true);
    ask(`Are you sure you want to remove ${esc(t.name)}?`,"Boards that already used it stay as they are.","Remove","dxtpldel",{i:el.dataset.i})},
  dxtplback:()=>tplModal(),
  dxtplscdel:async()=>{await metaSave("schedule",{},"Scheduled template deleted");closeModal()},
  dxcolor:el=>{const r=B.row.jobs[el.dataset.key];if(!r)return;if(el.dataset.v)r.col=el.dataset.v;else delete r.col;bsave("Color saved").then(()=>{if(document.querySelector(".dx-jm"))jobModal(el.dataset.key)})},
  dxtags:()=>{ST.dxtags=!ST.dxtags;try{localStorage.setItem("dxtags",ST.dxtags?"1":"0")}catch(_){}bdraw()},
  dxtd:(el,e)=>{e&&e.stopPropagation();tdDrawer(el.dataset.s)},
  dxtdok:el=>{const s=B.row.slots.find(x=>x.id===el.dataset.s);if(!s)return;s.td={};$$(".dxtd_s").forEach(x=>{if(!x.value)return;s.td[x.dataset.id]=x.value;if(!["dr","fm","mb"].some(k=>s[k].includes(x.value)))addTo(s.id,"dr",x.value)});closeDrawer();bsave("Drivers saved")},
  dxclear:()=>{const n=Object.values(B.jobs).filter(J=>(B.row.jobs[J.key]||{}).slot).length;if(!n)return;ask("Clear jobs from the board?",`${n} job${n===1?" goes":"s go"} back to Unscheduled. Trucks and crew stay on their slots.`,"Clear Jobs","dxclearok")},
  dxclearok:()=>{closeModal();Object.values(B.row.jobs).forEach(r=>r.slot=null);bsave("Jobs moved back to Unscheduled")},
  dxnoteed:el=>{ST.dxne=+el.dataset.i;notesDrawer()},
  dxnotesv:el=>{const t=gv("dxnote_e");if(!t)return toast("Type a note first",true);const i=+el.dataset.i;B.row.notes=B.row.notes.map((n,k)=>k===i?{...n,t,ed:new Date().toISOString()}:n);ST.dxne=null;bsave("Note saved").then(notesDrawer)},
  dxnotex:()=>{ST.dxne=null;notesDrawer()},
  dxnoteask:el=>ask("Delete note?","This note is removed from the day for everyone.","Delete","dxnoterm",{i:el.dataset.i}),
  dxtplapply:el=>{const t=((B.meta.templates||{}).list||[])[+el.dataset.i];if(!t)return;closeModal();applyTpl(t);bsave("Template "+t.name+" used for "+fdate(B.day))},
  dxtplwd:async()=>{const wd={};$$(".dxtpl_wd").forEach(s=>{if(s.value)wd[s.dataset.i]=s.value});const today=gv("dxtpl_today");await metaSave("weekdays",wd,"Days of the week saved");
    if(today){const t=((B.meta.templates||{}).list||[]).find(x=>x.name===today);if(t){applyTpl(t);closeModal();return bsave("Template "+t.name+" used for "+fdate(B.day))}}closeModal()},
  dxtplsc:async()=>{const st=gv("dxtpl_start");if(!st){if((B.meta.schedule||{}).start)return ask("Delete Scheduled Template","The upcoming schedule is removed and Days of the Week is used again.","Yes, Proceed","dxtplscdel");return toast("Pick the start date",true)}if(st<=BOOT.today&&st!==(B.meta.schedule||{}).start)return toast("The start date has to be after today",true);const days={};$$(".dxtpl_sc").forEach(s=>{if(s.value)days[s.dataset.i]=s.value});await metaSave("schedule",{start:st,days},"Upcoming schedule saved");closeModal()}
});
Object.assign(CHG,{dxpm:()=>pmList(),dxtplch:()=>{const b=$("#dxtpl_ap");if(!b)return;const n=$$("#modal [data-o]").filter(x=>x.value!==x.dataset.o).length;b.disabled=!n||!canEdit();b.textContent=n?`Apply ${n} Change${n===1?"":"s"}`:"Apply Changes"},dxarr:el=>{const r=B.row.jobs[el.dataset.key];if(el.value==="")delete r.arr;else r.arr=+el.value;bsave("Office arrival time "+(el.value===""?"cleared":"set to "+tm(+el.value))).then(()=>jobModal(el.dataset.key))}});

/* ---------- route ---------- */
VIEWS.dispatch=async()=>{
  /* the board needs only settings and who is signed in from boot (400 KB), so don't wait for a fresh copy each time */
  if(!BOOT)await reboot();else if(Date.now()-BOOT_AT>120000)reboot().catch(()=>{});
  const tab=ST.disp==="board"?"sched":ST.disp||"sched";ST.disp=tab;
  closeMenu();
  if(ST.dxtags===undefined){try{ST.dxtags=localStorage.getItem("dxtags")==="1"}catch(_){}}
  if(ST.dxsdx===undefined){try{ST.dxsdx=localStorage.getItem("dx_sdx")!=="0"}catch(_){ST.dxsdx=true}} /* Smart Dispatch panel starts closed, as in Smart Moving; the choice is remembered */
  let ok=false;
  try{
    ok=tab==="rcal"?await rcal():tab==="confirm"?await confirm():tab==="crewc"?await crewc():tab==="trips"?await trips():await sched(tab==="monitor");
  }catch(e){fail(e);ok=false}
  if(!ok)return BASE();
};
Object.assign(ACT,{
  dxsrc:el=>{ST.dxsrc=el.dataset.v==="sm"?"sm":"";route()},
  dxwk:el=>{ST.dxwk=el.dataset.v;if(el.dataset.v==="week")ST.dxw=ST.dxw||BOOT.today;route()},
  dxnav:el=>{const d=+el.dataset.d;if(!d){ST.dxw=BOOT.today;return route()}if(ST.dxwk==="week"){ST.dxw=addDays(ST.dxw||BOOT.today,7*d)}else{const b=new Date((ST.mon||BOOT.today.slice(0,7))+"-15T12:00:00");b.setMonth(b.getMonth()+d);ST.mon=b.toISOString().slice(0,7)}route()},
  gotoday:el=>{ST.day=el.dataset.d;ST.disp="sched";route()}
});
})();
