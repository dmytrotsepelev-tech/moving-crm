/* Moving CRM — job page Files & Photos, Storage and Claims tabs (owned by thread "Files/Storage/Claims", branch claude/project-thread-y7c41s).
   Loaded after sales.js. Wraps window.renderOpp and redraws #obody for those three tabs so they work like Smart Moving:
   - Files & Photos: Smart Moving's 7 sections with its own categories (copied into sm_reference kind smj_files), photo viewer,
     ⋮ menu (Details side panel, Delete), Manage mode (select, move, download, delete), upload by click or drop.
   - Storage: Smart Moving's storage estimate (Scheduling, Storage Needs, Recurring Storage, Warehouse Handling, Oversized Items,
     Valuation, Discounts, Totals) with every rate-type dropdown; saved in the CRM only (opportunity extra "storage_estimate").
   - Claims: the job's claims table with lifecycle/status filters, ⋮ menu, New Claim side panel and Send Claim Form (link only, nothing is sent).
   Nothing here writes to Smart Moving. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof window.renderOpp!=="function"){console.warn("jobtabs.js: CRM not ready");return}

/* ---------- helpers ---------- */
const J={key:null,d:null,loading:false,claims:null,users:[],fx:{}};
const SVG={
  doc:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h6"/>',
  img:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
  addimg:'<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7"/><path d="m21 15-5-5L5 21M16 5h6M19 2v6"/><circle cx="8.5" cy="8.5" r="1.5"/>',
  copy:'<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  dots:'<circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/>',
  chev:'<path d="m6 9 6 6 6-6"/>', x:'<path d="M18 6 6 18M6 6l12 12"/>', xc:'<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>', trash:'<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', left:'<path d="m15 18-6-6 6-6"/>', right:'<path d="m9 18 6-6-6-6"/>',
  ext:'<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/>', box:'<path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
  dollar:'<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H8M12 6v12"/>', walk:'<circle cx="13" cy="4" r="2"/><path d="m9 20 3-6 3 3v4M6 12l3-4 4 1 3 3h3M9 8l-2 6"/>',
  door:'<path d="M3 21h18M5 21V3h10v18M15 7h4v14M11 12h.01"/>', heavy:'<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="14" r="3"/><path d="M9 7h6"/>',
  claim:'<path d="M9 12l2 2 4-4"/><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>', check:'<path d="M20 6 9 17l-5-5"/>', dl:'<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>'
};
const sv=(n,s)=>`<svg class="jt-i" viewBox="0 0 24 24" width="${s||16}" height="${s||16}" aria-hidden="true">${SVG[n]||""}</svg>`;
const e_=s=>esc(s==null?"":String(s));
const n_=v=>{const x=Number(String(v==null?"":v).replace(/[^0-9.-]/g,""));return isFinite(x)?x:0};
const m2=v=>"$"+n_(v).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});
const ext=x=>{const m=/\.([A-Za-z0-9]+)$/.exec(String(x||""));return m?m[1].toLowerCase():""};
const isImgName=x=>/^(jpe?g|png|gif|webp|heic|bmp)$/.test(ext(x));
function mdy(iso){if(!iso)return "–";const d=new Date(String(iso).length<=10?iso+"T12:00:00":iso);return isNaN(d)?"–":(d.getMonth()+1)+"/"+d.getDate()+"/"+d.getFullYear()}
function mdy2(iso){if(!iso)return "";const d=new Date(String(iso).length<=10?iso+"T12:00:00":iso);return isNaN(d)?"":String(d.getMonth()+1).padStart(2,"0")+"/"+String(d.getDate()).padStart(2,"0")+"/"+d.getFullYear()}
function longDate(iso){const d=new Date(iso);if(isNaN(d))return "";const day=d.getDate(),s=(day%10===1&&day!==11)?"st":(day%10===2&&day!==12)?"nd":(day%10===3&&day!==13)?"rd":"th";
  return d.toLocaleDateString("en-US",{weekday:"long"})+", "+d.toLocaleDateString("en-US",{month:"long"})+" "+day+s+" "+d.getFullYear()}
const extra=()=>(P&&P.opp&&P.opp.extra)||{};
async function saveExtra(key,value,log){const r=await restCall("crm_sales",{action:"extra_save",p:{id:P.opp.id,key,value,log}},true);setBundle(r);return r}
const stg=(path,opt)=>fetch(CFG.url+"/storage/v1/"+path,{...opt,headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,...(opt&&opt.headers||{})}});
const meName=()=>(typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.name)||"";
const today=()=>(typeof BOOT!=="undefined"&&BOOT&&BOOT.today)||new Date().toISOString().slice(0,10);

