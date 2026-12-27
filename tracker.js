/* Time Tracker (owner: thread claude/project-thread-k0vc06, "payroll" channel). Tahometer-style, built into the CRM.
   Two parts:
   1) The timer square at the bottom right of the CRM for people an admin turned tracking on for (tracker.tt_cfg.tracked).
      Start / Pause, today's time, keyboard and mouse activity (inside the CRM tab), and a screenshot every N minutes of the
      screen the person shares when they press Start (the browser asks once per Start). The desktop app (tracker/desktop)
      does the same for the whole computer with no prompt.
   2) Pages, route #tracker: Summary, Activity, Projects, Users, Reports, like Tahometer (no Tasks section). Admins see everybody;
      staff who are tracked get "My Time": their own Summary, Activity and Reports (tt_api only ever returns their own rows).
   Data: RPC tt_api (schema "tracker", apart from the CRM data). Screenshots: edge function tt-shot -> Google Drive
   (Apps Script, tracker/drive-uploader.gs) or the private storage bucket "tracker" until Drive is set up.
   Nothing is tracked for anyone until an admin turns Tracked on for them in Time Tracker > Users. */
(()=>{
"use strict";
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;

const TZ="America/Los_Angeles";
const api=async(op,p={})=>{setBusy(1);try{return await restCall("tt_api",{op,p},true)}finally{setBusy(-1)}};
const quiet=(op,p={})=>restCall("tt_api",{op,p},true);
const pt=(iso,o)=>new Date(iso).toLocaleTimeString("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit",...(o||{})});
const hrs=n=>(Math.round(+n*100)/100).toString();
const isAdmin=()=>typeof BOOT!=="undefined"&&BOOT&&BOOT.me&&BOOT.me.role==="admin";
const pad=n=>String(n).padStart(2,"0");
const hm=s=>{s=Math.max(0,Math.round(+s||0));return pad(Math.floor(s/3600))+":"+pad(Math.floor(s%3600/60))};
const hms=s=>{s=Math.max(0,Math.floor(+s||0));return pad(Math.floor(s/3600))+":"+pad(Math.floor(s%3600/60))+":"+pad(s%60)};
const hmin=s=>{const m=Math.round((+s||0)/60),h=Math.floor(m/60);return h?`${h} h ${m%60} min`:`${m} min`};
const pctOf=(a,b)=>b?Math.round(a*100/b):0;
const ymd=d=>{const f=new Intl.DateTimeFormat("en-CA",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"});return f.format(d)};
const ptParts=d=>{const f=new Intl.DateTimeFormat("en-US",{timeZone:TZ,hour:"numeric",minute:"2-digit",hour12:false});const p=Object.fromEntries(f.formatToParts(d).map(x=>[x.type,x.value]));return {h:(+p.hour)%24,m:+p.minute}};
const addDays=(s,n)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const dayLabel=s=>new Date(s+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"short",month:"long",day:"numeric",timeZone:"UTC"});
const SHOT_URL=()=>CFG.url+"/functions/v1/tt-shot";

/* ---------------- look ---------------- */
const css=document.createElement("style");
css.textContent=`
#ttw{position:fixed;right:16px;bottom:16px;z-index:900;width:204px;background:#fff;color:#222;border:1px solid #c9ced4;border-radius:5px;box-shadow:0 6px 24px rgba(0,0,0,.18);font:13px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;user-select:none}
#ttw .hd{display:flex;align-items:center;gap:6px;padding:7px 10px;background:#4a4c4f;border-radius:4px 4px 0 0;cursor:move;touch-action:none}#ttw .hd b{font-size:12.5px;font-weight:500;color:#fff;flex:1}
#ttw .hd button{border:0;background:none;color:#fff;cursor:pointer;font-size:14px;padding:0 2px}
#ttw .bd{padding:8px 10px 10px;text-align:center}#ttw .tm{font-size:26px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:.02em}
#ttw .st{font-size:11.5px;color:#7a8594;margin:2px 0 8px;min-height:15px}#ttw .st.bad{color:#d0392b}
#ttw .go{width:100%;border:0;border-radius:6px;padding:9px 0;font-weight:600;font-size:14px;cursor:pointer;color:#fff;background:#3fba6c}#ttw .go.pause{background:#f0a030}
#ttw select{width:100%;margin-top:7px;font-size:12px;padding:3px;border:1px solid #d7dce3;border-radius:4px;background:#fff;color:#222}
#ttw .act{display:flex;gap:6px;justify-content:center;margin-top:6px;font-size:11px;color:#7a8594}#ttw .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#c8ced6;margin-right:3px}#ttw .on .dot{background:#3fba6c}
/* closed: Tahometer's timer: a dark glass strip, play or pause with a colored line under it, the time, then hide, project and settings.
   Drag it by any part; a click beside its buttons goes to the page under it */
#ttw .tg{display:none}#ttw.min{width:auto;background:rgba(38,40,43,.5);border:0;border-radius:3px;box-shadow:0 1px 4px rgba(0,0,0,.25);touch-action:none;cursor:grab;color:#fff}#ttw.min.drag,#ttw.min.drag button{cursor:grabbing}#ttw.thru button{pointer-events:none!important}
#ttw.min .hd,#ttw.min .bd{display:none}#ttw.min .tg{display:grid;grid-template-columns:44px 48px 22px 22px;grid-template-rows:18px 18px;align-items:center;justify-items:center;height:38px;padding:1px 3px 1px 2px;box-sizing:border-box}
#ttw .tg button{pointer-events:auto;border:0;background:none;color:#fff;padding:0;width:22px;height:18px;display:grid;place-items:center;cursor:pointer;opacity:.85;border-radius:2px}#ttw .tg button:hover,#ttw .tg button:focus-visible{opacity:1;background:rgba(0,0,0,.35)}
#ttw .tg svg{width:13px;height:13px;fill:currentColor;display:block;filter:drop-shadow(0 0 1px rgba(0,0,0,.5))}
#ttw .tg .pp{grid-row:1/3;width:38px;height:34px;opacity:1;align-content:center;gap:4px}#ttw .tg .pp svg{width:17px;height:17px}#ttw .tg .pp:after{content:"";width:30px;height:2px;background:#f5b93b}#ttw .tg .pp.on:after{background:#35c24a}
#ttw .tg .mini{grid-row:1/3;grid-column:2;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums;text-shadow:0 0 2px rgba(0,0,0,.8)}
#ttw .tg .x{grid-row:1;grid-column:4}#ttw .tg .bc{grid-row:2;grid-column:3}#ttw .tg .gr{grid-row:2;grid-column:4;touch-action:none;cursor:grab}
#ttw.min.call{background:rgba(176,38,26,.9)}#ttw.gone{display:none}
@media print{#ttw{display:none}}
.tt{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:0;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);overflow:hidden}
.tt .tt-tabs{display:flex;flex-wrap:wrap;gap:4px 34px;padding:15px 26px}.tt .tt-tabs a{color:var(--muted);opacity:.8;text-decoration:none;font-size:13.5px;font-weight:600}.tt .tt-tabs a.on,.tt .tt-tabs a:hover{color:#2f9fd8;opacity:1}
.tt .tt-main{min-width:0;border-right:1px solid var(--line)}.tt .tt-ban{background:#43bfec;color:#fff;font-size:21px;font-weight:600;padding:20px 26px}
.tt .tt-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;padding:14px 26px;border-bottom:1px solid var(--line)}.tt .tt-bar .tt-nv{display:flex;align-items:center;gap:6px;font-weight:600;font-size:15px}
.tt .tt-bar .tt-nv button{border:0;background:none;font-size:18px;cursor:pointer;color:var(--text,#222);padding:0 4px}.tt .tt-bar select,.tt .tt-bar input{width:auto;max-width:280px;padding:4px 6px;font-size:13px}
.tt .tt-sum{font-size:12.5px;color:var(--muted);line-height:1.6}.tt .tt-sum b{color:var(--text,#222);font-weight:500}
.tt .tt-side{padding:18px;background:var(--panel2)}.tt .tt-side .tt-me{display:flex;gap:10px;align-items:center;margin-bottom:16px}.tt .tt-side .tt-av{width:34px;height:34px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:var(--muted)}
.tt .tt-side .tt-pill{display:block;width:100%;margin:0 0 10px;padding:7px 0;border-radius:18px;border:1px solid var(--line);background:var(--panel);box-shadow:0 1px 3px rgba(0,0,0,.08);font-weight:600;cursor:pointer;color:inherit}
.tt .tt-side h4{font-size:12.5px;margin:18px 0 6px}.tt .tt-side p{font-size:12.5px;color:var(--muted);margin:0 0 8px}.tt .tt-side a{color:#2a9fd6}
.tt .tt-cal{padding:16px 26px 24px}.tt .tt-cal table{width:100%;border-collapse:collapse;table-layout:fixed}.tt .tt-cal th{font-size:12.5px;font-weight:600;padding:9px 8px;text-align:right;text-transform:none;letter-spacing:0;background:none;color:inherit;border:1px solid var(--line);border-width:1px 0}.tt .tt-cal th:first-child{border-left-width:1px}.tt .tt-cal th:last-child{border-right-width:1px}
.tt .tt-cal td{border:1px solid var(--line);height:78px;vertical-align:top;padding:7px 8px;font-size:11.5px;color:var(--muted);position:relative}.tt .tt-cal td.tt-out,.tt .tt-cal td.tt-we{background:var(--panel2)}.tt .tt-cal td.tt-td{box-shadow:inset 0 0 0 1.5px #43bfec}
.tt .tt-cal td .tt-v{position:absolute;right:8px;bottom:7px;font-size:13.5px;font-weight:500;color:#2f9fd8;cursor:pointer}.tt .tt-cal td .tt-v:hover{text-decoration:underline}.tt .tt-cal td.tt-wk{text-align:right;vertical-align:bottom;font-size:13.5px;color:var(--text,#222)}
.tt .tt-hrs{padding:6px 18px 24px}.tt .tt-hr{display:grid;grid-template-columns:92px repeat(6,minmax(0,1fr));gap:8px;padding:12px 0;border-bottom:1px solid var(--line);align-items:start}
.tt .tt-hr .tt-lab{font-size:12px;color:var(--muted)}.tt .tt-hr .tt-lab b{font-size:16px;color:var(--text,#222);font-weight:600}.tt .tt-hr .tt-lab i{font-style:normal;font-size:11px;margin-left:4px}.tt .tt-hr .tt-lab div{margin-top:4px;font-size:11px}
.tt .tt-cell .tt-t{font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:space-between;min-height:18px}.tt .tt-cell .tt-t label{display:flex;flex-direction:row;align-items:center;gap:5px;margin:0;font:inherit;color:inherit;cursor:pointer}.tt .tt-cell .tt-t i{font-style:normal;font-weight:400;color:var(--muted);font-size:10.5px}
.tt .tt-cell .tt-img{margin-top:5px;height:70px;border:1px solid var(--line);background:var(--panel2) center/cover no-repeat;cursor:pointer;display:grid;place-items:center;font-size:11px;color:var(--muted);text-align:center;line-height:1.3}.tt .tt-cell .tt-img.idle{background:rgba(125,130,138,.2);border-color:transparent;cursor:default}
.tt .tt-pc{display:grid;grid-template-columns:minmax(0,1fr) 44px;gap:5px;align-items:end;margin-top:5px;font-size:10px;line-height:1.1;color:var(--muted)}.tt .tt-pc .g{height:17px;display:flex;align-items:flex-end;border-bottom:1px solid rgba(240,120,120,.35)}.tt .tt-pc .g span{display:block;width:100%;background:#b9d0f2}.tt .tt-pc.m .g span{background:#c4efc4}.tt .tt-pc em{font-style:normal;white-space:nowrap}
.tt .tt-list{padding:12px 26px 24px}.tt .tt-urow{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px;border:1px solid var(--line);margin-bottom:-1px}
.tt .tt-urow.usr{grid-template-columns:36px minmax(0,1fr)}.tt .tt-urow.usr .tt-ctl{grid-column:2;justify-content:flex-start;gap:8px 16px;border-top:1px solid var(--line);padding-top:9px}.tt .tt-urow.usr .tt-ctl label{display:inline-flex;flex-direction:row;align-items:center;gap:5px;margin:0;white-space:nowrap}.tt .tt-urow.usr .tt-ctl input[type=checkbox]{width:auto;margin:0}.tt .tt-urow .tt-nm{font-weight:500}.tt .tt-urow .mut{font-size:12px}.tt .tt-urow .tt-ctl{display:flex;gap:10px;align-items:center;font-size:12px;flex-wrap:wrap;justify-content:flex-end}.tt .tt-urow .tt-ctl input[type=number]{width:70px;padding:3px 5px}.tt .tt-urow .tt-ctl select{width:auto;padding:3px}
.tt table.tt-rep{width:100%;border-collapse:collapse;font-size:13px}.tt table.tt-rep th,.tt table.tt-rep td{padding:9px 10px;border:1px solid var(--line);text-align:right}.tt table.tt-rep th{background:none;text-transform:none;letter-spacing:0;font-size:12.5px;font-weight:500;color:var(--muted)}.tt table.tt-rep tbody tr:not(.mut){background:var(--panel2)}.tt table.tt-rep th:first-child,.tt table.tt-rep td:first-child{text-align:left}.tt table.tt-rep tfoot td{font-weight:600}
.tt .tt-empty{padding:40px 26px;color:var(--muted);text-align:center}
.ttv{position:fixed;inset:0;z-index:1000;background:var(--panel);display:grid;grid-template-columns:minmax(0,1fr) 260px}.ttv .tt-pic{position:relative;display:grid;place-items:center;padding:40px 60px;background:var(--panel)}
.ttv .tt-pic img{max-width:100%;max-height:calc(100vh - 80px);box-shadow:0 2px 12px rgba(0,0,0,.2)}.ttv .tt-pic .tt-bk{position:absolute;left:16px;top:12px;background:none;border:0;color:var(--muted);cursor:pointer;font-size:13px}
.ttv .tt-pic .tt-ar{position:absolute;top:50%;width:38px;height:38px;border-radius:50%;border:1px solid var(--line);background:var(--panel);cursor:pointer;font-size:18px}.ttv .tt-pic .tt-ar.l{left:14px}.ttv .tt-pic .tt-ar.r{right:14px}
.ttv .tt-inf{background:var(--panel2);padding:22px;font-size:13px}.ttv .tt-inf h4{margin:0 0 8px;font-size:13px}.ttv .tt-inf div{margin-bottom:6px}.ttv .tt-inf button{border:0;background:none;color:#d0392b;cursor:pointer;padding:0}
#ttw .lim{height:4px;background:#eef0f3;border-radius:2px;margin:6px 0 2px;overflow:hidden}#ttw .lim span{display:block;height:100%;background:#3fba6c}#ttw .lim.near span{background:#f0a030}#ttw .lim.over span{background:#d0392b}
#ttw .aw{text-align:left;border:1px solid #f0d9a8;background:#fff8e8;border-radius:6px;padding:8px;margin-bottom:8px;font-size:12px;user-select:text}#ttw .aw b{display:block;margin-bottom:3px}#ttw .aw input{width:100%;box-sizing:border-box;margin-top:5px;font-size:12px;padding:5px;border:1px solid #d7dce3;border-radius:4px;background:#fff;color:#222}
#ttw .aw .rw{display:flex;gap:6px;margin-top:7px}#ttw .aw button{flex:1;border:1px solid #d7dce3;border-radius:5px;background:#fff;color:#222;padding:6px 0;cursor:pointer;font-weight:600}#ttw .aw button.p{background:#2a9fd6;border-color:#2a9fd6;color:#fff}#ttw a{color:#2a9fd6;text-decoration:none}
.tt .tt-cell{position:relative}.tt .tt-ck{width:13px;height:13px;margin:0;padding:0;cursor:pointer;flex:none}.tt .tt-cell.sel .tt-img{outline:2px solid #43bfec}
.tt .tt-cell .tt-pj{font-size:10.5px;color:var(--muted);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tt .tt-img.off{background:#fff8e8;color:#8a6100;border-color:#f0d9a8}.tt .tt-img.del{border-style:dashed}
.tt .tt-selbar{position:sticky;bottom:0;z-index:2;display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:10px 26px;background:var(--panel);border-top:1px solid var(--line);box-shadow:0 -4px 12px rgba(0,0,0,.08);font-size:13px}.tt .tt-selbar select{width:auto;padding:4px 6px}
.tt .tt-lim{height:5px;background:var(--panel2);border-radius:3px;margin-top:5px;overflow:hidden;max-width:260px}.tt .tt-lim span{display:block;height:100%;background:#3fba6c}.tt .tt-lim.near span{background:#f0a030}.tt .tt-lim.over span{background:#d0392b}
.tt .tt-now{display:grid;grid-template-columns:10px minmax(0,1fr);gap:8px;align-items:start;font-size:12.5px;margin-bottom:9px}.tt .tt-now i{width:9px;height:9px;border-radius:50%;background:#c8ced6;margin-top:4px}.tt .tt-now.on i{background:#3fba6c}.tt .tt-now .mut{font-size:11.5px}.tt .tt-off{display:flex;flex-wrap:wrap;gap:4px 10px;padding:5px 0;font-size:12.5px;border-bottom:1px solid var(--line)}
#ttw .st.warn{color:#b26b00}
.tt .tt-cal td .tt-lk,.tt .tt-lockbtn{border:0;background:none;padding:0;cursor:pointer;color:var(--muted);font-size:12px}.tt .tt-cal td .tt-lk{position:absolute;right:8px;top:7px;opacity:.45}.tt .tt-cal td .tt-lk:hover,.tt .tt-cal td .tt-lk.on{opacity:1}
.tt .tt-ppl{display:flex;flex-wrap:wrap;gap:6px 22px;padding:0 26px 22px;font-size:13px}.tt .tt-ppl a{color:#2a9fd6}.tt table.tt-pjt{border-collapse:collapse;font-size:12.5px;margin:14px 26px 4px;width:calc(100% - 52px)}.tt table.tt-pjt td,.tt table.tt-pjt th{padding:4px 14px 4px 0;text-align:right;font-weight:400;background:none;text-transform:none;letter-spacing:0;border:0}.tt table.tt-pjt td:first-child,.tt table.tt-pjt th:first-child{text-align:left}.tt table.tt-pjt th{color:var(--muted)}
.tt .tt-wait{opacity:.45;pointer-events:none}.tt .tt-lockd{margin:12px 26px 0;padding:8px 12px;border:1px solid var(--line);border-radius:5px;background:var(--panel2);font-size:12.5px}
.tt .tt-start{margin:16px 26px;padding:14px 18px;border:1px solid #43bfec;border-radius:6px}.tt .tt-start ol{margin:8px 0 8px 20px;padding:0;line-height:1.7}.ttv .tt-inf button.tt-mn{color:#2a9fd6;margin-right:10px}.ttv .tt-inf button.tt-mn.on{color:inherit;font-weight:600}.ttv .tt-inf select{max-width:100%}
#ttdayp table{width:100%;border-collapse:collapse}#ttdayp td{padding:5px 0}#ttdayp td+td{text-align:right}#ttdayp tr.p td{color:var(--muted);font-size:12.5px;padding:2px 0 2px 16px}
@media(max-width:900px){.tt{grid-template-columns:1fr}.tt .tt-side{border-top:1px solid var(--line)}.tt .tt-hr{grid-template-columns:repeat(3,minmax(0,1fr))}.tt .tt-hr .tt-lab{grid-column:1/-1}.tt .tt-cal{padding:10px 6px;overflow-x:auto}.tt .tt-cal td{height:58px;padding:4px}.tt .tt-cal td .tt-v{right:3px;font-size:12px}.ttv{grid-template-columns:1fr;overflow:auto;align-content:start}.ttv .tt-pic{padding:44px 12px 12px}.ttv .tt-pic img{max-height:60vh}}`;
document.head.appendChild(css);

/* ================= admin pages ================= */
IC.ttclock="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2M9 1h6";
if(!NAV.some(n=>n[0]==="tracker")){const i=NAV.findIndex(n=>n[0]==="insights");NAV.splice(i<0?NAV.length-1:i,0,["tracker","Time Tracker","ttclock"]);}
/* staff see the page as "My Time" once an admin tracks them (or they have earlier time) */
/* the database part of Dec 26 2026 (migration 20261226193000) is in: My Time for staff, moving and deleting blocks, offline time with a start,
   projects in reports, weekly limits, who is working now. Until then the page leaves these out */
const FULL=()=>!!(W.st&&W.st.week_secs!=null);
const canOpen=()=>isAdmin()||FULL()&&!!(W.st.tracked||W.st.has_data);
function railLink(){const r=document.getElementById("rail");if(!r)return;let a=r.querySelector('[data-r="tracker"]');
  if(!a){a=document.createElement("a");a.href="#tracker";a.dataset.r="tracker";a.innerHTML=ic("ttclock")+"<span>Time Tracker</span>";const b=r.querySelector('[data-r="insights"]');r.insertBefore(a,b||null);if(typeof window.cxFolderRail==="function")window.cxFolderRail()}
  const sp=a.querySelector("span"),nm=isAdmin()?"Time Tracker":"My Time";if(sp&&sp.textContent!==nm)sp.textContent=nm;
  a.style.display=canOpen()?"":"none"}
setInterval(railLink,1500);

const T=(window.TT_ST=window.TT_ST||{tab:"summary",month:null,day:null,user:"",users:null,rfrom:null,rto:null});
const today=()=>ymd(new Date());
async function users(force){
  if(!isAdmin()){if(!W.st)W.st=await quiet("state",{source:"web"});T.users=[{email:W.st.email,name:W.st.name||BOOT.me.name||"",tracked:true,active:true}];T.user=T.sumUser=W.st.email;return T.users}
  if(!T.users||force)T.users=await api("users");return T.users}
async function projNames(){if(!T.projs)T.projs=isAdmin()?(await api("projects")).filter(p=>p.active).map(p=>p.name):(W.st.projects||[]);return T.projs}
const projOpts=(list,sel)=>`<option value="">No project</option>`+[...new Set([...(list||[]),sel].filter(Boolean))].map(p=>`<option${p===sel?" selected":""}>${esc(p)}</option>`).join("");
const mayOffline=()=>isAdmin()||!!(W.st&&W.st.tracked&&W.st.can_offline);
const limBar=(secs,lim)=>{const p=lim?secs/36/lim:0;return lim?`<div class="tt-lim${p>=100?" over":p>=85?" near":""}" title="${Math.round(p)}% of the weekly limit"><span style="width:${Math.min(100,p)}%"></span></div>`:""};
const uName=e=>{const u=(T.users||[]).find(x=>x.email===e);return u?(u.demo?u.name:u.name+(dupName(u)?" ("+e+")":"")):e};
const dupName=u=>(T.users||[]).filter(x=>x.name===u.name).length>1;
const hasData=u=>u.active||u.tracked||u.taho||u.role==="tahometer";
const userOpts=(sel,all)=>(all?`<option value="">All</option>`:"")+(T.users||[]).filter(hasData).map(u=>`<option value="${esc(u.email)}"${u.email===sel?" selected":""}>${esc(uName(u.email))}${u.tracked||u.taho||u.role==="tahometer"?"":" (not tracked)"}</option>`).join("");
/* the build of tracker/desktop on main puts both files in this release (.github/workflows/time-tracker-desktop.yml) */
const APP_REL="https://github.com/dmytrotsepelev-tech/moving-crm/releases/download/time-tracker-app/",APP_WIN=APP_REL+"Elite-Time-Tracker-Setup.exe",APP_MAC=APP_REL+"Elite-Time-Tracker.dmg";

const PERSON='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.3" aria-hidden="true"><circle cx="12" cy="8.500" r="4"/><path d="M4.500 21c.6-4.300 3.700-6.500 7.500-6.500s6.900 2.200 7.500 6.500"/></svg>';
function frame(title,bar,body){
  const adm=isAdmin(),tabs=[["summary","Summary"],["activity","Activity"],["projects","Projects"],["users","Users"],["reports","Reports"]].filter(t=>adm||!/^(projects|users)$/.test(t[0]));
  return `<div class="tt"><div class="tt-main"><nav class="tt-tabs">${tabs.map(t=>`<a href="#" data-act="tttab" data-t="${t[0]}" class="${T.tab===t[0]?"on":""}">${t[1]}</a>`).join("")}</nav>
  <div class="tt-ban">${esc(title)}</div>${bar?`<div class="tt-bar">${bar}</div>`:""}${body}</div>
  <aside class="tt-side"><div class="tt-me"><div class="tt-av">${PERSON}</div><div><b>${esc(adm?BOOT.me.name||"":W.st.name||BOOT.me.name||"")}</b><div class="mut sml">${adm?"administrator":"time reporter"}</div></div></div>
   ${mayOffline()?`<button class="tt-pill" data-act="ttoffline">Add offline time</button>`:""}${W.st&&W.st.tracked&&W.hidden?`<button class="tt-pill" data-act="ttshow">Show timer</button>`:""}
   ${adm||W.st&&W.st.tracked?`<h4>${adm?"Track time":"Computer app"}</h4><p>To keep track of the whole computer, download the app. It takes the screenshots by itself. Sign in with the CRM email and password.</p>
   <p>${ic("box")} <a href="${APP_WIN}">Windows app</a></p><p>${ic("box")} <a href="${APP_MAC}">Mac app</a></p>`:""}
   ${adm?`${FULL()?`<h4>Working now</h4><div id="ttnow">${nowHtml()}</div>`:""}
   <h4>Screenshots</h4><p>Kept in the CRM's private file storage. Admins can open them${FULL()?", and each person can open their own":""}.</p>
   <h4>Tahometer history</h4><p>Days tracked in Tahometer were copied in with their screenshots and show here like any other day.</p>`
   :`<h4>This week</h4><p>${hmin(W.st.week_secs)}${W.st.week_limit?` of ${hrs(W.st.week_limit)} h`:""}</p>${limBar(W.st.week_secs,W.st.week_limit)}
   <h4>What is this?</h4><p>Your own tracked time. Only you and the office can see it. Times are Pacific time.</p><p>Total time is what the timer counted plus offline time. Active time is the part with keyboard or mouse use.</p>`}</aside></div>`}

/* ---- Working now (admin): refreshed every minute while the Time Tracker is open ---- */
function nowHtml(){const l=T.now;if(!l)return `<p class="sml">${T.nowErr?"Could not load. It tries again in a minute.":"Loading…"}</p>`;if(!l.length)return `<p class="sml">Nobody is tracked yet. Turn it on in Users.</p>`;
  return l.map(u=>{const seen=u.last?new Date(u.last).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"never";
    return `<div class="tt-now${u.live?" on":""}"><i></i><div><a href="#" data-act="ttuopen" data-e="${esc(u.email)}">${esc(u.name)}</a><div class="mut">${u.live?"Working"+(u.project?" on "+esc(u.project):""):"Off · last "+esc(seen)}</div>
      <div class="mut">Today ${hm(u.today_secs)} · week ${hm(u.week_secs)}${u.week_limit?" of "+hrs(u.week_limit)+" h":""}</div>${limBar(u.week_secs,u.week_limit)}</div></div>`}).join("")}
async function loadNow(){if(!isAdmin()||!document.getElementById("ttnow"))return;try{T.now=await quiet("now");T.nowErr=false}catch(_){T.nowErr=true}
  const b=document.getElementById("ttnow");if(b)b.innerHTML=nowHtml()}
setInterval(()=>{if(!document.hidden)loadNow()},60000);

/* a slow answer never replaces a page that was opened after it */
let REQ=0;const waiting=()=>document.querySelectorAll(".tt .tt-hrs,.tt .tt-cal,.tt .tt-selbar,.tt .tt-list").forEach(x=>x.classList.add("tt-wait"));
VIEWS.tracker=async()=>{
  const v=$("#view"),req=++REQ,stale=()=>req!==REQ||v.dataset.cur!=="tracker";waiting();
    if(typeof MODE!=="undefined"&&MODE!=="rest"){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>Time Tracker</h2><p class="mut">Open the CRM in a browser and sign in to use the Time Tracker.</p></div>`;return}
  if(isAdmin()&&!FULL())W.st=await quiet("state",{source:"web"});
  if(!isAdmin()){W.st=await quiet("state",{source:"web"});if(!canOpen()){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>My Time</h2><p class="mut">Time tracking is not turned on for you. Ask the office.</p></div>`;return}
    if(/^(projects|users)$/.test(T.tab))T.tab="summary"}
  await users();
  if(!T.user){const t=(T.users||[]).find(u=>u.tracked);T.user=t?t.email:""}
  const f={summary,activity,projects,usersPage,reports}[T.tab==="users"?"usersPage":T.tab]||summary;
  let html;try{html=await f()}catch(e){if(stale())return;throw e}
  if(stale())return;v.innerHTML=html;loadNow();if(T.tab==="activity")selDraw();
};
ACT.ttshow=()=>{W.hidden=false;draw(true);route()};
ACT.tttab=el=>{T.tab=el.dataset.t;if(T.tab==="activity"&&T.sumUser)T.user=T.sumUser;T.sel=new Set();route()};
/* opened straight at #tracker: the CRM routes before this file loads, so route again once it is ready */
{let n=0;const rt=setInterval(()=>{n++;const v=document.getElementById("view");if(n>40){clearInterval(rt);return}
  if(typeof BOOT!=="undefined"&&BOOT&&v&&v.dataset.cur){clearInterval(rt);if((location.hash||"").slice(1)==="tracker"&&v.dataset.cur!=="tracker")route()}},500)}

/* ---- Summary: month calendar ---- */
async function summary(){
  const m=T.month||today().slice(0,7);T.month=m;
  const d=await api("summary",{month:m,email:T.sumUser||""});
  const first=new Date(m+"-01T12:00:00Z"),dow=(first.getUTCDay()+6)%7,start=addDays(m+"-01",-dow);
  const lk=new Set(d.locks||[]),off=d.off||{},adm=isAdmin(),
    tots=d.grid?d.people.reduce((a,x)=>({s:a.s+x.secs,o:a.o+x.off}),{s:0,o:0}):{s:Object.values(d.days||{}).reduce((a,x)=>a+x,0),o:0};/* a database without migration 20261227040000 sends the month's days only and has no week locks */
  let rows="",day=start;
  for(let w=0;w<6;w++){let tot=0,cells="";const wk=day;
    for(let i=0;i<7;i++){const s=(d.days||{})[day]||0,o=off[day]||0;tot+=s;const lab=day===today()?"TODAY":day.slice(8)==="01"||(w===0&&i===0)?new Date(day+"T12:00:00Z").toLocaleDateString("en-US",{month:"long",day:"numeric",timeZone:"UTC"}):+day.slice(8);
      cells+=`<td class="${day.slice(0,7)!==m?"tt-out":i>4?"tt-we":""}${day===today()?" tt-td":""}">${lab}${s?`<span class="tt-v" data-act="ttday" data-d="${day}" title="Timer ${hm(s-o)} · offline ${hm(o)}">${hm(s)}</span>`:""}</td>`;day=addDays(day,1)}
    const on=lk.has(wk),done=day<=today();
    rows+=`<tr>${cells}<td class="tt-wk">${adm&&d.grid&&done&&(tot||on)?`<button class="tt-lk${on?" on":""}" data-act="ttlock" data-d="${wk}" data-on="${on?0:1}" title="${on?"Locked: nobody can add, move or delete time in this week. Click to open it.":"Lock this week, so nobody can add, move or delete time in it"}" aria-label="${on?"Open this week":"Lock this week"}">${on?"🔒":"🔓"}</button>`:on?`<span class="tt-lk on" title="This week is locked">🔒</span>`:""}${tot?hm(tot):""}</td></tr>`;if(day.slice(0,7)>m)break}
  const bar=`<div class="tt-nv"><button data-act="ttmon" data-n="-1" aria-label="Previous month">←</button><input type="month" value="${m}" data-chg="ttmonth" aria-label="Month"><button data-act="ttmon" data-n="1" aria-label="Next month">→</button></div>
   ${adm?`<label class="sml mut">Users: <select data-chg="ttsumuser">${userOpts(T.sumUser||"",true)}</select></label>`:""}
   <div class="tt-sum">This month: <b>${hmin(tots.s+tots.o)}</b>${tots.o?` (offline ${hmin(tots.o)})`:""}</div>`;
  const ppl=adm&&(d.people||[]).length>1?`<div class="tt-ppl">${d.people.map(x=>`<span><a href="#" data-act="ttsumpick" data-e="${esc(x.email)}">${esc(uName(x.email))}</a> <b>${hm(x.secs+x.off)}</b></span>`).join("")}</div>`:"";
  return frame(adm?"User Summary":"My Time",bar,startCard()+`<div class="tt-cal"><table><thead><tr>${["Mo","Tu","We","Th","Fr","Sa","Su","Week"].map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`+ppl)}
/* shown to a tracked person until their first time with this timer is in */
function startCard(){if(!W.st||!W.st.tracked||(W.st.used??W.st.week_secs>0))return "";
  return `<div class="tt-start"><b>Start tracking here instead of Tahometer</b><ol><li>Download the <a href="${APP_WIN}">Windows app</a> or the <a href="${APP_MAC}">Mac app</a> and open it.</li><li>Sign in with your CRM email and password.</li><li>Press the play button on the small dark timer when you begin, and pause when you stop.</li></ol>
   <span class="mut sml">Windows may say it does not know the app: choose More info, then Run anyway. While the timer runs, the office sees your time, how much the keyboard and mouse are used, window names and a screenshot about every ${+W.st.shot_min||10} minutes. Nothing is recorded while it is paused.</span></div>`}
CHG.ttmonth=el=>{if(/^\d{4}-\d\d$/.test(el.value)){T.month=el.value;route()}};
ACT.ttsumpick=el=>{T.sumUser=T.user=el.dataset.e;route()};
ACT.ttlock=async el=>{const on=el.dataset.on==="1";if(!confirm(on?"Lock this week? Nobody can add, move or delete time in it until you open it again.":"Open this week again?"))return;
  try{await api("week_lock",{day:el.dataset.d,on});toast(on?"Week locked":"Week open again");route()}catch(e){fail(e)}};
/* a click on a day's hours: who worked, on what, timer and offline; a name opens that day */
async function dayPop(day){try{
  const rows=await api("report",{from:day,to:day,email:T.sumUser||""}),by=repGroup(rows,"person");
  if(by.length===1){openDay(day,by[0].k);return}
  modal(`<h3>${esc(dayLabel(day))}</h3><div id="ttdayp"><table>${by.map(g=>`<tr><td><a href="#" data-act="ttdayuser" data-d="${day}" data-e="${esc(g.k)}"><b>${esc(g.label)}</b></a></td><td><b>${hm(g.sum.secs+g.sum.off)}</b></td></tr>${repGroup(g.rows,"project").map(x=>`<tr class="p"><td>${esc(x.label)}</td><td>${hm(x.sum.secs+x.sum.off)}${x.sum.off?` (${hm(x.sum.secs)} timer, ${hm(x.sum.off)} offline)`:""}</td></tr>`).join("")}`).join("")}</table></div>
   <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn" data-act="closemodal">Close</button></div>`)}catch(e){fail(e)}}
function openDay(day,e){T.day=day;T.user=e;T.sel=new Set();T.tab="activity";route()}
ACT.ttdayuser=el=>{closeModal();openDay(el.dataset.d,el.dataset.e)};
ACT.ttmon=el=>{const [y,mo]=(T.month||today().slice(0,7)).split("-").map(Number);const d=new Date(Date.UTC(y,mo-1+(+el.dataset.n),1));T.month=d.toISOString().slice(0,7);route()};
CHG.ttsumuser=el=>{T.sumUser=el.value;if(el.value)T.user=el.value;route()};
ACT.ttday=el=>T.sumUser||!isAdmin()?openDay(el.dataset.d,T.sumUser||T.user):dayPop(el.dataset.d);

/* ---- Activity: one person, one day ---- */
let SHOTS=[],DAY=null;
T.sel=T.sel||new Set();
async function activity(){
  const day=T.day||today(),who=T.user;T.day=day;
  if(!who)return frame("Online activity","",`<div class="tt-empty">Nobody is tracked yet. Turn tracking on for someone in Users.</div>`);
  const [d,projs]=await Promise.all([api("activity",{day,email:who}),projNames()]);d.day=day;d.who=who;if(day!==T.day||who!==T.user)return "";DAY=d;
  if(!FULL())(d.offline||[]).forEach(o=>{o.mine=true;o.old=true});
  let slots=d.slots||[],shots=d.shots||[],off=d.offline||[];const dels=d.deleted||[],adm=isAdmin(),canDel=adm||!!W.st.can_delete;
  /* time per project of the day, then the page is narrowed to the picked project */
  const pj={};slots.forEach(s=>{const x=pj[s.project||""]=pj[s.project||""]||{s:0,o:0};x.s+=s.secs});off.forEach(o=>{const x=pj[o.project||""]=pj[o.project||""]||{s:0,o:0};x.o+=o.minutes*60});
  const pjk=Object.keys(pj).sort();if(T.pf!=null&&!pjk.includes(T.pf))T.pf=null;
  if(T.pf!=null){slots=slots.filter(s=>(s.project||"")===T.pf);off=off.filter(o=>(o.project||"")===T.pf);const ok=new Set(slots.map(s=>new Date(s.slot).getTime()));shots=shots.filter(s=>ok.has(slotStart(new Date(s.taken_at).getTime())))}
  const pjHtml=Object.keys(pj).length&&(pjk.length>1||pjk[0])?`<table class="tt-pjt"><tr><th>Project</th><th>Timer</th><th>Offline</th><th>Total</th></tr>${pjk.map(k=>`<tr><td>${esc(k||"No project")}</td><td>${hm(pj[k].s)}</td><td>${pj[k].o?hm(pj[k].o):"—"}</td><td><b>${hm(pj[k].s+pj[k].o)}</b></td></tr>`).join("")}</table>`:"";
  const lockd=d.locked;
  const tot=slots.reduce((a,s)=>a+s.secs,0),act=slots.reduce((a,s)=>a+s.active,0),kb=slots.reduce((a,s)=>a+s.kb,0),ms=slots.reduce((a,s)=>a+s.mouse,0),offS=off.reduce((a,o)=>a+o.minutes*60,0);
  const mons=[...new Set(shots.map(s=>s.monitor||"A"))].sort();if(!mons.includes(T.mon))T.mon=mons[0]||"A";
  shots=mons.length>1?shots.filter(s=>(s.monitor||"A")===T.mon):shots;
  await signShots(shots);SHOTS=shots;
  const bySlot={},delBy={},offBy={};slots.forEach(s=>{bySlot[ptKey(new Date(s.slot))]=s});dels.forEach(s=>{delBy[ptKey(new Date(s.slot))]=s});
  off.forEach(o=>{if(!o.start_at)return;const a=new Date(o.start_at).getTime(),b=a+(o.span||o.minutes)*60000;for(let t=slotStart(a);t<b;t+=600000)if(ymd(new Date(t))===day||t<a)offBy[ptKey(new Date(Math.max(t,a)))]=o});
  const shotBy={};shots.forEach((s,i)=>{const k=ptKey(new Date(s.taken_at));(shotBy[k]=shotBy[k]||[]).push(i)});
  T.sel=new Set([...T.sel].filter(x=>slots.some(s=>s.slot===x)));
  const keys=[bySlot,shotBy,delBy,offBy].flatMap(o=>Object.keys(o)).map(Number);
  let rows="";
  if(keys.length){const h0=Math.floor(Math.min(...keys)/6),h1=Math.floor(Math.max(...keys)/6);
    for(let h=h0;h<=h1;h++){let hs=0,hk=0,hmo=0,cells="";const hSlots=[];
      for(let j=0;j<6;j++){const k=h*6+j,s=bySlot[k],x=delBy[k],o=offBy[k],si=shotBy[k]||[];if(s){hs+=s.secs;hk+=s.kb;hmo+=s.mouse;hSlots.push(s.slot)}
        const shot=si.length?shots[si[0]]:null,t=shot?ptParts(new Date(shot.taken_at)):null,tl=t?`${t.h%12||12}:${pad(t.m)}`:`${h%12||12}:${j}0`;
        const pct=s?pctOf(s.active,s.secs):0,sel=s&&T.sel.has(s.slot);
        cells+=`<div class="tt-cell${sel?" sel":""}"><div class="tt-t"><label>${s&&FULL()?`<input type="checkbox" class="tt-ck" data-chg="ttsel" data-s="${esc(s.slot)}" aria-label="Select ${tl}"${sel?" checked":""}>`:""}${tl}</label><i>${s?"+"+Math.round(s.secs/60)+"m":""}</i></div>
          ${shot&&!(x&&!s)?`<div class="tt-img" data-act="ttshot" data-i="${si[0]}" title="${esc(shot.title||"")}" style="background-image:url('${esc(shot.thumb||"")}')">${shot.thumb?"":"open"}</div>`
            :s?`<div class="tt-img">no screenshot</div>`
            :x?`<div class="tt-img del">Deleted by ${esc(x.by||"")}<br>−${Math.round(x.secs/60)}m${adm?`<a href="#" data-act="ttrestore" data-s="${esc(x.slot)}">Restore</a>`:""}</div>`
            :o?`<div class="tt-img off" title="${esc(o.note||"")}">offline<br>${esc((o.note||"").slice(0,28))}</div>`:`<div class="tt-img idle">timer<br>is off</div>`}
          ${s?pcs(pctOf(s.kb,s.secs),pctOf(s.mouse,s.secs),pct):""}${s&&s.project||o&&!s&&o.project?`<div class="tt-pj">${esc((s||o).project)}</div>`:""}</div>`}
      const h12=((h+11)%12)+1,ap=h<12?"AM":"PM";
      rows+=`<div class="tt-hr"><div class="tt-lab"><b>${h12}</b> ${ap}<i>+${Math.round(hs/60)}m</i>${hs?pcs(pctOf(hk,hs),pctOf(hmo,hs)):""}${hSlots.length&&FULL()?`<div><a href="#" data-act="ttselhour" data-s="${esc(hSlots.join(","))}">Select hour</a></div>`:""}</div>${cells}</div>`}}
  const bar=`<div class="tt-nv"><button data-act="ttdaynav" data-n="-1" aria-label="Previous day">←</button><span>${dayLabel(day)}</span><input type="date" value="${day}" max="${today()}" data-chg="ttdate" aria-label="Go to a day"><button data-act="ttdaynav" data-n="1" aria-label="Next day">→</button></div>
   <div class="tt-sum">Total day time: <b>${hmin(tot+offS)}</b>${offS?` (offline ${hmin(offS)})`:""}<br>Active: <b>${hmin(act)} (${pctOf(act,tot)}%)</b><br>Productivity: keyboard <b>${pctOf(kb,tot)}%</b> · mouse <b>${pctOf(ms,tot)}%</b></div>
   ${adm?`<label class="sml mut">User: <select data-chg="ttuser">${userOpts(T.user,false)}</select></label>`:""}
   ${pjk.length>1?`<label class="sml mut">Project: <select data-chg="ttpf"><option value="*">All</option>${pjk.map(k=>`<option value="${esc(k)}"${T.pf===k?" selected":""}>${esc(k||"No project")}</option>`).join("")}</select></label>`:""}
   ${mons.length>1?`<label class="sml mut">Monitor: <select data-chg="ttmon2">${mons.map(m=>`<option${m===T.mon?" selected":""}>${esc(m)}</option>`).join("")}</select></label>`:""}
   ${slots.length&&FULL()?`<a href="#" class="sml" data-act="ttselhour" data-s="${esc(slots.map(s=>s.slot).join(","))}">Select all</a>`:""}`;
  const offHtml=off.length?`<div class="tt-list"><b class="sml">Offline time</b>${off.map(o=>`<div class="tt-off"><b>${o.start_at?`${pt(o.start_at)} – ${pt(new Date(o.start_at).getTime()+(o.span||o.minutes)*60000)}`:o.old?"Offline":"No start time"}</b><span>${hmin(o.minutes*60)}${o.span>o.minutes?` <span class="mut">(${o.span-o.minutes} min already counted by the timer)</span>`:""}</span><span>${esc(o.note||"")}</span>${o.project?`<span class="mut">${esc(o.project)}</span>`:""}<span class="mut">added by ${esc(o.added_by||"")}</span>
     ${o.mine&&!lockd?`${o.old?"":`<a href="#" data-act="ttoffedit" data-id="${o.id}">Edit</a> `}<a href="#" data-act="ttoffdel" data-id="${o.id}">Remove</a>`:""}</div>`).join("")}</div>`:"";
  const logHtml=(d.log||[]).length?`<div class="tt-list" style="padding-top:0"><b class="sml">Changes to this day</b>${d.log.map(l=>`<div class="mut sml">${esc(new Date(l.at).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}))} · ${esc(l.by||"")} ${esc(l.what)}</div>`).join("")}</div>`:"";
  const selbar=`<div class="tt-selbar" id="ttselbar" style="display:none"><b id="ttseltxt"></b><label>Move to <select id="ttmoveto"><option value="*">Choose a project</option>${projOpts(projs,"")}</select></label><button class="btn sm pri" data-act="ttmove">Move</button>${canDel?`<button class="btn sm" data-act="ttdelblocks" style="color:#d0392b">Delete time</button>`:""}<a href="#" data-act="ttselnone">Clear</a></div>`;
  const lockHtml=lockd?`<div class="tt-lockd">🔒 This week is locked: time in it cannot be added, moved or deleted.${adm?` <a href="#" data-act="ttlock" data-d="${weekStart(day)}" data-on="0">Open it</a>`:""}</div>`:"";
  return frame(adm?"Online activity":"My activity",bar,lockHtml+pjHtml+(rows?`<div class="tt-hrs">${rows}</div>`:`<div class="tt-empty">No time tracked on this day.</div>`)+offHtml+logHtml+(lockd?"":selbar))}
