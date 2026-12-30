/* Moving CRM — Leads lists, Customer Profiles list and global search, laid out like Smart Moving.
   Owned by the "Leads list/search" thread (branch claude/project-thread-yodpak). Loaded last.
   Sales > New Leads (All / Hot) and Sales > My Leads (Active, Inventory Submitted, Accepted, Booked, Messages,
   Closed, Move Date TBD, Unassigned), Customers > Customer Profiles (Opportunities, Active Storage, All), and the
   search overlay behind the magnifier in the top bar (Moving / Storage, Search type menu, 3 result groups).
   Data: RPC crm_leads (CRM leads joined to a read-only copy of Smart Moving's lists, sm_opp_list / sm_cust_list).
   Bulk Assign / Change Status write through crm_sales 'bulk' (CRM only). Nothing here texts or emails anyone. */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined"){console.warn("leads.js: main CRM script not found");return}

/* ---------- helpers ---------- */
// Retries a busy database twice, then remembers each answer for this browser tab so a screen opens at once
// from the last answer and updates when the new one arrives.
const SLOW=/timeout|canceling statement|Failed to fetch|NetworkError|\(50[234]\)/i;
async function lrpc(action,p){setBusy(1);try{for(let a=0;;a++){try{return await restCall("crm_leads",{action,p:p||{}},true)}
  catch(e){if(a<2&&SLOW.test(String(e&&e.message)))await new Promise(z=>setTimeout(z,700*(a+1)));else throw e}}}finally{setBusy(-1)}}
const LC=new Map(),lcKey=(a,p)=>a+"|"+JSON.stringify(p||{});
try{JSON.parse(sessionStorage.getItem("ll_cache")||"[]").forEach(([k,v])=>LC.set(k,v))}catch(_){}
function lcSave(){try{sessionStorage.setItem("ll_cache",JSON.stringify([...LC].slice(-40)))}catch(_){}}
function lcClear(){LC.clear();try{sessionStorage.removeItem("ll_cache")}catch(_){}}
window.leadsCacheClear=lcClear;
async function cached(action,p,onFresh){const k=lcKey(action,p),hit=LC.get(k);
  const fresh=lrpc(action,p).then(d=>{LC.delete(k);LC.set(k,d);lcSave();return d});
  if(hit){fresh.then(d=>{if(JSON.stringify(d)!==JSON.stringify(hit))onFresh(d)}).catch(e=>console.warn("leads.js: refresh failed",e));return hit}
  return fresh}
async function srpc(action,p){setBusy(1);try{return await restCall("crm_sales",{action,p:p||{}},true)}finally{setBusy(-1)}}
const E=s=>esc(s==null?"":String(s));
const STL={NewLead:"New Lead",LeadInProgress:"Lead in Progress",Opportunity:"Opportunity",Booked:"Booked",Completed:"Completed",Closed:"Closed",Cancelled:"Cancelled",Lost:"Lost",BadLead:"Bad Lead"};
const STC={NewLead:"#306eba",LeadInProgress:"#e37f46",Opportunity:"#65c87a",Booked:"#65c87a",Completed:"#65c87a",Closed:"#212121",Cancelled:"light",Lost:"#212121",BadLead:"#212121",Hot:"#e94b35",Storage:"#306eba",NotBooked:"#e37f46"};
const badge=(code,label)=>{const c=STC[code];if(!label&&code==="LeadInProgress")label="Lead In Progress"; /* the label has a capital I, the filter does not (SmartMoving) */
  return c&&c!=="light"?`<span class="ll-b" style="background:${c}">${E(label||STL[code]||code||"")}</span>`:`<span class="ll-b lt">${E(label||STL[code]||code||"")}</span>`};