/* ---------- styles ---------- */
const css=document.createElement("style");css.textContent=`
.jt{max-width:910px;margin:0 auto}.jt-ph{display:flex;align-items:center;gap:16px;margin:4px 0 14px}.jt-ph h2{margin:0;font-size:19px;font-weight:500}.jt-ph .sp{flex:1}
.jt-cnt{text-align:center;min-width:52px}.jt-cnt b{display:block;font-size:17px;font-weight:500}.jt-cnt span{font-size:10px;letter-spacing:.06em;color:var(--muted)}
.jt-card{background:var(--panel,#fff);border:1px solid var(--line);border-radius:6px;margin-bottom:14px;box-shadow:0 1px 2px rgba(0,0,0,.04)}
.jt-ch{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}.jt-ch h3{margin:0;font-size:15px;font-weight:500;display:flex;align-items:center;gap:8px}
.jt-ch .acc{font-size:10.5px;color:var(--muted);font-weight:400}.jt-ch .sp{flex:1}.jt-ch .cnt{font-size:13px}.jt-cb{padding:14px 16px}
.jt-lnk{color:var(--link,#2f6fbd);background:none;border:0;padding:0;font:inherit;font-size:13px;cursor:pointer}.jt-lnk:hover{text-decoration:underline}.jt-lnk[disabled]{color:var(--muted);cursor:default;text-decoration:none}
.jt-chev{background:none;border:0;cursor:pointer;color:var(--muted);padding:2px;display:flex}.jt-chev.c svg{transform:rotate(-90deg)}
.jt-tiles{display:flex;flex-wrap:wrap;gap:4px}.jt-tile{position:relative;width:74px;height:74px;border:1px solid var(--line);border-radius:3px;overflow:hidden;background:var(--panel2,#f6f7f9);cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center}
.jt-tile img{width:100%;height:100%;object-fit:cover;display:block}.jt-tile.doc{width:74px;justify-content:flex-start;padding-top:12px;box-sizing:border-box;background:#fff}.jt-tile.doc .nm{width:100%;box-sizing:border-box;font-size:9.5px;line-height:1.15;max-height:22px;overflow:hidden;text-align:center;padding:0 3px;margin-top:5px;word-break:break-all}
.jt-tile .pdf{font-size:8px;font-weight:700;color:#fff;background:#e57b2c;border-radius:2px;padding:1px 3px;margin-top:-9px;position:relative;z-index:1;white-space:nowrap;line-height:1.2}
.jt-tile .mn{position:absolute;top:2px;right:2px;background:rgba(255,255,255,.85);border:0;border-radius:3px;padding:1px;cursor:pointer;display:flex;color:#555}
.jt-tile .ck{position:absolute;top:3px;right:3px;width:13px;height:13px;border-radius:50%;border:1.5px solid #4a6fa5;background:rgba(255,255,255,.7)}
.jt-man .jt-tile{opacity:.55}.jt-man .jt-tile.sel{opacity:1;outline:2px solid #2f6fbd}.jt-man .jt-tile.sel .ck{background:#2f6fbd;border-color:#2f6fbd}
.jt-add{width:74px;height:74px;border:1px dashed #b9c0ca;border-radius:3px;display:flex;align-items:center;justify-content:center;color:var(--muted);cursor:pointer;background:transparent}
.jt-drop{display:flex;align-items:center;gap:6px;color:var(--text,#333);font-size:13px}.jt-drop.over .jt-add,.jt-tiles.over .jt-add{border-color:#2f6fbd;background:#eef4fc}
.jt-menu{position:fixed;z-index:9999;background:#fff;border:1px solid var(--line);border-radius:4px;box-shadow:0 4px 14px rgba(0,0,0,.15);padding:4px 0;min-width:120px}
.jt-menu button{display:flex;align-items:center;gap:8px;width:100%;background:none;border:0;padding:7px 14px;font:inherit;font-size:13px;color:var(--link,#2f6fbd);cursor:pointer;text-align:left}.jt-menu button:hover{background:#f1f5fb}.jt-menu button.cur{font-weight:600}
.jt-menu button.dang{color:var(--bad,#c0392b)}.jt-menu .hd{font-size:11px;color:var(--muted);padding:4px 14px}
.jt-side-bg{position:fixed;inset:0;background:rgba(30,30,30,.45);z-index:9990}.jt-side{position:fixed;top:0;right:0;bottom:0;width:min(420px,100%);background:#fff;z-index:9991;display:flex;flex-direction:column;box-shadow:-4px 0 18px rgba(0,0,0,.2)}
.jt-side header{background:#2f6fbd;color:#fff;padding:12px 16px;display:flex;align-items:center;font-size:15px;font-weight:500}.jt-side header .sp{flex:1}.jt-side header button{background:none;border:0;color:#fff;cursor:pointer;display:flex}
.jt-side .bd{flex:1;overflow:auto;padding:16px}.jt-side footer{border-top:1px solid var(--line);padding:12px 16px;display:flex;justify-content:flex-end;gap:10px;align-items:center}
.jt-f{margin-bottom:14px}.jt-f>span{display:block;font-size:12px;color:#555;margin-bottom:4px}.jt-f input,.jt-f select,.jt-f textarea{width:100%;box-sizing:border-box;border:1px solid #c9ced6;border-radius:3px;padding:7px 9px;font:inherit;font-size:13px;background:#fff}
.jt-f .grp{display:flex}.jt-f .grp input{border-top-right-radius:0;border-bottom-right-radius:0}.jt-f .grp em{font-style:normal;border:1px solid #c9ced6;border-left:0;background:#f1f2f4;padding:7px 9px;font-size:13px;border-radius:0 3px 3px 0}
.jt-f .ro{font-size:13px;padding:2px 0}
.jt-btn{border:1px solid #2f6fbd;background:#2f6fbd;color:#fff;border-radius:3px;padding:7px 14px;font:inherit;font-size:13px;cursor:pointer}.jt-btn.o{background:#fff;color:#333;border-color:#9aa3ae}.jt-btn[disabled]{opacity:.5;cursor:default}
.jt-lb-bg{position:fixed;inset:0;background:rgba(20,20,20,.6);z-index:9995;display:flex;align-items:center;justify-content:center}.jt-lb{background:#fff;border-radius:4px;max-width:min(900px,94vw);width:900px;max-height:92vh;display:flex;flex-direction:column;overflow:hidden}
.jt-lb header{position:relative;text-align:center;font-size:13px;padding:8px 36px;border-bottom:1px solid var(--line)}.jt-lb header button{position:absolute;right:8px;top:5px;background:none;border:0;cursor:pointer;color:#666;display:flex}
.jt-lb .im{position:relative;background:#f5f5f5;display:flex;align-items:center;justify-content:center;min-height:300px}.jt-lb .im img{max-width:100%;max-height:80vh;display:block}
.jt-lb .nv{position:absolute;top:50%;transform:translateY(-50%);background:none;border:0;color:#2f6fbd;cursor:pointer;display:flex}.jt-lb .nv.l{left:40px}.jt-lb .nv.r{right:40px}.jt-lb .nv svg{width:34px;height:34px;stroke-width:2.5}
.jt-i{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;flex:none}
.jt-man-bar{display:flex;align-items:center;gap:14px;font-size:13px}.jt-man-bar .x{background:none;border:0;cursor:pointer;color:#555;display:flex}
.jt-two{display:grid;grid-template-columns:1fr 1fr;gap:12px}@media(max-width:760px){.jt-two{grid-template-columns:1fr}}.jt-two .jt-card{margin:0}
.jt-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 22px;font-size:13px;margin-bottom:12px}.jt-row:last-child{margin-bottom:0}.jt .jt-row label{display:flex;flex-direction:row;align-items:center;gap:6px;margin:0;font-size:13px;color:inherit;font-weight:400}.jt .jt-in input{margin:0;min-height:0;box-shadow:none}.jt .jt-fieldcol .jt-lbl{white-space:nowrap}
.jt-dd{color:var(--link,#2f6fbd);background:none;border:0;font:inherit;font-size:13px;cursor:pointer;padding:0;display:inline-flex;align-items:center;gap:3px}.jt-dd svg{width:12px;height:12px}
.jt-in{display:inline-flex;align-items:stretch;border:1px solid #c9ced6;border-radius:3px;overflow:hidden;background:#fff}.jt-in em{font-style:normal;background:#f1f2f4;padding:4px 7px;font-size:12.5px;color:#555;display:flex;align-items:center}
.jt-in input{border:0;padding:5px 7px;font:inherit;font-size:13px;width:90px;outline:0;background:transparent}.jt-in.w input{width:100px}.jt-in.s input{width:60px}
.jt-lbl{font-size:12.5px;color:#333}.jt-lbl small{font-size:10px;color:#666}.jt-fieldcol{display:flex;flex-direction:column;gap:3px}
.jt-tot{display:flex;justify-content:space-between;font-size:13px;padding:4px 0}.jt-tot b{font-weight:500}
.jt-list{width:100%;border-collapse:collapse;font-size:13px}.jt-list td{padding:5px 0;border-bottom:1px solid #eef0f3}.jt-list td.r{text-align:right}.jt-list tr:last-child td{border-bottom:0}
.jt-x{background:none;border:0;cursor:pointer;color:#999;padding:2px;display:inline-flex}.jt-x:hover{color:var(--bad,#c0392b)}
.jt-tbl{width:100%;border-collapse:collapse;font-size:12.5px;background:#fff}.jt-tbl th{font-size:10.5px;font-weight:600;letter-spacing:.02em;text-align:left;padding:10px 9px;border-bottom:1px solid var(--line);white-space:nowrap;background:#fafbfc;cursor:default}
.jt-cw .jt-tbl th{white-space:normal;padding:8px 6px;vertical-align:bottom;line-height:1.25}.jt-cw .jt-tbl td{padding:9px 6px}.jt-tbl th.s{cursor:pointer}.jt-tbl td{padding:10px 9px;border-bottom:1px solid #eef0f3;white-space:nowrap}.jt-badge{color:#fff;font-size:11px;font-weight:600;border-radius:3px;padding:2px 6px}
.jt-badge.New{background:#e07b39}.jt-badge.Open{background:#2f6fbd}.jt-badge.Closed{background:#8a929c}
.jt-empty{text-align:center;padding:70px 10px;color:#555}.jt-empty .ico{width:54px;height:54px;border-radius:50%;background:#eef2f7;display:flex;align-items:center;justify-content:center;margin:0 auto 12px;color:#7b8794}
.jt-modal-bg{position:fixed;inset:0;background:rgba(30,30,30,.45);z-index:9992;display:flex;align-items:center;justify-content:center}.jt-modal{background:#fff;border-radius:4px;padding:20px;width:min(320px,92vw);box-shadow:0 6px 24px rgba(0,0,0,.25)}
.jt-modal h3{margin:0 0 14px;font-size:16px}.jt-modal .bt{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
.jt-note{font-size:11.5px;color:var(--muted);margin:6px 0 0}
/* Smart Moving sizes (measured on SM Files & Photos, Dec 19) */
.jt{max-width:1452px}.jt-ph{margin:0;padding:24px 0}.jt-ph h2{font-size:24px;font-weight:400}
.jt-cnt{min-width:64px}.jt-cnt b{font-size:24px;font-weight:400;line-height:36px}.jt-cnt span{font-size:10px;font-weight:500;letter-spacing:0;color:rgba(0,0,0,.64)}
.jt-card{border:0;border-radius:4px;margin-bottom:24px;box-shadow:0 2px 2px 0 rgba(0,0,0,.2)}
.jt-ch{padding:24px;gap:0}.jt-ch h3{font-size:20px;font-weight:400;gap:8px}.jt-ch h3 svg{width:21px;height:21px}
.jt-ch .acc{font-size:12px;color:rgba(0,0,0,.64);margin-left:8px}.jt-ch .cnt{font-size:16px}.jt-ch .jt-lnk{font-size:16px;margin-right:16px}.jt-ch .jt-chev{margin-left:8px}
.jt-cb{padding:24px 24px 16px}.jt-tiles{gap:0}.jt-tiles>*{margin:0 8px 8px 0}
.jt-tile{width:117px;height:117px;border:0;border-radius:0}.jt-tile.doc{width:117px;padding-top:24px;border:1px solid #dcdcdc}
.jt-tile.doc .nm{font-size:14px;line-height:1.4;max-height:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;word-break:normal;padding:8px;margin-top:0;color:rgba(0,0,0,.87)}
.jt-tile .pdf{font-size:10px}.jt-tile .mn{top:4px;right:4px}
.jt-add{width:117px;height:117px;border-radius:0}.jt-drop{font-size:16px;gap:8px}
.jt-two{gap:16px}.jt-two .jt-card{margin:0}.jt-row{font-size:16px;gap:12px 24px;margin-bottom:16px}.jt .jt-row label{font-size:16px}
.jt-lbl{font-size:16px;color:rgba(0,0,0,.87)}.jt-lbl small{font-size:11px}.jt-dd{font-size:16px}.jt-dd svg{width:14px;height:14px}
.jt-in{border-color:#ccc}.jt-in em{font-size:14px;padding:4px 8px}.jt-in input{font-size:14px;padding:4px 8px;height:31px;box-sizing:border-box;width:150px}.jt-in.w input{width:150px}.jt-in.s input{width:80px}
.jt-dd{color:rgba(0,0,0,.87)}.jt-dd svg{display:none}.jt-dd:hover{text-decoration:underline}
.jt-in{border:0;border-radius:3px;background:#f2f2f2}.jt-in em{background:#f2f2f2;color:rgba(0,0,0,.64);padding:4px 0 4px 8px}.jt-in input{width:180px;background:#f2f2f2}.jt-in.w input{width:180px}
.jt-cb .jt-lnk{font-size:16px}.jt [data-jt=stadddisc],.jt [data-jt=staddov]{color:rgba(0,0,0,.87)}
.jt-cw .jt-dd{color:#306eba}.jt-cw .jt-dd svg{display:inline}
.jt-tbl{font-size:14px}.jt-tbl th,.jt-cw .jt-tbl th{font-size:12px;font-weight:500;letter-spacing:0;padding:12px;background:#f6f8fa;border-bottom:1.5px solid #e6e6e6;white-space:nowrap;vertical-align:middle}
.jt-tbl td,.jt-cw .jt-tbl td{padding:14px 12px;border-bottom:1.5px solid rgba(0,0,0,.1)}.jt-badge{font-size:14px;font-weight:400;padding:3px 8px;border-radius:4px}.jt-badge.New{background:#e37f46}
.jt-btn{font-size:16px;padding:9px 10px}.jt-btn.o{color:#5c5c5c;border-color:#5c5c5c}
.jt-menu button{font-size:14px;color:#306eba}.jt-menu button.dang svg{color:#e94b35}.jt-menu button.dang{color:#306eba}.jt-menu button[disabled]{opacity:.5;cursor:default;background:none}
.jt-cfr.jt-cfr{display:flex;flex-direction:row;align-items:center;justify-content:space-between;gap:10px;color:inherit;font-weight:400;border:1px solid var(--line);background:var(--panel2);padding:8px 10px;font-size:13px;border-radius:3px;margin-bottom:6px}.jt-cfr small{opacity:.75}.jt-cfr input{width:auto!important;margin:0}.jt-tot{font-size:16px;padding:4px 0}.jt-list{font-size:16px}.jt>.jt-note{display:none}
`;document.head.appendChild(css);

/* ---------- small popover menu ---------- */
let MENU=null;
function closeMenu(){if(MENU){MENU.remove();MENU=null}}
function openMenu(anchor,items){closeMenu();const r=anchor.getBoundingClientRect(),m=document.createElement("div");m.className="jt-menu";
  m.innerHTML=items.map((it,i)=>it.hd?`<div class="hd">${e_(it.hd)}</div>`:`<button data-i="${i}" class="${it.cur?"cur ":""}${it.danger?"dang":""}" ${it.dis?`disabled title="${e_(it.dis)}"`:""}>${it.icon?sv(it.icon,14):""}${e_(it.label)}</button>`).join("");
  document.body.appendChild(m);const w=m.offsetWidth,h=m.offsetHeight;let left=r.left,top=r.bottom+2;if(left+w>innerWidth-8)left=Math.max(8,r.right-w);if(top+h>innerHeight-8)top=Math.max(8,r.top-h-2);
  m.style.left=left+"px";m.style.top=top+"px";m.addEventListener("click",ev=>{const b=ev.target.closest("button[data-i]");if(!b)return;const it=items[+b.dataset.i];closeMenu();it.go&&it.go()});MENU=m}
document.addEventListener("click",ev=>{if(MENU&&!MENU.contains(ev.target)&&!ev.target.closest("[data-jtmenu]"))closeMenu()},true);
document.addEventListener("keydown",ev=>{if(ev.key==="Escape"){if(MENU)closeMenu();else if($(".jt-lb-bg"))closeLb();else if($(".jt-modal-bg"))closeJm();else if($(".jt-side"))closeSide()}
  if($(".jt-lb-bg")&&(ev.key==="ArrowLeft"||ev.key==="ArrowRight"))lbStep(ev.key==="ArrowLeft"?-1:1)});
window.addEventListener("scroll",closeMenu,true);

/* ---------- side panel and small modal ---------- */
function side(title,body,foot){closeSide();const bg=document.createElement("div");bg.className="jt-side-bg";bg.onclick=closeSide;const s=document.createElement("div");s.className="jt-side";s.setAttribute("role","dialog");
  s.innerHTML=`<header><span>${e_(title)}</span><span class="sp"></span><button data-jt="sideclose" aria-label="Close">${sv("x",18)}</button></header><div class="bd">${body}</div><footer>${foot||""}</footer>`;
  document.body.appendChild(bg);document.body.appendChild(s);const f=s.querySelector("input,select");if(f)f.focus();return s}
function closeSide(){$$(".jt-side,.jt-side-bg").forEach(x=>x.remove())}
function jm(html){closeJm();const bg=document.createElement("div");bg.className="jt-modal-bg";bg.innerHTML=`<div class="jt-modal" role="dialog">${html}</div>`;bg.addEventListener("click",ev=>{if(ev.target===bg)closeJm()});document.body.appendChild(bg);return bg}
function closeJm(){$$(".jt-modal-bg").forEach(x=>x.remove())}

/* click/change router for data-jt */
document.addEventListener("click",ev=>{const el=ev.target.closest("[data-jt]");if(!el)return;const fn=H[el.dataset.jt];if(fn){ev.preventDefault();fn(el,ev)}});
document.addEventListener("change",ev=>{const el=ev.target.closest("[data-jtc]");if(!el)return;const fn=C[el.dataset.jtc];if(fn)fn(el,ev)});
document.addEventListener("input",ev=>{const el=ev.target.closest("[data-jti]");if(!el)return;const fn=C[el.dataset.jti];if(fn)fn(el,ev)});
const H={sideclose:closeSide},C={};