/* keyboard (blue) and mouse (green) use, like under Tahometer's screenshots */
const pcs=(k,m,a)=>`<div class="tt-pc" title="Keyboard ${k}%${a!=null?`, active ${a}%`:""}"><div class="g"><span style="height:${k}%"></span></div><em>${k}% ⌨</em></div><div class="tt-pc m" title="Mouse ${m}%"><div class="g"><span style="height:${m}%"></span></div><em>${m}% ◧</em></div>`;
const ptKey=d=>{const p=ptParts(d);return p.h*6+Math.floor(p.m/10)};
ACT.ttdaynav=el=>{T.day=addDays(T.day||today(),+el.dataset.n);T.sel=new Set();route()};
CHG.ttdate=el=>{if(/^\d{4}-\d\d-\d\d$/.test(el.value)&&el.value>"2015"){T.day=el.value;T.sel=new Set();route()}};CHG.ttpf=el=>{T.pf=el.value==="*"?null:el.value;T.sel=new Set();route()};
CHG.ttuser=el=>{T.user=el.value;if(T.sumUser)T.sumUser=el.value;T.sel=new Set();route()};
CHG.ttmon2=el=>{T.mon=el.value;route()};
/* ticking blocks: move them to another project, or delete them together with their minutes (like Tahometer) */
const selSecs=()=>((DAY&&DAY.slots)||[]).filter(s=>T.sel.has(s.slot)).reduce((a,s)=>a+s.secs,0);
function selDraw(){const b=document.getElementById("ttselbar");if(!b)return;const n=T.sel.size;b.style.display=n?"":"none";const t=document.getElementById("ttseltxt");if(t)t.textContent=`${n} block${n===1?"":"s"} · ${hmin(selSecs())}`;
  document.querySelectorAll(".tt-ck").forEach(c=>{const on=T.sel.has(c.dataset.s);c.checked=on;c.closest(".tt-cell").classList.toggle("sel",on)})}