const fmtD=d=>{if(!d)return"";const m=String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${+m[2]}/${+m[3]}/${m[1]}`:""};
const fmtD2=t=>{if(!t)return"";const d=new Date(t);if(isNaN(d))return"";return `${d.getMonth()+1}/${d.getDate()}/${String(d.getFullYear()).slice(2)}`};
const fmtD3=d=>{if(!d)return"";const m=String(d).match(/^(\d{4})-(\d{2})-(\d{2})/);return m?`${m[2]}/${m[3]}/${m[1]}`:""};
const money2=n=>{const v=Number(n||0);return (v<0?"-":"")+"$"+Math.abs(v).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2})};
const ago=t=>{if(!t)return"";const s=(Date.now()-new Date(t).getTime())/1000;if(!(s>=0))return"";
  const u=(n,w)=>`${n} ${w}${n===1?"":"s"}`;if(s<3600)return u(Math.max(1,Math.round(s/60)),"minute");if(s<86400)return u(Math.round(s/3600),"hour");
  const d=Math.round(s/86400);if(d<30)return u(d,"day");if(d<365)return u(Math.round(d/30),"month");return u(Math.round(d/365),"year")};
const fphone=p=>{const d=String(p||"").replace(/\D/g,"").slice(-10);return d.length===10?`(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`:E(p)};
const addr=r=>{const a=[r.o_city,r.o_zip].filter(Boolean).join(" "),b=[r.d_city,r.d_zip].filter(Boolean).join(" ");return E(a)+(b?'<svg class="ll-ar" viewBox="0 0 448 512" width="10" height="10" aria-hidden="true"><path fill="currentColor" d="M190.5 66.9l22.2-22.2c9.4-9.4 24.6-9.4 33.9 0L441 239c9.4 9.4 9.4 24.6 0 33.9L246.6 467.3c-9.4 9.4-24.6 9.4-33.9 0l-22.2-22.2c-9.5-9.5-9.3-25 .4-34.3L311.4 296H24c-13.3 0-24-10.7-24-24v-32c0-13.3 10.7-24 24-24h287.4L190.9 101.2c-9.8-9.3-10-24.8-.4-34.3z"/></svg>'+E(b):"")};
const IC={ext:'<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
  txt:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/></svg>',
  mail:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18v12H3zM3 7l9 6 9-6"/></svg>',
  srch:'<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 21l-4.3-4.3M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14z"/></svg>',
  people:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/></svg>',
  retweet:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  share:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
  srt:'<svg viewBox="0 0 320 512" width="7" height="11" aria-hidden="true"><path fill="currentColor" d="M41 288h238c21 0 32 26 17 41L177 448c-9 9-25 9-34 0L24 329c-15-15-4-41 17-41zm255-105L177 64c-9-9-25-9-34 0L24 183c-15 15-4 41 17 41h238c21 0 32-26 17-41z"/></svg>',
  su:'<svg viewBox="0 0 320 512" width="7" height="11" aria-hidden="true"><path fill="currentColor" d="M279 224H41c-21 0-32-26-17-41L143 64c9-9 25-9 34 0l119 119c15 15 4 41-17 41z"/></svg>',
  sd:'<svg viewBox="0 0 320 512" width="7" height="11" aria-hidden="true"><path fill="currentColor" d="M41 288h238c21 0 32 26 17 41L177 448c-9 9-25 9-34 0L24 329c-15-15-4-41 17-41z"/></svg>',
  user:'<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21a8 8 0 0 0-16 0M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z"/></svg>'};

/* ---------- styles ---------- */
const css=document.createElement("style");
css.textContent=`
/* Laid out with Smart Moving's own sizes and colors (measured from its My Leads page, Dec 2026) */
.ll-ttl{font-size:32px;font-weight:300;line-height:42px;letter-spacing:0}
.ll-tot{font-size:10px;font-weight:600;letter-spacing:.04em;color:var(--text);margin-left:10px;vertical-align:middle;text-transform:uppercase}
.ll-wrap{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:10px;min-height:420px;padding-top:6px;border:0;background:none}
.ll-side{padding:42px 0 0;border:0} .ll-svh{font-size:12px;color:var(--muted);padding:14px 10px 4px} #view .ll-side .ll-svb{color:var(--link);font-size:14px}
.ll-side button{display:block;width:100%;text-align:left;border:0;background:none;padding:5px 10px;font-size:16px;line-height:24px;color:var(--muted);cursor:pointer;border-radius:3px;white-space:nowrap}
.ll-side button:hover{color:var(--text)} .ll-side button.on{color:var(--text);font-weight:600;background:var(--panel2)}
.ll-main{min-width:0}
.ll-bar{display:flex;align-items:center;flex-wrap:wrap;gap:4px 16px;padding:4px 0 12px;min-height:56px}
.ll-dd{border:0;background:none;color:#306eba;font-size:16px;line-height:24px;cursor:pointer;padding:0;display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.ll-dd:hover{text-decoration:underline} .ll-dd i{font-style:normal;display:inline-flex}
.ll-sb{margin-left:auto;position:relative} .ll-sb input{width:240px;height:44px;padding:8px 34px 8px 12px;border:1px solid var(--line);border-radius:4px;font-size:16px;background:var(--panel)}
.ll-sb span{position:absolute;right:11px;top:50%;transform:translateY(-50%);color:var(--muted);display:flex}
.ll-menu{position:absolute;z-index:80;background:var(--panel);border:0;border-radius:4.8px;box-shadow:0 2px 2px rgba(0,0,0,.2),0 0 2px rgba(0,0,0,.15);min-width:150px;max-height:330px;overflow:auto;padding:4px 0;margin-top:8px}
.ll-menu button{display:block;width:100%;text-align:left;border:0;background:none;padding:6px 12px;font-size:14px;line-height:21px;color:var(--text);cursor:pointer;white-space:nowrap}
.ll-menu button:hover{background:var(--panel2)} .ll-menu button.on{font-weight:600}
.ll-tw{overflow-x:auto;border:1px solid var(--line);background:var(--panel)}
@media(min-width:801px){#view .ll-tw{max-height:max(320px,calc(100vh - 300px));overflow:auto}#view .ll-tw thead th{position:sticky;top:0;z-index:2;background:var(--panel)}#view .ll-tw .ck{position:sticky;left:0;z-index:1;background:var(--panel)}#view .ll-tw thead .ck{z-index:3}}
@media(min-width:801px){#view .ll-cust{max-height:max(300px,calc(100vh - 350px));overflow:auto}#view .ll-cust thead th{position:sticky;top:0;z-index:2}#view .ll-cust .ll-t{table-layout:fixed}#view .ll-cust .ll-t .ck{width:auto}#view .ll-cust .ll-t td{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}}
table.ll-t{width:100%;border-collapse:collapse;font-size:14px;line-height:21px}
.ll-t th{font-size:12px;font-weight:500;line-height:18px;text-transform:uppercase;color:var(--text);text-align:left;padding:12px 12px 12px 14px;white-space:nowrap;border-bottom:1.5px solid var(--line);background:var(--panel2)}
.ll-t th.s{cursor:pointer} .ll-t th.s i{font-style:normal;opacity:.7;margin-left:4px;font-size:10px}
.ll-t td{padding:14px;border-bottom:1.5px solid var(--line);white-space:nowrap;vertical-align:middle;color:var(--text)}
.ll-t tbody tr:last-child td{border-bottom:0} .ll-t tr:hover td{background:var(--panel2)} .ll-t td.w{white-space:normal;min-width:180px}
.ll-t .ck{width:30px;text-align:center;padding-right:4px} .ll-t input[type=checkbox]{width:16px;height:16px;margin:0;cursor:pointer;accent-color:#306eba}
.ll-t a{color:#306eba;cursor:pointer} .ll-t a.nm{color:var(--text)} .ll-t a.q{display:inline-flex;align-items:center;gap:5px} .ll-ar{margin:0 6px;vertical-align:-1px}
.ll-b{display:inline-block;color:#fff;font-size:14px;font-weight:400;line-height:14px;padding:5px 8px;border-radius:4px;white-space:nowrap}
.ll-b.lt{background:var(--panel2);color:var(--text)}
.ll-up{color:#65c87a} .ll-dn{color:#e94b35} .ll-lo{color:#c77700} .ll-un{color:#306eba} .ll-mu{color:var(--text)}
.ll-bulk th{background:var(--panel2)!important;color:var(--text)!important;padding:12px 12px 12px 14px}
.ll-bulk .bb{display:flex;align-items:center;gap:0} .ll-bulk .bb b{font-size:12px;font-weight:500;text-transform:uppercase}
.ll-bulk .bb button{border:0;background:none;color:var(--text);font-size:12px;font-weight:500;padding:0;margin-left:24px;cursor:pointer;text-transform:uppercase;display:inline-flex;align-items:center;gap:8px}
.ll-bulk .bb button:hover:not(:disabled){color:#306eba} .ll-bulk .bb button:disabled{opacity:.45;cursor:not-allowed}
.ll-empty{padding:14px 9px;color:var(--text);font-size:14px}
.ll-pg{display:flex;justify-content:flex-start;gap:0;padding:12px 0}
.ll-pg button{border:1px solid var(--line);background:var(--panel);color:#306eba;font-size:14px;line-height:21px;padding:4px 10px;cursor:pointer;margin-left:-1px}
.ll-pg button:first-child{border-radius:4px 0 0 4px} .ll-pg button:last-child{border-radius:0 4px 4px 0}
.ll-pg button.on{background:#306eba;color:#fff;border-color:#306eba} html:not([data-ui="dark"]) #view .ll-pg button.on{background:#306eba;border-color:#306eba} .ll-pg button:disabled{color:var(--muted);cursor:default}
.ll-dlg h2{font-size:24px;font-weight:600;margin:0 0 14px} .ll-dlg p{margin:0 0 12px;font-size:16px}
.ll-dlg select{width:100%;height:47px;padding:8px 12px;border:1px solid var(--line);border-radius:4px;font-size:16px}
.ll-dlg .ft{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:20px}
.ll-dlg .ft a{color:#306eba;cursor:pointer;font-size:16px;padding:9px 10px} .ll-dlg .ft button{background:#306eba;color:#fff;border:0;border-radius:3px;padding:9px 10px;font-size:16px;cursor:pointer}
.ll-dlg .ft button:disabled{opacity:.5;cursor:default}
/* search overlay */
.gs-bg{position:fixed;inset:0;background:rgba(0,0,0,.25);z-index:95}
.gs{position:fixed;left:50%;top:12px;transform:translateX(-50%);width:min(860px,96vw);max-height:calc(100vh - 24px);display:flex;flex-direction:column;background:var(--panel);border-radius:4px;box-shadow:0 10px 30px rgba(0,0,0,.3);z-index:96}
.gs-top{display:flex;align-items:center;gap:0;border-bottom:1px solid var(--line);position:relative}
.gs-tabs{display:flex} .gs-tabs button{border:0;background:none;padding:14px 16px;font-size:13.5px;color:var(--muted);cursor:pointer;border-bottom:2px solid transparent}
.gs-tabs button.on{color:#2d6cc0;border-bottom-color:#2d6cc0;font-weight:600}
.gs-type{border:0;border-left:1px solid var(--line);background:none;color:var(--text);font-size:13.5px;padding:14px 14px;cursor:pointer;white-space:nowrap}
.gs-in{flex:1;border:0!important;box-shadow:none!important;outline:none!important;font-size:15px;padding:14px 10px;background:none}
.gs-x{border:0;background:none;font-size:20px;color:var(--muted);cursor:pointer;padding:8px 16px}
.gs-body{overflow:auto;padding:4px 0 10px}
.gs-sec{font-size:11px;font-weight:700;letter-spacing:.06em;color:var(--muted);padding:14px 18px 6px}
.gs-row{display:grid;grid-template-columns:minmax(150px,1.3fr) minmax(0,1fr) 130px minmax(0,1fr);gap:10px;align-items:center;padding:9px 18px;border-top:1px solid var(--line);font-size:13px;cursor:pointer}
.gs-row:hover{background:var(--panel2)}
.gs-row>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gs-row>span.ll-mu{white-space:normal} .gs-row a{color:#2d6cc0;display:inline-flex;align-items:center;gap:4px}
.gs-row.r{grid-template-columns:minmax(120px,1.4fr) 110px 80px 125px 90px}.gs-row.on{background:var(--panel2);box-shadow:inset 3px 0 0 #2d6cc0}
.gs-row.j{grid-template-columns:minmax(150px,1.2fr) 110px 90px minmax(0,1.3fr) 125px 90px 90px}
.gs-mu{color:var(--muted);font-size:13px;padding:10px 18px}
.gs .ll-menu{top:48px}
@media(max-width:800px){.ll-wrap{grid-template-columns:1fr}.ll-side{display:flex;overflow-x:auto;border-right:0;border-bottom:1px solid var(--line);padding:0}.ll-side button{width:auto;white-space:nowrap;border-left:0;border-bottom:3px solid transparent}.ll-side button.on{border-bottom-color:#306eba}.gs-row,.gs-row.j,.gs-row.r{grid-template-columns:1fr 1fr}.ll-sb{margin-left:0}}
`;
document.head.appendChild(css);

/* ---------- state ---------- */
const LS={new:{view:"all",src:"",q:"",sort:"age",dir:"desc",page:1},
          my:{view:"active",user:null,opp:"",lead:"",src:"",br:"",q:"",job:"",sort:"default",dir:"asc",page:1},
          sel:new Set(),refs:null,rows:[],total:0};
const CS={view:"opportunities",status:"",user:"",q:"",sort:"",dir:"asc",page:1,sel:new Set(),rows:[],total:0};
async function refs(){if(!LS.refs){LS.refs=await cached("refs",{},d=>{LS.refs=d;if(!Array.isArray(d.users))d.users=[]});if(!Array.isArray(LS.refs.users))LS.refs.users=[]}return LS.refs}

/* ---------- saved views (Dec 26, 2026), like Close smart views and HubSpot saved filters: a list with its filters, search and sort under a name.
   Kept in this browser for the signed-in person. */
const SVK="crm_lead_views",SVF=["view","user","opp","lead","job","src","br","q","sort","dir"],svWho=()=>((BOOT||{}).me||{}).email||"";
const svAll=()=>{try{const a=JSON.parse(localStorage.getItem(SVK)||"[]");return Array.isArray(a)?a:[]}catch(_){return[]}},svPut=a=>{try{localStorage.setItem(SVK,JSON.stringify(a.slice(0,60)));return true}catch(_){return false}};
const svPick=s=>{const o={};SVF.forEach(k=>{if(k in s)o[k]=s[k]==null?"":s[k]});return o},svSame=(a,b)=>SVF.every(k=>String(a[k]||"")===String(b[k]||""));
const svMine=tab=>svAll().filter(x=>x.who===svWho()&&x.tab===tab);
function savedHtml(tab,s){const L=svMine(tab),cur=svPick(s),hit=L.some(x=>svSame(x.s,cur)),set=["opp","lead","job","src","br","q"].some(k=>s[k])||(tab==="my"&&s.user!==null&&s.user!==((LS.refs||{}).me||"")&&(LS.refs||{}).users&&LS.refs.users.includes(LS.refs.me));
  return (L.length?'<div class="ll-svh">Saved</div>':"")+L.map(x=>`<button class="${svSame(x.s,cur)?"on":""}" data-act="llsaved" data-id="${E(x.id)}">${E(x.n)}</button>`).join("")+(hit?'<button class="ll-svb" data-act="llsvdel">Delete this view</button>':set||s.sort!==(tab==="my"?"default":"age")?'<button class="ll-svb" data-act="llsave">Save this view</button>':"")}

/* ---------- dropdown menus (link style, like Smart Moving) ---------- */
let MENU=null;
function closeMenu(back){if(MENU){const b=MENU._btn,had=MENU.contains(document.activeElement);MENU.remove();MENU=null;if(back&&had&&b.isConnected)b.focus()}}
function openMenu(btn,items,cur,onpick){const again=MENU&&MENU._btn===btn;closeMenu();if(again)return;const r=btn.getBoundingClientRect();const m=document.createElement("div");m.className="ll-menu";
  m.innerHTML=items.map((it,i)=>`<button data-i="${i}" class="${String(it[0])===String(cur)?"on":""}">${E(it[1])}</button>`).join("");
  const host=btn.closest(".gs")||document.body;host.appendChild(m);
  if(host===document.body){m.style.left=(r.left+window.scrollX)+"px";m.style.top=(r.bottom+window.scrollY+2)+"px"}
  else{const h=host.getBoundingClientRect();m.style.left=(r.left-h.left)+"px";m.style.top=(r.bottom-h.top+2)+"px"}
  m.addEventListener("mousedown",e=>{e.preventDefault();const b=e.target.closest("[data-i]");if(!b)return;const it=items[+b.dataset.i];closeMenu();onpick(it[0])});
  /* keyboard: Enter on the filter opens it, arrows move, Enter picks, Escape goes back to the filter */
  m.addEventListener("click",e=>{if(e.detail)return;const b=e.target.closest("[data-i]");if(!b)return;const k=btn.dataset.k;closeMenu();if(k&&btn.classList.contains("ll-dd"))FOC=`#view .ll-dd[data-k="${k}"]`;onpick(items[+b.dataset.i][0])});
  m.addEventListener("keydown",e=>{const B=[...m.children],i=B.indexOf(document.activeElement),n={ArrowDown:Math.min(i+1,B.length-1),ArrowUp:Math.max(i-1,0),Home:0,End:B.length-1}[e.key];if(n!==undefined){e.preventDefault();B[n].focus()}else if(e.key==="Tab")closeMenu(true)});
  if(host===document.body){const w=m.offsetWidth,vw=document.documentElement.clientWidth,h=m.offsetHeight;if(r.left+w>vw-8)m.style.left=Math.max(8,vw-w-8)+window.scrollX+"px";
    if(r.bottom+h+12>innerHeight&&r.top-h-12>0)m.style.top=(r.top+window.scrollY-h-12)+"px"}
  m._btn=btn;MENU=m;const on=m.querySelector(".on");if(on)on.scrollIntoView({block:"nearest"});if(document.activeElement===btn&&KEYB)(on||m.firstChild).focus({preventScroll:true})}
/* was the last thing pressed a key or the mouse */
let KEYB=false,FOC=null;document.addEventListener("keydown",()=>{KEYB=true},true);document.addEventListener("mousedown",()=>{KEYB=false},true);
document.addEventListener("scroll",e=>{if(MENU&&MENU._btn.closest(".ll-tw")&&!MENU.contains(e.target))closeMenu()},true);
window.crmMenu=openMenu;window.crmPages=(...a)=>pages(...a);window.crmBarIcon=k=>IC[k];
/* draws a list again without losing the place: the scroll of the table (same list), the focus, and what is being typed in the search box */
window.crmKeep=(same,draw)=>{const v=$("#view"),t=v.querySelector(".ll-tw"),y=same&&t?[t.scrollTop,t.scrollLeft]:null,a=document.activeElement,mine=a&&a!==v&&v.contains(a);let q=mine?a.tagName.toLowerCase()+[...a.attributes].filter(x=>x.name.startsWith("data-")&&x.name!=="data-on").map(x=>`[${x.name}="${CSS.escape(x.value)}"]`).join(""):"";
  const typ=mine&&a.matches(".ll-sb input")?[a.value,a.selectionStart]:null;if(FOC){q=FOC;FOC=null}else if(q&&!q.includes("["))q="";draw();
  const n=v.querySelector(".ll-tw");if(y&&n){n.scrollTop=y[0];n.scrollLeft=y[1]}
  if(q){const f=v.querySelector(q);if(f){f.focus({preventScroll:true});if(typ){f.value=typ[0];try{f.setSelectionRange(typ[1],typ[1])}catch(_){}}}}};
document.addEventListener("mousedown",e=>{if(MENU&&!MENU.contains(e.target)&&!e.target.closest(".ll-dd,.gs-type,.fu-k"))closeMenu()});
/* the x inside a search box empties the list search too */
document.addEventListener("search",e=>{const t=e.target,k=t&&t.dataset&&t.dataset.enter;if((k==="llq"&&t.value.trim()!==LS[LS.tab].q)||(k==="lcq"&&t.value.trim()!==CS.q))ACT[k](t)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"){closeMenu(true);closeSearch()}});
const TYPL={Moving:"Moving",MovingAndPacking:"Moving and Packing",Packing:"Packing",LoadOnly:"Load Only",UnloadOnly:"Unload Only",LaborOnly:"Labor Only",JunkRemoval:"Junk Removal",Commercial:"Commercial",InnerHouse:"Inner House",StorageInBound:"Storage in Bound",StorageOutBound:"Storage Out Bound",Storage:"Storage"};
const typL=t=>{if(t==null||t===""||t==="0"||t===0)return "--";return TYPL[t]||String(t).replace(/([a-z])([A-Z])/g,"$1 $2")};
const JOB_ST=[["Booked","Booked"],["Scheduled","Scheduled"],["Confirmed","Confirmed"],["InProgress","In Progress"]];
const stBadge=r=>{if(r.hot)return badge("Hot","Hot");if(r.st!=="Booked"||!r.job_st)return badge(r.st);const j=JOB_ST.find(x=>x[0]===r.job_st);return badge("Booked",j?j[1]:"Booked")};
const VIEW_DD={active:["user","opp","lead","src","br"],closed:["user","opp","lead","src","br"],inv:["user","lead","job","src","br"],acc:["user","lead","job","src","br"],booked:["user","lead","job","src","br"],msgs:["user","lead"],tbd:["user","lead","src","br"],unassigned:["opp","lead","src","br"]};
const dd=(id,label)=>`<button class="ll-dd" data-act="lldd" data-k="${id}">${E(label)} <i><svg viewBox="0 0 448 512" width="8" height="8" aria-hidden="true"><path fill="currentColor" d="M207 381.5L12.7 187.1c-9.4-9.4-9.4-24.6 0-33.9l22.7-22.7c9.4-9.4 24.5-9.4 33.9 0L224 284.5l154.7-154c9.4-9.3 24.5-9.3 33.9 0l22.7 22.7c9.4 9.4 9.4 24.6 0 33.9L241 381.5c-9.4 9.4-24.6 9.4-34 0z"/></svg></i></button>`;

/* ---------- Sales: New Leads + My Leads ---------- */
const SALES_TABS=[["dashboard","Dashboard"],["new","New Leads"],["my","My Leads"],["followups","Follow-ups"],["goals","Sales Goals"]];
const MY_VIEWS=[["active","Active"],["inv","Inventory Submitted"],["acc","Accepted"],["booked","Booked"],["msgs","Messages"],["closed","Closed"],["tbd","Move Date TBD"],["unassigned","Unassigned"]];
const NEW_VIEWS=[["all","All"],["hot","Hot"]];
const OPP_BY_VIEW={active:["NewLead","LeadInProgress","Opportunity"],booked:["Booked"],closed:["Completed","Closed","Cancelled","Lost","BadLead"],unassigned:["NewLead","LeadInProgress","Opportunity","Booked","Completed"]};
const ALL_ST=["NewLead","LeadInProgress","Opportunity","Booked","Completed","Closed","Cancelled","Lost","BadLead"];
const MY_COLS=[["quote","#"],["opp_status","Opp Status"],["lead_status","Lead Status"],["name","Name"],["type","Type"],[null,"Move Size"],["service_date","Service Date"],["est_rev","Est. Revenue"],["est_profit","Est. Profit"],[null,"Address"],[null,"Messages"],["created","Create Date"],["last_contact","Last Contact"],["source","Source"],["branch","Branch"],["opp_type","Opportunity Type"],["assigned","Assigned To"]];
const NEW_COLS=[[null,"Opp Status"],["type","Type"],["service_date","Service Date"],["name","Name"],["branch","Branch"],["opp_type","Opportunity Type"],[null,"Address"],[null,"Move Size"],["source","Source"],["age","Age"]];

const origSales=VIEWS.sales;
VIEWS.sales=async()=>{
  if(MODE!=="rest")return origSales();
  const tab=ST.sales.tab;
  if(tab!=="new"&&tab!=="my")return origSales();
  /* an answer that comes late never draws over the page or the tab opened after it */
  const s=LS[tab],my=LS.run=(LS.run||0)+1,here=()=>($("#view")||{}).dataset.cur==="sales"&&ST.sales.tab===tab,alive=()=>my===LS.run&&here();
  try{
  await reboot();
  const R=await refs();if(!alive())return;
  if(tab==="my"&&s.user===null)s.user=(R.users||[]).includes(R.me)?R.me:"";
  const p=tab==="my"?{view:s.view,user:s.user,opp_status:s.opp,lead_status:s.lead,job_status:s.job,source:s.src,branch:s.br,q:s.q,sort:s.sort,dir:s.dir,page:s.page,size:50}
                    :{view:s.view==="hot"?"hot":"new",source:s.src,q:s.q,sort:s.sort,dir:s.dir,page:s.page,size:50};
  const key=lcKey("list",p);LS.cur=key;LS.more=n=>lrpc("list",{...p,page:n}); /* listcols.js: the other pages of this list */
  const use=d=>{LS.rows=d.rows||[];LS.total=d.total||0;LS.tab=tab;
    const ids=new Set(LS.rows.map(r=>r.id));[...LS.sel].forEach(x=>{if(!ids.has(x))LS.sel.delete(x)});LS.err=null;LS.wait=false;const same=LS.drawn===key;LS.drawn=key;crmKeep(same,drawLeads)};
  if(!LC.has(key))waiting(tab,s);
  const d=await cached("list",p,d=>{if(LS.cur===key&&here())use(d)});if(alive())use(d);
  }catch(e){if(!alive())return;console.error(e);LS.tab=tab;LS.rows=[];LS.total=0;LS.wait=false;LS.drawn=null;LS.err=friendly(e);drawLeads()}
};
/* until the answer is here: another tab shows its own frame, the same tab marks the picked list and fades the old rows */
function waiting(tab,s){const v=$("#view");if(LS.tab===tab&&!LS.err&&v.querySelector(".ll-main .ll-t")&&v.querySelector(`.subtabs .on[data-t="${tab}"]`)){v.querySelectorAll('.ll-side [data-act="llview"]').forEach(b=>b.classList.toggle("on",b.dataset.v===s.view));v.querySelector(".ll-tw").classList.add("ll-old");return}
  LS.tab=tab;LS.rows=[];LS.total=null;LS.err=null;LS.wait=true;LS.drawn=null;drawLeads()}
function drawLeads(){
  const tab=LS.tab,s=LS[tab],R=LS.refs||{};
  const head=ph("Sales",`<span class="ll-ttl">${tab==="my"?"My Leads":"New Leads"}</span><span class="ll-tot">${LS.err||LS.wait?"":(LS.total||0).toLocaleString()+" TOTAL"}</span>`)+subtabs("stab",tab,SALES_TABS);
  const views=tab==="my"?MY_VIEWS:NEW_VIEWS;
  const side=`<div class="ll-side">${views.map(v=>`<button class="${v[0]===s.view?"on":""}" data-act="llview" data-v="${v[0]}">${v[1]}</button>`).join("")}${savedHtml(tab,s)}</div>`;
  let bar="";
  if(tab==="my"){
    const oppList=OPP_BY_VIEW[s.view]||ALL_ST;
    const lab={user:s.user||"Any User",opp:s.opp&&oppList.includes(s.opp)?STL[s.opp]:"Any Opp Status",lead:s.lead||"Any Lead Status",job:(JOB_ST.find(x=>x[0]===s.job)||[0,"Any Job Status"])[1],src:s.src||"Any Source",br:s.br||"Any Branch"};
    bar+=(VIEW_DD[s.view]||VIEW_DD.active).map(k=>dd(k,lab[k])).join("");
  } else bar+=dd("src",s.src||"Any Source");
  bar+=`<div class="ll-sb"><input type="search" placeholder="Search leads..." value="${E(s.q)}" data-enter="llq" aria-label="Search leads"><span>${IC.srch}</span></div>`;
  const cols=tab==="my"?MY_COLS:NEW_COLS;
  const allOn=LS.rows.length&&LS.rows.every(r=>LS.sel.has(r.id));
  const ck=`<th class="ck"><input type="checkbox" data-chg="llall" ${allOn?"checked":""} aria-label="Select all"></th>`;
  const thead=LS.sel.size?`<tr class="ll-bulk">${ck}<th colspan="${cols.length}"><div class="bb"><b>${LS.sel.size} SELECTED</b><button data-act="llbulk" data-k="assign">${IC.people}Assign to User</button>${(()=>{const shut=LS.rows.some(r=>LS.sel.has(r.id)&&["Completed","Closed","Cancelled","Lost","BadLead"].includes(r.st));
      return shut?`<button disabled title="There are closed or completed leads in your selection. You cannot change the status of a lead that is completed or closed.">${IC.retweet}Change Status</button><button disabled title="There are closed or completed leads in your selection. You cannot send closed or completed leads to NationExpress Move.">${IC.share}Send to NationalExpress Move</button>`
        :`<button data-act="llbulk" data-k="status">${IC.retweet}Change Status</button><button data-act="llbulk" data-k="nem">${IC.share}Send to NationalExpress Move</button>`})()}</div></th></tr>`
    :`<tr>${ck}${cols.map(c=>c[0]?`<th class="s ${s.sort===c[0]?"on":""}" data-act="llsort" data-k="${c[0]}">${c[1]}<i>${s.sort===c[0]?(s.dir==="asc"?IC.su:IC.sd):IC.srt}</i></th>`:`<th>${c[1]}</th>`).join("")}</tr>`;
  const pfTgt=r=>window.crmProfit?window.crmProfit.target(r.opp_type):0,pfCls=r=>{const v=Number(r.est_profit)*100;return v<0?"ll-dn":v>=pfTgt(r)?"ll-up":"ll-lo"};
  const row=r=>{const c=`<td class="ck"><input type="checkbox" data-chg="llone" data-id="${E(r.id)}" ${LS.sel.has(r.id)?"checked":""} aria-label="Select"></td>`;
    const st=`<td>${stBadge(r)}</td>`,nm=`<td><a class="nm" data-act="llopen" data-id="${E(r.id)}">${E(r.name||"(no name)")}</a></td>`;
    if(tab==="new")return `<tr title="Quote ${E(r.quote)}">${c}${st}<td>${E(typL(r.typ))}</td><td>${fmtD(r.service_date)}</td>${nm}<td>${E(r.branch)}</td><td>${E(r.opp_type)}</td><td>${addr(r)}</td><td>${E(r.move_size||"--")}</td><td>${E(r.source)}</td><td>${ago(r.created)}</td></tr>`;
    const pf=r.est_profit==null?'<span class="ll-mu">--</span>':`<span class="${pfCls(r)}" title="Target ${pfTgt(r)}%">${(Number(r.est_profit)*100).toFixed(2)}%</span>`;
    const msg=(r.ut?`<span class="ll-un" title="Unread text">${IC.txt}</span> `:"")+(r.ue?`<span class="ll-un" title="Unread email">${IC.mail}</span>`:"");
    return `<tr>${c}<td><a class="q" data-act="llopen" data-id="${E(r.id)}">${E(r.quote)} ${IC.ext}</a></td>${st}<td>${E(r.lead_status)}</td>${nm}<td>${E(typL(r.typ))}</td><td>${E(r.move_size)}</td><td>${fmtD(r.service_date)}</td><td>${money2(r.est_rev)}</td><td>${pf}</td><td>${addr(r)}</td><td>${msg}</td><td>${fmtD2(r.created)}</td><td>${ago(r.last_comm)}</td><td>${E(r.source)}</td><td>${E(r.branch)}</td><td>${E(r.opp_type)}</td><td>${E(r.rep)}</td></tr>`};
  const body=LS.rows.length?LS.rows.map(row).join(""):LS.err?`<tr><td colspan="${cols.length+1}" class="ll-empty"><span class="ll-dn">${E(LS.err)}</span> <button class="btn sm" data-act="llagain">Try again</button></td></tr>`:LS.wait?`<tr><td colspan="${cols.length+1}" class="ll-empty">Loading…</td></tr>`:`<tr><td colspan="${cols.length+1}" class="ll-empty">No leads match your filters. Try choosing a different filter or changing your search.</td></tr>`;
  $("#view").innerHTML=head+`<div class="ll-wrap${tab==="new"?" ll-nw":""}">${side}<div class="ll-main"><div class="ll-bar">${bar}</div><div class="ll-tw"><table class="ll-t ll-${tab}"><thead>${thead}</thead><tbody>${body}</tbody></table></div>${pages(s.page,LS.total,50,"llpage")}</div></div>`;
  if(window.crmLeadCols)window.crmLeadCols(tab,cols,LS.total,LS.more);
}
function pages(cur,total,size,act){const n=Math.ceil(total/size);if(n<=1)return"";let a=Math.max(1,cur-4),b=Math.min(n,a+9);a=Math.max(1,b-9);
  let h=`<div class="ll-pg"><button data-act="${act}" data-p="${cur-1}" ${cur<=1?"disabled":""}>« Previous</button>`;
  for(let i=a;i<=b;i++)h+=`<button data-act="${act}" data-p="${i}" class="${i===cur?"on":""}">${i}</button>`;
  return h+`<button data-act="${act}" data-p="${cur+1}" ${cur>=n?"disabled":""}>Next »</button></div>`}

Object.assign(ACT,{
  llsave:()=>modal(`<div class="ll-dlg"><h2>Save this view</h2><p>Keeps the list you see now, with its filters, search and order. Only for you, in this browser.</p><label style="font-size:12px">Name<input id="ll_svn" maxlength="40" data-enter="llsavego" autocomplete="off"></label><div class="ft"><a data-act="closemodal">Not Now</a><button data-act="llsavego">Save</button></div></div>`),
  llsavego:()=>{const n=(($("#ll_svn")||{}).value||"").trim();if(!n)return toast("Give it a name first",true);if(!svPut([...svAll(),{id:Date.now().toString(36),who:svWho(),tab:LS.tab,n,s:svPick(LS[LS.tab])}]))return toast("This browser cannot keep saved views",true);closeModal();toast("Saved");drawLeads()},
  llsaved:el=>{const x=svAll().find(v=>v.id===el.dataset.id);if(!x)return;Object.assign(LS[x.tab],x.s,{page:1});LS.sel.clear();route()},
  llsvdel:()=>{const cur=svPick(LS[LS.tab]);svPut(svAll().filter(x=>!(x.who===svWho()&&x.tab===LS.tab&&svSame(x.s,cur))));toast("View deleted. The leads stay as they are.");drawLeads()},
  llview:el=>{const s=LS[LS.tab];s.view=el.dataset.v;s.page=1;const ol=OPP_BY_VIEW[s.view]||ALL_ST;if(s.opp&&!ol.includes(s.opp))s.opp="";const vd=VIEW_DD[s.view]||[];if(!vd.includes("job"))s.job="";if(!vd.includes("opp"))s.opp="";if(!vd.includes("src"))s.src="";if(!vd.includes("br"))s.br="";LS.sel.clear();route()},
  llsort:el=>{const s=LS[LS.tab],k=el.dataset.k;if(s.sort===k)s.dir=s.dir==="asc"?"desc":"asc";else{s.sort=k;s.dir="asc"}s.page=1;route()},
  llpage:el=>{const s=LS[LS.tab];s.page=Math.max(1,+el.dataset.p);route();window.scrollTo(0,0)},
  llq:el=>{const s=LS[LS.tab];s.q=el.value.trim();s.page=1;route()},
  llopen:el=>openOpp(el.dataset.id),
  llagain:()=>route(),
  lldd:el=>{const s=LS[LS.tab],R=LS.refs||{},k=el.dataset.k;let items,cur,set;
    if(k==="user"){items=[["","Any User"],...(R.users||[]).map(u=>[u,u])];cur=s.user;set=v=>s.user=v}
    else if(k==="opp"){items=[["","Any Opp Status"],...(OPP_BY_VIEW[s.view]||ALL_ST).map(c=>[c,STL[c]])];cur=s.opp;set=v=>s.opp=v}
    else if(k==="lead"){items=[["","Any Lead Status"],...(R.lead_statuses||[]).map(x=>[x,x])];cur=s.lead;set=v=>s.lead=v}
    else if(k==="job"){items=[["","Any Job Status"],...JOB_ST];cur=s.job;set=v=>s.job=v}
    else if(k==="src"){items=[["","Any Source"],...(R.sources||[]).map(x=>[x,x])];cur=s.src;set=v=>s.src=v}
    else if(k==="br"){items=[["","Any Branch"],...(R.branches||[]).map(x=>[x,x])];cur=s.br;set=v=>s.br=v}
    else return;
    openMenu(el,items,cur,v=>{set(v);s.page=1;route()})},
  llbulk:el=>bulkDlg(el.dataset.k),
  llbulkgo:async el=>{if(el.disabled)return;el.disabled=true;try{await bulkGo(el.dataset.k)}finally{el.disabled=false}}
});
Object.assign(CHG,{
  llone:el=>{if(el.checked)LS.sel.add(el.dataset.id);else LS.sel.delete(el.dataset.id);crmKeep(true,drawLeads)},
  llall:el=>{LS.rows.forEach(r=>el.checked?LS.sel.add(r.id):LS.sel.delete(r.id));crmKeep(true,drawLeads)}
});
function bulkDlg(k){const n=LS.sel.size,R=LS.refs||{},w=n===1?"1 lead":n+" leads";
  if(k==="assign")modal(`<div class="ll-dlg"><h2>Reassign these leads?</h2><p>Who would you like to reassign ${w} to?</p><select id="ll_to" aria-label="Salesperson"><option value="">Please select one...</option>${(R.users||[]).map(u=>`<option>${E(u)}</option>`).join("")}</select>
    <div class="ft"><a data-act="closemodal">Not Now</a><button data-act="llbulkgo" data-k="assign">Yes, Proceed</button></div></div>`);
  else if(k==="status")modal(`<div class="ll-dlg"><h2>Change lead status?</h2><p>What would you like to change the status to for ${w}?</p><label style="font-size:12px">Status<select id="ll_to"><option value="">Please select one...</option><option value="lost">Lost</option><option value="bad_lead">Bad Lead</option></select></label>
    <div class="ft"><a data-act="closemodal">Not Now</a><button data-act="llbulkgo" data-k="status">Yes, Proceed</button></div></div>`);
  else modal(`<div class="ll-dlg"><h2>Send to NationalExpress Move?</h2><p>Sending leads to NationalExpress Move is turned off while Smart Moving is still in use, so nothing was sent. You can send ${w} from Smart Moving for now.</p><div class="ft"><button data-act="closemodal">OK</button></div></div>`);
}
async function bulkGo(k){const v=($("#ll_to")||{}).value;if(!v)return toast(k==="assign"?"Pick a salesperson first":"Pick a status first",true);
  const ids=[...LS.sel];
  /* the server leaves a booked job alone but still writes "Marked lost" on it, so only open leads are sent */
  const go=k==="status"?ids.filter(i=>{const r=LS.rows.find(x=>x.id===i);return r&&["NewLead","LeadInProgress","Opportunity"].includes(r.st)}):ids;if(!go.length)return toast("These jobs are booked. Change their status on the job.",true);
  try{const r=await srpc("bulk",k==="assign"?{ids:go,sales_rep:v}:{ids:go,status:v});closeModal();LS.sel.clear();
    toast(k==="assign"?`Reassigned ${r.changed} to ${v}`:`${r.changed} marked ${v==="lost"?"Lost":"Bad Lead"}`);
    const left=ids.length-(Number(r.changed)||0);if(left>0)toast(`${r.changed} changed, ${left} skipped. Booked and finished jobs keep their ${k==="assign"?"salesperson":"status"} here; change those on the job.`,true);
    lcClear();try{await lrpc("refresh")}catch(_){}route()}catch(e){fail(e)}}

/* ---------- Customers: Customer Profiles ---------- */
const C_VIEWS=[["opportunities","Opportunities"],["storage","Active Storage"],["all","All Customer Profiles"]];
const C_ST=["Opportunity","Booked","Completed","Closed","Cancelled","Lost"];
const origCust=VIEWS.customers;
VIEWS.customers=async()=>{
  if(MODE!=="rest")return origCust();
  await reboot();const R=await refs();const s=CS;
  const p={view:s.view,opp_status:s.status,user:s.view==="all"?s.user:"",q:s.q,sort:s.sort,dir:s.dir,page:s.page,size:30};
  const key=lcKey("customers",p);s.cur=key;const use=d=>{s.rows=d.rows||[];s.total=d.total||0;drawCust()};
  const ok=()=>s.cur===key&&$("#view").dataset.cur==="customers",d=await cached("customers",p,d=>{if(ok())use(d)});if(ok())use(d)};
function drawCust(){const s=CS,R=LS.refs||{};
  const side=`<div class="ll-side">${C_VIEWS.map(v=>`<button class="${v[0]===s.view?"on":""}" data-act="lcview" data-v="${v[0]}">${v[1]}</button>`).join("")}${VIEWS.accounts?'<button data-act="calist">Commercial Accounts</button>':""}${VIEWS.talksearch&&/^(admin|dispatcher|dispatch|office)$/.test(BOOT.me.role||"")?'<button data-act="tsopen">Search conversations</button>':""}</div>`;
  const bar=dd("cst",s.status?STL[s.status]:"Any Status")+(s.view==="all"?dd("cuser",s.user||"Any User"):"")+`<div class="ll-sb"><input type="search" placeholder="Search customer profiles..." value="${E(s.q)}" data-enter="lcq" aria-label="Search customer profiles"><span>${IC.srch}</span></div>`;
  const th=(k,l)=>`<th class="s ${s.sort===k?"on":""}" data-act="lcsort" data-k="${k}">${l}<i>${s.sort===k?(s.dir==="asc"?IC.su:IC.sd):IC.srt}</i></th>`;
  const allOn=s.rows.length&&s.rows.every(r=>s.sel.has(r.id));
  const thead=s.sel.size?`<tr class="ll-bulk"><th class="ck"><input type="checkbox" data-chg="lcall" ${allOn?"checked":""}></th><th colspan="6"><div class="bb"><b>${s.sel.size} SELECTED</b><button data-act="lcmerge" ${s.sel.size===2?"":'disabled title="Tick exactly two profiles"'}><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M17 20.4 18.4 19 15 15.6 13.6 17 17 20.4zM7.5 8H11v5.6L5.6 19 7 20.4l6-6V8h3.5L12 3.5 7.5 8z"/></svg>Merge Customer Profiles</button><button data-act="lcclear">Clear</button></div></th></tr>`
    :`<tr><th class="ck"><input type="checkbox" data-chg="lcall" ${allOn?"checked":""} aria-label="Select all"></th><th>Status</th>${th("name","Name")}<th>Open Opportunity</th><th>Balance</th>${th("source","Source")}<th>Latest Assigned To</th></tr>`;
  const body=s.rows.length?s.rows.map(r=>{const st=r.st||(r.has_storage?"Storage":"");
    const open=r.cur_type&&["NewLead","LeadInProgress","Opportunity","Booked"].includes(r.st)?E(typL(r.cur_type)):'<span class="ll-mu">--</span>';
    return `<tr><td class="ck"><input type="checkbox" data-chg="lcone" data-id="${E(r.id)}" ${s.sel.has(r.id)?"checked":""}></td><td>${st?badge(st,st==="Storage"?"Storage Only":null):""}</td>
    <td><a data-act="lcopen" data-id="${E(r.opp_id||"")}" data-q="${E(r.quote||"")}">${E(r.name||"(no name)")}</a></td><td>${open}</td><td>${money2(r.balance)}</td><td>${E(r.source)}</td><td>${E(r.rep)}</td></tr>`}).join("")
    :`<tr><td colspan="7" class="ll-empty">No customer profiles match your filters. Try choosing a different filter or changing your search.</td></tr>`;
  $("#view").innerHTML=ph("",`<span class="ll-ttl">Customer Profiles</span><span class="ll-tot">${s.total.toLocaleString()} TOTAL</span>`)+`<div class="ll-wrap">${side}<div class="ll-main"><div class="ll-bar">${bar}</div><div class="ll-tw ll-cust"><table class="ll-t"><colgroup>${[6.8,13.7,19.2,16.3,10.2,15.4,18.4].map(w=>`<col style="width:${w}%">`).join("")}</colgroup><thead>${thead}</thead><tbody>${body}</tbody></table></div>${pages(s.page,s.total,30,"lcpage")}</div></div>`}
/* what is known about the ticked rows, also after a page change */
const CPICK={};
Object.assign(ACT,{
  lcclear:()=>{CS.sel.clear();drawCust()},
  lcmerge:()=>{const A=[...CS.sel].map(i=>CS.rows.find(r=>r.id===i)||CPICK[i]).filter(Boolean);if(A.length!==2)return toast("Tick exactly two profiles",true);
    if(A.some(a=>!a.opp_id))return toast("One of these customers has no move in the CRM, so there is nothing to merge",true);
    modal(`<div class="ll-dlg"><h2>Merge Customer Profiles</h2><p>${A.map(a=>`<b>${E(a.name||"(no name)")}</b>${a.quote?" #"+E(a.quote):""}`).join(" and ")} will share one customer profile with all of their moves. Names, phones and emails on the moves stay as they are. You can separate them again on the profile.</p>
      <div class="ft"><a data-act="closemodal">Not Now</a><button data-act="lcmergego" data-a="${E(A[0].opp_id)}" data-b="${E(A[1].opp_id)}">Merge Profiles</button></div></div>`)},
  lcmergego:async el=>{el.disabled=true;try{await restCall("crm_client",{action:"link",p:{opp:el.dataset.a,other:el.dataset.b}},true);closeModal();CS.sel.clear();toast("Profiles merged");lcClear();openOpp(el.dataset.a,"profile")}catch(e){el.disabled=false;fail(e)}},
  lcview:el=>{CS.view=el.dataset.v;if(CS.view==="opportunities"&&!C_ST.slice(0,2).includes(CS.status))CS.status="";CS.page=1;CS.sel.clear();route()},
  lcsort:el=>{const k=el.dataset.k;if(CS.sort===k)CS.dir=CS.dir==="asc"?"desc":"asc";else{CS.sort=k;CS.dir="asc"}CS.page=1;route()},
  lcpage:el=>{CS.page=Math.max(1,+el.dataset.p);route();window.scrollTo(0,0)},
  lcq:el=>{CS.q=el.value.trim();CS.page=1;route()},
  lcopen:el=>{if(el.dataset.id)return openOpp(el.dataset.id);toast("This customer has no move in the CRM yet. Open it in Smart Moving for now.",true)}
});
ACT.lldd=(orig=>el=>{const k=el.dataset.k;if(k==="cst")return openMenu(el,[["","Any Status"],...(CS.view==="opportunities"?C_ST.slice(0,2):C_ST).map(c=>[c,STL[c]])],CS.status,v=>{CS.status=v;CS.page=1;route()});
  if(k==="cuser")return openMenu(el,[["","Any User"],...((LS.refs||{}).users||[]).map(u=>[u,u])],CS.user,v=>{CS.user=v;CS.page=1;route()});return orig(el)})(ACT.lldd);
Object.assign(CHG,{
  lcone:el=>{CPICK[el.dataset.id]=CS.rows.find(r=>r.id===el.dataset.id);if(el.checked)CS.sel.add(el.dataset.id);else CS.sel.delete(el.dataset.id);drawCust()},
  lcall:el=>{CS.rows.forEach(r=>{CPICK[r.id]=r});CS.rows.forEach(r=>el.checked?CS.sel.add(r.id):CS.sel.delete(r.id));drawCust()}
});

/* ---------- Global search overlay ---------- */
const GS={tab:"moving",type:"search",q:"",d:null,seq:0};
const TYPES0=[["search","Search"],["lot","Storage Lot / Account #"],["qb","Job # (invoice)"]];
/* and by the custom fields of Settings, like Smart Moving */
const CF=()=>window.crmCustomLabels?window.crmCustomLabels():[],TYPES=()=>TYPES0.concat(CF()),isCF=()=>CF().some(c=>c[0]===GS.type);
const JOBST={lead:["NotBooked","Not Booked"],opportunity:["NotBooked","Not Booked"],booked:["Booked","Booked"],completed:["Completed","Completed"],closed:["Closed","Closed"],cancelled:["Cancelled","Cancelled"],lost:["Lost","Lost"],bad_lead:["BadLead","Bad Lead"]};
function closeSearch(){const a=document.getElementById("gs_bg"),b=document.getElementById("gs");if(a)a.remove();if(b)b.remove()}
window.closeSearch=closeSearch; /* index.html and client.js close the search when the page changes */
function openSearch(q){closeSearch();const bg=document.createElement("div");bg.className="gs-bg";bg.id="gs_bg";bg.addEventListener("mousedown",closeSearch);
  const w=document.createElement("div");w.className="gs";w.id="gs";w.setAttribute("role","dialog");w.setAttribute("aria-label","Search");
  document.body.appendChild(bg);document.body.appendChild(w);if(q!=null)GS.q=q;drawSearch(true);if(GS.q)runSearch()}
function drawSearch(full){const w=document.getElementById("gs");if(!w)return;
  const tl=(TYPES().find(t=>t[0]===GS.type)||TYPES0[0])[1];
  const top=`<div class="gs-top"><div class="gs-tabs"><button class="${GS.tab==="moving"?"on":""}" data-act="gstab" data-v="moving">Moving</button><button class="${GS.tab==="storage"?"on":""}" data-act="gstab" data-v="storage">Storage</button></div>
    <button class="gs-type" data-act="gstype">${E(tl)} ▾</button><input class="gs-in" id="gs_q" type="search" autocomplete="off" placeholder="${GS.type==="search"?"Enter a job number, phone number, email, or partial name.":E(tl)}" value="${E(GS.q)}" aria-label="Search"><button class="gs-x" data-act="gsclose" aria-label="Close">×</button></div>`;
  if(full){w.innerHTML=top+`<div class="gs-body" id="gs_body"></div>`;const i=document.getElementById("gs_q");i.focus();i.setSelectionRange(i.value.length,i.value.length)}
  const b=document.getElementById("gs_body");if(!b)return;b.innerHTML=results()}
/* the last jobs opened on this computer by this person, shown before anything is typed. Forgotten on sign out. */
const RKEY=()=>"crm_recent_"+((BOOT&&BOOT.me&&BOOT.me.email)||"");
const recent=()=>{try{const L=JSON.parse(localStorage.getItem(RKEY())||"[]");return Array.isArray(L)?L:[]}catch(_){return []}};
const _so=window.showOpp;if(typeof _so==="function")window.showOpp=function(b){try{const o=b&&b.opp;if(o&&o.id){const L=recent().filter(x=>x.id!==o.id);L.unshift({id:o.id,quote:o.quote_number,name:o.customer_name||"",status:o.status,service_date:o.service_date||"",phone:o.phone||""});localStorage.setItem(RKEY(),JSON.stringify(L.slice(0,10)))}}catch(_){}return _so.apply(this,arguments)};
const _out=window.signOut;if(typeof _out==="function")window.signOut=function(){try{localStorage.removeItem(RKEY())}catch(_){}return _out.apply(this,arguments)};
const recentRows=()=>{const L=recent();return L.length?`<div class="gs-sec">RECENTLY OPENED</div>`+L.map(j=>{const st=JOBST[j.status]||["",j.status];return `<div class="gs-row r" data-act="gsopen" data-id="${E(j.id)}"><span><a>${E(j.name||"(no name)")}</a></span><span>${badge(st[0],st[1])}</span><span>#${E(j.quote)}</span><span>${fphone(j.phone)}</span><span>${j.service_date?fmtD3(j.service_date):""}</span></div>`}).join(""):""};
function results(){const q=GS.q.trim();if(q.length<(isCF()?1:2))return (q?`<div class="gs-mu">Type at least 2 letters or numbers.</div>`:"")+(GS.tab==="moving"&&GS.type==="search"?recentRows():"");
  const d=GS.d;if(!d)return `<div class="gs-mu">Searching…</div>`;
  let h="";
  const stor=GS.tab==="storage"||GS.type==="lot";
  if(stor){const A=d.accounts||[];h+=`<div class="gs-sec">STORAGE ACCOUNTS</div>`+(A.length?A.map(a=>`<div class="gs-row" data-act="gsacct" data-id="${E(a.id)}"><span><a>${E(a.acct_no||"")} · ${E(a.customer_name||"(no name)")}</a></span><span>${E(a.status||"")}</span><span>${E(a.customer_type||"")}</span><span class="ll-mu">${a.balance>0?"Balance $"+Number(a.balance).toFixed(2):"No balance"}</span></div>`).join(""):`<div class="gs-mu">No storage accounts match “${E(q)}”.</div>`);
    if(d.jobs.length)h+=`<div class="gs-mu" style="padding-bottom:0">Moving jobs that match:</div>`}
  if(!stor&&GS.type==="search"&&d.customers.length)h+=`<div class="gs-sec">CUSTOMER PROFILES</div>`+d.customers.map(c=>`<div class="gs-row" data-act="gsopen" data-id="${E(c.opp_id||"")}" data-name="${E(c.name||"")}"><span><a>${E(c.name||"(no name)")} ${IC.user}</a></span><span>${E(c.email)}</span><span>${fphone(c.phone)}</span><span class="ll-mu">${c.active?c.active+" active opportunit"+(c.active===1?"y":"ies"):"No active opportunities"}</span></div>`).join("");
  if(d.jobs.length)h+=`<div class="gs-sec">JOBS</div>`+d.jobs.map(j=>{const st=JOBST[j.status]||["",j.status];return `<div class="gs-row j" data-act="gsopen" data-id="${E(j.id)}"><span><a>${E(j.name||"(no name)")}</a></span><span>${badge(st[0],st[1])}</span><span>#${E(j.quote)}-1</span><span>${E(j.email)}</span><span>${fphone(j.phone)}</span><span>${j.val!=null?"<b>"+E(j.val)+"</b> · ":""}${E(j.typ)}</span><span>${fmtD3(j.service_date)}</span></div>`}).join("");
  if(!stor&&GS.type==="search"&&d.leads.length)h+=`<div class="gs-sec">LEADS</div>`+d.leads.map(l=>`<div class="gs-row" data-act="gsopen" data-id="${E(l.id)}"><span><a>${E(l.name||"(no name)")}</a></span><span>${E(l.email)}</span><span>${fphone(l.phone)}</span><span class="ll-mu">Origin: ${E([l.o_city,l.o_zip].filter(Boolean).join(" "))}<br>Destination: ${E([l.d_city,l.d_zip].filter(Boolean).join(" "))}</span></div>`).join("");
  return h||`<div class="gs-mu">No results for “${E(q)}”.</div>`}
async function runSearch(){const my=++GS.seq,q=GS.q.trim();GS.d=null;drawSearch();if(q.length<(isCF()?1:2))return;
  try{const stor=GS.tab==="storage"||GS.type==="lot";
   const [d,ac]=await Promise.all([isCF()?restCall("crm_search_fields",{p:{key:GS.type,q}},true).then(r=>({customers:[],leads:[],jobs:r.jobs||[]})):lrpc("search",{q}),stor?restCall("crm_storage",{action:"accounts",p:{status:"Any",q}},true).catch(()=>({rows:[]})):Promise.resolve(null)]);if(my!==GS.seq)return;
   d.accounts=ac?(ac.rows||[]).slice(0,25):[];if(GS.type==="qb"){d.customers=[];d.leads=[];d.jobs=d.jobs.filter(j=>String(j.quote)===q.replace(/-\d+$/,""))}GS.d=d;drawSearch()}catch(e){if(my===GS.seq){GS.d={customers:[],jobs:[],leads:[],accounts:[]};drawSearch()}fail(e)}}
/* arrows move through the results, Enter opens the marked one */
document.addEventListener("keydown",e=>{const w=document.getElementById("gs");if(!w||!["ArrowDown","ArrowUp","Enter"].includes(e.key)||!e.target||e.target.id!=="gs_q")return;
  const R=[...w.querySelectorAll(".gs-row")],i=R.findIndex(r=>r.classList.contains("on"));
  if(e.key==="Enter"){const r=R[i]||(R.length===1&&GS.q.trim().length>1?R[0]:null);if(r){e.preventDefault();r.click()}return}
  if(!R.length)return;e.preventDefault();if(i>=0)R[i].classList.remove("on");const n=e.key==="ArrowDown"?Math.min(i+1,R.length-1):Math.max(i-1,0);R[n].classList.add("on");R[n].scrollIntoView({block:"nearest"})});
let gst=null;
document.addEventListener("input",e=>{if(e.target&&e.target.id==="gs_q"){GS.q=e.target.value;clearTimeout(gst);gst=setTimeout(runSearch,300)}});
Object.assign(ACT,{
  gstab:el=>{GS.tab=el.dataset.v;drawSearch(true);runSearch()},
  gstype:el=>openMenu(el,TYPES(),GS.type,v=>{GS.type=v;drawSearch(true);runSearch()}),
  gsclose:()=>closeSearch(),
  gsacct:el=>{const id=el.dataset.id;closeSearch();go("storage");setTimeout(()=>{if(ACT.stacct)ACT.stacct({dataset:{id}})},350)},
  gsopen:el=>{const id=el.dataset.id;closeSearch();if(id)return openOpp(id);CS.view="all";CS.q=el.dataset.name||"";CS.page=1;go("customers")}
});
if(MODE==="rest"){
  ACT.xlookup=()=>openSearch("");
  ACT.gsearch=el=>{openSearch((el&&el.value||"").trim())};
  /* typing in the top bar box searches right away (no Enter needed): the results window takes over the typing */
  let tbt=null;document.addEventListener("input",e=>{const t=e.target;if(!t||t.id!=="gsearch")return;clearTimeout(tbt);const v=t.value.trim();if(v.length<2)return;
    tbt=setTimeout(()=>{const q=t.value.trim();if(q.length<2)return;t.value="";const top=document.getElementById("top");if(top)top.classList.remove("xsearch");openSearch(q)},350)});
}
})();
