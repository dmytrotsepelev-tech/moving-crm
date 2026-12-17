/* ============ Movers bonus points (office side), shown on the Crew App page.
   1 hour of work = 1 point (Crew App clock-in/out, or the job's hours once the job date has passed),
   plus points an admin adds or takes off. Movers see their own points in crew.html.
   DB: crm_mover_points table, crm_mover_points_admin RPC. Owned by the CRM look-alike thread. ============ */
(function(){
"use strict";
if(typeof VIEWS==="undefined"||typeof ACT==="undefined")return;
const MP={d:null,loading:false};
const QUICK=[["5-star Yelp review that says the name",30],["Job video posted on Instagram",20],["Truck not cleaned",-20],["No pictures taken",-5],["Bad attitude",-20],["Not willing to help",-20],["Damage",-10]];
async function mapi(action,p={}){
  setBusy(1);
  try{
    if(MODE==="mcp"){
      const u=new TextEncoder().encode(JSON.stringify(p));let bin="";for(let i=0;i<u.length;i+=0x8000)bin+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));
      if(!/^[a-z]+$/.test(action))throw new Error("bad action");
      const query="select public.crm_mover_points_admin('"+action+"', convert_from(decode('"+btoa(bin)+"','base64'),'UTF8')::jsonb) as r";
      const res=await mcp.callTool("Supabase","execute_sql",{project_id:CFG.project,query},{cache:false});
      const rows=extractRows(res);if(!rows||!rows.length)throw new Error("Unexpected reply from the database.");return rows[0].r;
    }
    return await restCall("crm_mover_points_admin",{action,p},true);
  }finally{setBusy(-1)}
}
const isAdm=()=>{try{return BOOT.me.role==="admin"}catch(_){return MODE==="mcp"}};
const n2=v=>{v=Math.round(Number(v||0)*100)/100;return String(v)};
function html(){
  const d=MP.d;if(!d)return `<div id="mpbox"><h3>Movers bonus points</h3><p class="mut">Loading…</p></div>`;
  const adm=isAdm(),b=d.board||[];
  return `<div id="mpbox" style="margin:4px 0 24px"><h3>Movers bonus points, ${esc(d.month)}</h3>
  <p class="mut sml" style="max-width:820px">1 hour of work = 1 point (from the Crew App clock-in and clock-out, or the job's hours once the job date has passed). Points added or taken off below show on each mover's phone in the Crew App. 1st place for the month gets double: 100 points = $200.</p>
  <div style="display:grid;grid-template-columns:minmax(260px,1fr) minmax(300px,1.3fr);gap:18px;align-items:start">
   <div class="tw"><table><thead><tr><th>#</th><th>Mover</th><th class="r">Hours</th><th class="r">Added / off</th><th class="r">Points</th></tr></thead><tbody>
   ${b.length?b.map((x,i)=>`<tr><td>${i+1}</td><td><b>${esc(x.name)}</b></td><td class="r">${n2(x.hours)}</td><td class="r" style="color:${x.extra>0?"var(--ok,#2e9d48)":x.extra<0?"var(--bad,#c8453a)":"inherit"}">${x.extra?(x.extra>0?"+":"")+n2(x.extra):"--"}</td><td class="r"><b>${n2(x.points)}</b></td></tr>`).join(""):`<tr><td colspan="5" class="mut">No movers yet.</td></tr>`}
   </tbody></table></div>
   <div>${adm?`<div class="card" style="padding:12px;margin-bottom:12px"><b>Add or take off points</b>
     <div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">${QUICK.map(q=>`<button class="btn sm" data-act="mpquick" data-w="${esc(q[0])}" data-p="${q[1]}">${esc(q[0])} ${q[1]>0?"+":""}${q[1]}</button>`).join("")}</div>
     <div style="display:grid;grid-template-columns:1.2fr .6fr;gap:8px"><select id="mp_name" aria-label="Mover"><option value="">Pick a mover</option>${b.map(x=>`<option>${esc(x.name)}</option>`).join("")}</select><input id="mp_pts" type="number" step="0.25" placeholder="Points, e.g. 30 or -20" aria-label="Points"></div>
     <div style="display:grid;grid-template-columns:1.2fr .6fr;gap:8px;margin-top:8px"><input id="mp_why" placeholder="Reason the mover will see" aria-label="Reason"><input id="mp_job" placeholder="Job # (optional)" aria-label="Job number"></div>
     <div style="display:flex;justify-content:flex-end;margin-top:8px"><button class="btn primary" data-act="mpadd">Save points</button></div></div>`:`<p class="mut sml">Only an admin can add or take off points.</p>`}
     <div class="tw"><table><thead><tr><th>Date</th><th>Mover</th><th class="r">Points</th><th>Reason</th>${adm?"<th></th>":""}</tr></thead><tbody>
     ${(d.log||[]).length?d.log.map(x=>`<tr><td class="sml">${esc(String(x.date).slice(5).replace("-","/"))}</td><td>${esc(x.name)}</td><td class="r"><b style="color:${x.points>0?"var(--ok,#2e9d48)":"var(--bad,#c8453a)"}">${x.points>0?"+":""}${n2(x.points)}</b></td><td class="sml">${esc(x.why)}${x.job?" · #"+esc(x.job):""}<div class="mut">${esc(x.by||"")}</div></td>${adm?`<td class="r"><button class="btn sm" data-act="mpvoid" data-id="${esc(x.id)}" title="Takes this line back">Undo</button></td>`:""}</tr>`).join(""):`<tr><td colspan="${adm?5:4}" class="mut">Nothing added or taken off this month.</td></tr>`}
     </tbody></table></div></div></div></div>`;
}
function place(){
  if((location.hash||"").slice(1)!=="crewapp")return;
  const v=$("#view");if(!v)return;
  const old=v.querySelector("#mpbox");const h=v.querySelector("h3");if(!h)return;
  if(old){if(old.dataset.v===String(MP.ver))return;old.outerHTML=html();v.querySelector("#mpbox").dataset.v=String(MP.ver);return}
  h.insertAdjacentHTML("beforebegin",html());v.querySelector("#mpbox").dataset.v=String(MP.ver);
  if(!MP.d&&!MP.loading)load();
}
MP.ver=0;
async function load(){MP.loading=true;try{MP.d=await mapi("list");MP.ver++}catch(e){fail(e)}finally{MP.loading=false}place()}
let mpT=0;const sched=()=>{clearTimeout(mpT);mpT=setTimeout(place,60)};
new MutationObserver(sched).observe(document.getElementById("view")||document.body,{childList:true,subtree:true});
window.addEventListener("hashchange",sched);sched();
ACT.mpquick=el=>{const w=$("#mp_why"),p=$("#mp_pts");if(w)w.value=el.dataset.w;if(p)p.value=el.dataset.p;if(!($("#mp_name")||{}).value)($("#mp_name")||{focus(){}}).focus()};
ACT.mpadd=async()=>{const name=$("#mp_name").value,points=$("#mp_pts").value,why=$("#mp_why").value.trim(),job=$("#mp_job").value.trim();
  if(!name)return toast("Pick a mover",true);if(!points||Number(points)===0)return toast("Type the points",true);if(!why)return toast("Write the reason",true);
  try{MP.d=await mapi("add",{name,points,why,job});MP.ver++;place();toast((Number(points)>0?"+":"")+points+" points for "+name)}catch(e){fail(e)}};
ACT.mpvoid=async el=>{try{MP.d=await mapi("void",{id:el.dataset.id});MP.ver++;place();toast("Points taken back")}catch(e){fail(e)}};
const oc=ACT.carefresh;ACT.carefresh=async el=>{await oc(el);load()};
})();
