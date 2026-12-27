/* Days off for a mover, or out of service for a truck, for a range of dates (Dec 26, 2026), as in Smart Moving. The Dispatch board only knew one day at a time.
   One settings entry per time off, "days_off:<id>" = {who,name,kind,from,to,note,by,at} or {removed:true}, so two people adding one never overwrite each other.
   dispatch.js asks crmDaysOff(day) while it opens a day: whoever is off is marked "leave" there and is left out of a new board.
   Nobody is texted, and no pay line is made. */
(function(){
"use strict";
if(typeof ACT==="undefined"||typeof SET==="undefined")return;
const E=v=>esc(v==null?"":String(v)),PRE="days_off:",isAdm=()=>((BOOT||{}).me||{}).role==="admin",iso=/^\d{4}-\d\d-\d\d$/;
const all=()=>Object.keys(SET).filter(k=>k.startsWith(PRE)).map(k=>({...(SET[k]||{}),key:k})).filter(x=>!x.removed&&x.who&&iso.test(x.from)&&iso.test(x.to));
/* {resource id: entry} for one day */
window.crmDaysOff=day=>{const o={};all().forEach(x=>{if(x.from<=day&&day<=x.to&&(!o[x.who]||o[x.who].to<x.to))o[x.who]=x});return o};
let R=[],PICK="";
const span=x=>x.from===x.to?sdate(x.from):sdate(x.from)+" to "+sdate(x.to);
const days=x=>Math.round((new Date(x.to+"T12:00")-new Date(x.from+"T12:00"))/864e5)+1;
function draw(warn){
  const t=BOOT.today,L=all().filter(x=>x.to>=t).sort((a,b)=>a.from.localeCompare(b.from)||String(a.name).localeCompare(String(b.name))),adm=isAdm();
  const grp=(k,l)=>{const r=R.filter(x=>x.kind===k);return r.length?`<optgroup label="${l}">${r.map(x=>`<option value="${E(x.id)}" ${x.id===PICK?"selected":""}>${E(x.name)}</option>`).join("")}</optgroup>`:""};
  modal(`<h2>Days off</h2><p>Movers and trucks that can't work on these dates. They show as unavailable on every Dispatch board in the range. Nobody is texted.</p>
   ${warn||""}
   ${adm?`<div class="df-f"><label>Who or which truck<select id="df_w"><option value="">Pick…</option>${grp("crew","Crew")}${grp("truck","Trucks")}</select></label>
    <label>First day<input type="date" id="df_a" value="${E(t)}"></label><label>Last day<input type="date" id="df_b" value="${E(t)}"></label>
    <label>Note (optional)<input id="df_n" maxlength="120" placeholder="In the shop"></label><button class="btn pri" data-act="dfadd">Add</button></div>`:""}
   <div class="df-l">${L.length?L.map(x=>`<div><span><b>${E(x.name)}</b><small>${span(x)}, ${days(x)} day${days(x)===1?"":"s"}${x.note?". "+E(x.note):""}${x.from<=t?" · off now":""}</small></span>${adm?`<button class="btn sm" data-act="dfdel" data-k="${E(x.key)}">Remove</button>`:""}</div>`).join(""):'<p class="mut">No days off planned.</p>'}</div>
   <div style="text-align:right;margin-top:14px"><button class="btn" data-act="closemodal">Close</button></div>`)}
const again=()=>{if(location.hash.startsWith("#dispatch"))route()};
/* boards already saved with this person or truck on a crew */
async function clash(x){const to=days(x)>62?addDays(x.from,61):x.to;
  const g=await restCall("crm_dispatch_get",{p:{from:x.from,to}},true),D=(g&&g.days)||{};
  return Object.keys(D).sort().map(d=>[d,(D[d].slots||[]).filter(s=>["tr","dr","fm","mb"].some(k=>(s[k]||[]).includes(x.who))).map(s=>s.n)]).filter(a=>a[1].length)}
Object.assign(ACT,{
 dfopen:async el=>{const m=document.getElementById("dxmenu");if(m)m.remove();PICK=(el&&el.dataset.id)||"";
  try{const g=await restCall("crm_dispatch_get",{p:{day:BOOT.today}},true);R=((g&&g.resources)||[]).filter(r=>r.active!==false&&(!r.end_date||r.end_date>=BOOT.today)).sort((a,b)=>String(a.name).localeCompare(String(b.name)));draw()}catch(e){fail(e)}},
 dfadd:async el=>{const r=R.find(x=>x.id===$("#df_w").value),a=$("#df_a").value,b=$("#df_b").value,note=$("#df_n").value.trim();
  if(!r)return toast("Pick a mover or a truck",true);if(!iso.test(a)||!iso.test(b))return toast("Pick the first and the last day",true);if(b<a)return toast("The last day is before the first day",true);
  const x={who:r.id,name:r.name,kind:r.kind,from:a,to:b,note,by:((BOOT||{}).me||{}).name||"",at:new Date().toISOString()};
  if(days(x)>370)return toast("Pick a range of up to a year",true);
  if(all().some(y=>y.who===x.who&&y.from<=a&&y.to>=b))return toast(r.name+" is already off on these days",true);
  el.disabled=true;const key=PRE+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  try{await api("setting_save",{key,value:x});SET[key]=x;PICK="";let w="";
   try{const c=await clash(x);if(c.length)w=`<div class="banner warn" style="margin:10px 0">${E(r.name)} is still on a crew on ${c.slice(0,6).map(d=>`${sdate(d[0])} (${E(d[1].join(", "))})`).join(", ")}${c.length>6?" and "+(c.length-6)+" more":""}. Open those days and move the work.</div>`}
   catch(_){w='<div class="banner warn" style="margin:10px 0">Saved. The boards could not be checked, so look at those days yourself.</div>'}
   draw(w);toast(r.name+" is off "+span(x));again()}
  catch(e){el.disabled=false;fail(e)}},
 dfdel:async el=>{const k=el.dataset.k,x=SET[k];if(!x)return;el.disabled=true;const v={removed:true,name:x.name,from:x.from,to:x.to,by:((BOOT||{}).me||{}).name||"",at:new Date().toISOString()};
  try{await api("setting_save",{key:k,value:v});SET[k]=v;draw();toast("Days off removed");again()}catch(e){el.disabled=false;fail(e)}}});
const st=document.createElement("style");st.textContent=".df-f{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:10px;align-items:end;margin:12px 0}.df-f .btn{justify-content:center;text-align:center}.df-f label{display:block;font-size:12px;min-width:0}.df-f input,.df-f select{width:100%;box-sizing:border-box}.df-l>div{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 0;border-top:1px solid var(--line,#e3e7ec)}.df-l small{display:block;color:var(--muted,#667)}@media(max-width:700px){.df-f{grid-template-columns:1fr 1fr}.df-f label:first-child,.df-f label:nth-child(4),.df-f button{grid-column:1/-1}}";
document.head.appendChild(st);
})();