CHG.ttsel=el=>{el.checked?T.sel.add(el.dataset.s):T.sel.delete(el.dataset.s);selDraw()};
ACT.ttselhour=el=>{const l=el.dataset.s.split(","),all=l.every(x=>T.sel.has(x));l.forEach(x=>all?T.sel.delete(x):T.sel.add(x));selDraw()};
ACT.ttselnone=()=>{T.sel=new Set();selDraw()};
/* always for the person whose day is on the screen, even when another one was just picked in the list */
async function blocks(op,slots,extra,done){try{await api(op,{email:DAY.who,slots,...(extra||{})});T.sel=new Set();T.users=isAdmin()?null:T.users;toast(done);route()}catch(e){fail(e)}}
ACT.ttmove=()=>{const p=$("#ttmoveto").value,n=T.sel.size;if(p==="*"){toast("Choose a project first",true);return}blocks("blocks_move",[...T.sel],{project:p},`${n} block${n===1?"":"s"} moved to ${p||"no project"}`)};
ACT.ttdelblocks=()=>{const n=T.sel.size;if(!confirm(`Delete ${n} block${n===1?"":"s"}? ${hmin(selSecs())} and the screenshots are taken off ${isAdmin()?uName(DAY.who)+"'s":"your"} time.${isAdmin()?" You can restore them here later.":" Only an admin can bring them back."}`))return;blocks("blocks_delete",[...T.sel],null,"Time deleted")};
ACT.ttrestore=el=>blocks("blocks_restore",[el.dataset.s],null,"Time restored");
ACT.ttoffdel=async el=>{if(!confirm("Remove this offline time?"))return;try{await api("offline_remove",{id:+el.dataset.id});route()}catch(e){fail(e)}};