/* ---------- data load ---------- */
async function load(force){
  const o=P&&P.opp;if(!o)return;const key=o.id;
  if(!force&&J.key===key&&J.d)return;if(J.loading===key)return;J.loading=key;let d;
  try{d=await restCall("crm_jobtabs",{p:{quote:String(o.quote_number||""),sm_id:o.sm_id||o.sm_opportunity_id||""}},true)}
  catch(e){console.warn("jobtabs",e);d={files:null,storage:null,claims:[],settings:{}}}
  if(d&&!d.files){try{const x=await restCall("crm_sales",{action:"opp_extra",p:{id:key}},true);d.legacy=(x&&x.files)||[]}catch(_){d.legacy=[]}}
  /* the answer for a job that was left in the meantime must not take the place of the open one */
  if(J.loading!==key)return;J.d=d;J.key=key;J.loading=false;if((location.hash||"").slice(1)==="opp"&&P&&P.opp.id===key&&["files","storage","claims"].includes(ST.otab))draw();
}
const prevRender=window.renderOpp;
window.renderOpp=function(){const r=prevRender.apply(this,arguments);try{if(ST.otab!=="files"&&FS.man){FS.man=null;FS.sel.clear()}if(["files","storage","claims"].includes(ST.otab)){if(J.key!==P.opp.id){J.d=null;J.claims=null}draw();load()}}catch(e){console.error(e)}return r};
function draw(){const b=$("#obody");if(!b)return;if(ST.otab==="files")drawFiles(b);else if(ST.otab==="storage")drawStorage(b);else if(ST.otab==="claims")drawClaims(b)}
const ready=()=>J.key===P.opp.id&&J.d;

/* =====================================================================
   FILES & PHOTOS
   ===================================================================== */
const SECS=[{k:"Documents",t:"Documents",acc:".doc, .docx, .xls, .xlsx, .pdf, .txt, .csv",doc:1},{k:"Customer",t:"Customer"},{k:"Survey",t:"Survey"},{k:"PreMove",t:"Pre-move"},
  {k:"DescriptiveInventory",t:"Descriptive Inventory"},{k:"PostMove",t:"Post-move"},{k:"Claims",t:"Claims"},{k:"Motive",t:"Motive"},{k:"JobRecord",t:"Job record",acc:".png, .jpg, .jpeg, .mp3, .pdf"}];
const IMGACC=".png, .jpeg, .jpg";
function secKey(c){c=String(c||"").replace(/[\s-]+/g,"").toLowerCase();const s=SECS.find(x=>x.k.toLowerCase()===c||x.t.replace(/[\s-]+/g,"").toLowerCase()===c);return s?s.k:null}
function fileList(){
  const ex=extra(),meta=ex.file_meta||{},out=[];
  const smf=J.d&&J.d.files&&J.d.files.files;
  if(smf){smf.forEach(f=>{const m=meta[f.id]||{};if(m.hidden)return;out.push({id:f.id,src:"sm",name:m.name||f.n||"File",cat:m.cat||secKey(f.cat)||(isImgName(f.n)?"Customer":"Documents"),
    url:f.u,thumb:f.th||(isImgName(f.n)?f.u:""),mb:f.mb,at:f.at,by:f.by||"",img:isImgName(f.n)||/^(JPEG|JPG|PNG|GIF|HEIC|IMAGE)$/i.test(f.ft||""),ft:f.ft||""})})}
  else if(J.d&&J.d.legacy){J.d.legacy.forEach((f,i)=>{const id="lg"+i+"_"+(f.url||f.path||f.name||"");const m=meta[id]||{};if(m.hidden)return;const nm=m.name||f.name||String(f.url||f.path||"").split("/").pop().split("?")[0]||"File";
    out.push({id,src:"legacy",name:nm,cat:m.cat||secKey(f.category)||(isImgName(nm)||f.thumb?"Customer":"Documents"),url:f.url,path:f.path,bucket:f.bucket,thumb:f.thumb||"",mb:f.size_mb||"",at:f.at||f.created_at,by:f.by||"",img:isImgName(nm)||!!f.thumb})})}
  (ex.files||[]).forEach((f,i)=>{const nm=f.name||"File";out.push({id:"crm"+i,idx:i,src:"crm",name:nm,cat:secKey(f.category)||(isImgName(nm)?"Customer":"Documents"),url:f.url,path:f.path,bucket:f.bucket||"crm-files",
    thumb:"",mb:f.mb||"",at:f.at,by:f.by||"",img:isImgName(nm)||isImgName(f.path)})});
  /* files on this job's claims, shown here to look at. They are added and removed on the claim. */
  ((J.claims&&J.claims.opp===P.opp.id&&J.claims.rows)||[]).forEach(c=>(c.files||[]).forEach((f,i)=>{const nm=f.name||"File";out.push({id:"clm"+c.id+"_"+i,src:"claim",cid:c.id,cno:c.claim_no,name:nm,cat:"Claims",url:"",path:f.path,bucket:"crm-files",thumb:"",mb:f.size?(f.size/1048576).toFixed(1):"",at:f.at,by:f.by||"",img:isImgName(nm)||isImgName(f.path)})}));
  return out}
const FS={coll:{},man:null,sel:new Set(),lb:null};
function drawFiles(b){
  loadClaims();const o=P.opp,all=fileList(),ph=all.filter(f=>f.img).length;
  if(FS.man&&FS.manOpp!==o.id){FS.man=null;FS.sel.clear()}
  b.innerHTML=`<div class="jt"><div class="jt-ph"><h2>Files &amp; Photos - #${e_(o.quote_number)}</h2><span class="sp"></span>${all.length>1?'<button class="jt-lnk" data-jt="fdlall">Download All</button>':""}<div class="jt-cnt"><b>${ph}</b><span>${ph===1?"PHOTO":"PHOTOS"}</span></div><div class="jt-cnt"><b>${all.length-ph}</b><span>${all.length-ph===1?"FILE":"FILES"}</span></div></div>
   ${!ready()?'<p class="mut">Loading Smart Moving files…</p>':""}
   ${SECS.map(s=>secCard(s,all.filter(f=>f.cat===s.k))).join("")}
   ${ready()&&J.d.files&&J.d.files.synced?`<p class="jt-note">Smart Moving files copied ${e_(mdy(J.d.files.synced))}. Files you add here are stored privately in the CRM.</p>`:""}</div>`;
  signThumbs();
}
function secCard(s,list){
  const man=FS.man===s.k,coll=FS.coll[s.k],word=s.doc?"Documents":"Photos",nsel=list.filter(f=>FS.sel.has(f.id)).length;
  const head=man?`<div class="jt-man-bar"><button class="x" data-jt="fman" data-s="" aria-label="Stop managing">${sv("x",16)}</button><span>${nsel} Selected</span>
      <button class="jt-lnk" data-jt="fdelsel" ${nsel?"":"disabled"} title="Delete selected" aria-label="Delete selected" style="color:var(--bad,#c0392b)">${sv("trash",15)}</button>
      <button class="jt-lnk" data-jt="fselall" data-s="${s.k}">${nsel===list.length&&list.length?"Deselect All":"Select All"}</button>
      <button class="jt-lnk" data-jt="fdl" ${nsel?"":"disabled"}>Download Files</button>
      <button class="jt-lnk" data-jt="fmove" data-s="${s.k}" data-jtmenu ${nsel?"":"disabled"}>Move Files</button></div><span class="cnt">${list.length} ${list.length===1?word.slice(0,-1):word}</span>`
    :`${list.length?`<button class="jt-lnk" data-jt="fman" data-s="${s.k}">Manage</button>`:""}<span class="cnt">${list.length} ${list.length===1?word.slice(0,-1):word}</span>`;
  const add=`<label class="jt-add" title="Add ${word.toLowerCase()}">${sv(s.doc?"copy":"addimg",20)}<input type="file" multiple accept="${s.doc?".doc,.docx,.xls,.xlsx,.pdf,.txt,.csv":".png,.jpeg,.jpg,.heic,.gif,.webp"}" data-jtc="fup" data-s="${s.k}" style="display:none"></label>`;
  return `<div class="jt-card ${man?"jt-man":""}"><div class="jt-ch"><h3>${sv(s.doc?"doc":"img",17)} ${e_(s.t)} <span class="acc">${e_(s.acc||IMGACC)}</span></h3><span class="sp"></span>${head}
    <button class="jt-chev ${coll?"c":""}" data-jt="fcoll" data-s="${s.k}" aria-label="${coll?"Expand":"Collapse"}">${sv("chev",16)}</button></div>
    ${coll?"":`<div class="jt-cb" data-jtdrop="${s.k}">${list.length?`<div class="jt-tiles">${list.map(f=>tile(f,s,man)).join("")}${man?"":add}</div>`
      :`<div class="jt-drop">${add}<span>Drop ${s.doc?"documents":"photos"} here</span></div>`}</div>`}</div>`}
function tile(f,s,man){
  const sel=FS.sel.has(f.id);
  if(!f.img){const e=(ext(f.name)||String(f.ft||"").toLowerCase()||"file").toUpperCase().slice(0,4);
    return `<div class="jt-tile doc ${sel?"sel":""}" data-jt="fopen" data-id="${e_(f.id)}" title="${e_(f.name)}">${sv("doc",40)}<span class="pdf">${e_(e)}</span><span class="nm">${e_(f.name)}</span>${man?'<span class="ck"></span>':`<button class="mn" data-jt="fmenu" data-id="${e_(f.id)}" data-jtmenu aria-label="File menu">${sv("dots",13)}</button>`}</div>`}
  const im=f.thumb?`<img src="${e_(f.thumb)}" loading="lazy" alt="" onerror="this.onerror=null;${f.url?`this.src='${e_(f.url)}'`:"this.remove()"}">`:f.path?(J.fx&&J.fx[f.path]?`<img src="${e_(J.fx[f.path])}" alt="">`:`<img data-jtsign="${e_(f.path)}" data-b="${e_(f.bucket||"crm-files")}" alt="">`):f.url?`<img src="${e_(f.url)}" loading="lazy" alt="">`:sv("img",22);
  return `<div class="jt-tile ${sel?"sel":""}" data-jt="fopen" data-id="${e_(f.id)}" title="${e_(f.name)}">${im}${man?'<span class="ck"></span>':`<button class="mn" data-jt="fmenu" data-id="${e_(f.id)}" data-jtmenu aria-label="Photo menu">${sv("dots",13)}</button>`}</div>`}
async function signThumbs(){const im=$$("img[data-jtsign]");if(!im.length||typeof SESS==="undefined"||!SESS||!SESS.access_token)return;const by={};im.forEach(i=>{(by[i.dataset.b]=by[i.dataset.b]||[]).push(i)});
  for(const b in by){try{const r=await stg("object/sign/"+b,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths:by[b].map(i=>i.dataset.jtsign)})});const j=await r.json();
    (j||[]).forEach(x=>{by[b].filter(i=>i.dataset.jtsign===x.path).forEach(el=>{if(x.signedURL){el.src=CFG.url+"/storage/v1"+x.signedURL;J.fx[x.path]=el.src}})})}catch(e){console.warn(e)}}}
async function fileUrl(f){if(f.url)return f.url;if(!f.path)return "";if(J.fx[f.path])return J.fx[f.path];
  const r=await stg("object/sign/"+(f.bucket||"crm-files")+"/"+f.path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600})});
  const j=await r.json();if(!j.signedURL)throw new Error(j.message||"Couldn't open the file");return CFG.url+"/storage/v1"+j.signedURL}
const fById=id=>fileList().find(f=>f.id===id);
H.fcoll=el=>{FS.coll[el.dataset.s]=!FS.coll[el.dataset.s];draw()};
H.fman=el=>{FS.man=el.dataset.s||null;FS.manOpp=P.opp.id;FS.sel.clear();draw()};
H.fselall=el=>{const list=fileList().filter(f=>f.cat===el.dataset.s);const all=list.every(f=>FS.sel.has(f.id));list.forEach(f=>all?FS.sel.delete(f.id):FS.sel.add(f.id));draw()};
H.fopen=async(el,ev)=>{if(ev.target.closest(".mn"))return;const f=fById(el.dataset.id);if(!f)return;
  if(FS.man){if(f.cat!==FS.man)return;FS.sel.has(f.id)?FS.sel.delete(f.id):FS.sel.add(f.id);draw();return}
  if(f.img){openLb(f);return}
  const w=window.open("","_blank");try{w.location.href=await fileUrl(f)}catch(e){if(w)w.close();fail(e)}};
