/* Time Tracker (owner: thread claude/project-thread-k0vc06, "payroll" channel). Tahometer-style, built into the CRM.
   Two parts:
   1) The timer square at the bottom right of the CRM for people an admin turned tracking on for (tracker.tt_cfg.tracked).
      Start / Pause, today's time, keyboard and mouse activity (inside the CRM tab), and a screenshot every N minutes of the
      screen the person shares when they press Start (the browser asks once per Start). The desktop app (tracker/desktop)
      does the same for the whole computer with no prompt.
   2) Admin pages, route #tracker: Summary, Activity, Projects, Users, Reports, like Tahometer (no Tasks section).
   Data: RPC tt_api (schema "tracker", apart from the CRM data). Screenshots: edge function tt-shot -> Google Drive
   (Apps Script, tracker/drive-uploader.gs) or the private storage bucket "tracker" until Drive is set up.
   Nothing is tracked for anyone until an admin turns Tracked on for them in Time Tracker > Users. */
(()=>{
"use strict";
if(typeof NAV==="undefined"||typeof VIEWS==="undefined")return;

const TZ="America/Los_Angeles";
const api=async(op,p={})=>{setBusy(1);try{return await restCall("tt_api",{op,p},true)}finally{setBusy(-1)}};
const quiet=(op,p={})=>restCall("tt_api",{op,p},true);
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
#ttw{position:fixed;right:16px;bottom:16px;z-index:900;width:188px;background:#fff;color:#222;border:1px solid #d7dce3;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.18);font:13px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;user-select:none}
#ttw .hd{display:flex;align-items:center;gap:6px;padding:6px 8px;border-bottom:1px solid #eef0f3;cursor:move}#ttw .hd b{font-size:11px;letter-spacing:.04em;text-transform:uppercase;color:#7a8594;flex:1}
#ttw .hd button{border:0;background:none;color:#7a8594;cursor:pointer;font-size:14px;padding:0 2px}
#ttw .bd{padding:8px 10px 10px;text-align:center}#ttw .tm{font-size:26px;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:.02em}
#ttw .st{font-size:11.5px;color:#7a8594;margin:2px 0 8px;min-height:15px}#ttw .st.bad{color:#d0392b}
#ttw .go{width:100%;border:0;border-radius:6px;padding:9px 0;font-weight:600;font-size:14px;cursor:pointer;color:#fff;background:#3fba6c}#ttw .go.pause{background:#f0a030}
#ttw select{width:100%;margin-top:7px;font-size:12px;padding:3px;border:1px solid #d7dce3;border-radius:4px;background:#fff;color:#222}
#ttw .act{display:flex;gap:6px;justify-content:center;margin-top:6px;font-size:11px;color:#7a8594}#ttw .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#c8ced6;margin-right:3px}#ttw .on .dot{background:#3fba6c}
#ttw.min{width:auto}#ttw.min .bd{display:none}#ttw.min .hd b{display:none}#ttw .mini{display:none;font-weight:600;font-variant-numeric:tabular-nums}#ttw.min .mini{display:inline}
.tt{max-width:1180px;margin:0 auto;display:grid;grid-template-columns:minmax(0,1fr) 260px;gap:0;background:var(--panel);border:1px solid var(--line);border-radius:6px;box-shadow:var(--shadow);overflow:hidden}
.tt .tt-tabs{grid-column:1/-1;display:flex;gap:4px;padding:0 22px;border-bottom:1px solid var(--line)}.tt .tt-tabs a{padding:14px 14px;color:var(--muted);text-decoration:none;font-size:13.5px;border-bottom:2px solid transparent}.tt .tt-tabs a.on{color:#2a9fd6;border-bottom-color:#2a9fd6}
.tt .tt-main{min-width:0;border-right:1px solid var(--line)}.tt .tt-ban{background:#43bfe9;color:#fff;font-size:21px;font-weight:600;padding:20px 26px}
.tt .tt-bar{display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;padding:14px 26px;border-bottom:1px solid var(--line)}.tt .tt-bar .tt-nv{display:flex;align-items:center;gap:6px;font-weight:600;font-size:15px}
.tt .tt-bar .tt-nv button{border:0;background:none;font-size:18px;cursor:pointer;color:var(--text,#222);padding:0 4px}.tt .tt-bar select,.tt .tt-bar input{width:auto;max-width:280px;padding:4px 6px;font-size:13px}
.tt .tt-sum{font-size:12.5px;color:var(--muted);line-height:1.6}.tt .tt-sum b{color:var(--text,#222);font-weight:500}
.tt .tt-side{padding:18px}.tt .tt-side .tt-me{display:flex;gap:10px;align-items:center;margin-bottom:16px}.tt .tt-side .tt-av{width:34px;height:34px;border-radius:50%;border:1px solid var(--line);display:grid;place-items:center;color:var(--muted)}
.tt .tt-side .tt-pill{display:block;width:100%;margin:0 0 10px;padding:7px 0;border-radius:18px;border:1px solid var(--line);background:var(--panel);box-shadow:0 1px 3px rgba(0,0,0,.08);font-weight:600;cursor:pointer;color:inherit}
.tt .tt-side h4{font-size:12.5px;margin:18px 0 6px}.tt .tt-side p{font-size:12.5px;color:var(--muted);margin:0 0 8px}.tt .tt-side a{color:#2a9fd6}
.tt .tt-cal{padding:16px 26px 24px}.tt .tt-cal table{width:100%;border-collapse:collapse;table-layout:fixed}.tt .tt-cal th{font-size:12px;font-weight:600;padding:6px;text-align:center}
.tt .tt-cal td{border:1px solid var(--line);height:62px;vertical-align:top;padding:4px 6px;font-size:11px;color:var(--muted)}.tt .tt-cal td.tt-out{background:var(--panel2)}.tt .tt-cal td .tt-v{display:block;text-align:center;margin-top:12px;font-size:13px;color:#2a9fd6;cursor:pointer}.tt .tt-cal td.tt-wk{text-align:center;vertical-align:middle;font-size:13px;color:var(--text,#222)}
.tt .tt-hrs{padding:6px 18px 24px}.tt .tt-hr{display:grid;grid-template-columns:92px repeat(6,minmax(0,1fr));gap:8px;padding:12px 0;border-bottom:1px solid var(--line);align-items:start}
.tt .tt-hr .tt-lab{font-size:12px;color:var(--muted)}.tt .tt-hr .tt-lab b{font-size:16px;color:var(--text,#222);font-weight:600}.tt .tt-hr .tt-lab i{font-style:normal;font-size:11px;margin-left:4px}.tt .tt-hr .tt-lab div{margin-top:4px;font-size:11px}
.tt .tt-cell .tt-t{font-size:11.5px;font-weight:600;display:flex;justify-content:space-between}.tt .tt-cell .tt-t i{font-style:normal;font-weight:400;color:var(--muted);font-size:10.5px}
.tt .tt-cell .tt-img{margin-top:4px;height:70px;border:1px solid var(--line);border-radius:3px;background:var(--panel2) center/cover no-repeat;cursor:pointer;display:grid;place-items:center;font-size:10.5px;color:var(--muted);text-align:center;line-height:1.2}
.tt .tt-cell .tt-bar2{height:4px;background:var(--panel2);border-radius:2px;margin-top:4px;overflow:hidden}.tt .tt-cell .tt-bar2 span{display:block;height:100%;background:#3fba6c}
.tt .tt-list{padding:12px 26px 24px}.tt .tt-urow{display:grid;grid-template-columns:36px minmax(0,1fr) auto;gap:12px;align-items:center;padding:12px;border:1px solid var(--line);border-radius:6px;margin-bottom:8px}
.tt .tt-urow .tt-nm{font-weight:500}.tt .tt-urow .mut{font-size:12px}.tt .tt-urow .tt-ctl{display:flex;gap:10px;align-items:center;font-size:12px;flex-wrap:wrap;justify-content:flex-end}.tt .tt-urow .tt-ctl input[type=number]{width:70px;padding:3px 5px}.tt .tt-urow .tt-ctl select{width:auto;padding:3px}
.tt table.tt-rep{width:100%;border-collapse:collapse;font-size:13px}.tt table.tt-rep th,.tt table.tt-rep td{padding:7px 8px;border-bottom:1px solid var(--line);text-align:right}.tt table.tt-rep th:first-child,.tt table.tt-rep td:first-child{text-align:left}.tt table.tt-rep tfoot td{font-weight:600}
.tt .tt-empty{padding:40px 26px;color:var(--muted);text-align:center}
.ttv{position:fixed;inset:0;z-index:1000;background:var(--panel);display:grid;grid-template-columns:minmax(0,1fr) 260px}.ttv .tt-pic{position:relative;display:grid;place-items:center;padding:40px 60px;background:var(--panel)}
.ttv .tt-pic img{max-width:100%;max-height:calc(100vh - 80px);box-shadow:0 2px 12px rgba(0,0,0,.2)}.ttv .tt-pic .tt-bk{position:absolute;left:16px;top:12px;background:none;border:0;color:var(--muted);cursor:pointer;font-size:13px}
.ttv .tt-pic .tt-ar{position:absolute;top:50%;width:38px;height:38px;border-radius:50%;border:1px solid var(--line);background:var(--panel);cursor:pointer;font-size:18px}.ttv .tt-pic .tt-ar.l{left:14px}.ttv .tt-pic .tt-ar.r{right:14px}
.ttv .tt-inf{background:var(--panel2);padding:22px;font-size:13px}.ttv .tt-inf h4{margin:0 0 8px;font-size:13px}.ttv .tt-inf div{margin-bottom:6px}.ttv .tt-inf button{border:0;background:none;color:#d0392b;cursor:pointer;padding:0}
@media(max-width:900px){.tt{grid-template-columns:1fr}.tt .tt-side{border-top:1px solid var(--line)}.tt .tt-hr{grid-template-columns:70px repeat(3,minmax(0,1fr))}.ttv{grid-template-columns:1fr}.ttv .tt-inf{display:none}}`;
document.head.appendChild(css);

/* ================= admin pages ================= */
IC.ttclock="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2M9 1h6";
if(!NAV.some(n=>n[0]==="tracker")){const i=NAV.findIndex(n=>n[0]==="insights");NAV.splice(i<0?NAV.length-1:i,0,["tracker","Time Tracker","ttclock"]);}
function railLink(){const r=document.getElementById("rail");if(!r)return;let a=r.querySelector('[data-r="tracker"]');
  if(!a){a=document.createElement("a");a.href="#tracker";a.dataset.r="tracker";a.innerHTML=ic("ttclock")+"<span>Time Tracker</span>";const b=r.querySelector('[data-r="insights"]');r.insertBefore(a,b||null);if(typeof window.cxFolderRail==="function")window.cxFolderRail()}
  a.style.display=isAdmin()?"":"none"}
setInterval(railLink,1500);

const T=(window.TT_ST=window.TT_ST||{tab:"summary",month:null,day:null,user:"",users:null,rfrom:null,rto:null});
const today=()=>ymd(new Date());
async function users(force){if(!T.users||force)T.users=await api("users");return T.users}
const uName=e=>{const u=(T.users||[]).find(x=>x.email===e);return u?(u.demo?u.name:u.name+(dupName(u)?" ("+e+")":"")):e};
const dupName=u=>(T.users||[]).filter(x=>x.name===u.name).length>1;
const hasData=u=>u.active||u.tracked||u.taho||u.role==="tahometer";
const userOpts=(sel,all)=>(all?`<option value="">All</option>`:"")+(T.users||[]).filter(hasData).map(u=>`<option value="${esc(u.email)}"${u.email===sel?" selected":""}>${esc(uName(u.email))}${u.tracked||u.taho||u.role==="tahometer"?"":" (not tracked)"}</option>`).join("");
const APP_LINK="https://github.com/dmytrotsepelev-tech/moving-crm/actions/workflows/time-tracker-desktop.yml";

function frame(title,bar,body){
  const tabs=[["summary","Summary"],["activity","Activity"],["projects","Projects"],["users","Users"],["reports","Reports"]];
  return `<div class="tt"><nav class="tt-tabs">${tabs.map(t=>`<a href="#" data-act="tttab" data-t="${t[0]}" class="${T.tab===t[0]?"on":""}">${t[1]}</a>`).join("")}</nav>
  <div class="tt-main"><div class="tt-ban">${esc(title)}</div>${bar?`<div class="tt-bar">${bar}</div>`:""}${body}</div>
  <aside class="tt-side"><div class="tt-me"><div class="tt-av">${ic("users")}</div><div><b>${esc(BOOT.me.name||"")}</b><div class="mut sml">administrator</div></div></div>
   <button class="tt-pill" data-act="ttoffline">Add offline time</button>
   <h4>Track time</h4><p>To keep track of time, staff need the desktop app. It tracks the whole computer: every screen, keyboard and mouse activity and the window in front.</p>
   <p>${ic("box")} <a href="${APP_LINK}" target="_blank" rel="noopener">Windows app (installer)</a></p><p>${ic("box")} <a href="${APP_LINK}" target="_blank" rel="noopener">Mac app (disk image)</a></p>
   <p class="sml">Open the latest run and download it under Artifacts. Staff sign in with their CRM email and password.</p>
   <h4>Screenshots</h4><p>Kept in the CRM's private file storage. Only admins can open them.</p>
   <h4>Tahometer history</h4><p>Days tracked in Tahometer were copied in with their screenshots and show here like any other day.</p></aside></div>`}

VIEWS.tracker=async()=>{
  const v=$("#view");
  if(!isAdmin()){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>Time Tracker</h2><p class="mut">Only an admin can open the Time Tracker.</p></div>`;return}
  if(typeof MODE!=="undefined"&&MODE!=="rest"){v.innerHTML=`<div class="card" style="max-width:520px;margin:40px auto"><h2>Time Tracker</h2><p class="mut">Open the CRM in a browser and sign in to use the Time Tracker.</p></div>`;return}
  await users();
  if(!T.user){const t=(T.users||[]).find(u=>u.tracked);T.user=t?t.email:""}
  const f={summary,activity,projects,usersPage,reports}[T.tab==="users"?"usersPage":T.tab]||summary;
  v.innerHTML=await f();
};
ACT.tttab=el=>{T.tab=el.dataset.t;route()};
/* opened straight at #tracker: the CRM routes before this file loads, so route again once it is ready */
{let n=0;const rt=setInterval(()=>{n++;const v=document.getElementById("view");if(n>40){clearInterval(rt);return}
  if(typeof BOOT!=="undefined"&&BOOT&&v&&v.dataset.cur){clearInterval(rt);if((location.hash||"").slice(1)==="tracker"&&v.dataset.cur!=="tracker")route()}},500)}

/* ---- Summary: month calendar ---- */
async function summary(){
  const m=T.month||today().slice(0,7);T.month=m;
  const d=await api("summary",{month:m,email:T.sumUser||""});
  const first=new Date(m+"-01T12:00:00Z"),dow=(first.getUTCDay()+6)%7,start=addDays(m+"-01",-dow);
  let rows="",day=start;
  for(let w=0;w<6;w++){let tot=0,cells="";
    for(let i=0;i<7;i++){const s=(d.days||{})[day]||0;tot+=day.slice(0,7)===m?s:0;const lab=day.slice(8)==="01"||(w===0&&i===0)?new Date(day+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",timeZone:"UTC"}):+day.slice(8);
      cells+=`<td class="${day.slice(0,7)!==m?"tt-out":""}">${lab}${s&&day.slice(0,7)===m?`<span class="tt-v" data-act="ttday" data-d="${day}">${hm(s)}</span>`:""}</td>`;day=addDays(day,1)}
    rows+=`<tr>${cells}<td class="tt-wk">${tot?hm(tot):""}</td></tr>`;if(day.slice(0,7)>m)break}
  const mLab=first.toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
  const bar=`<div class="tt-nv"><button data-act="ttmon" data-n="-1" aria-label="Previous month">←</button>${mLab}<button data-act="ttmon" data-n="1" aria-label="Next month">→</button></div>
   <label class="sml mut">Users: <select data-chg="ttsumuser">${userOpts(T.sumUser||"",true)}</select></label>`;
  return frame("User Summary",bar,`<div class="tt-cal"><table><thead><tr>${["Mo","Tu","We","Th","Fr","Sa","Su","Week"].map(x=>`<th>${x}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table></div>`)}
ACT.ttmon=el=>{const [y,mo]=(T.month||today().slice(0,7)).split("-").map(Number);const d=new Date(Date.UTC(y,mo-1+(+el.dataset.n),1));T.month=d.toISOString().slice(0,7);route()};
CHG.ttsumuser=el=>{T.sumUser=el.value;route()};
ACT.ttday=el=>{T.day=el.dataset.d;if(T.sumUser)T.user=T.sumUser;T.tab="activity";route()};

/* ---- Activity: one person, one day ---- */
let SHOTS=[];
async function activity(){
  const day=T.day||today();T.day=day;
  if(!T.user)return frame("Online activity","",`<div class="tt-empty">Nobody is tracked yet. Turn tracking on for someone in Users.</div>`);
  const d=await api("activity",{day,email:T.user});
  let slots=d.slots||[],shots=d.shots||[],off=d.offline||[];
  const tot=slots.reduce((a,s)=>a+s.secs,0),act=slots.reduce((a,s)=>a+s.active,0),kb=slots.reduce((a,s)=>a+s.kb,0),ms=slots.reduce((a,s)=>a+s.mouse,0),offS=off.reduce((a,o)=>a+o.minutes*60,0);
  const mons=[...new Set(shots.map(s=>s.monitor||"A"))].sort();if(!mons.includes(T.mon))T.mon=mons[0]||"A";
  const allShots=shots;shots=mons.length>1?shots.filter(s=>(s.monitor||"A")===T.mon):shots;
  await signShots(shots);SHOTS=shots;
  const bySlot={};slots.forEach(s=>{const k=ptKey(new Date(s.slot));bySlot[k]=s});
  const shotBy={};shots.forEach((s,i)=>{const t=new Date(s.taken_at),p=ptParts(t),k=p.h*6+Math.floor(p.m/10);(shotBy[k]=shotBy[k]||[]).push(i)});
  const keys=[...Object.keys(bySlot),...Object.keys(shotBy)].map(Number);
  let rows="";
  if(keys.length){const h0=Math.floor(Math.min(...keys)/6),h1=Math.floor(Math.max(...keys)/6);
    for(let h=h0;h<=h1;h++){let hs=0,hk=0,hmo=0,cells="";
      for(let j=0;j<6;j++){const k=h*6+j,s=bySlot[k],si=shotBy[k]||[];if(s){hs+=s.secs;hk+=s.kb;hmo+=s.mouse}
        const shot=si.length?shots[si[0]]:null,t=shot?new Date(shot.taken_at):null,tl=t?`${pad(ptParts(t).h)}:${pad(ptParts(t).m)}`:`${pad(h)}:${j}0`;
        const pct=s?pctOf(s.active,s.secs):0;
        cells+=`<div class="tt-cell"><div class="tt-t">${tl}<i>${s?"+"+Math.round(s.secs/60)+"m":""}</i></div>
          ${shot?`<div class="tt-img" data-act="ttshot" data-i="${si[0]}" title="${esc(shot.title||"")}" style="background-image:url('${esc(shot.thumb||"")}')">${shot.thumb?"":"open"}</div>`:`<div class="tt-img">${s?"no screenshot":"timer off"}</div>`}
          ${s?`<div class="tt-bar2" title="Activity ${pct}%"><span style="width:${pct}%"></span></div>`:""}</div>`}
      const h12=((h+11)%12)+1,ap=h<12?"AM":"PM";
      rows+=`<div class="tt-hr"><div class="tt-lab"><b>${h12}</b> ${ap}<i>+${Math.round(hs/60)}m</i><div>⌨ ${pctOf(hk,hs)}%</div><div>🖱 ${pctOf(hmo,hs)}%</div></div>${cells}</div>`}}
  const bar=`<div class="tt-nv"><button data-act="ttdaynav" data-n="-1" aria-label="Previous day">←</button>${dayLabel(day)}<button data-act="ttdaynav" data-n="1" aria-label="Next day">→</button></div>
   <div class="tt-sum">Total day time: <b>${hmin(tot+offS)}</b>${offS?` (offline ${hmin(offS)})`:""}<br>Active: <b>${hmin(act)} (${pctOf(act,tot)}%)</b><br>Productivity: keyboard <b>${pctOf(kb,tot)}%</b> · mouse <b>${pctOf(ms,tot)}%</b></div>
   <label class="sml mut">User: <select data-chg="ttuser">${userOpts(T.user,false)}</select></label>
   ${mons.length>1?`<label class="sml mut">Monitor: <select data-chg="ttmon2">${mons.map(m=>`<option${m===T.mon?" selected":""}>${esc(m)}</option>`).join("")}</select></label>`:""}`;
  const offHtml=off.length?`<div class="tt-list"><b class="sml">Offline time</b>${off.map(o=>`<div class="mut sml">${hmin(o.minutes*60)} · ${esc(o.note||"")} · added by ${esc(o.added_by||"")} <a href="#" data-act="ttoffdel" data-id="${o.id}">Remove</a></div>`).join("")}</div>`:"";
  return frame("Online activity",bar,(rows?`<div class="tt-hrs">${rows}</div>`:`<div class="tt-empty">No time tracked on this day.</div>`)+offHtml)}
const ptKey=d=>{const p=ptParts(d);return p.h*6+Math.floor(p.m/10)};
ACT.ttdaynav=el=>{T.day=addDays(T.day||today(),+el.dataset.n);route()};
CHG.ttuser=el=>{T.user=el.value;route()};
CHG.ttmon2=el=>{T.mon=el.value;route()};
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
  const s=SHOTS[i];if(!s)return;document.querySelectorAll(".ttv").forEach(x=>x.remove());
  const t=new Date(s.taken_at);const when=t.toLocaleString("en-US",{timeZone:TZ,weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  const w=document.createElement("div");w.className="ttv";w.innerHTML=`<div class="tt-pic"><button class="tt-bk" data-x="close">‹ Back</button>
   ${i>0?`<button class="tt-ar l" data-x="prev" aria-label="Previous">‹</button>`:""}<img src="${esc(s.full||s.thumb||"")}" alt="Screenshot">${i<SHOTS.length-1?`<button class="tt-ar r" data-x="next" aria-label="Next">›</button>`:""}</div>
   <div class="tt-inf"><h4>Monitors</h4><div>☑ ${esc(s.monitor||"A")}</div><h4 style="margin-top:16px">Information</h4><div>${esc(when)}</div><div>${esc(uName(T.user))}</div>
   <div>${esc(s.title||"no title")}</div>${s.activity!=null?`<div>Activity ${+s.activity}%</div>`:""}<div class="mut sml">${/^gdrive:/.test(s.path)?"Saved in Google Drive":"Saved in CRM file storage"}${s.link?` · <a href="${esc(s.link)}" target="_blank" rel="noopener">Open</a>`:""}</div>
   <h4 style="margin-top:16px">Manage</h4><button data-x="del">Delete</button></div>`;
  document.body.appendChild(w);
  w.addEventListener("click",async e=>{const x=e.target.closest("[data-x]");if(!x)return;const a=x.dataset.x;
    if(a==="close")w.remove();else if(a==="prev")viewer(i-1);else if(a==="next")viewer(i+1);
    else if(a==="del"){if(!confirm("Delete this screenshot?"+(/^gdrive:/.test(s.path)?" It is removed from the CRM; the file stays in your Google Drive.":"")))return;
      try{const r=await api("shot_delete",{id:s.id});if(r&&r.path&&/^sb:/.test(r.path))await fetch(CFG.url+"/storage/v1/object/tracker",{method:"DELETE",headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({prefixes:[r.path.slice(3)]})});
        w.remove();route()}catch(err){fail(err)}}});
  const key=e=>{if(!document.body.contains(w)){document.removeEventListener("keydown",key);return}if(e.key==="Escape")w.remove();if(e.key==="ArrowLeft"&&i>0)viewer(i-1);if(e.key==="ArrowRight"&&i<SHOTS.length-1)viewer(i+1)};
  document.addEventListener("keydown",key)}

/* ---- Offline time ---- */
ACT.ttoffline=()=>{modal(`<h3>Add offline time</h3><div class="grid"><label>User<select id="tto_u">${userOpts(T.user,false)}</select></label>${fld("Day","tto_d",T.day||today(),"date")}${fld("Minutes","tto_m","60","number")}${fld("Note","tto_n","")}</div>
  <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px"><button class="btn" data-act="closemodal">Cancel</button><button class="btn pri" data-act="ttoffsave">Add</button></div>`)};
ACT.ttoffsave=async()=>{try{await api("offline_add",{email:$("#tto_u").value,day:$("#tto_d").value,minutes:+$("#tto_m").value,note:$("#tto_n").value});closeModal();toast("Offline time added");route()}catch(e){fail(e)}};
if(!ACT.closemodal)ACT.closemodal=()=>closeModal();

/* ---- Projects ---- */
async function projects(){
  const list=await api("projects");
  const body=`<div class="tt-list"><div style="display:flex;gap:8px;margin-bottom:12px"><input id="ttp_n" placeholder="New project name" style="max-width:260px"><button class="btn pri" data-act="ttpadd">+ New Project</button></div>
   ${list.length?list.map(p=>`<div class="tt-urow"><div class="tt-av">${ic("box")}</div><div><div class="tt-nm">${esc(p.name)}${p.active?"":' <span class="mut sml">(archived)</span>'}</div><div class="mut">Last 30 days: ${hm(p.secs)}</div></div>
     <div class="tt-ctl"><a href="#" data-act="ttpren" data-id="${p.id}" data-n="${esc(p.name)}">Rename</a><a href="#" data-act="ttparch" data-id="${p.id}" data-n="${esc(p.name)}" data-a="${p.active?0:1}">${p.active?"Archive":"Restore"}</a></div></div>`).join(""):`<p class="mut">No projects yet.</p>`}
   <p class="mut sml">Staff can pick a project on their timer; reports show time per project.</p></div>`;
  return frame("Projects","",body)}
ACT.ttpadd=async()=>{const n=$("#ttp_n").value.trim();if(!n)return;try{await api("project_save",{name:n});route()}catch(e){fail(e)}};
ACT.ttpren=async el=>{const n=prompt("Project name",el.dataset.n);if(!n)return;try{await api("project_save",{id:el.dataset.id,name:n});route()}catch(e){fail(e)}};
ACT.ttparch=async el=>{try{await api("project_save",{id:el.dataset.id,name:el.dataset.n,active:el.dataset.a==="1"});route()}catch(e){fail(e)}};

/* ---- Users ---- */
/* screenshot check for the admin: today's screenshots, the last one, and 10-minute blocks of today's time with none */
function shotLine(u){const last=u.last_shot?new Date(u.last_shot):null,ago=last?Math.round((Date.now()-last)/60000):null;
  const live=u.last_seen&&Date.now()-new Date(u.last_seen)<5*60000,late=live&&(ago===null||ago>2*(+u.shot_min||10)+5);
  const miss=+u.blocks_noshot_today||0,tot=+u.blocks_today||0;
  const lastTxt=last?last.toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"never";
  return `<div class="sml" style="margin-top:3px;color:${late||miss>2?"#d33":"#3a9a5b"}">Screenshots today ${+u.shots_today||0} · last ${esc(lastTxt)}${tot?` · ${miss} of ${tot} ten-minute blocks today without a screenshot`:""}${late?" · running now without screenshots":""}</div>`}
async function usersPage(){
  const list=await users(true);
  const arch=T.uArch===true;
  const shown=list.filter(u=>arch?!(u.active||u.tracked):(u.active||u.tracked));
  const body=`<div class="tt-list">${shown.map(u=>{const seen=u.last_seen?new Date(u.last_seen).toLocaleString("en-US",{timeZone:TZ,month:"short",day:"numeric",hour:"numeric",minute:"2-digit"}):"never";
    return `<div class="tt-urow"><div class="tt-av">${ic("users")}</div><div><div class="tt-nm">${esc(uName(u.email))}</div>
      <div class="mut">${u.demo?"Test data":u.role==="tahometer"?"Tahometer history (no CRM sign-in)":esc(u.role==="admin"?"Administrator":"Time reporter")} · last activity ${esc(seen)} · today ${hm(u.today_secs)} · this week ${hm(u.week_secs)}</div>${u.role==="tahometer"||u.demo||!u.tracked?"":shotLine(u)}</div>
      ${u.role==="tahometer"?`<div class="tt-ctl"><a href="#" data-act="ttuopen" data-e="${esc(u.email)}">Activity</a></div>`:`<div class="tt-ctl"><a href="#" data-act="ttuopen" data-e="${esc(u.email)}">Activity</a><label><input type="checkbox" data-chg="ttutrack" data-e="${esc(u.email)}"${u.tracked?" checked":""}> Tracked</label>
       <label>Screenshot every <select data-chg="ttushot" data-e="${esc(u.email)}">${[10,30,60,120].map(n=>`<option value="${n}"${+u.shot_min===n?" selected":""}>${n<60?n+" min":n/60+" h"}</option>`).join("")}</select></label>
       <label>Hourly rate $<input type="number" step="0.5" value="${u.hourly_rate??""}" data-chg="tturate" data-e="${esc(u.email)}"></label></div>`}</div>`}).join("")||`<p class="mut">Nobody here.</p>`}
    <p class="mut sml">Turning Tracked on shows that person the Start / Pause square in the CRM the next time they open it. Nobody is tracked until you turn it on.</p></div>`;
  const all=list.filter(u=>u.active||u.tracked);
  const bar=`<span class="sml"><a href="#" data-act="ttuarch" data-a="0" style="${arch?"":"color:inherit;font-weight:600"}">Active</a> · <a href="#" data-act="ttuarch" data-a="1" style="${arch?"color:inherit;font-weight:600":""}">Archive</a></span>`;
  return frame(`Users ${all.filter(u=>u.tracked).length}/${all.length}`,bar,body)}
ACT.ttuarch=el=>{T.uArch=el.dataset.a==="1";route()};
ACT.ttuopen=el=>{T.user=el.dataset.e;T.tab="activity";route()};
CHG.ttutrack=async el=>{if(el.checked&&!confirm("Turn time tracking on for "+uName(el.dataset.e)+"? They will see the Start / Pause square and screenshots will be taken while their timer runs.")){el.checked=false;return}
  try{await api("user_save",{email:el.dataset.e,tracked:el.checked});T.users=null;toast(el.checked?"Tracking on":"Tracking off")}catch(e){el.checked=!el.checked;fail(e)}};
CHG.ttushot=async el=>{try{await api("user_save",{email:el.dataset.e,shot_min:+el.value});T.users=null;toast("Saved")}catch(e){fail(e)}};
CHG.tturate=async el=>{try{await api("user_save",{email:el.dataset.e,hourly_rate:el.value});T.users=null;toast("Saved")}catch(e){fail(e)}};

/* ---- Reports ---- */
function weekStart(s){const d=new Date(s+"T12:00:00Z");return addDays(s,-((d.getUTCDay()+6)%7))}
async function reports(){
  const t=today();if(!T.rfrom){T.rfrom=weekStart(t);T.rto=t}
  const rows=await api("report",{from:T.rfrom,to:T.rto});
  const by={};rows.forEach(r=>{const b=by[r.email]=by[r.email]||{secs:0,active:0,kb:0,mouse:0,off:0,days:[]};b.secs+=r.secs;b.active+=r.active;b.kb+=r.kb;b.mouse+=r.mouse;b.off+=r.offline_secs;b.days.push(r)});
  const rate=e=>{const u=(T.users||[]).find(x=>x.email===e);return u&&u.hourly_rate!=null?+u.hourly_rate:null};
  let tot={secs:0,off:0,pay:0};
  const body=Object.keys(by).length?`<div class="tt-list"><table class="tt-rep"><thead><tr><th>User</th><th>Tracked</th><th>Offline</th><th>Total</th><th>Active</th><th>Keyboard</th><th>Mouse</th><th>Rate</th><th>Pay</th></tr></thead><tbody>
    ${Object.entries(by).map(([e,b])=>{const r=rate(e),all=b.secs+b.off,pay=r!=null?all/3600*r:null;tot.secs+=b.secs;tot.off+=b.off;if(pay)tot.pay+=pay;
      return `<tr><td><a href="#" data-act="ttrepu" data-e="${esc(e)}">${esc(uName(e))}</a></td><td>${hm(b.secs)}</td><td>${b.off?hm(b.off):"—"}</td><td><b>${hm(all)}</b></td><td>${pctOf(b.active,b.secs)}%</td><td>${pctOf(b.kb,b.secs)}%</td><td>${pctOf(b.mouse,b.secs)}%</td><td>${r!=null?"$"+r.toFixed(2):"—"}</td><td>${pay!=null?"$"+pay.toFixed(2):"—"}</td></tr>
      ${T.repOpen===e?b.days.map(d=>`<tr class="mut"><td style="padding-left:22px">${dayLabel(d.day)}</td><td>${hm(d.secs)}</td><td>${d.offline_secs?hm(d.offline_secs):"—"}</td><td>${hm(d.secs+d.offline_secs)}</td><td>${pctOf(d.active,d.secs)}%</td><td>${pctOf(d.kb,d.secs)}%</td><td>${pctOf(d.mouse,d.secs)}%</td><td></td><td></td></tr>`).join(""):""}`}).join("")}</tbody>
    <tfoot><tr><td>Total</td><td>${hm(tot.secs)}</td><td>${hm(tot.off)}</td><td>${hm(tot.secs+tot.off)}</td><td></td><td></td><td></td><td></td><td>${tot.pay?"$"+tot.pay.toFixed(2):"—"}</td></tr></tfoot></table>
    <p class="mut sml" style="margin-top:10px">Click a name to see each day. Hours are Pacific time.</p></div>`:`<div class="tt-empty">No time tracked in this range.</div>`;
  const bar=`<label class="sml">From <input type="date" value="${T.rfrom}" data-chg="ttrf"></label><label class="sml">To <input type="date" value="${T.rto}" data-chg="ttrt"></label>
   <span class="sml"><a href="#" data-act="ttrq" data-q="tw">This week</a> · <a href="#" data-act="ttrq" data-q="lw">Last week</a> · <a href="#" data-act="ttrq" data-q="tm">This month</a> · <a href="#" data-act="ttrq" data-q="lm">Last month</a></span>
   <button class="btn sm" data-act="ttcsv">Export CSV</button>`;
  T.repRows=rows;return frame("Activity Reports",bar,body)}
CHG.ttrf=el=>{T.rfrom=el.value;route()};CHG.ttrt=el=>{T.rto=el.value;route()};
ACT.ttrepu=el=>{T.repOpen=T.repOpen===el.dataset.e?null:el.dataset.e;route()};
ACT.ttrq=el=>{const t=today(),q=el.dataset.q;
  if(q==="tw"){T.rfrom=weekStart(t);T.rto=t}else if(q==="lw"){T.rfrom=addDays(weekStart(t),-7);T.rto=addDays(weekStart(t),-1)}
  else if(q==="tm"){T.rfrom=t.slice(0,7)+"-01";T.rto=t}else{const f=new Date(t.slice(0,7)+"-01T12:00:00Z");f.setUTCMonth(f.getUTCMonth()-1);T.rfrom=f.toISOString().slice(0,10);T.rto=addDays(t.slice(0,7)+"-01",-1)}route()};
ACT.ttcsv=()=>{const rows=T.repRows||[];const lines=[["User","Day","Tracked hours","Offline hours","Active %","Keyboard %","Mouse %"].join(",")];
  rows.forEach(r=>lines.push([JSON.stringify(uName(r.email)),r.day,(r.secs/3600).toFixed(2),(r.offline_secs/3600).toFixed(2),pctOf(r.active,r.secs),pctOf(r.kb,r.secs),pctOf(r.mouse,r.secs)].join(",")));
  const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([lines.join("\n")],{type:"text/csv"}));a.download=`time-tracker_${T.rfrom}_${T.rto}.csv`;a.click()};

/* ================= the timer square (people with tracking on) =================
   v5 (Daniel, Dec 20: "make sure it's not paused unless the mouse stops moving for 15 minutes"); v6 (Dec 20, "between 5 and 15 minutes, whichever Tahometer does"): 10 minutes, as Tahometer:
   - time is counted by the clock, not by timer ticks, so a background tab (Chrome slows its timers) keeps full time;
   - a running timer keeps running when the CRM page reloads or moves to another page (screenshots need one click to come back,
     because the browser only shares the screen after a click);
   - it pauses by itself only after IDLE_MIN (10) minutes with no keyboard or mouse anywhere on the computer (Chrome's idle detection,
     asked once on Start), when the screen is locked that long, or when the computer slept; the idle minutes are taken back off. */
const IDLE_MIN=10;
const W={st:null,run:false,stream:null,video:null,slots:{},kbAt:0,msAt:0,ticker:null,beatT:null,nextShot:0,lastShot:0,owner:false,proj:localStorage.getItem("tt_proj")||"",
  lastTick:0,sysActive:false,sysAt:0,idleDet:null,idleOk:false,resumed:false};
const TAB=Math.random().toString(36).slice(2);
const slotStart=t=>Math.floor(t/600000)*600000;
function slotAt(t){const k=slotStart(t);return W.slots[k]=W.slots[k]||{secs:0,active:0,kb:0,mouse:0,dirty:true}}
function cur(){return slotAt(Date.now())}
function todaySecs(){const t=today();let s=W.baseToday||0;for(const [k,v] of Object.entries(W.slots))if(ymd(new Date(+k))===t)s+=v.secs-(v.base||0);return s}
const lastInput=()=>Math.max(W.kbAt,W.msAt,W.sysActive?Date.now():W.sysAt);
const saveRun=()=>{try{localStorage.setItem("tt_run",JSON.stringify({at:Date.now(),tab:TAB}))}catch(_){}};

async function widgetBoot(){
  if(W.booted)return;if(typeof MODE==="undefined"||MODE!=="rest"||typeof BOOT==="undefined"||!BOOT||!SESS)return;W.booted=true;
  try{W.st=await quiet("state",{source:"web"})}catch(e){return}
  if(!W.st||!W.st.tracked)return;
  (W.st.slots||[]).forEach(s=>{const k=new Date(s.slot).getTime();W.slots[k]={secs:s.secs,active:s.active,kb:s.kb,mouse:s.mouse,base:s.secs,dirty:false}});
  W.baseToday=(W.st.today_secs||0);
  /* today's total from the server already includes this source's slots, so count only what is added from now on */
  document.addEventListener("keydown",()=>{W.kbAt=Date.now()},true);
  ["mousemove","mousedown","wheel","touchstart"].forEach(ev=>document.addEventListener(ev,()=>{W.msAt=Date.now()},{capture:true,passive:true}));
  window.addEventListener("beforeunload",()=>{if(W.run){beat(true);saveRun();localStorage.removeItem("tt_owner")}});
  setInterval(()=>{if(!W.run)draw()},5000);
  /* the timer was running a moment ago (page reloaded or reopened): keep it running */
  try{const r=JSON.parse(localStorage.getItem("tt_run")||"null");if(r&&Date.now()-r.at<3*60000&&!otherTabRunning()){W.resumed=true;await run(false)}}catch(_){}
  draw();
}
function otherTabRunning(){try{const o=JSON.parse(localStorage.getItem("tt_owner")||"null");return o&&o.tab!==TAB&&Date.now()-o.at<15000}catch(_){return false}}
function draw(){
  let w=document.getElementById("ttw");
  if(!w){w=document.createElement("div");w.id="ttw";if(localStorage.getItem("tt_min")==="1")w.classList.add("min");document.body.appendChild(w);
    w.addEventListener("click",onW);w.addEventListener("change",e=>{if(e.target.id==="ttw_p"){W.proj=e.target.value;localStorage.setItem("tt_proj",W.proj)}});dragW(w)}
  const busyElse=!W.run&&otherTabRunning(),noShot=W.run&&!W.stream;
  const recent=Date.now()-lastInput()<60000;
  w.innerHTML=`<div class="hd"><b>Time tracker</b><span class="mini">${hm(todaySecs())}</span><button data-w="min" title="${w.classList.contains("min")?"Show":"Hide"}">${w.classList.contains("min")?"▴":"▾"}</button></div>
   <div class="bd"><div class="tm">${hms(todaySecs())}</div>
   <div class="st${noShot||W.err?" bad":""}">${W.err?esc(W.err):busyElse?"Running in another CRM tab":W.run?(noShot?"Running · no screenshots":"Running · screenshots on"):"Paused"}</div>
   ${busyElse?"":`<button class="go${W.run?" pause":""}" data-w="go">${W.run?"Pause":"Start"}</button>`}
   ${noShot?`<button class="go" data-w="shots" style="margin-top:6px;background:#d33;font-size:12.5px;padding:6px 0">Turn screenshots back on</button><div class="act" style="display:block;color:#d33">The timer pauses in 2 minutes unless screenshots are on.</div>`:""}
   ${(W.st.projects||[]).length?`<select id="ttw_p" aria-label="Project"><option value="">No project</option>${W.st.projects.map(p=>`<option${p===W.proj?" selected":""}>${esc(p)}</option>`).join("")}</select>`:""}
   ${W.run?`<div class="act"><span class="${recent?"on":""}"><span class="dot"></span>activity</span></div>`:""}
   <div class="act" style="display:block">${W.run&&!W.idleOk?"Pauses by itself only if the computer sleeps. ":W.run?`Pauses by itself after ${IDLE_MIN} min with no keyboard or mouse. `:""}${W.run?"":"Start asks you to share your Entire screen: screenshots are required while the timer runs. "}The office may ask you to use the Elite Time Tracker app instead, which tracks the whole computer.</div></div>`}
function onW(e){const b=e.target.closest("[data-w]");if(!b)return;
  if(b.dataset.w==="min"){const w=document.getElementById("ttw");w.classList.toggle("min");localStorage.setItem("tt_min",w.classList.contains("min")?"1":"0");draw()}
  if(b.dataset.w==="go")W.run?pause():start();
  if(b.dataset.w==="shots")shareScreen().then(draw)}
function dragW(w){let sx,sy,ox,oy,on=false;w.addEventListener("mousedown",e=>{if(!e.target.closest(".hd")||e.target.closest("button"))return;on=true;sx=e.clientX;sy=e.clientY;const r=w.getBoundingClientRect();ox=r.left;oy=r.top;e.preventDefault()});
  document.addEventListener("mousemove",e=>{if(!on)return;w.style.left=Math.max(0,ox+e.clientX-sx)+"px";w.style.top=Math.max(0,oy+e.clientY-sy)+"px";w.style.right="auto";w.style.bottom="auto"});
  document.addEventListener("mouseup",()=>{on=false})}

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
    W.video=document.createElement("video");W.video.muted=true;W.video.srcObject=W.stream;await W.video.play().catch(()=>{});
  }catch(_){W.stream=null;W.err="No screenshots: screen sharing was not allowed"}
}
/* Chrome's idle detection sees keyboard and mouse on the whole computer (it asks once, on the Start click) */
async function idleWatch(ask){
  if(W.idleDet||typeof IdleDetector==="undefined")return;
  try{let ok=false;if(ask&&IdleDetector.requestPermission)ok=(await IdleDetector.requestPermission())==="granted";
    else if(navigator.permissions){try{ok=(await navigator.permissions.query({name:"idle-detection"})).state==="granted"}catch(_){ok=false}}
    if(!ok)return;
    const d=new IdleDetector();d.addEventListener("change",()=>{const a=d.userState==="active"&&d.screenState==="unlocked";
      if(a){W.sysActive=true;W.sysAt=Date.now()}else{if(W.sysActive)W.sysAt=Date.now()-60000;W.sysActive=false}});
    await d.start({threshold:60000});W.idleDet=d;W.idleOk=true;W.sysActive=d.userState==="active"&&d.screenState==="unlocked";W.sysAt=Date.now()-(W.sysActive?0:60000);
  }catch(e){console.warn("tracker: idle detection",e)}
}
/* v7 (Daniel, Dec 20: screenshots on by default, not left to the salesperson): the timer runs only while the whole screen
   is shared. A browser always asks the person once per Start (no web page can skip that), so Start = share + count. */
const GRACE_MS=120000;
async function start(){
  if(otherTabRunning()){draw();return}
  await idleWatch(true);
  await shareScreen();
  if(!W.stream){W.err=W.err||"Screenshots are required. Press Start and share your Entire screen.";draw();return}
  await run(true);
}
async function run(fresh){
  if(!W.idleDet)await idleWatch(false);
  W.run=true;W.lastTick=Date.now();W.noShotSince=0;if(fresh)W.kbAt=Math.max(W.kbAt,Date.now());planShot();
  clearInterval(W.ticker);clearInterval(W.beatT);
  W.ticker=setInterval(tick,1000);W.beatT=setInterval(()=>beat(false),60000);
  localStorage.setItem("tt_owner",JSON.stringify({tab:TAB,at:Date.now()}));saveRun();draw();
}
function pause(msg){W.run=false;clearInterval(W.ticker);clearInterval(W.beatT);beat(false,!!msg);
  if(W.stream){W.stream.getTracks().forEach(t=>t.stop());W.stream=null}W.video=null;W.err=msg||"";localStorage.removeItem("tt_owner");localStorage.removeItem("tt_run");draw()}
/* take back the seconds counted after the last keyboard or mouse use */
function takeBack(from){for(const [k,v] of Object.entries(W.slots)){const a=Math.max(+k,from),b=Math.min(+k+600000,Date.now());if(b<=a)continue;
  const n=Math.min(Math.round((b-a)/1000),v.secs-(v.base||0));if(n>0){v.secs-=n;v.dirty=true}}}
function tick(){
  const now=Date.now(),d=Math.round((now-W.lastTick)/1000);if(d<1)return;W.lastTick=now;
  /* a gap this long means the computer slept or the browser stopped the page: don't count it */
  if(d>IDLE_MIN*60){pause("Paused: the computer was asleep");return}
  if(W.idleOk&&now-lastInput()>=IDLE_MIN*60000){takeBack(lastInput());pause(`Paused: no keyboard or mouse for ${IDLE_MIN} minutes`);return}
  if(!W.stream){if(!W.noShotSince)W.noShotSince=now;else if(now-W.noShotSince>GRACE_MS){pause("Paused: screenshots are off. Press Start and share your Entire screen.");return}}else W.noShotSince=0;
  const sys=W.idleOk&&W.sysActive;
  for(let i=d-1;i>=0;i--){const t=now-i*1000,s=slotAt(t);if(s.secs>=600)continue;s.secs++;s.dirty=true;
    const k=t-W.kbAt<1500,m=t-W.msAt<1500;if(k)s.kb++;if(m)s.mouse++;if(k||m||sys)s.active++}
  if(W.nextShot&&now>=W.nextShot)shot();
  localStorage.setItem("tt_owner",JSON.stringify({tab:TAB,at:now}));saveRun();
  const w=document.getElementById("ttw");if(w){const tm=w.querySelector(".tm");if(tm)tm.textContent=hms(todaySecs());const mi=w.querySelector(".mini");if(mi)mi.textContent=hm(todaySecs());if(now%5000<1000)draw()}}
/* one screenshot at a random moment inside each N-minute window, like Tahometer */
function planShot(){const n=(W.st.shot_min||10)*60000,win=Math.floor(Date.now()/n)*n;let at=win+Math.floor(Math.random()*n);if(at<=Date.now()+5000||at-W.lastShot<n/2)at=win+n+Math.floor(Math.random()*n);W.nextShot=at}
async function beat(unload,exact){
  const list=Object.entries(W.slots).filter(([,v])=>v.dirty).map(([k,v])=>({slot:new Date(+k).toISOString(),secs:v.secs,active:Math.min(v.active,v.secs),kb:Math.min(v.kb,v.secs),mouse:Math.min(v.mouse,v.secs),project:W.proj||null}));
  if(!list.length)return;const p={source:"web",slots:list};if(exact)p.exact=true;
  try{if(unload){fetch(CFG.url+"/rest/v1/rpc/tt_api",{method:"POST",keepalive:true,headers:{apikey:CFG.key,Authorization:"Bearer "+SESS.access_token,"Content-Type":"application/json"},body:JSON.stringify({op:"beat",p})});return}
    await quiet("beat",p);Object.values(W.slots).forEach(v=>v.dirty=false);
    for(const k of Object.keys(W.slots))if(+k<Date.now()-4*3600000)delete W.slots[k]}catch(e){console.warn("tracker: beat",e)}}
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