/* screenshot pictures: sb:<path> = private storage (signed link for 1 hour), gdrive:<id> = Google Drive (opens for the signed-in Google account) */
async function signShots(shots){
  const sb=shots.filter(s=>/^sb:/.test(s.path)),gd=shots.filter(s=>/^gdrive:/.test(s.path));
  gd.forEach(s=>{const id=s.path.slice(7);s.thumb=`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w400`;s.full=`https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1920`;s.link=`https://drive.google.com/file/d/${encodeURIComponent(id)}/view`});
  if(!sb.length)return;
  try{if(SESS&&SESS.expires_at-Date.now()<60000&&typeof refreshSess==="function")await refreshSess();
    const r=await fetch(CFG.url+"/storage/v1/object/sign/tracker",{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:3600,paths:sb.map(s=>s.path.slice(3))})});
    const j=await r.json();if(Array.isArray(j))j.forEach((x,i)=>{if(x&&x.signedURL){const u=CFG.url+"/storage/v1"+x.signedURL;sb[i].thumb=u;sb[i].full=u;sb[i].link=u}})}catch(e){console.warn("tracker: sign",e)}}

ACT.ttshot=el=>viewer(+el.dataset.i);
function viewer(i){
  const s=SHOTS[i];if(!s)return;const t0=new Date(s.taken_at).getTime(),mates=((DAY&&DAY.shots)||[]).filter(x=>Math.abs(new Date(x.taken_at)-t0)<90000),mns=[...new Set(mates.map(x=>x.monitor||"A"))].sort(),blk=((DAY&&DAY.slots)||[]).find(q=>new Date(q.slot).getTime()===slotStart(t0));document.querySelectorAll(".ttv").forEach(x=>x.remove());
  const t=new Date(s.taken_at);const when=t.toLocaleString("en-US",{timeZone:TZ,weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  const w=document.createElement("div");w.className="ttv";w.innerHTML=`<div class="tt-pic"><button class="tt-bk" data-x="close">‹ Back</button>
   ${i>0?`<button class="tt-ar l" data-x="prev" aria-label="Previous">‹</button>`:""}<img src="${esc(s.full||s.thumb||"")}" alt="Screenshot">${i<SHOTS.length-1?`<button class="tt-ar r" data-x="next" aria-label="Next">›</button>`:""}</div>
   <div class="tt-inf"><h4>Monitors</h4><div>${mns.length>1?mns.map(m=>`<button class="tt-mn${m===(s.monitor||"A")?" on":""}" data-x="mon" data-m="${esc(m)}">${m===(s.monitor||"A")?"☑":"☐"} ${esc(m)}</button>`).join(""):"☑ "+esc(s.monitor||"A")}</div><h4 style="margin-top:16px">Information</h4><div>${esc(when)}</div><div>${esc(uName(DAY&&DAY.who||T.user))}</div>${blk?`<div>Project: ${esc(blk.project||"none")}</div>`:""}
   <div>${esc(s.title||"no title")}</div>${s.activity!=null?`<div>Activity ${+s.activity}%</div>`:""}<div class="mut sml">${/^gdrive:/.test(s.path)?"Saved in Google Drive":"Saved in CRM file storage"}${s.link?` · <a href="${esc(s.link)}" target="_blank" rel="noopener">Open</a>`:""}</div>
   ${blk&&FULL()&&!DAY.locked?`<h4 style="margin-top:16px">Move these 10 minutes to</h4><select data-mv><option value="*">Choose a project</option>${projOpts(T.projs,"")}</select>`:""}
   ${!(DAY&&DAY.locked)&&(isAdmin()||W.st&&W.st.can_delete)?`<h4 style="margin-top:16px">Manage</h4>${isAdmin()?`<div><button data-x="del">Delete picture only</button></div>`:""}${FULL()?`<div><button data-x="delblock">Delete with its 10 minutes</button></div>`:""}`:""}</div>`;
  document.body.appendChild(w);
  const mv=w.querySelector("[data-mv]");if(mv)mv.onchange=()=>{if(mv.value==="*")return;w.remove();blocks("blocks_move",[blk.slot],{project:mv.value},"Moved to "+(mv.value||"no project"))};
  w.addEventListener("click",async e=>{const x=e.target.closest("[data-x]");if(!x)return;const a=x.dataset.x;
    if(a==="close")w.remove();else if(a==="prev")viewer(i-1);else if(a==="next")viewer(i+1);
    else if(a==="mon"){const m=x.dataset.m;T.mon=m;const l=DAY.shots.filter(q=>(q.monitor||"A")===m);await signShots(l);SHOTS=l;let n=0;l.forEach((q,j)=>{if(Math.abs(new Date(q.taken_at)-t0)<Math.abs(new Date(l[n].taken_at)-t0))n=j});viewer(n);route()}
    else if(a==="delblock"){const k=slotStart(t.getTime()),b=((DAY&&DAY.slots)||[]).find(q=>new Date(q.slot).getTime()===k);if(!b){toast("No time was counted around this screenshot",true);return}
      if(!confirm(`Delete this screenshot and the ${hmin(b.secs)} counted with it?`))return;w.remove();blocks("blocks_delete",[b.slot],null,"Time deleted")}
    else if(a==="del"){if(!confirm("Delete this screenshot?"+(/^gdrive:/.test(s.path)?" It is removed from the CRM; the file stays in your Google Drive.":"")))return;
      try{const r=await api("shot_delete",{id:s.id});if(r&&r.path&&/^sb:/.test(r.path))await fetch(CFG.url+"/storage/v1/object/tracker",{method:"DELETE",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({prefixes:[r.path.slice(3)]})});
        w.remove();route()}catch(err){fail(err)}}});
  const key=e=>{if(!document.body.contains(w)){document.removeEventListener("keydown",key);return}if(e.key==="Escape")w.remove();if(e.key==="ArrowLeft"&&i>0)viewer(i-1);if(e.key==="ArrowRight"&&i<SHOTS.length-1)viewer(i+1)};
  document.addEventListener("keydown",key)}

/* ---- Offline time: exact start, minutes, what it was, project (like Tahometer) ---- */
async function offForm(o){try{
  const projs=await projNames(),st=o&&o.start_at?ptParts(new Date(o.start_at)):null;T.offId=o?o.id:null;
  modal(`<h3>${o?"Change":"Add"} offline time</h3><p class="mut sml">Work away from the computer: a call, a meeting, an estimate visit. Times are Pacific time.</p>
  <div class="grid">${isAdmin()?`<label>User<select id="tto_u"${o?" disabled":""}>${userOpts(T.user,false)}</select></label>`:""}${fld("Day","tto_d",o?T.day:T.tab==="activity"&&T.day||today(),"date")}${FULL()?fld("Started at","tto_t",st?pad(st.h)+":"+pad(st.m):"","time"):""}${fld("Minutes","tto_m",o?(o.span||o.minutes):"30","number")}${fld("What were you doing","tto_n",o?o.note:"")}${FULL()?`<label>Project<select id="tto_p">${projOpts(projs,o&&o.project)}</select></label>`:""}</div>
  <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ttoffsave">${o?"Save":"Add"}</button></div>`)}catch(e){fail(e)}}
ACT.ttoffline=()=>offForm(null);
ACT.ttoffedit=el=>{const o=((DAY&&DAY.offline)||[]).find(x=>x.id===+el.dataset.id);if(o)offForm(o)};
const offDone=r=>r&&r.already>0?`Offline time saved: ${r.minutes} min. ${r.already} min were already counted by the timer.`:"Offline time saved";
ACT.ttoffsave=async()=>{try{const u=$("#tto_u"),x={email:u?u.value:"",day:$("#tto_d").value,minutes:$("#tto_m").value,note:$("#tto_n").value},r=await(FULL()?api("offline_save",{...x,id:T.offId||"",time:$("#tto_t").value,project:$("#tto_p").value}):api("offline_add",x));closeModal();toast(offDone(r));route()}catch(e){fail(e)}};
if(!ACT.closemodal)ACT.closemodal=()=>closeModal();

/* ---- Projects ---- */
async function projects(){
  const list=await api("projects");T.projs=null;
  const body=`<div class="tt-list"><div style="display:flex;gap:8px;margin-bottom:12px"><input id="ttp_n" placeholder="New project name" style="max-width:260px"><button class="btn pri" data-act="ttpadd">+ New Project</button></div>
   ${list.length?list.map(p=>`<div class="tt-urow"><div class="tt-av">${ic("box")}</div><div><div class="tt-nm">${esc(p.name)}${p.active?"":' <span class="mut sml">(archived)</span>'}</div><div class="mut">Last 30 days: ${hm(p.secs)}${FULL()?` · this week ${hm(p.week_secs)}`:""}${p.week_limit?` of ${hrs(p.week_limit)} h${p.week_secs>p.week_limit*3600?` · <span style="color:#d0392b">${hm(p.week_secs-p.week_limit*3600)} over</span>`:""}`:""}</div>${limBar(p.week_secs,p.week_limit)}</div>
     <div class="tt-ctl">${FULL()?`<label>Hours a week <input type="number" min="1" step="1" placeholder="none" value="${p.week_limit??""}" data-chg="ttplim" data-id="${p.id}" data-n="${esc(p.name)}"></label>`:""}<a href="#" data-act="ttpren" data-id="${p.id}" data-n="${esc(p.name)}">Rename</a><a href="#" data-act="ttparch" data-id="${p.id}" data-n="${esc(p.name)}" data-a="${p.active?0:1}">${p.active?"Archive":"Restore"}</a></div></div>`).join(""):`<p class="mut">No projects yet.</p>`}
   <p class="mut sml">Staff can pick a project on their timer; reports show time per project.${FULL()?" Hours a week is a budget for everyone together: the bar turns orange near it and red over it, nobody is stopped. Renaming keeps the time already tracked.":""}</p></div>`;
  return frame("Projects","",body)}
ACT.ttpadd=async()=>{const n=$("#ttp_n").value.trim();if(!n)return;try{await api("project_save",{name:n});route()}catch(e){fail(e)}};
ACT.ttpren=async el=>{const n=prompt("Project name",el.dataset.n);if(!n)return;try{await api("project_save",{id:el.dataset.id,name:n});route()}catch(e){fail(e)}};
CHG.ttplim=async el=>{try{await api("project_save",{id:el.dataset.id,name:el.dataset.n,week_limit:el.value});toast("Saved");route()}catch(e){fail(e)}};
ACT.ttparch=async el=>{try{await api("project_save",{id:el.dataset.id,name:el.dataset.n,active:el.dataset.a==="1"});route()}catch(e){fail(e)}};

/* ---- Users ---- */
/* screenshot check for the admin: today's screenshots, the last one, and 10-minute blocks of today's time with none */
function shotLine(u){const last=u.last_shot?new Date(u.last_shot):null,ago=last?Math.round((Date.now()-last)/60000):null;
  const live=u.live,late=live&&(ago===null||ago>2*(+u.shot_min||10)+5);
  const miss=+u.blocks_noshot_today||0,tot=+u.blocks_today||0;
  const lastTxt=last?last.toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"never";
  return `<div class="sml" style="margin-top:3px;color:${late||miss>2?"#d33":"#3a9a5b"}">Screenshots today ${+u.shots_today||0} · last ${esc(lastTxt)}${tot?` · ${miss} of ${tot} ten-minute blocks today without a screenshot`:""}${late?" · running now without screenshots":""}</div>`}
async function usersPage(){
  const list=await users(true);
  const arch=T.uArch===true;
  const shown=list.filter(u=>arch?!(u.active||u.tracked):(u.active||u.tracked));
  const body=`<div class="tt-list">${shown.map(u=>{const seen=u.last_seen?new Date(u.last_seen).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"never";
    return `<div class="tt-urow usr"><div class="tt-av">${PERSON}</div><div><div class="tt-nm">${esc(uName(u.email))}${u.live?` <span class="sml" style="color:#3a9a5b">● working now</span>`:""}</div>
      <div class="mut">${u.demo?"Test data":u.role==="tahometer"?"Tahometer history (no CRM sign-in)":esc(u.role==="admin"?"Administrator":"Time reporter")} · last activity ${esc(seen)} · today ${hm(u.today_secs)} · this week ${hm(u.week_secs)}${u.week_limit?` of ${hrs(u.week_limit)} h`:""}</div>${limBar(u.week_secs,u.week_limit)}${u.role==="tahometer"||u.demo||!u.tracked?"":shotLine(u)}</div>
      ${u.role==="tahometer"?`<div class="tt-ctl"><a href="#" data-act="ttuopen" data-e="${esc(u.email)}">Activity</a></div>`:`<div class="tt-ctl"><a href="#" data-act="ttuopen" data-e="${esc(u.email)}">Activity</a><label><input type="checkbox" data-chg="ttutrack" data-e="${esc(u.email)}"${u.tracked?" checked":""}> Tracked</label>
       <label>Screenshot every <select data-chg="ttushot" data-e="${esc(u.email)}">${[10,30,60,120].map(n=>`<option value="${n}"${+u.shot_min===n?" selected":""}>${n<60?n+" min":n/60+" h"}</option>`).join("")}</select></label>
       <label>Hourly rate $<input type="number" step="0.5" value="${u.hourly_rate??""}" data-chg="tturate" data-e="${esc(u.email)}"></label>
       ${FULL()?`<label title="The timer stops when the week reaches this many hours">Weekly limit <input type="number" min="1" max="168" step="1" placeholder="none" value="${u.week_limit??""}" data-chg="ttulim" data-e="${esc(u.email)}"> h</label>
       <label><input type="checkbox" data-chg="ttuperm" data-k="can_offline" data-e="${esc(u.email)}"${u.can_offline?" checked":""}> Can add offline time</label><label><input type="checkbox" data-chg="ttuperm" data-k="can_delete" data-e="${esc(u.email)}"${u.can_delete?" checked":""}> Can delete own time</label>`:""}</div>`}</div>`}).join("")||`<p class="mut">Nobody here.</p>`}
    <p class="mut sml">Turning Tracked on shows that person the Start / Pause square in the CRM the next time they open it. Nobody is tracked until you turn it on.${FULL()?" Tracked people also get a My Time page with their own hours and screenshots (never the rate or pay). With a weekly limit the timer warns in the last hour and stops at the limit.":""}</p></div>`;
  const all=list.filter(u=>u.active||u.tracked);
  const bar=`<span class="sml"><a href="#" data-act="ttuarch" data-a="0" style="${arch?"":"color:inherit;font-weight:600"}">Active</a> · <a href="#" data-act="ttuarch" data-a="1" style="${arch?"color:inherit;font-weight:600":""}">Archive</a></span>`;
  return frame(`Users ${all.filter(u=>u.tracked).length}/${all.length}`,bar,body)}
ACT.ttuarch=el=>{T.uArch=el.dataset.a==="1";route()};
ACT.ttuopen=el=>{T.user=el.dataset.e;if(T.sumUser)T.sumUser=T.user;T.day=today();T.sel=new Set();T.tab="activity";route()};
CHG.ttutrack=async el=>{if(el.checked&&!confirm("Turn time tracking on for "+uName(el.dataset.e)+"? They will see the Start / Pause square and screenshots will be taken while their timer runs.")){el.checked=false;return}
  try{await api("user_save",{email:el.dataset.e,tracked:el.checked});T.users=null;toast(el.checked?"Tracking on":"Tracking off")}catch(e){el.checked=!el.checked;fail(e)}};
CHG.ttushot=async el=>{try{await api("user_save",{email:el.dataset.e,shot_min:+el.value});T.users=null;toast("Saved")}catch(e){fail(e);route()}};
CHG.ttulim=async el=>{try{await api("user_save",{email:el.dataset.e,week_limit:el.value});T.users=null;toast(el.value?"Weekly limit saved":"Weekly limit removed");route()}catch(e){fail(e);route()}};
CHG.ttuperm=async el=>{try{await api("user_save",{email:el.dataset.e,[el.dataset.k]:el.checked});T.users=null;toast("Saved")}catch(e){el.checked=!el.checked;fail(e)}};
CHG.tturate=async el=>{try{await api("user_save",{email:el.dataset.e,hourly_rate:el.value});T.users=null;toast("Saved")}catch(e){fail(e);route()}};

/* ---- Reports ---- */
function weekStart(s){const d=new Date(s+"T12:00:00Z");return addDays(s,-((d.getUTCDay()+6)%7))}
/* one row per person, day and project comes from the server; the page groups it any way the person picks */
const REP_BY=[["person","Person"],["project","Project"],["day","Day"],["week","Week"],["month","Month"],["hours","Start and end of work"]];
const repKey={person:r=>r.email,project:r=>r.project||"",day:r=>r.day,week:r=>weekStart(r.day),month:r=>r.day.slice(0,7)};
const repLab={person:k=>uName(k),project:k=>k||"No project",day:k=>dayLabel(k),week:k=>{const f=x=>new Date(x+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"});return f(k)+" – "+f(addDays(k,6))},month:k=>new Date(k+"-01T12:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"})};
const rateOf=e=>{const u=(T.users||[]).find(x=>x.email===e);return u&&u.hourly_rate!=null?+u.hourly_rate:null};
/* totals of a set of rows; pay is only known for people with a rate, noRate says somebody in the group has none */
function repSum(rows){const b={secs:0,off:0,active:0,kb:0,mouse:0,pay:0,rated:false,noRate:false};
  rows.forEach(r=>{b.secs+=r.secs;b.off+=r.offline_secs;b.active+=r.active;b.kb+=r.kb;b.mouse+=r.mouse;const q=rateOf(r.email);if(q!=null){b.rated=true;b.pay+=(r.secs+r.offline_secs)/3600*q}else b.noRate=true});return b}
function repGroup(rows,by){const g={};rows.forEach(r=>{const k=repKey[by](r);(g[k]=g[k]||[]).push(r)});
  const ks=Object.keys(g);/^(day|week|month)$/.test(by)?ks.sort():ks.sort((a,b)=>repLab[by](a).localeCompare(repLab[by](b)));return ks.map(k=>({k,label:repLab[by](k),rows:g[k],sum:repSum(g[k])}))}
const repRowsShown=()=>(T.repRows||[]).filter(r=>(!T.repUser||r.email===T.repUser)&&(!T.repProj||(T.repProj==="-"?!r.project:r.project===T.repProj)));
async function reports(){
  const t=today(),adm=isAdmin();if(!T.rfrom){T.rfrom=weekStart(t);T.rto=t}
  if(!T.repBy||(!adm&&T.repBy==="person"))T.repBy=adm?"person":"day";
  if(T.rfrom>T.rto)[T.rfrom,T.rto]=[T.rto,T.rfrom];
  const [rr,hh,sv]=await Promise.all([api("report",{from:T.rfrom,to:T.rto,email:adm?"":T.user}),T.repBy==="hours"?api("hours",{from:T.rfrom,to:T.rto,email:adm?"":T.user}):[],T.saved?T.saved:quiet("reports_list").catch(()=>null)/* null: not in this database yet */]);
  T.repRows=rr;T.hours=hh;T.saved=sv;
  const hoursBy=T.repBy==="hours",rows=repRowsShown(),by=hoursBy?"day":T.repBy,sub=by==="person"?"day":adm?"person":"project",groups=repGroup(rows,by),all=repSum(rows);
  const pay=b=>b.rated?"$"+b.pay.toFixed(2)+(b.noRate?"*":""):"—";
  const cells=(b,rate)=>`<td>${hm(b.secs)}</td><td>${b.off?hm(b.off):"—"}</td><td><b>${hm(b.secs+b.off)}</b></td><td>${pctOf(b.active,b.secs)}%</td><td>${pctOf(b.kb,b.secs)}%</td><td>${pctOf(b.mouse,b.secs)}%</td>${adm?`<td>${rate??""}</td><td>${pay(b)}</td>`:""}`;
  const body=hoursBy?hoursHtml(all,pay):groups.length?`<div class="tt-list" style="overflow-x:auto"><table class="tt-rep"><thead><tr><th>${esc(REP_BY.find(x=>x[0]===by)[1])}</th><th>Tracked</th><th>Offline</th><th>Total</th><th>Active</th><th>Keyboard</th><th>Mouse</th>${adm?"<th>Rate</th><th>Pay</th>":""}</tr></thead><tbody>
    ${groups.map(g=>{const q=by==="person"?rateOf(g.k):null,open=T.repOpen===by+g.k,inner=open?repGroup(g.rows,sub==="project"&&by==="project"?"day":sub):[];
      return `<tr><td><a href="#" data-act="ttrepu" data-k="${esc(by+g.k)}" aria-expanded="${open}">${open?"▾":"▸"} ${esc(g.label)}</a></td>${cells(g.sum,by==="person"?(q!=null?"$"+q.toFixed(2):"—"):"")}</tr>${inner.map(x=>`<tr class="mut"><td style="padding-left:24px">${esc(x.label)}</td>${cells(x.sum)}</tr>`).join("")}`}).join("")}</tbody>
    <tfoot><tr><td>Total</td>${cells(all)}</tr></tfoot></table>
    <p class="mut sml" style="margin-top:10px">Click a line to open it. Hours are Pacific time.${adm&&all.noRate&&all.rated?" * Somebody in this line has no hourly rate, so their pay is not in it.":""}${adm&&!all.rated?" Pay shows once a person has an hourly rate in Users.":""}</p></div>`:`<div class="tt-empty">No time tracked in this range.</div>`;
  const people=[...new Set(T.repRows.map(r=>r.email))],projs=[...new Set(T.repRows.map(r=>r.project).filter(Boolean))].sort();
  if(T.repUser&&!people.includes(T.repUser))people.push(T.repUser);if(T.repProj&&T.repProj!=="-"&&!projs.includes(T.repProj))projs.push(T.repProj);
  const bar=`<label class="sml">From <input type="date" value="${T.rfrom}" data-chg="ttrf"></label><label class="sml">To <input type="date" value="${T.rto}" data-chg="ttrt"></label>
   <span class="sml"><a href="#" data-act="ttrq" data-q="tw">This week</a> · <a href="#" data-act="ttrq" data-q="lw">Last week</a> · <a href="#" data-act="ttrq" data-q="tm">This month</a> · <a href="#" data-act="ttrq" data-q="lm">Last month</a></span>
   <label class="sml">Group by <select data-chg="ttrby">${REP_BY.filter(x=>(adm||x[0]!=="person")&&(FULL()||x[0]!=="project")&&(x[0]!=="hours"||T.saved)).map(x=>`<option value="${x[0]}"${x[0]===T.repBy?" selected":""}>${x[1]}</option>`).join("")}</select></label>
   ${adm?`<label class="sml">Person <select data-chg="ttrperson"><option value="">Everyone</option>${people.map(e=>`<option value="${esc(e)}"${e===T.repUser?" selected":""}>${esc(uName(e))}</option>`).join("")}</select></label>`:""}
   ${FULL()?`<label class="sml">Project <select data-chg="ttrproj"><option value="">All</option><option value="-"${T.repProj==="-"?" selected":""}>No project</option>${projs.map(p=>`<option${p===T.repProj?" selected":""}>${esc(p)}</option>`).join("")}</select></label>`:""}
   <button class="btn sm" data-act="ttxlsx">Export Excel</button><button class="btn sm" data-act="ttcsv">Export CSV</button>
   <span class="sml">${(T.saved||[]).length?`Saved: ${T.saved.map(s=>`<a href="#" data-act="ttrsaved" data-id="${s.id}">${esc(s.name)}</a> <button class="tt-lockbtn" data-act="ttrsavedel" data-id="${s.id}" title="Delete this saved report" aria-label="Delete ${esc(s.name)}">✕</button>`).join(" · ")} · `:""}${T.saved?`<a href="#" data-act="ttrsave">Save this report</a>`:""}</span>`;
  return frame((adm?"Activity Reports":"My Reports")+" · "+repSpan(),bar,body)}
const repSpan=()=>{const g=x=>new Date(x+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});return T.rfrom===T.rto?g(T.rfrom):g(T.rfrom)+" – "+g(T.rto)};
/* start and end of work: one line per day and person. A project filter does not apply: the start of the day is the start of the day */
const hoursRows=()=>(T.hours||[]).filter(r=>!T.repUser||r.email===T.repUser).sort((a,b)=>a.day<b.day?-1:a.day>b.day?1:uName(a.email).localeCompare(uName(b.email)));
function hoursHtml(){const adm=isAdmin(),l=hoursRows(),q=r=>rateOf(r.email),sum=l.reduce((a,r)=>a+r.secs+r.offline_secs,0),pay=l.reduce((a,r)=>a+(q(r)||0)*(r.secs+r.offline_secs)/3600,0);
  return l.length?`<div class="tt-list" style="overflow-x:auto"><table class="tt-rep"><thead><tr><th>Day</th>${adm?"<th>Person</th>":""}<th>Start</th><th>End</th><th>Worked</th><th>Breaks</th>${adm?"<th>Pay</th>":""}</tr></thead><tbody>${l.map(r=>{const t=r.secs+r.offline_secs,gap=r.start&&r.end?Math.max(0,(new Date(r.end)-new Date(r.start))/1000-t):0;
    return `<tr><td><a href="#" data-act="ttdayuser" data-d="${r.day}" data-e="${esc(r.email)}">${dayLabel(r.day)}</a></td>${adm?`<td>${esc(uName(r.email))}</td>`:""}<td>${r.start?pt(r.start):"—"}</td><td>${r.end?pt(r.end):"—"}</td><td><b>${hm(t)}</b></td><td>${gap>=60?hm(gap):"—"}</td>${adm?`<td>${q(r)!=null?"$"+(q(r)*t/3600).toFixed(2):"—"}</td>`:""}</tr>`}).join("")}</tbody>
    <tfoot><tr><td>Total</td>${adm?"<td></td>":""}<td></td><td></td><td>${hm(sum)}</td><td></td>${adm?`<td>${pay?"$"+pay.toFixed(2):"—"}</td>`:""}</tr></tfoot></table><p class="mut sml" style="margin-top:10px">Click a day to open it. Start and end come from the 10-minute blocks, so they can be a few minutes off. Times are Pacific.</p></div>`:`<div class="tt-empty">No time tracked in this range.</div>`}
/* saved reports: only the person who saved one sees it */
ACT.ttrsave=async()=>{const n=prompt("Name for this report",REP_BY.find(x=>x[0]===T.repBy)[1]);if(!n||!n.trim())return;
  try{await api("report_save",{name:n,cfg:{q:T.repQ||"",from:T.rfrom,to:T.rto,by:T.repBy,user:T.repUser||"",proj:T.repProj||""}});T.saved=null;toast(T.repQ?"Report saved. It always opens with fresh dates.":"Report saved");route()}catch(e){fail(e)}};
ACT.ttrsaved=el=>{const s=(T.saved||[]).find(x=>x.id===+el.dataset.id);if(!s)return;const c=s.cfg||{};T.repBy=c.by;T.repUser=c.user||"";T.repProj=c.proj||"";T.repOpen=null;if(c.q)repRange(c.q);else{T.rfrom=c.from;T.rto=c.to;T.repQ=""}route()};
ACT.ttrsavedel=async el=>{if(!confirm("Delete this saved report?"))return;try{await api("report_delete",{id:+el.dataset.id});T.saved=null;route()}catch(e){fail(e)}};
CHG.ttrby=el=>{T.repBy=el.value;T.repOpen=null;route()};CHG.ttrperson=el=>{T.repUser=el.value;route()};CHG.ttrproj=el=>{T.repProj=el.value;route()};
/* a date that is not complete, or a range over a year, never replaces the page with an error */
function repDates(a,b,el){if(!/^\d{4}-\d\d-\d\d$/.test(a)||!/^\d{4}-\d\d-\d\d$/.test(b)||a<"2015"||b<"2015")return;
  if(Math.abs(new Date(b)-new Date(a))>370*864e5){toast("Pick a range of one year or less",true);el.value=el.dataset.chg==="ttrf"?T.rfrom:T.rto;return}T.rfrom=a;T.rto=b;T.repQ="";route()}
CHG.ttrf=el=>repDates(el.value,T.rto,el);CHG.ttrt=el=>repDates(T.rfrom,el.value,el);
ACT.ttrepu=el=>{T.repOpen=T.repOpen===el.dataset.k?null:el.dataset.k;route()};
ACT.ttrq=el=>{repRange(el.dataset.q);route()};
function repRange(q){const t=today();T.repQ=q;
  if(q==="tw"){T.rfrom=weekStart(t);T.rto=t}else if(q==="lw"){T.rfrom=addDays(weekStart(t),-7);T.rto=addDays(weekStart(t),-1)}
  else if(q==="tm"){T.rfrom=t.slice(0,7)+"-01";T.rto=t}else{const f=new Date(t.slice(0,7)+"-01T12:00:00Z");f.setUTCMonth(f.getUTCMonth()-1);T.rfrom=f.toISOString().slice(0,10);T.rto=addDays(t.slice(0,7)+"-01",-1)}}
const h2=s=>Math.round(s/36)/100;
/* the lines of the report on the screen, and every day behind them */
function repSheets(){const adm=isAdmin(),rows=repRowsShown(),nm=REP_BY.find(x=>x[0]===T.repBy)[1],cols=["Tracked hours","Offline hours","Total hours","Active %","Keyboard %","Mouse %"].concat(adm?["Pay $"]:[]);
  const vals=b=>[h2(b.secs),h2(b.off),h2(b.secs+b.off),pctOf(b.active,b.secs),pctOf(b.kb,b.secs),pctOf(b.mouse,b.secs)].concat(adm?[b.rated?Math.round(b.pay*100)/100:""]:[]);
  if(T.repBy==="hours")return Array(2).fill({name:"Start and end",rows:[["Day","Person","Start","End","Worked hours"].concat(adm?["Pay $"]:[]),...hoursRows().map(r=>{const t=r.secs+r.offline_secs,q=rateOf(r.email);return [r.day,uName(r.email),r.start?pt(r.start):"",r.end?pt(r.end):"",h2(t)].concat(adm?[q!=null?Math.round(q*t/36)/100:""]:[])})]}).slice(0,1);
  return [{name:"By "+nm.toLowerCase(),rows:[[nm,...cols],...repGroup(rows,T.repBy).map(g=>[g.label,...vals(g.sum)]),["Total",...vals(repSum(rows))]]},
    {name:"Every day",rows:[["Person","Day","Project",...cols],...rows.map(r=>[uName(r.email),r.day,r.project||"",...vals(repSum([r]))])]}]}
function save(blob,ext){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`time-tracker_${T.rfrom}_${T.rto}.${ext}`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
/* a cell that starts with = + - @ would run as a formula in a spreadsheet: written as text */
const csvCell=v=>typeof v==="number"?String(v):'"'+String(v??"").replace(/^(?=[=+\-@\t\r])/,"'").replace(/"/g,'""')+'"';
ACT.ttcsv=()=>save(new Blob(["\ufeff"+repSheets().slice(-1)[0].rows.map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv"}),"csv");
ACT.ttxlsx=()=>save(xlsx(repSheets()),"xlsx");
/* a real .xlsx file without a library: a plain (uncompressed) zip of the few parts Excel needs */
function xlsx(sheets){
  const x=v=>String(v??"").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])),col=i=>String.fromCharCode(65+i),H='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',M="http://schemas.openxmlformats.org/";
  const files={"[Content_Types].xml":`${H}<Types xmlns="${M}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`,
    "_rels/.rels":`${H}<Relationships xmlns="${M}package/2006/relationships"><Relationship Id="rId1" Type="${M}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml":`${H}<workbook xmlns="${M}spreadsheetml/2006/main" xmlns:r="${M}officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${x(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels":`${H}<Relationships xmlns="${M}package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="${M}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length+1}" Type="${M}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml":`${H}<styleSheet xmlns="${M}spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`};
  sheets.forEach((s,i)=>{const w=s.rows[0].map((_,c)=>Math.min(40,Math.max(...s.rows.map(r=>String(r[c]??"").length))+2));
    files[`xl/worksheets/sheet${i+1}.xml`]=`${H}<worksheet xmlns="${M}spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((n,c)=>`<col min="${c+1}" max="${c+1}" width="${n}" customWidth="1"/>`).join("")}</cols><sheetData>${s.rows.map((r,ri)=>{const st=ri===0||r[0]==="Total"&&ri===s.rows.length-1?' s="1"':"";return `<row r="${ri+1}">${r.map((v,c)=>v===""||v==null?"":typeof v==="number"?`<c r="${col(c)}${ri+1}"${st}><v>${v}</v></c>`:`<c r="${col(c)}${ri+1}" t="inlineStr"${st}><is><t xml:space="preserve">${x(v)}</t></is></c>`).join("")}</row>`}).join("")}</sheetData></worksheet>`});
  const enc=new TextEncoder(),tab=Array.from({length:256},(_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0}),crc=u=>{let c=0xFFFFFFFF;for(const b of u)c=tab[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0};
  const parts=[],dir=[];let at=0,n=0;
  for(const [name,txt] of Object.entries(files)){const nb=enc.encode(name),d=enc.encode(txt),head=new Uint8Array(26),v=new DataView(head.buffer);
    v.setUint16(0,20,true);v.setUint16(2,0x800,true);v.setUint16(8,0x21,true);v.setUint32(10,crc(d),true);v.setUint32(14,d.length,true);v.setUint32(18,d.length,true);v.setUint16(22,nb.length,true);
    parts.push(new Uint8Array([80,75,3,4]),head,nb,d);const tail=new Uint8Array(14);new DataView(tail.buffer).setUint32(10,at,true);
    dir.push(new Uint8Array([80,75,1,2,20,0]),head,tail.slice(0,14),nb);at+=30+nb.length+d.length;n++}
  const size=dir.reduce((a,b)=>a+b.length,0),end=new Uint8Array(22),e=new DataView(end.buffer);end.set([80,75,5,6]);e.setUint16(8,n,true);e.setUint16(10,n,true);e.setUint32(12,size,true);e.setUint32(16,at,true);
  return new Blob([...parts,...dir,end],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"})}

/* ================= the timer square (people with tracking on) =================
   v5 (Daniel, Dec 20: "make sure it's not paused unless the mouse stops moving for 15 minutes"); v6 (Dec 20, "between 5 and 15 minutes, whichever Tahometer does"): 10 minutes, as Tahometer:
   - time is counted by the clock, not by timer ticks, so a background tab (Chrome slows its timers) keeps full time;
   - a running timer keeps running when the CRM page reloads or moves to another page (screenshots need one click to come back,
     because the browser only shares the screen after a click);
   - it pauses by itself only after IDLE_MIN (10) minutes with no keyboard or mouse anywhere on the computer (Chrome's idle detection,
     asked once on Start), when the screen is locked that long, or when the computer slept; the idle minutes are taken back off. */
const IDLE_MIN=10;
const W={st:null,run:false,stream:null,video:null,slots:{},kbAt:0,msAt:0,ticker:null,beatT:null,nextShot:0,lastShot:0,owner:false,proj:localStorage.getItem("tt_proj")||"",
  lastTick:0,sysActive:false,sysAt:0,idleDet:null,idleOk:false,resumed:false,open:false,away:null,baseToday:0,baseWeek:0};
const TAB=Math.random().toString(36).slice(2);
/* this browser's own mark, so a second computer of the same person is recognised */
let DEV="";try{DEV=localStorage.getItem("tt_dev")||"";if(!DEV)localStorage.setItem("tt_dev",DEV="w"+TAB+Date.now().toString(36))}catch(_){DEV="w"+TAB}
function slotStart(t){return Math.floor(t/600000)*600000}
function slotAt(t){const k=slotStart(t);return W.slots[k]=W.slots[k]||{secs:0,active:0,kb:0,mouse:0,dirty:true}}
function cur(){return slotAt(Date.now())}
/* seconds counted here since the server's last total */
const fresh=only=>Object.entries(W.slots).reduce((a,[k,v])=>a+(!only||ymd(new Date(+k))===only?v.secs-(v.base||0):0),0);
function todaySecs(){return Math.max(0,W.baseToday+fresh(today()))}
function weekSecs(){return Math.max(0,W.baseWeek+fresh())}
const limitSecs=()=>W.st&&W.st.week_limit?+W.st.week_limit*3600:0;
const lastInput=()=>Math.max(W.kbAt,W.msAt,W.sysActive?Date.now():W.sysAt);
const saveRun=()=>{try{localStorage.setItem("tt_run",JSON.stringify({at:Date.now(),tab:TAB}))}catch(_){}};
/* time the server does not have yet is kept on this computer, so a dropped connection or a closed browser loses nothing */
/* a block belongs to the project that had most of it */
const projOf=v=>{let b=v.proj||"",n=-1;for(const [k,s] of Object.entries(v.pj||{}))if(s>n||s===n&&k===v.proj){b=k;n=s}return b};
const dirtyList=()=>Object.entries(W.slots).filter(([,v])=>v.dirty).map(([k,v])=>({slot:new Date(+k).toISOString(),secs:v.secs,active:Math.min(v.active,v.secs),kb:Math.min(v.kb,v.secs),mouse:Math.min(v.mouse,v.secs),project:projOf(v)}));
function savePend(exact){try{const l=dirtyList();if(l.length)localStorage.setItem("tt_pend",JSON.stringify({email:W.st.email,exact:!!exact||!!W.exact,slots:l}));else localStorage.removeItem("tt_pend")}catch(_){}}
async function flushPend(){let p=null;try{p=JSON.parse(localStorage.getItem("tt_pend")||"null")}catch(_){}
  if(!p||!(p.slots||[]).length||!SESS||(p.email||"")!==String((SESS.email||BOOT.me.email||"")).toLowerCase())return;
  try{const b={source:"web",late:"1",dev:DEV,slots:p.slots};if(p.exact)b.exact=true;await quiet("beat",b);localStorage.removeItem("tt_pend")}catch(e){console.warn("tracker: kept time",e)/* stays here until the CRM takes it */}}
/* away window, like Tahometer's: after an idle pause it asks what the person was doing; Add counts it as offline time, Skip does not */
const AWAY_MAX=12*3600000;
function setAway(a){W.away=a;try{a?localStorage.setItem("tt_away",JSON.stringify({...a,email:W.st.email})):localStorage.removeItem("tt_away")}catch(_){}}
function back(){const a=W.away;if(!a||a.to||Date.now()-a.at<1500)return;const to=Date.now();if(to-a.from<60000||to-a.from>AWAY_MAX){setAway(null);return}setAway({...a,to});W.open=true;draw(true)}

/* totals and blocks as the CRM has them; blocks this page still has to send stay as they are */
function takeState(){const keepS={};for(const [k,v] of Object.entries(W.slots))if(v.dirty)keepS[k]=v;
  W.slots={};(W.st.slots||[]).forEach(s=>{const k=new Date(s.slot).getTime();W.slots[k]={secs:s.secs,active:s.active,kb:s.kb,mouse:s.mouse,base:s.secs,kept:s.secs,dirty:false,pj:{[s.project||""]:s.secs}}});
  for(const [k,v] of Object.entries(keepS)){const s=W.slots[k];v.base=s?s.base:0;if(!s||v.secs>s.secs)W.slots[k]=v}
  W.baseToday=W.st.today_secs||0;W.baseWeek=W.st.week_secs||0;W.day=today();clockOk(W.st.now);fixProj()}
/* the CRM keeps the clock: a computer that is far off would put the time on the wrong hours */
function clockOk(now){const m=now?Math.round((Date.now()-new Date(now))/60000):0;W.clockBad=Math.abs(m)>10?`This computer's clock is ${Math.abs(m)} minutes ${m>0?"ahead":"behind"}. Set it right, then press Start.`:"";
  if(W.clockBad&&W.run){W.open=true;pause(W.clockBad)}else if(/^This computer's clock/.test(W.err))W.err=W.clockBad;return !W.clockBad}
function fixProj(name){const l=W.st.projects||[];if(!W.proj||l.includes(W.proj))return;W.proj=name||"";localStorage.setItem("tt_proj",W.proj)}
/* fresh limits, projects and permissions before every Start, and when a paused page is still open on the next day */
async function refresh(){if(W.run)return;const st=await quiet("state",{source:"web"});if(W.run)return;W.st=st;if(st.tracked)takeState()}
async function widgetBoot(){
  if(W.booted)return;if(typeof MODE==="undefined"||MODE!=="rest"||typeof BOOT==="undefined"||!BOOT||!SESS)return;W.booted=true;
  await flushPend();
  try{W.st=await quiet("state",{source:"web"})}catch(e){if((W.tries=(W.tries||0)+1)<5){W.booted=false;setTimeout(widgetBoot,60000)}return}
  railLink();
  if(!W.st||!W.st.tracked)return;
  takeState();
  try{const a=JSON.parse(localStorage.getItem("tt_away")||"null");if(a&&a.email===W.st.email&&Date.now()-a.from<AWAY_MAX){W.away={from:a.from,to:a.to,at:a.at}}else localStorage.removeItem("tt_away")}catch(_){}
  /* today's total from the server already includes this source's slots, so count only what is added from now on */
  document.addEventListener("keydown",()=>{W.kbAt=Date.now();back()},true);
  ["mousemove","mousedown","wheel","touchstart"].forEach(ev=>document.addEventListener(ev,()=>{W.msAt=Date.now();back()},{capture:true,passive:true}));
  window.addEventListener("online",()=>{if(dirtyList().length)beat(false)});
  document.addEventListener("click",e=>{if(W.open&&!e.target.closest("#ttw")){W.open=false;draw(true)}},true);
  window.addEventListener("beforeunload",()=>{if(W.run){savePend();beat(true);saveRun();localStorage.removeItem("tt_owner")}});
  setInterval(()=>{if(!W.run){if(W.day!==today()&&Date.now()-(W.dayTry||0)>60000){W.dayTry=Date.now();refresh().then(()=>{if(/^Weekly limit/.test(W.err)&&weekSecs()<limitSecs())W.err="";draw()}).catch(()=>{})}draw()}},5000);
  setInterval(()=>{if(!W.run&&dirtyList().length)beat(false)},60000);
  /* the timer was running a moment ago (page reloaded or reopened): keep it running */
  try{const r=JSON.parse(localStorage.getItem("tt_run")||"null");if(r&&Date.now()-r.at<3*60000&&!otherTabRunning()){W.resumed=true;await run(false)}}catch(_){}
  draw();
}
function otherTabRunning(){try{const o=JSON.parse(localStorage.getItem("tt_owner")||"null");return o&&o.tab!==TAB&&Date.now()-o.at<15000}catch(_){return false}}
const awayHtml=()=>{const a=W.away,m=Math.floor((a.to-a.from)/60000);return `<div class="aw"><b>You were away ${pt(a.from)} – ${pt(a.to)}</b>Were you working away from the computer?
  <input id="ttw_an" maxlength="300" placeholder="What were you doing? (call, meeting…)" aria-label="What were you doing"><input id="ttw_am" type="number" min="1" max="${m}" value="${m}" aria-label="Minutes" title="Minutes">${(W.st.projects||[]).length?`<select id="ttw_ap" aria-label="Project">${projOpts(W.st.projects,W.proj)}</select>`:""}
  <div class="rw"><button class="p" data-w="awadd">Add time</button><button data-w="awskip">Skip</button></div></div>`};
const svg=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const TI={play:svg("M5 2l16 10L5 22z"),pause:svg("M5 2h5v20H5zM14 2h5v20h-5z"),x:svg("M20 5.4L18.6 4 12 10.6 5.4 4 4 5.4 10.6 12 4 18.6 5.4 20l6.6-6.6 6.6 6.6 1.4-1.4-6.6-6.6z"),
  bag:svg("M20 6h-4V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2H4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2zm-6 0h-4V4h4z"),
  wrench:svg("M22 7.5a6 6 0 0 1-8 5.6L6.500 20.600a2.200 2.200 0 0 1-3.100-3.100L10.900 10A6 6 0 0 1 18.200 2.200L14.800 5.600l.700 2.900 2.900.700 3.400-3.400c.130.550.200 1.120.200 1.700z")};
/* Tahometer writes 4:26, not 04:26 */
const hm1=s=>hm(s).replace(/^0(?=\d:)/,"");
function draw(force){
  let w=document.getElementById("ttw");
  if(!w){w=document.createElement("div");w.id="ttw";document.body.appendChild(w);w.addEventListener("click",onW);
    w.addEventListener("change",e=>{if(e.target.id==="ttw_p"){W.proj=e.target.value;localStorage.setItem("tt_proj",W.proj)}});dragW(w)}
  /* never redraw under someone who is typing or picking a project */
  if(!force&&w.contains(document.activeElement)&&/^(INPUT|SELECT)$/.test(document.activeElement.tagName))return;
  const busyElse=!W.run&&otherTabRunning(),noShot=W.run&&!W.stream,ask=!!(W.away&&W.away.to),lim=limitSecs(),wk=weekSecs(),left=lim-wk;
  const recent=Date.now()-lastInput()<60000,typed=force?null:["ttw_an","ttw_am","ttw_ap"].map(id=>{const e=document.getElementById(id);return e&&e.value});
  w.classList.toggle("min",!W.open);w.classList.toggle("call",!!(noShot||W.err||ask));
  w.classList.toggle("gone",!!W.hidden&&!W.open&&!(noShot||W.err||ask));
  w.innerHTML=`<div class="tg">${busyElse?"":`<button class="pp${W.run?" on":""}" data-w="go" aria-label="${W.run?"Pause":"Start"}" title="${W.run?"Pause":"Start"}">${W.run?TI.pause:TI.play}</button>`}<span class="mini">${hm1(todaySecs())}</span><button class="x" data-w="hide" aria-label="Hide the timer" title="Hide">${TI.x}</button>${(W.st.projects||[]).length?`<button class="bc" data-w="proj" aria-label="Project" title="${W.proj?"Project: "+esc(W.proj):"Project"}">${TI.bag}</button>`:""}<button class="gr" data-w="min" aria-label="Open the timer" title="Open">${TI.wrench}</button></div>
   <div class="hd"><b>Time Tracking</b><button data-w="min" aria-label="Make small" title="Make small">✕</button></div>
   <div class="bd">${ask?awayHtml():""}<div class="tm">${hms(todaySecs())}</div>
   <div class="st${noShot||W.err?" bad":W.net||W.other?" warn":""}">${W.err?esc(W.err):W.net?"No internet, but everything is OK: your time is kept here":W.other&&W.run?"Also running on another computer or in the app. The same minutes count once.":busyElse?"Running in another CRM tab":W.run?(noShot?"Running · no screenshots":"Running · screenshots on"):"Paused"}</div>
   ${busyElse?"":`<button class="go${W.run?" pause":""}" data-w="go">${W.run?"Pause":"Start"}</button>`}
   ${noShot?`<button class="go" data-w="shots" style="margin-top:6px;background:#d33;font-size:12.5px;padding:6px 0">Turn screenshots back on</button><div class="act" style="display:block;color:#d33">The timer pauses in 2 minutes unless screenshots are on.</div>`:""}
   ${(W.st.projects||[]).length?`<select id="ttw_p" aria-label="Project"><option value="">No project</option>${W.st.projects.map(p=>`<option${p===W.proj?" selected":""}>${esc(p)}</option>`).join("")}</select>`:""}
   ${lim?`<div class="lim${left<=0?" over":left<=3600?" near":""}"><span style="width:${Math.min(100,wk*100/lim)}%"></span></div>`:""}
   <div class="act" style="${left<=3600&&lim?"color:#b26b00":""}">${FULL()?`Week ${hm(wk)}`:""}${lim?` of ${hrs(W.st.week_limit)} h`:""}${lim&&left>0&&left<=3600?` · ${Math.ceil(left/60)} min left`:""}${W.run?`<span class="${recent?"on":""}"><span class="dot"></span>activity</span>`:""}</div>
   ${canOpen()?`<div class="act"><a href="#tracker">My time</a></div>`:""}
   <div class="act" style="display:block">${W.run&&!W.idleOk?"Pauses by itself only if the computer sleeps. ":W.run?`Pauses by itself after ${IDLE_MIN} min with no keyboard or mouse. `:""}${W.run?"":"Start asks you to share your Entire screen: screenshots are required while the timer runs. "}The office may ask you to use the Elite Time Tracker app instead, which tracks the whole computer.</div></div>`;
  if(typed&&typed[0]){const e=document.getElementById("ttw_an");if(e)e.value=typed[0]}
  if(typed&&typed[2]!=null){const e=document.getElementById("ttw_ap");if(e)e.value=typed[2]}
  if(typed&&typed[1]){const e=document.getElementById("ttw_am");if(e)e.value=typed[1]}
  place(w)}
function onW(e){const b=e.target.closest("[data-w]");if(!b)return;const a=b.dataset.w;
  if(a==="hide"){if(W.run&&!W.stream){W.open=true;draw(true);return}/* no screenshots: that must be fixed first */W.hidden=true;if(!W.run)W.err="";draw(true);toast(`Timer hidden${W.run?", it keeps running":""}. ${isAdmin()?"Time Tracker":"My Time"} has a Show timer button.`)}
  if(a==="proj"){W.open=true;draw(true);const p=document.getElementById("ttw_p");if(p){p.focus();try{p.showPicker()}catch(_){}}}
  if(a==="min"){if(W.dragged){W.dragged=false;return}W.open=!W.open;draw(true)}
  if(a==="go")W.run?pause():start();
  if(a==="shots")shareScreen().then(()=>draw(true));
  if(a==="awskip"){setAway(null);draw(true)}
  if(a==="awadd")awayAdd(b)}
async function awayAdd(btn){const a=W.away,note=(document.getElementById("ttw_an")||{}).value||"",m=Math.floor(+(document.getElementById("ttw_am")||{}).value||0);
  if(!note.trim()){toast("Say what you were doing",true);return}
  if(m<1||m>Math.floor((a.to-a.from)/60000)){toast("Enter the minutes you worked, at most "+Math.floor((a.to-a.from)/60000),true);return}
  btn.disabled=true;
  try{const r=await quiet("offline_save",{email:W.st.email,start:new Date(a.from).toISOString(),minutes:m,note:note.trim(),project:(document.getElementById("ttw_ap")||{}).value||""});W.baseWeek+=r.minutes*60;setAway(null);toast(offDone(r));draw(true)}catch(e){btn.disabled=false;fail(e)}}
/* the timer stays where it was dragged, on every page */
function place(w){let p=null;try{p=JSON.parse(localStorage.getItem("tt_pos")||"null")}catch(_){}
  if(!p){w.style.left=w.style.top="auto";w.style.right=w.style.bottom="";return}
  w.style.left=w.style.top="auto";w.style.right=Math.max(0,Math.min(p.r,innerWidth-w.offsetWidth))+"px";w.style.bottom=Math.max(0,Math.min(p.b,innerHeight-w.offsetHeight))+"px"}
/* the small timer is dragged by any part of it (the open one by its dark top); a plain click beside its buttons goes to the page under it */
function dragW(w){let sx,sy,r0,b0,id=null;
  const under=e=>{w.style.pointerEvents="none";w.classList.add("thru");const x=document.elementFromPoint(e.clientX,e.clientY);w.style.pointerEvents="";w.classList.remove("thru");return x};
  const small=()=>w.classList.contains("min");
  w.addEventListener("pointerdown",e=>{if(e.button||!small()&&(!e.target.closest(".hd")||e.target.closest("button")))return;id=e.pointerId;W.dragged=false;sx=e.clientX;sy=e.clientY;const r=w.getBoundingClientRect();r0=innerWidth-r.right;b0=innerHeight-r.bottom});
  window.addEventListener("pointermove",e=>{if(id!==e.pointerId||!W.dragged&&Math.hypot(e.clientX-sx,e.clientY-sy)<5)return;
    if(!W.dragged){W.dragged=true;w.classList.add("drag");try{w.setPointerCapture(id)}catch(_){}}/* keeps following when the pointer runs over a frame or out of the window */
    localStorage.setItem("tt_pos",JSON.stringify({r:Math.max(0,Math.min(r0-(e.clientX-sx),innerWidth-w.offsetWidth)),b:Math.max(0,Math.min(b0-(e.clientY-sy),innerHeight-w.offsetHeight))}));place(w)});
  window.addEventListener("dragstart",e=>{if(id!==null)e.preventDefault()},true);/* a picture under the timer would be dragged instead */
  const end=e=>{if(id!==e.pointerId)return;id=null;w.classList.remove("drag");setTimeout(()=>{W.dragged=false},0)};
  window.addEventListener("pointerup",end);window.addEventListener("pointercancel",end);
  w.addEventListener("click",e=>{if(!small()||W.dragged||e.target.closest("button"))return;const x=under(e);if(!x||x===document.documentElement)return;const f=x.closest("input,select,textarea,[contenteditable],[tabindex]");if(f)f.focus();x.click()});
  w.addEventListener("wheel",e=>{if(!small())return;for(let x=under(e);x;x=x.parentElement)if(x.scrollHeight>x.clientHeight&&(x===document.scrollingElement||/auto|scroll/.test(getComputedStyle(x).overflowY))){x.scrollTop+=e.deltaY*(e.deltaMode?30:1);break}},{passive:true});
  window.addEventListener("resize",()=>place(w))}

/* the browser asks which screen to share; "Entire screen" lets the tracker see everything like Tahometer */
async function shareScreen(){
  W.err="";
  if(!(navigator.mediaDevices&&navigator.mediaDevices.getDisplayMedia)){W.err="This browser can't take screenshots";return}
  try{W.stream=await navigator.mediaDevices.getDisplayMedia({video:{displaySurface:"monitor",frameRate:1},audio:false,selfBrowserSurface:"include",surfaceSwitching:"exclude",monitorTypeSurfaces:"include"});
    const tr=W.stream.getVideoTracks()[0],surf=tr.getSettings&&tr.getSettings().displaySurface;
    if(surf&&surf!=="monitor"){W.stream.getTracks().forEach(t=>t.stop());W.stream=null;W.err="Please choose \"Entire screen\", not a tab or window. Press Start again.";return}
    W.noShotSince=0;
    /* stopping the share pauses the timer: no time without screenshots */
    tr.addEventListener("ended",()=>{W.stream=null;W.video=null;if(W.run)pause("Paused: screen sharing was stopped. Press Start to go on.");else draw()});
    W.video=document.createElement("video");W.video.muted=true;W.video.srcObject=W.stream;await Promise.race([W.video.play().catch(()=>{}),new Promise(r=>setTimeout(r,3000))]); /* a still screen can hold back the first picture; the timer must start anyway */
  }catch(_){W.stream=null;W.err="No screenshots: screen sharing was not allowed"}
}
/* Chrome's idle detection sees keyboard and mouse on the whole computer (it asks once, on the Start click) */
async function idleWatch(ask){
  if(W.idleDet||typeof IdleDetector==="undefined")return;
  try{let ok=false;if(ask&&IdleDetector.requestPermission)ok=(await IdleDetector.requestPermission())==="granted";
    else if(navigator.permissions){try{ok=(await navigator.permissions.query({name:"idle-detection"})).state==="granted"}catch(_){ok=false}}
    if(!ok)return;
    const d=new IdleDetector();d.addEventListener("change",()=>{const a=d.userState==="active"&&d.screenState==="unlocked";
      if(a){W.sysActive=true;W.sysAt=Date.now();back()}else{if(W.sysActive)W.sysAt=Date.now()-60000;W.sysActive=false}});
    await d.start({threshold:60000});W.idleDet=d;W.idleOk=true;W.sysActive=d.userState==="active"&&d.screenState==="unlocked";W.sysAt=Date.now()-(W.sysActive?0:60000);
  }catch(e){console.warn("tracker: idle detection",e)}
}
/* v7 (Daniel, Dec 20: screenshots on by default, not left to the salesperson): the timer runs only while the whole screen
   is shared. A browser always asks the person once per Start (no web page can skip that), so Start = share + count. */
const GRACE_MS=120000;
const limitMsg=()=>`Weekly limit of ${hrs(W.st.week_limit)} h reached. Ask the office before working more.`;
async function start(){
  if(otherTabRunning()){draw(true);return}
  if(W.starting)return;W.starting=true;try{
  if(!await firstTime())return;
  /* not waited for: the browser only opens its screen question right after the click */
  const fresh=refresh().catch(e=>{W.net=!!(e&&e.net)});
  await idleWatch(true);
  await shareScreen();
  if(!W.stream){W.err=W.err||"Screenshots are required. Press Start and share your Entire screen.";W.open=true;draw(true);return}
  await Promise.race([fresh,new Promise(r=>setTimeout(r,8000))]);
  const no=W.clockBad||(!W.st.tracked?"Time tracking is not turned on for you. Ask the office.":limitSecs()&&weekSecs()>=limitSecs()?limitMsg():"");
  if(no){W.stream.getTracks().forEach(t=>t.stop());W.stream=null;W.video=null;W.err=no;W.open=true;draw(true);return}
  W.open=!!(W.away&&W.away.to);
  await run(true);
  }finally{W.starting=false}
}
/* before the first Start in this browser: what is recorded, as the computer app also says */
function firstTime(){const k="tt_ack:"+W.st.email;if(localStorage.getItem(k))return Promise.resolve(true);
  return new Promise(done=>{modal(`<h3>This computer is tracked while the timer runs</h3><p>When you press Start, the company records:</p><ul style="margin:6px 0 6px 20px"><li>your work time</li><li>keyboard and mouse activity (how much, not what you type)</li><li>a screenshot of your screen about every ${+W.st.shot_min||10} minutes</li></ul><p class="mut">The office sees this in the CRM. Nothing is recorded while the timer is paused. Next, the browser asks to share your screen: choose Entire screen.</p>
    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" data-act="closemodal">Not now</button><button class="btn pri" id="ttackok">I understand</button></div>`);
    let ok=false;const m=document.getElementById("modal"),b=document.getElementById("ttackok");b.onclick=()=>{ok=true;localStorage.setItem(k,new Date().toISOString());closeModal();done(true)};
    const t=setInterval(()=>{if(ok||!m.classList.contains("open")||!m.contains(b)){clearInterval(t);if(!ok)done(false)}},300)})}
async function run(fresh){
  if(!W.idleDet)await idleWatch(false);
  W.run=true;W.lastTick=Date.now();W.noShotSince=0;if(fresh)W.kbAt=Math.max(W.kbAt,Date.now());planShot();
  clearInterval(W.ticker);clearInterval(W.beatT);
  W.ticker=setInterval(tick,1000);W.beatT=setInterval(()=>beat(false),60000);
  localStorage.setItem("tt_owner",JSON.stringify({tab:TAB,at:Date.now()}));saveRun();draw(true);setTimeout(()=>{if(W.run)beat(false)},3000);
}
function pause(msg,awayFrom){W.run=false;clearInterval(W.ticker);clearInterval(W.beatT);beat(false,!!msg);
  if(W.stream){W.stream.getTracks().forEach(t=>t.stop());W.stream=null}W.video=null;W.err=msg||"";localStorage.removeItem("tt_owner");localStorage.removeItem("tt_run");W.other=false;
  if(awayFrom&&W.st.can_offline)setAway({from:awayFrom,to:0,at:Date.now()});
  draw(true)}
/* take back the seconds counted after the last keyboard or mouse use */
function takeBack(from){for(const [k,v] of Object.entries(W.slots)){const a=Math.max(+k,from),b=Math.min(+k+600000,Date.now());if(b<=a)continue;
  const n=Math.min(Math.round((b-a)/1000),v.secs-(v.kept||0));if(n>0){v.secs-=n;v.dirty=true}}}
function tick(){
  const now=Date.now(),was=W.lastTick,d=Math.round((now-was)/1000);if(d<1)return;W.lastTick=now;
  /* a gap this long means the computer slept or the browser stopped the page: don't count it */
  if(d>IDLE_MIN*60){pause("Paused: the computer was asleep",was);return}
  if(limitSecs()&&weekSecs()>=limitSecs()){W.open=true;pause(limitMsg());return}
  if(W.idleOk&&now-lastInput()>=IDLE_MIN*60000){const from=lastInput();takeBack(from);pause(`Paused: no keyboard or mouse for ${IDLE_MIN} minutes`,from);return}
  if(!W.stream){if(!W.noShotSince)W.noShotSince=now;else if(now-W.noShotSince>GRACE_MS){pause("Paused: screenshots are off. Press Start and share your Entire screen.");return}}else W.noShotSince=0;
  const sys=W.idleOk&&W.sysActive;
  for(let i=d-1;i>=0;i--){const t=now-i*1000,s=slotAt(t);if(s.secs>=600)continue;s.secs++;s.dirty=true;s.proj=W.proj;s.pj=s.pj||{};s.pj[W.proj]=(s.pj[W.proj]||0)+1;
    const k=t-W.kbAt<1500,m=t-W.msAt<1500;if(k)s.kb++;if(m)s.mouse++;if(k||m||sys)s.active++}
  if(W.nextShot&&now>=W.nextShot)shot();
  localStorage.setItem("tt_owner",JSON.stringify({tab:TAB,at:now}));saveRun();if(now-(W.pendAt||0)>15000){W.pendAt=now;savePend()}
  const w=document.getElementById("ttw");if(w){const tm=w.querySelector(".tm");if(tm)tm.textContent=hms(todaySecs());const mi=w.querySelector(".mini");if(mi)mi.textContent=hm1(todaySecs());if(now%5000<1000)draw()}}
/* one screenshot at a random moment inside each N-minute window, like Tahometer */
function planShot(){const n=(W.st.shot_min||10)*60000,win=Math.floor(Date.now()/n)*n;let at=win+Math.floor(Math.random()*n);if(at<=Date.now()+5000||at-W.lastShot<n/2)at=win+n+Math.floor(Math.random()*n);W.nextShot=at}
async function beat(unload,exact){
  if(exact)W.exact=true;
  const list=dirtyList();
  if(!list.length&&(W.run||unload))return;const p={source:"web",dev:DEV,proj:W.proj,slots:list,run:W.run&&!unload?"1":"0"};if(W.exact)p.exact=true;
  try{if(unload){fetch(CFG.url+"/rest/v1/rpc/tt_api",{method:"POST",keepalive:true,headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({op:"beat",p})});return}
    const ex=W.exact,r=await quiet("beat",p);if(ex===W.exact)W.exact=false;
    list.forEach(x=>{const v=W.slots[Date.parse(x.slot)];if(v){v.base=x.secs;if(v.secs===x.secs)v.dirty=false}});
    for(const k of Object.keys(W.slots))if(+k<Date.now()-4*3600000&&!W.slots[k].dirty)delete W.slots[k];
    /* the server's totals already hold everything just sent (and offline time an admin added meanwhile) */
    if(r&&r.today_secs!=null){W.baseToday=+r.today_secs;W.baseWeek=+r.week_secs||0;W.day=today();W.st.used=true;for(const k of ["week_limit","shot_min","can_offline","can_delete","projects"])if(r[k]!==undefined&&!(r[k]===null&&k!=="week_limit"))W.st[k]=r[k];
      if("proj" in r)fixProj(r.proj||"");W.other=!!r.other;clockOk(r.now)}
    W.net=false;    savePend()}catch(e){savePend();console.warn("tracker: beat",e);const no=/not turned on/i.test(e&&e.message||"");if(!no)W.net=!!(e&&e.net);if(no&&W.run){W.open=true;pause("Time tracking was turned off for you. Ask the office.")}}}
async function shot(){
  W.lastShot=Date.now();planShot();
  if(!W.video||!W.stream)return;
  try{const v=W.video,w0=v.videoWidth,h0=v.videoHeight;if(!w0)return;const sc=Math.min(1,1600/w0),c=document.createElement("canvas");c.width=Math.round(w0*sc);c.height=Math.round(h0*sc);
    c.getContext("2d").drawImage(v,0,0,c.width,c.height);const data=c.toDataURL("image/jpeg",0.6).split(",")[1];
    const s=cur(),act=s.secs?Math.round(s.active*100/s.secs):0;
    if(SESS.expires_at-Date.now()<60000&&typeof refreshSess==="function")await refreshSess();
    const r=await fetch(SHOT_URL(),{method:"POST",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},
      body:JSON.stringify({data,taken_at:new Date().toISOString(),monitor:"A",title:document.title||"",activity:act,source:"web"})});
    if(!r.ok)console.warn("tracker: screenshot",await r.text())}catch(e){console.warn("tracker: screenshot",e)}}

const bootT=setInterval(()=>{if(typeof BOOT!=="undefined"&&BOOT&&typeof SESS!=="undefined"&&SESS){clearInterval(bootT);widgetBoot()}},2000);
window.ttWidget=W;
})();