/* Smart Moving's tile menus: documents = Delete, Details; photos = Delete, Move Photo > (sections) */
H.fmenu=el=>{const f=fById(el.dataset.id);if(!f)return;
  if(f.src==="claim"){openMenu(el,[{label:"Open claim "+f.cno,go:()=>ACT.clopen({dataset:{id:f.cid}})}]);return}
  const sec=SECS.find(s=>s.k===f.cat)||{};
  if(sec.doc){openMenu(el,[{label:"Delete",go:()=>delFiles([f])},{label:"Details",go:()=>fileDetails(f)}]);return}
  openMenu(el,[{label:"Delete",go:()=>delFiles([f])},{label:"Move Photo ›",go:()=>setTimeout(()=>openMenu(el,SECS.filter(s=>!s.doc&&s.k!==f.cat).map(s=>({label:s.t,go:()=>moveFiles([f],s.k)}))),0)}])};
function fileDetails(f){const e=ext(f.name),base=e?f.name.slice(0,-(e.length+1)):f.name;
  side(f.img?"Photo Details":"Document Details",`<div class="jt-f"><span>File Name *</span><div class="grp"><input id="jt_fn" value="${e_(base)}" aria-label="File name">${e?`<em>.${e_(e)}</em>`:""}</div></div>
   <div class="jt-f"><span>Category</span><select id="jt_fc">${SECS.map(s=>`<option value="${s.k}" ${s.k===f.cat?"selected":""}>${e_(s.t)}</option>`).join("")}</select></div>
   <div class="jt-f"><span>Uploaded By</span><div class="ro">${e_(f.by||"–")}</div></div><div class="jt-f"><span>Date</span><div class="ro">${e_(mdy2(f.at)||"–")}</div></div>
   <div class="jt-f"><span>File Size</span><div class="ro">${f.mb!==""&&f.mb!=null?e_(n_(f.mb).toFixed(2))+" Mb":"–"}</div></div>
   ${f.src==="sm"?'<p class="jt-note">This file came from Smart Moving. Changes are saved in the CRM only.</p>':""}`,
   `<button class="jt-lnk" data-jt="sideclose">Cancel</button><button class="jt-btn" data-jt="fdetsave" data-id="${e_(f.id)}">Update</button>`)}
H.fdetsave=async el=>{const f=fById(el.dataset.id);if(!f)return;const nb=$("#jt_fn").value.trim();if(!nb)return toast("Enter a file name",true);
  const e=ext(f.name),name=nb+(e?"."+e:""),cat=$("#jt_fc").value;el.disabled=true;
  try{if(f.src==="crm"){const files=[...(extra().files||[])];files[f.idx]={...files[f.idx],name,category:SECS.find(s=>s.k===cat).t};await saveExtra("files",files,"File updated: "+name)}
    else{const meta={...(extra().file_meta||{})};meta[f.id]={...(meta[f.id]||{}),name,cat};await saveExtra("file_meta",meta,"File updated: "+name)}
    closeSide();toast("File updated");draw()}catch(e){el.disabled=false;fail(e)}};
function delFiles(list){if(!list.length)return;const n=list.length,sm=list.filter(f=>f.src!=="crm").length;
  jm(`<h3>Delete ${n>1?n+" files":"file"}?</h3><p class="sml" style="margin:0">${n>1?"These files":"“"+e_(list[0].name)+"”"} will be removed from this job.${sm?" Smart Moving keeps its own copy of files that came from it.":""}</p>
   <div class="bt"><button class="jt-btn o" data-jt="jmclose">Cancel</button><button class="jt-btn" style="background:var(--bad,#c0392b);border-color:var(--bad,#c0392b)" data-jt="fdelgo">Delete</button></div>`);
  H.fdelgo=async b=>{b.disabled=true;try{
      const crmIdx=new Set(list.filter(f=>f.src==="crm").map(f=>f.idx)),others=list.filter(f=>f.src!=="crm");
      if(crmIdx.size){const files=(extra().files||[]).filter((_,i)=>!crmIdx.has(i));await saveExtra("files",files,crmIdx.size+" file(s) deleted")}
      if(others.length){const meta={...(extra().file_meta||{})};others.forEach(f=>{meta[f.id]={...(meta[f.id]||{}),hidden:true}});await saveExtra("file_meta",meta,others.length+" Smart Moving file(s) removed from the CRM view")}
      closeJm();FS.sel.clear();toast(n>1?n+" files deleted":"File deleted");draw()}catch(e){b.disabled=false;fail(e)}}}
H.jmclose=closeJm;
const ownSel=()=>{const L=fileList().filter(f=>FS.sel.has(f.id)),M=L.filter(f=>f.src!=="claim");if(M.length<L.length)toast("Files of a claim are changed on the claim itself",true);return M};
H.fdelsel=()=>delFiles(ownSel());
H.fmove=el=>{const from=el.dataset.s,sel=ownSel();if(!sel.length)return;
  openMenu(el,[{hd:"Move to"},...SECS.filter(s=>s.k!==from&&(!SECS.find(x=>x.k===from).doc)===(!s.doc)||s.k==="Claims"&&s.k!==from).map(s=>({label:s.t,go:()=>moveFiles(sel,s.k)}))])};
async function moveFiles(sel,to){try{const t=SECS.find(s=>s.k===to).t;const crm=sel.filter(f=>f.src==="crm"),oth=sel.filter(f=>f.src!=="crm");
    if(crm.length){const files=[...(extra().files||[])];crm.forEach(f=>{files[f.idx]={...files[f.idx],category:t}});await saveExtra("files",files,crm.length+" file(s) moved to "+t)}
    if(oth.length){const meta={...(extra().file_meta||{})};oth.forEach(f=>{meta[f.id]={...(meta[f.id]||{}),cat:to}});await saveExtra("file_meta",meta,oth.length+" file(s) moved to "+t)}
    FS.sel.clear();FS.man=null;toast("Moved to "+t);draw()}catch(e){fail(e)}}
/* one file opens as before; several come as one ZIP. A file that its server does not let the page read (some Smart Moving links) opens on its own */
const link1=async f=>{const a=document.createElement("a");a.href=await fileUrl(f);a.download=f.name;a.target="_blank";a.rel="noopener";document.body.appendChild(a);a.click();a.remove()};
async function dlFiles(L,what,el){if(!L.length)return;
  if(L.length===1||typeof window.crmZip!=="function"){for(const f of L){try{await link1(f);await new Promise(r=>setTimeout(r,350))}catch(e){fail(e)}}return}
  const t=el&&el.textContent,got=[],miss=[],q=L.map((f,i)=>[f,i]);let n=0;if(el)el.disabled=true;setBusy(1);
  try{await Promise.all([1,2,3,4].map(async()=>{while(q.length){const [f,i]=q.shift();try{const r=await fetch(await fileUrl(f));if(!r.ok)throw new Error(r.status);got.push({i,name:f.name,blob:await r.blob()})}catch(_){miss.push(f)}
      n++;if(el&&el.isConnected)el.textContent=`${n} of ${L.length}…`}}));
    if(got.length)window.crmSaveBlob(await window.crmZip(got.sort((a,b)=>a.i-b.i)),`${P.opp.quote_number} ${what}.zip`);
    if(miss.length)jm(`<h3>${got.length?`${miss.length} ${miss.length===1?"file is":"files are"} not in the ZIP`:"The files could not be put in a ZIP"}</h3><p class="sml" style="margin:0 0 8px">Open ${miss.length===1?"it":"them"} here and save ${miss.length===1?"it":"them"} one by one.</p><div style="max-height:240px;overflow:auto">${miss.map(f=>`<div><button class="jt-lnk" data-jt="fopen1" data-id="${e_(f.id)}">${e_(f.name)}</button></div>`).join("")}</div><div class="bt"><button class="jt-btn" data-jt="jmclose">Close</button></div>`)}
  catch(e){fail(e)}finally{setBusy(-1);if(el&&el.isConnected){el.disabled=false;el.textContent=t}}}
H.fopen1=el=>{const f=fById(el.dataset.id);if(f)link1(f).catch(fail)};
H.fdl=el=>{const L=fileList().filter(f=>FS.sel.has(f.id)),s=SECS.find(x=>x.k===FS.man);return dlFiles(L,s?s.t:"files",el)};
H.fdlall=el=>dlFiles(fileList(),"files",el);
C.fup=el=>uploadFiles([...el.files],el.dataset.s);
document.addEventListener("dragover",ev=>{const z=ev.target.closest&&ev.target.closest("[data-jtdrop]");if(z){ev.preventDefault();z.classList.add("over")}});
document.addEventListener("dragleave",ev=>{const z=ev.target.closest&&ev.target.closest("[data-jtdrop]");if(z)z.classList.remove("over")});
document.addEventListener("drop",ev=>{const z=ev.target.closest&&ev.target.closest("[data-jtdrop]");if(!z)return;ev.preventDefault();ev.stopPropagation();uploadFiles([...ev.dataTransfer.files],z.dataset.jtdrop)},true);
async function uploadFiles(files,k){
  if(!files.length)return;if(MODE!=="rest")return toast("Open the CRM from its web address to upload files",true);
  const s=SECS.find(x=>x.k===k)||SECS[0],o=P.opp,added=[];setBusy(1);toast("Uploading "+files.length+" file"+(files.length>1?"s":"")+"…");
  try{await restCall("crm_jobtabs",{p:{quote:String(o.quote_number)}},true); /* refreshes the sign-in if needed */
    for(const f of files){if(f.size>26214400){toast(f.name+" is over 25 MB, skipped",true);continue}
      if(s.doc&&isImgName(f.name)){toast(f.name+" is a photo; drop it in a photo section",true);continue}
      const safe=f.name.replace(/[^A-Za-z0-9._ -]/g,"_"),path=o.quote_number+"/"+s.t.toLowerCase().replace(/[^a-z]+/g,"-")+"/"+Date.now()+"-"+safe;
      const r=await stg("object/crm-files/"+path.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{"Content-Type":f.type||"application/octet-stream"},body:f});
      if(!r.ok){const j=await r.json().catch(()=>({}));throw new Error("Upload failed: "+(j.message||r.status))}
      added.push({name:f.name,path,category:s.t,at:new Date().toISOString(),by:meName(),mb:(f.size/1048576).toFixed(2)})}
    if(added.length){const log=added.length+" file(s) added to "+s.t;
      /* another job was opened during the upload: the files still go to the job they were dropped on */
      if(P&&P.opp&&P.opp.id===o.id)await saveExtra("files",[...(extra().files||[]),...added],log);
      else{const b=await api("opp",{id:o.id});await restCall("crm_sales",{action:"extra_save",p:{id:o.id,key:"files",value:[...(((b&&b.opp||{}).extra||{}).files||[]),...added],log}},true)}
      toast(added.length+" uploaded")}
  }catch(e){fail(e)}finally{setBusy(-1);if(ST.otab==="files")draw()}}

/* photo viewer */
function openLb(f){const list=fileList().filter(x=>x.cat===f.cat&&x.img);FS.lb={list,i:Math.max(0,list.findIndex(x=>x.id===f.id))};drawLb()}
async function drawLb(){const L=FS.lb;if(!L)return;const f=L.list[L.i];let u="";try{u=await fileUrl(f)}catch(e){fail(e)}
  let bg=$(".jt-lb-bg");if(!bg){bg=document.createElement("div");bg.className="jt-lb-bg";bg.addEventListener("click",ev=>{if(ev.target===bg)closeLb()});document.body.appendChild(bg)}
  bg.innerHTML=`<div class="jt-lb" role="dialog" aria-label="Photo"><header>Uploaded on ${e_(longDate(f.at)||"–")}${f.by?" by "+e_(f.by):""}<button data-jt="lbclose" aria-label="Close">${sv("x",18)}</button></header>
   <div class="im"><img src="${e_(u)}" alt="${e_(f.name)}">${L.list.length>1?`<button class="nv l" data-jt="lbprev" aria-label="Previous">${sv("left")}</button><button class="nv r" data-jt="lbnext" aria-label="Next">${sv("right")}</button>`:""}</div></div>`}
