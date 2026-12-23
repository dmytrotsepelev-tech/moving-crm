/* ============ Movers bonus sheet (day by day, like the "Movers Bonus 2026" Google Sheet).
   Shown at the bottom of Customer Service > Ratings and as Dispatch > Movers Bonus.
   Each day = paid hours from payroll (1 hour = 1 point; dispatch hours when a job is not on payroll yet)
   plus points added or taken off on the Crew App page (crm_mover_points). RPC crm_mover_sheet.
   Owned by the Customer Service thread. ============ */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const VIDEOS=[["How to fill in the movers bonus form","https://drive.google.com/file/d/1R07buRtC9YDvZ2eCnq_kxX3WR1O4N0Yq/view"],
              ["Daily bonus system updates","https://drive.google.com/file/d/1AsUIn8in-Z9gpl9O-wCEe8uXzYqWZvii/view"]];
const BS={month:"",d:null,busy:false};
async function sheetApi(p){
  if(MODE==="mcp"){
    const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
    const query="select public.crm_mover_sheet(convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
    const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
    const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r;
  }
  return await restCall("crm_mover_sheet",{p},true);
}
const fmt=v=>{v=Math.round(Number(v||0)*100)/100;return String(v)};
function sheetHtml(){
  const d=BS.d;
  if(!d)return `<p class="mut">Loading the bonus sheet…</p>`;
  const n=d.days||31,rows=d.rows||[],today=(typeof BOOT!=="undefined"&&BOOT&&BOOT.today)||"",cur=today.slice(0,7)===String(d.month).slice(0,7)?+today.slice(8,10):0;
  const days=[];for(let i=1;i<=n;i++)days.push(i);
  const cell=(v,i)=>{const s=i===cur?"background:rgba(120,170,255,.12);":"";if(v==null||v===0)return `<td class="r mut" style="${s}padding:3px 4px"></td>`;
    return `<td class="r" style="${s}padding:3px 4px;${v<0?"color:var(--bad,#c8453a);font-weight:600":""}">${fmt(v)}</td>`};
  const isAdm=(()=>{try{return BOOT.me.role==="admin"}catch(_){return MODE==="mcp"}})();
  return `<div class="filters" style="align-items:center;gap:8px">
      <button class="btn sm" data-act="bsnav" data-d="-1" aria-label="Previous month">‹</button><b style="min-width:130px;text-align:center">${esc(d.label||"")}</b><button class="btn sm" data-act="bsnav" data-d="1" aria-label="Next month">›</button>
      <span class="mut sml">1 hour of work = 1 point, from payroll. Plus and minus points come from the Crew App page.</span>
      ${isAdm?`<a class="btn sm" href="#crewapp" style="margin-left:auto">Add or take off points</a>`:""}</div>
    <div class="tw" style="overflow-x:auto"><table class="tight" style="font-size:12.5px;white-space:nowrap"><thead><tr><th>#</th><th style="position:sticky;left:0;background:var(--panel,#1b1f27);z-index:1">Name</th>
      ${days.map(i=>`<th class="r" style="padding:3px 4px;${i===cur?"color:var(--accent)":""}">${i}</th>`).join("")}<th class="r">Hours</th><th class="r">+ / −</th><th class="r">Total</th></tr></thead><tbody>
      ${rows.length?rows.map((r,k)=>`<tr><td>${k+1}</td><td style="position:sticky;left:0;background:var(--panel,#1b1f27);z-index:1"><b>${esc(r.person)}</b>${r.est?' <span class="mut sml" title="Some days use the dispatch hours because payroll is not entered yet">*</span>':""}</td>
        ${days.map(i=>cell((r.days||{})[i],i)).join("")}<td class="r">${fmt(r.hours)}</td><td class="r" style="${r.extra<0?"color:var(--bad,#c8453a)":r.extra>0?"color:var(--ok,#2e9d48)":""}">${r.extra?(r.extra>0?"+":"")+fmt(r.extra):"—"}</td><td class="r"><b>${fmt(r.total)}</b></td></tr>`).join("")
        :`<tr><td colspan="${n+5}" class="mut">No movers this month yet.</td></tr>`}
    </tbody></table></div>
    <p class="mut sml" style="margin-top:6px">* some hours are from dispatch because that job is not in payroll yet; they change once payroll is entered. Former movers with no hours this month are not listed.</p>
    <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:8px;align-items:center"><b class="sml">Bonus videos:</b>${VIDEOS.map(v=>`<a class="btn sm" href="${v[1]}" target="_blank" rel="noopener">▶ ${esc(v[0])}</a>`).join("")}</div>`;
}
async function load(){
  if(BS.busy)return;BS.busy=true;
  try{BS.d=await sheetApi(BS.month?{month:BS.month}:{});BS.month=String(BS.d.month).slice(0,10)}catch(e){BS.d={rows:[],label:"",days:31};fail(e)}
  finally{BS.busy=false}
  paint();
}
function paint(){document.querySelectorAll(".bsheet-host").forEach(h=>{h.innerHTML=sheetHtml()})}
/* any page can ask for the sheet with <div class="bsheet-host"></div> */
window.bonusSheetFill=()=>{paint();load()};
ACT.bsnav=el=>{const b=new Date((BS.month||((BOOT&&BOOT.today)||"").slice(0,7)+"-01")+"T12:00:00");b.setDate(1);b.setMonth(b.getMonth()+ +el.dataset.d);
  BS.month=b.toISOString().slice(0,10);BS.d=null;paint();load()};

/* ---- Dispatch > Movers Bonus tab ---- */
const DTABS=[["rcal","Resource Calendar"],["sched","Scheduling"],["confirm","Customer Confirmation"],["crewc","Crew Confirmation"],["monitor","Monitoring"],["trips","Trips"],["bonus","Movers Bonus"]];
const BASE=VIEWS.dispatch;
if(typeof BASE==="function"){
  VIEWS.dispatch=async function(){
    if(ST.disp!=="bonus")return BASE.apply(this,arguments);
    $("#view").innerHTML=ph("Dispatch","Movers Bonus")+subtabs("dtab","bonus",DTABS)+
      `<div class="card"><div class="ch"><h3 style="margin:0">Movers bonus sheet</h3><span class="mut sml">same as the Movers Bonus Google Sheet, filled in automatically</span></div><div class="bsheet-host"></div></div>`;
    window.bonusSheetFill();
  };
}
/* add the tab button to Dispatch's own tab bar */
function addTab(){
  if((location.hash||"").slice(1)!=="dispatch")return;
  const bar=[...document.querySelectorAll("#view .subtabs")].find(b=>b.querySelector('[data-act="dtab"]'));
  if(!bar||bar.querySelector('[data-t="bonus"]'))return;
  bar.insertAdjacentHTML("beforeend",`<button role="tab" data-act="dtab" data-t="bonus">Movers Bonus</button>`);
}
let t=0;new MutationObserver(()=>{clearTimeout(t);t=setTimeout(addTab,50)}).observe(document.getElementById("view")||document.body,{childList:true,subtree:true});
})();