function closeLb(){FS.lb=null;$$(".jt-lb-bg").forEach(x=>x.remove())}
function lbStep(d){const L=FS.lb;if(!L||!L.list.length)return;L.i=(L.i+d+L.list.length)%L.list.length;drawLb()}
H.lbclose=closeLb;H.lbprev=()=>lbStep(-1);H.lbnext=()=>lbStep(1);

/* =====================================================================
   STORAGE ESTIMATE
   ===================================================================== */
const RM={ByCWT:"By CWT",ByContainer:"By Container",ByFlatRate:"By Flat Rate",ByCubicFoot:"By Cubic Foot",ByHour:"By Hour"};
const REC_M=["","ByCWT","ByContainer","ByFlatRate","ByCubicFoot"],WH_M=["","ByCWT","ByContainer","ByHour","ByCubicFoot"],VAL_M=["","ByCWT","ByFlatRate","ByCubicFoot"],rmN=m=>RM[m]||"None";
const setOf=k=>(J.d&&J.d.settings&&J.d.settings[k])||[];
/* defaults come from our own Settings: the warehouse's Storage Rate fills the methods and the prices */
function whDefaults(id){const wl=setOf("warehouse_list"),w=(Array.isArray(wl)&&(wl.find(x=>x.id===id)||wl.find(x=>x.isDefault)||wl[0]))||{},r=(setOf("storage_rates")||[]).find(x=>x.id===w.defaultTariffId);
  if(!r){const o=setOf("warehouses");return (Array.isArray(o)&&(o.find(x=>x.isDefault)||o[0]))||{}}
  const d=p=>({method:r[p+"DefaultMethod"]||"ByCWT",perContainer:r[p+"PerContainer"],flat:r[p+"PerContainer"],perCubicFoot:r[p+"PerCubicFoot"],perHundredWeightFirstDayAmount:r[p+"PerHundredWeightFirstDayAmount"],perHundredWeightAdditionalDayAmount:r[p+"PerHundredWeightAdditionalDayAmount"]});
  return {rate:r.name,sitDefaults:d("sit"),permDefaults:d("permanent"),warehouseHandlingDefaults:{method:r.warehouseDefaultMethod||"",perHour:r.warehouseHandlingPerHour,perContainer:r.warehouseHandlingPerContainer,perCubicFoot:r.warehouseHandlingPerCubicFoot,perHundredWeightAmount:r.warehouseHandlingPerHundredWeightAmount},valuationDefaults:{method:r.storageValuationDefaultMethod||"",perHundredWeightAmount:r.storageValuationPerHundredWeightAmount,perCubicFoot:r.storageValuationPerCubicFoot}}}
function volWeight(){const c=typeof CALC!=="undefined"&&CALC||{},o=P.opp,lbpc=(SET&&SET.tariff&&SET.tariff.lb_per_cuft)||7;
  const ms=(setOf("move_sizes")||[]).find(m=>String(m.name||"").trim().toLowerCase()===String(o.move_size||"").trim().toLowerCase());
  const vol=Math.round(n_(c.vol)||n_(o.volume)||(ms?n_(ms.volume):0)),wt=Math.round(n_(c.weight)||vol*lbpc);return {vol,wt}}
function storeState(){
  const ex=extra(),sv0=ex.storage_estimate,sm=J.d&&J.d.storage,vw=volWeight();
  if(sv0)return {...sv0};
  const smSaved=sm&&!sm.unsaved?sm:null,s=smSaved||{};const wl=setOf("warehouse_list");
  if(sm&&sm.unsaved&&n_(sm.volume)>0){vw.vol=Math.round(n_(sm.volume));vw.wt=Math.round(n_(sm.weight)||vw.vol*7)}
  const wid=s.warehouseId||(wl[0]&&wl[0].id)||"",D=whDefaults(wid),dm=(k,d)=>smSaved?s[k]||"":d||"";
  const S0={warehouseId:wid,moveInDate:s.moveInDate?String(s.moveInDate).slice(0,10):"",estimatedMoveOutDate:s.estimatedMoveOutDate?String(s.estimatedMoveOutDate).slice(0,10):"",
    storageType:s.storageType||"SIT",volume:s.volume??vw.vol,weight:s.weight??vw.wt,
    storageRecurringMethod:s.storageRecurringMethod||(!smSaved&&D.sitDefaults&&D.sitDefaults.method)||"ByCWT",recurringPerHundredWeightFirstDayAmount:s.recurringPerHundredWeightFirstDayAmount??0,recurringPerHundredWeightAdditionalDayAmount:s.recurringPerHundredWeightAdditionalDayAmount??0,
    recurringPerContainer:s.recurringPerContainer??"",numContainers:s.numContainers??"",recurringFlatRate:s.recurringFlatRate??"",recurringPerCubicFoot:s.recurringPerCubicFoot??"",
    warehouseHandlingMethod:dm("warehouseHandlingMethod",D.rate?D.warehouseHandlingDefaults.method:"ByCWT"),warehouseHandlingPerCWTFee:s.warehouseHandlingPerCWTFee??0,warehouseHandlingPerContainerFee:s.warehouseHandlingPerContainerFee??"",warehouseHandlingNumContainers:s.warehouseHandlingNumContainers??"",
    warehouseHandlingHourlyRate:s.warehouseHandlingHourlyRate??"",warehouseHandlingNumberOfCrew:s.warehouseHandlingNumberOfCrew??"",warehouseHandlingMinutes:s.warehouseHandlingMinutes??"",warehouseHandlingCubicFootRate:s.warehouseHandlingCubicFootRate??"",
    storageValuationMethod:dm("storageValuationMethod",D.rate?D.valuationDefaults.method:"ByFlatRate"),valuationFlatRate:s.valuationFlatRate??"",valuationPerHundredWeightAmount:s.valuationPerHundredWeightAmount??"",valuationPerCubicFoot:s.valuationPerCubicFoot??"",
    oversizedItems:s.oversizedItems||[],discounts:s.discounts||[],fromSM:!!smSaved};
  if(!smSaved)["storageRecurringMethod","warehouseHandlingMethod","storageValuationMethod"].forEach(f=>applyDefaults(f,S0));return S0}
let SS=null,SSopp=null,saveT=null;
const stOnly=d=>/StorageOnly$/.test(d.discountAppliesTo||"")||d.name==="First Month 50% off";
/* fields with a * that are still empty */
function stMissing(s){const e=k=>s[k]===""||s[k]==null,out=[],need=(l,...ks)=>{if(ks.some(e))out.push(l)};need("Date In","moveInDate");
  need("Recurring Storage",...({ByCWT:s.storageType==="SIT"?["recurringPerHundredWeightFirstDayAmount","recurringPerHundredWeightAdditionalDayAmount"]:["recurringPerHundredWeightFirstDayAmount"],ByContainer:["recurringPerContainer","numContainers"],ByFlatRate:["recurringFlatRate"],ByCubicFoot:["recurringPerCubicFoot"]}[s.storageRecurringMethod]||[]));
  need("Warehouse Handling",...({ByCWT:["warehouseHandlingPerCWTFee"],ByContainer:["warehouseHandlingPerContainerFee","warehouseHandlingNumContainers"],ByHour:["warehouseHandlingHourlyRate","warehouseHandlingNumberOfCrew","warehouseHandlingMinutes"],ByCubicFoot:["warehouseHandlingCubicFootRate"]}[s.warehouseHandlingMethod]||[]));
  need("Valuation",...({ByCWT:["valuationPerHundredWeightAmount"],ByFlatRate:["valuationFlatRate"],ByCubicFoot:["valuationPerCubicFoot"]}[s.storageValuationMethod]||[]));return out}
const missHtml=s=>{const m=stMissing(s);return m.length?`<span style="color:var(--warn,#b45309)">Not complete: ${m.map(e_).join(", ")}</span>`:""};
const dinWarn=s=>{const i=J.d&&J.d.settings&&J.d.settings.inbound,d=i&&i.date?String(i.date).slice(0,10):"";return d&&s.moveInDate&&s.moveInDate!==d?`<p class="sml" style="margin:6px 0 0;color:var(--warn,#b45309)">⚠ The storage inbound job${i.quote?" #"+e_(i.quote):""} is on ${e_(mdy(d))}, not on this Date In.</p>`:""};
function stTotals(s){const cwt=n_(s.weight)/100,vol=n_(s.volume);let rec=0,wh=0,val=0;
  switch(s.storageRecurringMethod){
    case "ByCWT":rec=s.storageType==="SIT"?cwt*(n_(s.recurringPerHundredWeightFirstDayAmount)+29*n_(s.recurringPerHundredWeightAdditionalDayAmount)):cwt*n_(s.recurringPerHundredWeightFirstDayAmount);break;
    case "ByContainer":rec=n_(s.recurringPerContainer)*n_(s.numContainers);break;case "ByFlatRate":rec=n_(s.recurringFlatRate);break;case "ByCubicFoot":rec=vol*n_(s.recurringPerCubicFoot);break}
  switch(s.warehouseHandlingMethod){
    case "ByCWT":wh=cwt*n_(s.warehouseHandlingPerCWTFee);break;case "ByContainer":wh=n_(s.warehouseHandlingPerContainerFee)*n_(s.warehouseHandlingNumContainers);break;
    case "ByHour":wh=n_(s.warehouseHandlingHourlyRate)*Math.max(1,n_(s.warehouseHandlingNumberOfCrew)||1)*n_(s.warehouseHandlingMinutes)/60;break;case "ByCubicFoot":wh=vol*n_(s.warehouseHandlingCubicFootRate);break}
  switch(s.storageValuationMethod){case "ByCWT":val=cwt*n_(s.valuationPerHundredWeightAmount);break;case "ByFlatRate":val=n_(s.valuationFlatRate);break;case "ByCubicFoot":val=vol*n_(s.valuationPerCubicFoot);break}
  const over=(s.oversizedItems||[]).reduce((a,x)=>a+n_(x.price)*Math.max(1,n_(x.quantity)||1),0);
  /* same rule as the storage invoice: "storage only" is the monthly storage charges, "entire bill" also has the handling fee */
  let disc=0;(s.discounts||[]).forEach(d=>{const base=stOnly(d)?rec+val+over:rec+val+over+wh;disc+=Math.min(d.discountAmountType==="Percentage"?base*n_(d.amount):n_(d.amount),Math.max(0,base-disc))});
  const r2=x=>Math.round(x*100)/100;return {rec:r2(rec),wh:r2(wh),val:r2(val),over:r2(over),disc:r2(disc),first:r2(rec+val+wh+over-disc)}}
function drawStorage(b){
  const o=P.opp;if(SSopp!==o.id||!SS||(!SS._touched&&ready()&&!SS._fromLoad)){SS=storeState();SSopp=o.id;SS._fromLoad=!!ready()}
  const s=SS,t=stTotals(s),wl=setOf("warehouse_list"),wh=wl.find(w=>w.id===s.warehouseId)||wl[0],whd=whDefaults(s.warehouseId),sc=J.d&&J.d.settings&&J.d.settings.storage_containers,occ=sc&&n_(sc.total)?Math.round((n_(sc.total)-n_(sc.empty))/n_(sc.total)*100)+"%":whd.warehouseOccupancy?whd.warehouseOccupancy+"%":"",avail=sc&&n_(sc.total)?String(n_(sc.empty)):whd.availableContainers||"";
  const dd=(f,val,opts,lbl)=>`<button class="jt-dd" data-jt="stdd" data-f="${f}" data-o="${e_(JSON.stringify(opts))}" data-jtmenu aria-label="${e_(lbl||f)}">${e_(val)} ${sv("chev",12)}</button>`;
  const inp=(f,pre,suf,cls)=>`<span class="jt-in ${cls||""}">${pre?`<em>${pre}</em>`:""}<input type="number" step="any" data-jti="stf" data-f="${f}" value="${e_(s[f]??"")}" aria-label="${f}">${suf?`<em>${suf}</em>`:""}</span>`;
  const fc=(lbl,f,pre,suf,cls)=>`<div class="jt-fieldcol"><span class="jt-lbl">${lbl}</span>${inp(f,pre,suf,cls)}</div>`;
  const date=(f,lbl,req)=>`<label><span class="jt-lbl">${lbl}${req?" *":""}</span><button class="jt-dd" data-jt="stdate" data-f="${f}">${s[f]?e_(mdy(s[f])):"Not Set"} ${sv("cal",12)}</button><input type="date" data-jtc="stdatev" data-f="${f}" value="${e_(s[f]||"")}" style="position:absolute;opacity:0;width:1px;height:1px;pointer-events:none" tabindex="-1" aria-label="${lbl}"></label>`;
  let rec="";switch(s.storageRecurringMethod){
    case "ByCWT":rec=s.storageType==="SIT"?fc('Per CWT <small>(First Day)</small> *',"recurringPerHundredWeightFirstDayAmount","$","","w")+fc('Per CWT <small>(Add\'l Day)</small> *',"recurringPerHundredWeightAdditionalDayAmount","$","","w")
      :fc("Per CWT <small>(Monthly)</small> *","recurringPerHundredWeightFirstDayAmount","$","","w");break;
    case "ByContainer":rec=fc("Per Container *","recurringPerContainer","$","","w")+fc("Containers *","numContainers","","","s");break;
    case "ByFlatRate":rec=fc("Flat Rate *","recurringFlatRate","$","/Month","w");break;case "ByCubicFoot":rec=fc("Per Cubic Foot *","recurringPerCubicFoot","$","","w");break}
  let whh="";switch(s.warehouseHandlingMethod){
    case "ByCWT":whh=`<label><span class="jt-lbl">Per CWT Fee *</span>${inp("warehouseHandlingPerCWTFee","$","","s")}</label>`;break;
    case "ByContainer":whh=fc("Per Container Fee *","warehouseHandlingPerContainerFee","$","","s")+fc("Containers *","warehouseHandlingNumContainers","","","s");break;
    case "ByHour":whh=fc("Hourly Rate *","warehouseHandlingHourlyRate","$","","s")+fc("Crew *","warehouseHandlingNumberOfCrew","","","s")+fc("Minutes *","warehouseHandlingMinutes","","min","s");break;
    case "ByCubicFoot":whh=fc("Per Cubic Foot *","warehouseHandlingCubicFootRate","$","","s");break}
  let val="";switch(s.storageValuationMethod){
    case "ByCWT":val=`<label><span class="jt-lbl">Per CWT *</span>${inp("valuationPerHundredWeightAmount","$","","s")}</label>`;break;
    case "ByFlatRate":val=`<label><span class="jt-lbl">Flat Rate *</span>${inp("valuationFlatRate","$","","s")}</label>`;break;
    case "ByCubicFoot":val=`<label><span class="jt-lbl">Per Cubic Foot *</span>${inp("valuationPerCubicFoot","$","","s")}</label>`;break}
  const card=(icon,title,body)=>`<div class="jt-card"><div class="jt-ch"><h3>${sv(icon,17)} ${title}</h3></div><div class="jt-cb">${body}</div></div>`;
  b.innerHTML=`<div class="jt"><div class="jt-ph"><h2>Storage - #${e_(o.quote_number)}</h2><span class="sp"></span><span class="sml" id="jt_stmiss" style="margin-right:12px">${missHtml(s)}</span><span class="sml mut" id="jt_stsaved">${s.savedAt?"Saved "+e_(mdy(s.savedAt)):s.fromSM?"From Smart Moving":""}</span></div>
   <div class="jt-two">
    ${card("cal","Scheduling",`<div class="jt-row">${dd("warehouseId",(wh&&wh.name)||"Select warehouse",wl.map(w=>[w.id,w.name]),"Warehouse")}<span class="jt-lbl">Warehouse Occupancy: ${occ?e_(occ):"--"}</span><span class="jt-lbl">Available Containers: ${avail!==""?e_(avail):"--"}</span></div>
      <div class="jt-row" style="justify-content:space-between;position:relative">${date("moveInDate","Date In",1)}${date("estimatedMoveOutDate","Date Out")}</div>${dinWarn(s)}`)}
    ${card("door","Storage Needs",`<div class="jt-row"><label><span class="jt-lbl">Storage Type</span>${dd("storageType",s.storageType==="SIT"?"SIT":"Permanent",[["SIT","SIT"],["Permanent","Permanent"]],"Storage type")}</label></div>
      <div class="jt-row"><label><span class="jt-lbl">Volume:</span>${inp("volume","","cuft","w")}</label><label><span class="jt-lbl">Weight:</span>${inp("weight","","lbs","w")}</label></div>`)}
    ${card("dollar","Recurring Storage",`<div class="jt-row"><span class="jt-lbl">Rate Type *</span>${dd("storageRecurringMethod",RM[s.storageRecurringMethod],REC_M.map(m=>[m,RM[m]]),"Recurring rate type")}</div><div class="jt-row" style="align-items:flex-start">${rec}</div>`)}
    ${card("walk","Warehouse Handling",`<div class="jt-row"><span class="jt-lbl">Rate Type *</span>${dd("warehouseHandlingMethod",rmN(s.warehouseHandlingMethod),WH_M.map(m=>[m,rmN(m)]),"Handling rate type")}</div><div class="jt-row" style="align-items:flex-start">${whh}</div>`)}
    ${card("heavy","Oversized Items",`${(s.oversizedItems||[]).length?`<table class="jt-list"><tbody>${s.oversizedItems.map((x,i)=>`<tr><td>${e_(x.name)}</td><td class="r">${inp2("ovq",i,x.quantity||1)} × ${m2(x.price)}</td><td class="r" style="width:24px"><button class="jt-x" data-jt="stdelov" data-i="${i}" aria-label="Remove">${sv("x",14)}</button></td></tr>`).join("")}</tbody></table>`:""}
      <button class="jt-lnk" data-jt="staddov" style="text-decoration:underline;margin-top:${(s.oversizedItems||[]).length?8:0}px">+ Add Oversized Items</button>`)}
    ${card("dollar","Valuation",`<div class="jt-row"><span class="jt-lbl">Rate Type *</span>${dd("storageValuationMethod",rmN(s.storageValuationMethod),VAL_M.map(m=>[m,rmN(m)]),"Valuation rate type")}</div><div class="jt-row">${val}</div>`)}
    ${card("dollar","Discounts",`${(s.discounts||[]).length?`<table class="jt-list"><tbody>${s.discounts.map((d,i)=>`<tr><td>${e_(d.name)}<div class="jt-note" style="margin:0">${e_(discDesc(d))}</div></td><td class="r" style="width:24px"><button class="jt-x" data-jt="stdeldisc" data-i="${i}" aria-label="Remove">${sv("x",14)}</button></td></tr>`).join("")}</tbody></table>`:""}
      <button class="jt-lnk" data-jt="stadddisc" style="text-decoration:underline;margin-top:${(s.discounts||[]).length?8:0}px">+ Add Discounts</button>`)}
    ${card("dollar","Totals",`<div id="jt_sttot">${totHtml(t)}</div>`)}
   </div><p class="jt-note">Saved in the CRM as you type. Smart Moving's storage estimate is not changed.${s.storageRecurringMethod==="ByCWT"&&s.storageType==="SIT"?" Monthly charge = CWT × (first-day rate + 29 × additional-day rate).":""}</p></div>`;
}
const inp2=(k,i,v)=>`<span class="jt-in s"><input type="number" min="1" step="1" data-jti="${k}" data-i="${i}" value="${e_(v)}" aria-label="Quantity" style="width:44px"></span>`;
function discDesc(d){const a=d.discountAmountType==="Percentage"?Math.round(n_(d.amount)*100)+"% off":m2(d.amount)+" off";const occ=d.storageDiscountType==="OneTime"?"one time":(d.occurrences?d.occurrences+" months":"every month");
  return a+" · "+occ+" · "+(stOnly(d)?"storage only":"entire bill")}
function totHtml(t){return `<div class="jt-tot"><span>Recurring Storage Charges</span><b>${m2(t.rec)} /Month</b></div><div class="jt-tot"><span>WHSE Handling Fee</span><b>${m2(t.wh)}</b></div>
  ${t.val?`<div class="jt-tot"><span>Valuation</span><b>${m2(t.val)} /Month</b></div>`:""}${t.over?`<div class="jt-tot"><span>Oversized Items</span><b>${m2(t.over)}</b></div>`:""}
  ${t.disc?`<div class="jt-tot"><span>Discounts (first month)</span><b>-${m2(t.disc)}</b></div>`:""}${t.val||t.over||t.disc?`<div class="jt-tot" style="border-top:1px solid var(--line);margin-top:4px;padding-top:7px"><span><b>First Month Total</b></span><b>${m2(t.first)}</b></div>`:""}`}
function stChanged(redraw){SS._touched=true;if(redraw)draw();else{const el=$("#jt_sttot");if(el)el.innerHTML=totHtml(stTotals(SS));const ms=$("#jt_stmiss");if(ms)ms.innerHTML=missHtml(SS)}
  clearTimeout(saveT);const opp=P.opp.id,cur=SS;saveT=setTimeout(async()=>{const v={...cur,savedAt:new Date().toISOString()};delete v._touched;delete v._fromLoad;
    /* another job was opened in the meantime: still save, without touching what is on the screen */
    if(!P||!P.opp||P.opp.id!==opp)return restCall("crm_sales",{action:"extra_save",p:{id:opp,key:"storage_estimate",value:v,log:"Storage estimate updated"}},true).catch(fail);
    try{await saveExtra("storage_estimate",v,"Storage estimate updated");SS.savedAt=v.savedAt;const sv_=$("#jt_stsaved");if(sv_)sv_.textContent="Saved";}catch(e){fail(e)}},900)}
C.stf=el=>{SS[el.dataset.f]=el.value;stChanged(false)};
C.ovq=el=>{SS.oversizedItems[+el.dataset.i].quantity=el.value;stChanged(false)};
H.stdd=el=>{const f=el.dataset.f,opts=JSON.parse(el.dataset.o||"[]");openMenu(el,opts.map(([v,l])=>({label:l,cur:SS[f]===v,go:()=>{if(SS[f]===v)return;if(f==="storageType")swapType(v);SS[f]=v;applyDefaults(f);stChanged(true)}})))};
/* SIT and Permanent have their own prices: a price nobody changed follows the new type */
function swapType(v){const w=whDefaults(SS.warehouseId);if(!w.rate)return;const a=SS.storageType==="SIT"?w.sitDefaults:w.permDefaults,b=v==="SIT"?w.sitDefaults:w.permDefaults,K={recurringPerContainer:"perContainer",recurringFlatRate:"flat",recurringPerCubicFoot:"perCubicFoot",recurringPerHundredWeightFirstDayAmount:"perHundredWeightFirstDayAmount",recurringPerHundredWeightAdditionalDayAmount:"perHundredWeightAdditionalDayAmount"};
  const same=k=>SS[k]===""||SS[k]==null||n_(SS[k])===n_(a[K[k]]);if(!Object.keys(K).every(same))return;Object.keys(K).forEach(k=>{SS[k]=n_(b[K[k]])||""});SS.storageRecurringMethod=b.method;if(b.method==="ByCWT"){SS.recurringPerHundredWeightFirstDayAmount=n_(b.perHundredWeightFirstDayAmount);SS.recurringPerHundredWeightAdditionalDayAmount=n_(b.perHundredWeightAdditionalDayAmount)}}
function applyDefaults(f,st){const s=st||SS,w=whDefaults(s.warehouseId),isSit=s.storageType==="SIT",d=(isSit?w.sitDefaults:w.permDefaults)||{};
  const blank=k=>s[k]===""||s[k]==null||n_(s[k])===0;
  if(f==="storageRecurringMethod"||f==="storageType"){
    if(s.storageRecurringMethod==="ByContainer"&&blank("recurringPerContainer")&&d.perContainer)s.recurringPerContainer=d.perContainer;
    if(s.storageRecurringMethod==="ByFlatRate"&&blank("recurringFlatRate")&&d.flat)s.recurringFlatRate=d.flat;
    if(s.storageRecurringMethod==="ByCubicFoot"&&blank("recurringPerCubicFoot")&&d.perCubicFoot)s.recurringPerCubicFoot=d.perCubicFoot;
    if(s.storageRecurringMethod==="ByCWT"&&blank("recurringPerHundredWeightFirstDayAmount")&&d.perHundredWeightFirstDayAmount)s.recurringPerHundredWeightFirstDayAmount=d.perHundredWeightFirstDayAmount;
    if(s.storageRecurringMethod==="ByCWT"&&blank("recurringPerHundredWeightAdditionalDayAmount")&&d.perHundredWeightAdditionalDayAmount)s.recurringPerHundredWeightAdditionalDayAmount=d.perHundredWeightAdditionalDayAmount}
  const hd=w.warehouseHandlingDefaults||{};if(f==="warehouseHandlingMethod"){
    if(s.warehouseHandlingMethod==="ByHour"&&blank("warehouseHandlingHourlyRate")&&hd.perHour)s.warehouseHandlingHourlyRate=hd.perHour;
    if(s.warehouseHandlingMethod==="ByContainer"&&blank("warehouseHandlingPerContainerFee")&&hd.perContainer)s.warehouseHandlingPerContainerFee=hd.perContainer;
    if(s.warehouseHandlingMethod==="ByCubicFoot"&&blank("warehouseHandlingCubicFootRate")&&hd.perCubicFoot)s.warehouseHandlingCubicFootRate=hd.perCubicFoot;
    if(s.warehouseHandlingMethod==="ByCWT"&&blank("warehouseHandlingPerCWTFee")&&hd.perHundredWeightAmount)s.warehouseHandlingPerCWTFee=hd.perHundredWeightAmount}
  const vd=w.valuationDefaults||{};if(f==="storageValuationMethod"){
    if(s.storageValuationMethod==="ByCWT"&&blank("valuationPerHundredWeightAmount")&&vd.perHundredWeightAmount)s.valuationPerHundredWeightAmount=vd.perHundredWeightAmount;
    if(s.storageValuationMethod==="ByCubicFoot"&&blank("valuationPerCubicFoot")&&vd.perCubicFoot)s.valuationPerCubicFoot=vd.perCubicFoot}}
H.stdate=el=>{const i=el.parentElement.querySelector('input[type="date"]');if(!i)return;try{i.showPicker()}catch(_){i.style.pointerEvents="auto";i.focus();i.click()}};
C.stdatev=el=>{SS[el.dataset.f]=el.value;stChanged(true)};
H.staddov=()=>{const L=setOf("oversized");
  side("Add Oversized Items",`${L.length?`<div class="jt-f"><span>Oversized Item</span><select id="jt_ovsel" data-jtc="ovsel">${L.map((x,i)=>`<option value="${i}">${e_(x.name)} (${m2(x.price??x.amount)})</option>`).join("")}</select></div>`
      :`<p class="jt-note" style="margin:0 0 12px">No oversized items are set up yet (Settings › Storage › Oversized Items), so type one in.</p>`}
    <div class="jt-f"><span>Item Name${L.length?" (or type a new one)":" *"}</span><input id="jt_ovname" placeholder="Piano, safe, pool table…"></div>
    <div class="jt-f"><span>Price *</span><div class="grp"><input id="jt_ovprice" type="number" step="any" placeholder="0.00" value="${L.length?n_(L[0].price??L[0].amount)||"":""}"><em>each</em></div></div>
    <div class="jt-f"><span>Quantity</span><input id="jt_ovqty" type="number" min="1" step="1" value="1"></div>`,
    `<button class="jt-lnk" data-jt="sideclose">Cancel</button><button class="jt-btn" data-jt="staddovgo">Add</button>`)};
C.ovsel=el=>{const x=setOf("oversized")[+el.value],p=$("#jt_ovprice");if(x&&p)p.value=n_(x.price??x.amount)||""};
H.staddovgo=()=>{const L=setOf("oversized"),sel=$("#jt_ovsel"),nm=$("#jt_ovname").value.trim();let it;
  if(nm){const pr=$("#jt_ovprice").value;if(pr==="")return toast("Enter a price",true);it={name:nm,price:n_(pr)}}else if(sel&&L[+sel.value]){const x=L[+sel.value];it={id:x.id,name:x.name,price:n_($("#jt_ovprice").value||x.price||x.amount)}}else return toast("Enter an item name",true);
  it.quantity=Math.max(1,n_($("#jt_ovqty").value)||1);SS.oversizedItems=[...(SS.oversizedItems||[]),it];closeSide();stChanged(true)};
H.stdelov=el=>{SS.oversizedItems=SS.oversizedItems.filter((_,i)=>i!==+el.dataset.i);stChanged(true)};
H.stadddisc=()=>{const L=setOf("discounts"),have=new Set((SS.discounts||[]).map(d=>d.id||d.name));
  side("Add Discounts",`${L.length?L.map((d,i)=>`<label class="jt-f" style="display:flex;flex-direction:row;gap:10px;align-items:flex-start;cursor:pointer;color:inherit;font-weight:400"><input type="checkbox" data-i="${i}" class="jt-dck" ${have.has(d.id)?"checked disabled":""} style="width:auto;margin-top:3px"><span style="margin:0"><b style="font-weight:500;color:#222">${e_(d.name)}</b><br>${e_(discDesc(d))}</span></label>`).join("")
     :'<p class="jt-note">No storage discounts are set up yet.</p>'}`,`<button class="jt-lnk" data-jt="sideclose">Cancel</button><button class="jt-btn" data-jt="stadddiscgo">Add</button>`)};
H.stadddiscgo=()=>{const L=setOf("discounts"),add=$$(".jt-dck").filter(c=>c.checked&&!c.disabled).map(c=>L[+c.dataset.i]);if(!add.length){closeSide();return}
  SS.discounts=[...(SS.discounts||[]),...add.map(d=>({id:d.id,name:d.name,amount:d.amount,discountAmountType:d.discountAmountType,discountAppliesTo:d.discountAppliesTo,storageDiscountType:d.storageDiscountType,occurrences:d.occurrences}))];closeSide();stChanged(true)};
H.stdeldisc=el=>{SS.discounts=SS.discounts.filter((_,i)=>i!==+el.dataset.i);stChanged(true)};

/* =====================================================================
   CLAIMS
   ===================================================================== */
const CF={life:"",status:"",sort:"date",dir:-1};
/* the list an admin edits in Settings, then any other status these claims have */
const statuses=()=>{if(window.crmList){const L=window.crmList("claims/statuses");return [...new Set([...L,...claimRows().map(r=>r.status).filter(Boolean)])]}const s=setOf("claim_statuses");return s.length?s.map(x=>x.name):["Not Started","Determination of Responsibility","Waiting for information","Offer Made","Negotiation","Awaiting Repairs","Submitted to Insurance","Disputed"]};
async function loadClaims(force){const o=P.opp;if(!force&&(J.claims&&J.claims.opp===o.id||J.clbusy===o.id))return;J.clbusy=o.id;
  try{const r=await restCall("crm_claims_api",{action:"list",p:{opp_id:o.id,job_no:String(o.quote_number||"")}},true);J.users=r.users||[];
    J.claims={opp:o.id,rows:(r.rows||[]).filter(c=>c.opp_id===o.id||String(c.job_no||"").split("-")[0]===String(o.quote_number))}}catch(e){console.warn(e);J.claims={opp:o.id,rows:[],err:String(e.message||e)}}
  if(J.clbusy===o.id)J.clbusy=null;
  if(["claims","files"].includes(ST.otab)&&P.opp.id===o.id)draw()}
function dOpen(rec,closed,fb){if(!rec)return fb;const t=(closed?new Date(closed):new Date())-new Date(rec);return isNaN(t)?fb:Math.max(0,Math.floor(t/864e5))}
function claimRows(){const crm=(J.claims&&J.claims.rows)||[],sm=(J.d&&J.d.claims)||[],out=[],seen=new Set();
  crm.forEach(c=>{const m=sm.find(x=>x.claimNumber===c.claim_no);seen.add(c.claim_no);const r=m&&m.row||{};
    out.push({id:c.id,src:"crm",no:c.claim_no,life:c.lifecycle||"New",status:c.status==="New"&&m?m.statusName:c.status,assigned:c.assigned_to||(m&&m.assignedToDisplayName)||"",received:c.opened_at||(m&&m.claimReceivedDate),
      days:c.days_open??dOpen(c.opened_at||(m&&m.claimReceivedDate),c.closed_at||(m&&m.closedAtUtc),m&&m.daysOpen),ack:!!(c.acknowledged_at||(m&&m.acknowledgedAtUtc)),amount:c.amount_requested??c.items_amount??r.claimAmount,settle:c.amount_paid??c.amount_offered??c.items_settled??r.settlementAmount,paid:Number(c.amount_paid)>0})});
  sm.forEach(m=>{if(seen.has(m.claimNumber))return;const r=m.row||{};out.push({id:m.id,src:"sm",no:m.claimNumber,life:m.lifeCycle||"New",status:m.statusName,assigned:m.assignedToDisplayName||"",received:m.claimReceivedDate,days:dOpen(m.claimReceivedDate,m.closedAtUtc,m.daysOpen),ack:!!m.acknowledgedAtUtc,amount:r.claimAmount,settle:r.settlementAmount})});
  return out}
/* Smart Moving greys the button when the Claim Form email is switched off in Settings */
const FORM_TPL="0dfb6bfa-f604-41bf-a7cb-5998fdfb6819";
const formBtn=l=>{const off=(SET.tpl_on||{})[FORM_TPL]===false;return `<button class="jt-btn o" data-jt="clform" ${off?'disabled title="The Claim Form email is switched off in Settings, Email and Text templates"':""}>${l}</button>`};
H.cltick=()=>window.svcNewTicketForJob(String(P.opp.quote_number));
function drawClaims(b){
  const o=P.opp;loadClaims();const all=claimRows(),loading=!J.claims||J.claims.opp!==o.id;
  let rows=all.filter(r=>(!CF.life||r.life===CF.life)&&(!CF.status||r.status===CF.status));
  const key={no:r=>r.no,status:r=>r.status||"",assigned:r=>r.assigned||"",date:r=>r.received||"",ack:r=>r.ack?1:0}[CF.sort]||(r=>r.received||"");
  rows.sort((a,c)=>{const x=key(a),y=key(c);return (x>y?1:x<y?-1:0)*CF.dir});
  const btns=`<div style="display:flex;justify-content:flex-end;gap:6px;margin:4px 0 12px">${window.svcNewTicketForJob?'<button class="jt-lnk" data-jt="cltick">New Ticket</button>':""}${formBtn("Send Claim Form")}<button class="jt-btn" data-jt="clnew">New Claim</button></div>`;
  if(!loading&&J.claims.err&&!all.length){b.innerHTML=`<div class="jt"><div class="jt-card"><div class="jt-empty"><div class="jt-none">The claims did not load: ${e_(J.claims.err)}</div><button class="jt-btn" data-jt="clagain">Try Again</button></div></div></div>`;return}
  if(!all.length){b.innerHTML=`<div class="jt">${loading?'<p class="mut">Loading claims…</p>':`<div class="jt-card"><div class="jt-empty"><div class="ico"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M22 10V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v4a2 2 0 0 1 0 4v4a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-4a2 2 0 0 1 0-4zm-9 7.500h-2v-2h2zm0-4.500h-2v-2h2zm0-4.500h-2v-2h2z"/></svg></div><div class="jt-none">No claims</div>
     <div style="display:flex;justify-content:center;gap:8px"><button class="jt-btn" data-jt="clnew">Create New Claim</button>${formBtn("Send Claim Form")}</div>${window.svcNewTicketForJob?'<div style="margin-top:10px"><button class="jt-lnk" data-jt="cltick">New Ticket</button></div>':""}</div></div>`}</div>`;return}
  const th=(k,l)=>k?`<th class="s" data-jt="clsort" data-k="${k}">${l} ${CF.sort===k?(CF.dir>0?"▲":"▼"):"⇅"}</th>`:`<th>${l}</th>`;
  b.innerHTML=`<div class="jt jt-cw">${btns}
   <div style="display:flex;gap:16px;margin-bottom:12px"><button class="jt-dd" data-jt="clflife" data-jtmenu>${e_(CF.life||"All Lifecycles")} ${sv("chev",12)}</button><button class="jt-dd" data-jt="clfstat" data-jtmenu>${e_(CF.status||"All Statuses")} ${sv("chev",12)}</button></div>
   <div class="jt-card" style="overflow-x:auto"><table class="jt-tbl"><thead><tr>${th("no","CLAIM NUMBER")}${th("","LIFECYCLE")}${th("status","STATUS")}${th("assigned","ASSIGNED TO")}${th("date","CLAIM RECEIVED DATE")}${th("","DAYS OPEN")}${th("ack","ACKNOWLEDGED")}${th("","CLAIM AMOUNT")}${th("","SETTLEMENT AMOUNT")}<th></th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td><a href="#" data-jt="clopen" data-id="${e_(r.id)}" data-src="${r.src}">${e_(r.no)}</a> <span style="color:#7b8794">${sv("ext",12)}</span></td><td><span class="jt-badge ${e_(r.life)}">${e_(r.life)}</span></td><td>${e_(r.status||"–")}</td><td>${e_(r.assigned||"–")}</td>
      <td>${e_(mdy(r.received))}</td><td>${r.days!=null?e_(r.days):"–"}</td><td>${r.ack?`<span style="color:var(--accent,#2e9e5b)">${sv("check",14)}</span>`:'<span style="color:#e94b35">✕</span>'}</td>
      <td>${r.amount!=null&&r.amount!==""&&Number(r.amount)!==0?m2(r.amount):"–"}</td><td>${r.settle!=null&&r.settle!==""&&Number(r.settle)!==0?m2(r.settle):"–"}</td>
      <td style="text-align:right"><button class="jt-x" style="color:#666" data-jt="clmenu" data-id="${e_(r.id)}" data-src="${r.src}" data-jtmenu aria-label="Claim menu">${sv("dots",15)}</button></td></tr>`).join("")||'<tr><td colspan="10" class="mut" style="text-align:center">No claims match these filters.</td></tr>'}</tbody></table></div>
   ${all.some(r=>r.src==="sm")?'<p class="jt-note">Claims marked from Smart Moving are read-only copies; claims created here open in Service.</p>':""}</div>`}
H.clagain=el=>{el.disabled=true;loadClaims(true)};
H.clsort=el=>{const k=el.dataset.k;if(CF.sort===k)CF.dir=-CF.dir;else{CF.sort=k;CF.dir=k==="date"?-1:1}draw()};
H.clflife=el=>openMenu(el,[["","All Lifecycles"],["Closed","Closed"],["New","New"],["Open","Open"]].map(([v,l])=>({label:l,cur:CF.life===v,go:()=>{CF.life=v;draw()}})));
H.clfstat=el=>openMenu(el,[["","All Statuses"],...statuses().map(s=>[s,s])].map(([v,l])=>({label:l,cur:CF.status===v,go:()=>{CF.status=v;draw()}})));
H.clopen=el=>{if(el.dataset.src==="crm"){ACT.clopen&&ACT.clopen({dataset:{id:el.dataset.id}})}else smClaimView(el.dataset.id)};
function smClaimView(id){const m=((J.d&&J.d.claims)||[]).find(x=>x.id===id);if(!m)return;const r=m.row||{};
  const f=(l,v)=>`<div class="jt-f"><span>${l}</span><div class="ro">${e_(v==null||v===""?"–":v)}</div></div>`;
  side("Claim "+m.claimNumber,f("Complaint Type",m.complaintTypeName)+f("Status",m.statusName)+f("Lifecycle",m.lifeCycle)+f("Claim Received Date",mdy(m.claimReceivedDate))+f("Agency",m.agency)+f("Assigned To",m.assignedToDisplayName)
    +f("Acknowledged",m.acknowledgedAtUtc?mdy(m.acknowledgedAtUtc):"No")+f("Days Open",dOpen(m.claimReceivedDate,m.closedAtUtc,m.daysOpen))+f("Claim Amount",r.claimAmount!=null?m2(r.claimAmount):"")+f("Settlement Amount",r.settlementAmount!=null?m2(r.settlementAmount):"")+f("Valuation",m.valuationType)+f("Deductible",m.deductible!=null?m2(m.deductible):"")
    +'<p class="jt-note">Copied from Smart Moving (read only).</p>',`<button class="jt-btn o" data-jt="sideclose">Close</button>`)}
H.clmenu=el=>{const id=el.dataset.id,ro="Smart Moving copy (read only). Open it from the claim number.";
  /* Smart Moving's row menu: Close and Delete */
  if(el.dataset.src!=="crm"){openMenu(el,[{label:"Close",icon:"xc",dis:ro},{label:"Delete",icon:"trash",danger:true,dis:ro}]);return}
  const r=claimRows().find(x=>x.id===id);const open=r&&r.life!=="Closed";
  openMenu(el,[{label:"Close",icon:"xc",go:open?()=>closeClaim(id):null,dis:open?"":"Already closed"},{label:"Delete",icon:"trash",danger:true,go:()=>window.crmClaimDelete&&window.crmClaimDelete(id,r&&r.no,()=>loadClaims(true)),dis:!(BOOT.me&&BOOT.me.role==="admin")?"Only an admin can delete a claim":r&&r.paid?"Money was paid on this claim, so it stays":""}])};
function closeClaim(id){jm(`<h3>Close this claim?</h3><p class="sml" style="margin:0">It moves to Closed. You can reopen it from Customer Service. Next you see the closing email, and you choose to send it or skip it.</p><div class="bt"><button class="jt-btn o" data-jt="jmclose">Cancel</button><button class="jt-btn" data-jt="clclosego" data-id="${e_(id)}">Close Claim</button></div>`)}
H.clclosego=async el=>{el.disabled=true;const id=el.dataset.id;closeJm();if(window.crmClaimClose)return window.crmClaimClose(id,()=>loadClaims(true));
  try{await restCall("crm_claims_api",{action:"save",p:{id,closed_at:today(),log:"Claim closed from the job page"}},true);toast("Claim closed");loadClaims(true)}catch(e){fail(e)}};
H.clnew=()=>{const o=P.opp;if(window.crmNewClaim)window.crmNewClaim({opp:o,onDone:()=>{if(P&&P.opp&&P.opp.id===o.id)loadClaims(true)}})};
/* Send Claim Form: the customer and the job's contacts with a tick box, one link, the Claim Form email of Settings to each person ticked. Goes out only on Send. */
let CFM=null;
const cfUrl=t=>location.origin+location.pathname.replace(/[^/]*$/,"")+"claim.html?t="+t;
async function cfLink(){if(CFM.url)return CFM.url;const r=await restCall("crm_claim_link_make",{p:{opp_id:CFM.o.id,job_no:String(CFM.o.quote_number),kind:"form",data:CFM.one?{contact:{name:CFM.one.name,phone:CFM.one.phone||"",email:CFM.one.email||""}}:{}}},true);return CFM.url=cfUrl(r.token)}
H.clform=async()=>{const o=P.opp,nm=o.customer_name||[o.first_name,o.last_name].filter(Boolean).join(" ")||"Customer",me=CFM={o,L:[{name:nm,email:o.email,phone:o.phone}]};
  const row=(c,i)=>`<label class="jt-cfr"><span>Send to ${e_(c.name)}${c.relation?` <small>${e_(c.relation)}</small>`:""}<br><small>${c.email?e_(c.email):"no email address"}</small></span><input type="checkbox" data-cf="${i}" ${i===0&&c.email?"checked":""} ${c.email?"":"disabled"}></label>`;
  jm(`<h3>Send Claim Form</h3><p class="sml" style="margin:0 0 6px">Send a claim submission form to:</p><div class="sml" style="font-weight:600;margin-bottom:4px">Opportunity Contacts:</div><div id="jt_cfl">${row(me.L[0],0)}</div>
   <details class="sml" id="jt_cfm" style="margin-top:10px"><summary>See or change the email</summary><div class="jt-f" style="margin-top:8px"><span>Subject</span><input id="jt_cfs" value=""></div><div class="jt-f"><span>Message</span><textarea id="jt_cfb" style="min-height:150px;width:100%"></textarea></div></details>
   <div id="jt_cflink"><button class="jt-lnk" data-jt="cflink" style="margin-top:8px">Copy the link instead</button></div>
   <div class="bt"><button class="jt-btn o" data-jt="jmclose">Cancel</button><button class="jt-btn" data-jt="clformgo" id="jt_cfgo" disabled>Send</button></div>`);
  const M=window.crmClaimMail;
  const [k,t]=await Promise.all([restCall("crm_client",{action:"contacts",p:{opp:o.id}},true).catch(()=>null),M?M.tpl("form").catch(()=>null):null]);if(CFM!==me||!$("#jt_cfl"))return;
  ((k&&k.contacts)||[]).forEach(c=>{if(c&&c.name&&!me.L.some(x=>x.name===c.name&&(x.email||"")===(c.email||"")))me.L.push(c)});
  const ck=$('[data-cf="0"]'),was=ck?ck.checked:true;$("#jt_cfl").innerHTML=me.L.map(row).join("");if($('[data-cf="0"]')&&!was)$('[data-cf="0"]').checked=false;
  if(t){$("#jt_cfs").value=t.subject;$("#jt_cfb").value=t.text;$("#jt_cfgo").disabled=false}else toast("The Claim Form email could not be loaded. You can still copy the link.",true)};
H.clformgo=async el=>{const me=CFM,M=window.crmClaimMail,L=$$("[data-cf]").filter(x=>x.checked&&!x.disabled).map(x=>me.L[+x.dataset.cf]).filter(c=>!me.sent||!me.sent.includes(c));if(!L.length)return toast("Tick at least one contact with an email address",true);
  const sub=$("#jt_cfs").value.trim(),txt=$("#jt_cfb").value.trim();if(!sub||!txt)return toast("The email needs a subject and a message",true);if(!/@FileAClaimUrl/.test(txt)&&!(me.url&&txt.includes(me.url)))return toast("Keep @FileAClaimUrl in the message, that is the link",true);
  el.disabled=true;me.sent=me.sent||[];if(!me.url&&L.length===1&&L[0]!==me.L[0])me.one=L[0];
  try{const url=await cfLink();for(const c of L){const V=Object.assign(M.company(),{FileAClaimUrl:url,FirstName:String(c.name||"").split(/\s+/)[0]||"there",FullName:c.name||""});
      await api("mail_send",{opp_id:me.o.id,mail_to:c.email,subject:M.fill(sub,V),body:M.fill(txt,V)});me.sent.push(c)}
    closeJm();toast("Claim form sent to "+me.sent.map(c=>c.name).join(", "))}catch(e){el.disabled=false;if(me.sent.length)toast("Sent to "+me.sent.map(c=>c.name).join(", ")+". Press Send again for the rest.",true);fail(e)}};
H.cflink=async el=>{el.disabled=true;try{const url=await cfLink();$("#jt_cflink").innerHTML=`<div class="jt-f" style="margin:12px 0 0"><span>Claim form link</span><div class="grp"><input readonly value="${e_(url)}" onclick="this.select()"><em style="cursor:pointer" data-jt="clcopy" data-u="${e_(url)}">Copy</em></div></div>`;try{await navigator.clipboard.writeText(url);toast("Link copied")}catch(_){}}catch(e){el.disabled=false;fail(e)}};
H.clcopy=async el=>{try{await navigator.clipboard.writeText(el.dataset.u);toast("Link copied")}catch(_){toast("Select the link and copy it",true)}};

window.JOBTABS={load,draw,J};
})();
